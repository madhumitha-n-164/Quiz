
// --- State ---
let DATA = null;
let current = { weekIdx: 0, dayIdx: 0, qIdx: 0 };
let session = { attempts: 0, correct: 0, score: 0, total: 0 };
let selectedOption = null;
let timerInterval = null;
let secondsLeft = 30;

const els = {
  curriculum: document.getElementById('curriculum'),
  quizPanel: document.getElementById('quizPanel'),
  quizTitle: document.getElementById('quizTitle'),
  qCounter: document.getElementById('qCounter'),
  questionWrap: document.getElementById('questionWrap'),
  feedback: document.getElementById('feedback'),
  submitBtn: document.getElementById('submitBtn'),
  nextBtn: document.getElementById('nextBtn'),
  scoreVal: document.getElementById('scoreVal'),
  attemptsVal: document.getElementById('attemptsVal'),
  correctVal: document.getElementById('correctVal'),
  progressFill: document.getElementById('progressFill'),
  progressLabel: document.getElementById('progressLabel'),
  labelMode: document.getElementById('labelMode'),
  enableTimer: document.getElementById('enableTimer'),
  timer: document.getElementById('timer'),
  viewArticlesBtn: document.getElementById('viewArticlesBtn'),
  articlesPanel: document.getElementById('articlesPanel'),
  settingsBtn: document.getElementById('settingsBtn'),
  resetBtn: document.getElementById('resetBtn'),
};

// --- Utils ---
function saveProgress(){
  const payload = { session, current };
  localStorage.setItem('aptitude_arena_progress', JSON.stringify(payload));
}
function loadProgress(){
  try{
    const raw = localStorage.getItem('aptitude_arena_progress');
    if(!raw) return;
    const { session: s, current: c } = JSON.parse(raw);
    if(s) session = s;
    if(c) current = c;
  }catch(e){}
}
function updateScoreboard(){
  els.scoreVal.textContent = session.score;
  els.attemptsVal.textContent = session.attempts;
  els.correctVal.textContent = session.correct;
  const pct = session.total ? Math.round((session.attempts / session.total) * 100) : 0;
  els.progressFill.style.width = pct + '%';
  els.progressLabel.textContent = pct + '%';
}
function getLabel(idx){
  return els.labelMode.value === 'numbers' ? (idx+1) : String.fromCharCode(65+idx);
}
function clamp(n,min,max){ return Math.max(min, Math.min(max, n)); }
function show(el){ el.classList.remove('hidden'); }
function hide(el){ el.classList.add('hidden'); }
function resetSelectionUI(){
  selectedOption = null;
  els.submitBtn.disabled = true;
  els.nextBtn.disabled = true;
  els.feedback.textContent = '';
  const opts = document.querySelectorAll('.option');
  opts.forEach(o => o.classList.remove('selected','correct','incorrect'));
}

// --- Timer ---
function startTimer(){
  clearInterval(timerInterval);
  secondsLeft = 30;
  els.timer.textContent = secondsLeft;
  show(els.timer);
  timerInterval = setInterval(()=>{
    secondsLeft--;
    els.timer.textContent = secondsLeft;
    if(secondsLeft <= 0){
      clearInterval(timerInterval);
      autoSubmit();
    }
  }, 1000);
}
function stopTimer(){
  clearInterval(timerInterval);
  hide(els.timer);
}

// --- Load Questions JSON ---
async function boot(){
  loadProgress();
  const res = await fetch('questions.json');
  DATA = await res.json();

  // derive total questions for progress
  session.total = DATA.weeks.reduce((sum, w) => sum + w.days.reduce((s, d)=> s + (d.questions?.length||0), 0), 0);

  renderCurriculum();
  updateScoreboard();

  // If progress exists, jump there
  // else keep waiting for a click.
}

function renderCurriculum(){
  els.curriculum.innerHTML = '';
  DATA.weeks.sort((a,b)=>a.number-b.number).forEach((w, wi)=>{
    const wk = document.createElement('div');
    wk.className = 'week';
    const title = document.createElement('div');
    title.innerHTML = `<strong>${w.title}</strong>`;
    wk.appendChild(title);

    w.days.sort((a,b)=>a.day-b.day).forEach((d, di)=>{
      const dayDiv = document.createElement('div');
      dayDiv.className = 'day';
      const btn = document.createElement('button');
      btn.className = 'topic-btn';
      btn.innerHTML = `Day ${d.day} — ${d.topic} <small>${(d.questions||[]).length} MCQs</small>`;
      btn.addEventListener('click', ()=>{
        current = { weekIdx: wi, dayIdx: di, qIdx: 0 };
        openQuiz();
      });
      dayDiv.appendChild(btn);
      wk.appendChild(dayDiv);
    });

    els.curriculum.appendChild(wk);
  });
}

function getActiveDay(){
  const w = DATA.weeks[current.weekIdx];
  if(!w) return null;
  return w.days[current.dayIdx] || null;
}

function openQuiz(){
  const d = getActiveDay();
  if(!d) return;
  hide(els.articlesPanel);
  show(els.quizPanel);
  els.quizTitle.textContent = `Day ${d.day} — ${d.topic}`;
  current.qIdx = clamp(current.qIdx, 0, (d.questions?.length||1)-1);
  renderQuestion();
}

function renderQuestion(){
  resetSelectionUI();
  const d = getActiveDay();
  if(!d) return;
  const q = d.questions[current.qIdx];
  els.qCounter.textContent = `${current.qIdx+1} / ${d.questions.length}`;

  let imgTag = '';
  if(q.image){
    imgTag = `<img src="${q.image}" alt="Question image"/>`;
  }
  els.questionWrap.innerHTML = `
    <div class="question">${q.prompt || ''}${imgTag}</div>
    <div class="options">
      ${q.options.map((opt, i)=>`
        <label class="option">
          <input type="radio" name="opt" value="${i}" />
          <span class="label">${getLabel(i)}</span>
          <span class="text">${opt || ''}</span>
        </label>
      `).join('')}
    </div>
  `;

  document.querySelectorAll('.option').forEach(lbl=>{
    lbl.addEventListener('click', ()=>{
      document.querySelectorAll('.option').forEach(o=>o.classList.remove('selected'));
      lbl.classList.add('selected');
      selectedOption = parseInt(lbl.querySelector('input').value, 10);
      els.submitBtn.disabled = false;
    });
  });

  if(els.enableTimer.checked){ startTimer(); } else { stopTimer(); }
}

function autoSubmit(){
  // if user didn't choose, mark wrong and reveal answer
  if(selectedOption === null){
    selectedOption = -1; // force wrong
  }
  handleSubmit();
}

function handleSubmit(){
  const d = getActiveDay();
  const q = d.questions[current.qIdx];
  const correct = q.answerIndex;
  const optionEls = document.querySelectorAll('.option');

  // lock selection state
  optionEls.forEach(o => o.style.pointerEvents = 'none');

  // visual feedback
  optionEls.forEach((o,i)=>{
    if(i === correct) o.classList.add('correct');
  });
  if(selectedOption !== null && selectedOption >= 0){
    const chosen = optionEls[selectedOption];
    if(chosen){
      if(selectedOption === correct){
        chosen.classList.add('correct');
      } else {
        chosen.classList.add('incorrect');
      }
    }
  }

  // scoring
  session.attempts += 1;
  if(selectedOption === correct) {
    session.correct += 1;
    session.score += 1; // 1 point per question
    els.feedback.textContent = q.explanation ? `Correct. ${q.explanation}` : 'Correct!';
  } else {
    const label = getLabel(correct);
    els.feedback.textContent = q.explanation
      ? `Wrong. Correct option is ${label}. ${q.explanation}`
      : `Wrong. Correct option is ${label}.`;
  }

  els.submitBtn.disabled = true;
  els.nextBtn.disabled = false;
  stopTimer();
  updateScoreboard();
  saveProgress();
}

function handleNext(){
  const d = getActiveDay();
  if(!d) return;
  if(current.qIdx < d.questions.length - 1){
    current.qIdx += 1;
    renderQuestion();
  } else {
    els.feedback.textContent = 'You have completed this topic! Choose another from the sidebar.';
    els.nextBtn.disabled = true;
  }
  saveProgress();
}

// --- Events ---
els.submitBtn.addEventListener('click', handleSubmit);
els.nextBtn.addEventListener('click', handleNext);

els.viewArticlesBtn.addEventListener('click', ()=>{
  hide(els.quizPanel);
  show(els.articlesPanel);
});

els.resetBtn.addEventListener('click', ()=>{
  if(confirm('Reset all saved progress?')){
    localStorage.removeItem('aptitude_arena_progress');
    session = { attempts:0, correct:0, score:0, total: session.total };
    current.qIdx = 0;
    updateScoreboard();
    renderQuestion();
  }
});

window.addEventListener('load', boot);
