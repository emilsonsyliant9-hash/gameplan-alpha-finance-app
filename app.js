
// ---------- CMS Load (with fallback) ----------
const STORAGE_KEY = "ga_finance_learn_v3";
const todayISO = () => new Date().toISOString().slice(0,10);

let LESSONS_EMBED = []; // replaced at build
let LESSONS = []; // runtime
let TERMS = [];   // aggregated terms with IDs

async function loadLessons() {
  try {
    const res = await fetch('lessons.json', { cache: 'no-store' });
    if (!res.ok) throw new Error('no lessons.json');
    const data = await res.json();
    return data;
  } catch {
    return LESSONS_EMBED;
  }
}

function buildTerms() {
  TERMS = [];
  LESSONS.forEach(lesson => {
    (lesson.terms || []).forEach((t, i) => {
      TERMS.push({ id: `${lesson.id}:${i}`, term: t.term, def: t.def, lessonTitle: lesson.title });
    });
  });
}

// ---------- State & Persistence ----------
function loadState() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return { completedLessons: {}, lastDone: null, streak: 0, quizScores: {}, installedHint: false, srs: {}, lastBackupISO: null, unitView: 1 };
  try { return JSON.parse(raw); } catch { return { completedLessons: {}, lastDone: null, streak: 0, quizScores: {}, installedHint: false, srs: {}, lastBackupISO: null, unitView: 1 }; }
}
function saveState() { localStorage.setItem(STORAGE_KEY, JSON.stringify(STATE)); }
let STATE = loadState();

// ---------- UI Tabs ----------
const tabs = document.querySelectorAll(".tab");
const btns = document.querySelectorAll(".tab-btn");
btns.forEach(b => b.addEventListener("click", () => showTab(b.dataset.tab)));

function showTab(id) {
  tabs.forEach(t => t.classList.remove("active"));
  document.getElementById(id).classList.add("active");
  if (id === "lessons") renderLessons();
  if (id === "glossary") renderGlossary();
  if (id === "progress") renderProgress();
  if (id === "flashcards") initFlashcards();
  if (id === "daily") renderDaily();
  if (id === "quiz") renderQuizPicker();
  if (id === "tools") initTools();
}

// ---------- Daily Lesson ----------
function pickDailyLesson() {
  const d = new Date();
  const idx = (d.getFullYear()*10000 + (d.getMonth()+1)*100 + d.getDate()) % LESSONS.length;
  return LESSONS[idx];
}
function renderDaily() {
  if (!LESSONS.length) return;
  const lesson = pickDailyLesson();
  const el = document.getElementById("daily-lesson");
  el.innerHTML = `<h3>${lesson.title} <span class="badge">Lesson ${lesson.id}</span></h3><p>${lesson.content}</p>`;
  document.getElementById("btn-take-quiz").onclick = () => startQuiz(lesson.id);
  document.getElementById("btn-mark-complete").onclick = markTodayDone;
}
function markTodayDone() {
  const today = todayISO();
  if (STATE.lastDone === today) { toast("Already marked today."); return; }
  const y = new Date(); y.setDate(y.getDate()-1);
  const yesterday = y.toISOString().slice(0,10);
  if (STATE.lastDone === yesterday) STATE.streak += 1; else STATE.streak = 1;
  STATE.lastDone = today; saveState(); renderProgress(); toast("Nice! Daily complete ✅");
}

// ---------- Lessons ----------
document.getElementById("btn-unit1").onclick = () => { STATE.unitView = 1; saveState(); renderLessons(); setUnitChips(); };
document.getElementById("btn-unit2").onclick = () => { STATE.unitView = 2; saveState(); renderLessons(); setUnitChips(); };
function setUnitChips() {
  document.getElementById("btn-unit1").classList.toggle("active", (STATE.unitView||1) === 1);
  document.getElementById("btn-unit2").classList.toggle("active", (STATE.unitView||1) === 2);
}
function renderLessons() {
  const box = document.getElementById("lessons-list");
  box.innerHTML = "";
  const unit = STATE.unitView || 1;
  LESSONS.filter(l => (l.unit||1) === unit).forEach(lesson => {
    const done = STATE.completedLessons[lesson.id] ? "Completed" : "New";
    const div = document.createElement("div");
    div.className = "item";
    div.innerHTML = `
      <div class="title">${lesson.title}</div>
      <div class="meta"><span class="badge">${done}</span></div>
      <hr class="line">
      <p>${(lesson.content||"").split(".").slice(0,2).join(".")}.</p>
      <div class="actions">
        <button data-id="${lesson.id}" class="read outline">Read</button>
        <button data-id="${lesson.id}" class="quiz">Take Quiz</button>
      </div>
    `;
    box.appendChild(div);
  });
  box.querySelectorAll(".read").forEach(btn => btn.addEventListener("click", () => openLesson(parseInt(btn.dataset.id))));
  box.querySelectorAll(".quiz").forEach(btn => btn.addEventListener("click", () => startQuiz(parseInt(btn.dataset.id))));
}
function openLesson(id) { const l = LESSONS.find(x => x.id === id); alert(`${l.title}\n\n${l.content}`); }

// ---------- Quiz ----------
let currentQuiz = null, currentQ = 0, currentScore = 0;
function renderQuizPicker() {
  const box = document.getElementById("quiz-box");
  const actions = document.getElementById("quiz-actions");
  box.innerHTML = `<p>Select a lesson from <span class="kbd">Lessons → Take Quiz</span> or use the daily quiz button.</p>`;
  actions.innerHTML = "";
}
function startQuiz(lessonId) {
  currentQuiz = LESSONS.find(l => l.id === lessonId);
  currentQ = 0; currentScore = 0;
  showQuestion(); showTab("quiz");
}
function showQuestion() {
  const box = document.getElementById("quiz-box");
  const actions = document.getElementById("quiz-actions");
  const q = currentQuiz.quiz[currentQ];
  box.innerHTML = `<div class="meta">Lesson ${currentQuiz.id} • ${currentQuiz.title}</div><h3>${q.q}</h3><div id="options"></div>`;
  const opts = document.getElementById("options");
  opts.innerHTML = "";
  q.options.forEach((opt, i) => { const b = document.createElement("button"); b.textContent = opt; b.onclick = () => grade(i); opts.appendChild(b); });
  actions.innerHTML = `<span class="muted">Question ${currentQ+1} of ${currentQuiz.quiz.length}</span>`;
}
function grade(choice) {
  const q = currentQuiz.quiz[currentQ];
  const correct = choice === q.a;
  if (correct) { currentScore++; toast("Correct ✅"); } else { toast("Not quite ❌"); }
  currentQ++; if (currentQ >= currentQuiz.quiz.length) finishQuiz(); else showQuestion();
}
function finishQuiz() {
  const total = currentQuiz.quiz.length;
  STATE.quizScores[currentQuiz.id] = { score: currentScore, total, date: todayISO() };
  STATE.completedLessons[currentQuiz.id] = true; saveState();
  const box = document.getElementById("quiz-box");
  const actions = document.getElementById("quiz-actions");
  box.innerHTML = `<h3>Score: ${currentScore}/${total}</h3><p class="muted">Saved to progress.</p>`;
  actions.innerHTML = `<button onclick="startQuiz(${currentQuiz.id})" class="outline">Retry</button>`;
  renderProgress();
}

// ---------- Flashcards (SRS) ----------
let flashList = [], flashIndex = 0, flashFront = true;
const LEVEL_INTERVALS = {1:0,2:1,3:3,4:7,5:14};
function initFlashcards() { buildQueue(); flashIndex=0; flashFront=true; renderFlashcard(); updateSrsMeta(); }
function buildQueue() {
  const today = todayISO(); const due=[], fresh=[];
  TERMS.forEach(t => { const s = STATE.srs[t.id] || {level:1, dueISO: today}; if (s.dueISO <= today) due.push(t); else fresh.push(t); });
  flashList = due.length ? due : fresh.slice(0, 12);
}
document.getElementById("btn-prev").onclick = () => { if(!flashList.length) return; flashIndex=(flashIndex-1+flashList.length)%flashList.length; flashFront=true; renderFlashcard(); };
document.getElementById("btn-next").onclick = () => { if(!flashList.length) return; flashIndex=(flashIndex+1)%flashList.length; flashFront=true; renderFlashcard(); };
document.getElementById("btn-flip").onclick = () => { flashFront=!flashFront; renderFlashcard(); };
document.getElementById("btn-again").onclick = () => gradeCard(false);
document.getElementById("btn-good").onclick = () => gradeCard(true);
function renderFlashcard() {
  const card = document.getElementById("flashcard");
  if (!flashList.length) { card.innerHTML = `<div><h3>All caught up 🎉</h3><p class="muted">No cards due.</p></div>`; return; }
  const item = flashList[flashIndex];
  card.innerHTML = flashFront ? `<div><div class="muted small">From: ${item.lessonTitle}</div><h3>${item.term}</h3></div>`
                              : `<div><h3>${item.term}</h3><p>${item.def}</p></div>`;
}
function gradeCard(good) {
  if (!flashList.length) return;
  const item = flashList[flashIndex]; const key = item.id; const today = new Date(todayISO());
  let s = STATE.srs[key] || { level:1, dueISO: todayISO() };
  if (good) s.level = Math.min(5, s.level+1); else s.level = 1;
  const next = new Date(today); next.setDate(next.getDate() + LEVEL_INTERVALS[s.level]); s.dueISO = next.toISOString().slice(0,10);
  STATE.srs[key] = s; saveState(); toast(good ? `Good → Level ${s.level}` : "Again → Level 1"); document.getElementById("btn-next").click(); updateSrsMeta();
}
function updateSrsMeta() {
  const today = todayISO(); let dueCount=0; Object.values(STATE.srs).forEach(s => { if (s.dueISO <= today) dueCount++; });
  document.getElementById("srs-meta").textContent = `Due today: ${dueCount}`;
}

// ---------- Glossary ----------
function renderGlossary() {
  const q = document.getElementById("glossary-search").value?.toLowerCase() || "";
  const list = document.getElementById("glossary-list"); list.innerHTML = "";
  TERMS.filter(x => x.term.toLowerCase().includes(q) || x.def.toLowerCase().includes(q)).sort((a,b)=> a.term.localeCompare(b.term)).forEach(x => {
    const div = document.createElement("div"); div.className = "item";
    div.innerHTML = `<div class="title">${x.term}</div><div class="meta">From: ${x.lessonTitle}</div><p>${x.def}</p>`; list.appendChild(div);
  });
}
document.getElementById("glossary-search").addEventListener("input", renderGlossary);

// ---------- Tools: Compound Interest + Sharpe/Beta ----------
function initTools() {
  // Compound Interest
  document.getElementById("ci-run").onclick = () => runCompound();
  document.getElementById("ci-export").onclick = () => exportCompoundCSV();
  // Sharpe/Beta
  document.getElementById("sh-calc").onclick = () => calcSharpe();
  document.getElementById("bt-calc").onclick = () => calcBeta();
}
function runCompound() {
  const P = parseFloat(document.getElementById("ci-principal").value || "0");
  const M = parseFloat(document.getElementById("ci-monthly").value || "0");
  const r_annual = parseFloat(document.getElementById("ci-rate").value || "0")/100;
  const n = parseInt(document.getElementById("ci-frequency").value || "12", 10);
  const years = parseInt(document.getElementById("ci-years").value || "1", 10);

  const rows = [];
  let balance = P;
  let totalContrib = P;

  for (let y=1; y<=years; y++) {
    // For each month, add M then compound at period rate (approx monthly contributions even if n != 12)
    for (let m=1; m<=12; m++) {
      balance += M;
      totalContrib += M;
      const periods = n/12; // how many compounding steps per month
      const i = r_annual / n;
      for (let k=0; k<periods; k++) { balance *= (1 + i); }
    }
    const interestEarned = balance - totalContrib;
    rows.push({ year:y, contributions: totalContrib, interest: interestEarned, balance });
  }

  const summary = document.getElementById("ci-summary");
  const last = rows[rows.length-1];
  summary.innerHTML = `After <b>${years}</b> years: contributions <b>$${fmt(totalContrib)}</b>, interest <b>$${fmt(last.interest)}</b>, ending balance <b>$${fmt(last.balance)}</b>`;

  const table = document.getElementById("ci-table"); table.innerHTML = "";
  rows.forEach(r => {
    const div = document.createElement("div"); div.className = "item";
    div.innerHTML = `<div class="title">Year ${r.year}</div>
      <div class="meta">Contrib: $${fmt(r.contributions)} • Interest: $${fmt(r.interest)} • Balance: $${fmt(r.balance)}</div>`;
    table.appendChild(div);
  });

  // store last rows for export
  window.__CI_ROWS__ = rows;
}
function exportCompoundCSV() {
  const rows = window.__CI_ROWS__ || [];
  let csv = "year,contributions,interest,balance\n";
  rows.forEach(r => { csv += `${r.year},${r.contributions},${r.interest},${r.balance}\n`; });
  const blob = new Blob([csv], {type: "text/csv"});
  const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = "compound_schedule.csv"; a.click();
  setTimeout(()=>URL.revokeObjectURL(url), 1000);
}
function calcSharpe() {
  const rp = parseFloat(document.getElementById("sh-portfolio").value || "0")/100;
  const rf = parseFloat(document.getElementById("sh-riskfree").value || "0")/100;
  const sig = parseFloat(document.getElementById("sh-vol").value || "0")/100;
  const out = document.getElementById("sh-output");
  if (sig <= 0) { out.innerHTML = "Volatility must be > 0."; return; }
  const sharpe = (rp - rf) / sig;
  out.innerHTML = `Sharpe ≈ <b>${sharpe.toFixed(2)}</b> (${((rp-rf)*100).toFixed(2)}% excess return / ${ (sig*100).toFixed(2)}% vol)`;
}
function calcBeta() {
  const rho = parseFloat(document.getElementById("bt-rho").value || "0");
  const sigp = parseFloat(document.getElementById("bt-sigp").value || "0")/100;
  const sigm = parseFloat(document.getElementById("bt-sigm").value || "0")/100;
  const out = document.getElementById("bt-output");
  if (sigm <= 0) { out.innerHTML = "Market volatility must be > 0."; return; }
  const beta = rho * (sigp / sigm);
  out.innerHTML = `β ≈ <b>${beta.toFixed(2)}</b> (ρ × σₚ / σₘ)`;
}

// ---------- Progress ----------
function renderProgress() {
  const box = document.getElementById("progress-overview");
  const completed = Object.keys(STATE.completedLessons).length;
  const total = LESSONS.length || 0;
  const acc = total ? Math.round((completed/total)*100) : 0;
  const last = STATE.lastDone ? STATE.lastDone : "—";
  const streak = STATE.streak || 0;
  const quizCount = Object.keys(STATE.quizScores).length;

  // SRS counts
  const today = todayISO();
  let dueCount = 0;
  Object.values(STATE.srs).forEach(s => { if (s.dueISO <= today) dueCount++; });

  box.innerHTML = `
    <div class="item">
      <div class="title">Lessons Completed</div>
      <div class="meta">${completed}/${total} (${acc}%)</div>
    </div>
    <div class="item">
      <div class="title">Daily Streak</div>
      <div class="meta">${streak} day(s)</div>
      <div class="meta small muted">Last done: ${last}</div>
    </div>
    <div class="item">
      <div class="title">Quizzes Taken</div>
      <div class="meta">${quizCount}</div>
    </div>
  `;
}

// Progress export/import
document.getElementById("btn-export").onclick = () => {
  const blob = new Blob([JSON.stringify(STATE, null, 2)], {type: "application/json"});
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = "ga-progress.json"; a.click();
  setTimeout(()=>URL.revokeObjectURL(url), 1000);
  STATE.lastBackupISO = todayISO(); saveState(); updateBackupBanner();
};
document.getElementById("file-import").addEventListener("change", async (e) => {
  const file = e.target.files[0]; if (!file) return;
  try { const text = await file.text(); const data = JSON.parse(text); STATE = data; saveState(); renderProgress(); initFlashcards(); renderGlossary(); toast("Progress imported ✅"); }
  catch { toast("Import failed ❌"); }
});
document.getElementById("btn-reset").onclick = () => {
  if (confirm("Reset all progress?")) {
    STATE = { completedLessons: {}, lastDone: null, streak: 0, quizScores: {}, installedHint: false, srs: {}, lastBackupISO: null, unitView: 1 };
    saveState(); renderProgress(); initFlashcards(); renderGlossary(); toast("Progress reset."); updateBackupBanner();
  }
};

// ---------- Notifications ----------
document.getElementById("btn-enable-notifs").onclick = async () => {
  const perm = await Notification.requestPermission();
  if (perm === "granted") { toast("Notifications enabled. Daily 8pm reminder set."); scheduleReminder(); }
  else { toast("Permission denied."); }
};
document.getElementById("btn-test-notif").onclick = () => {
  if (Notification.permission === "granted") new Notification("Gameplan Alpha", { body: "Test reminder — keep the streak going!" });
  else toast("Enable notifications first.");
};
function scheduleReminder() {
  const now = new Date(); const target = new Date(); target.setHours(20,0,0,0); if (target < now) target.setDate(target.getDate()+1);
  const ms = target - now; setTimeout(() => { if (Notification.permission === "granted") new Notification("Daily Lesson", { body: "2–3 minutes: complete your lesson." }); scheduleReminder(); }, ms);
}

// ---------- Weekly Backup Banner ----------
function updateBackupBanner() {
  const banner = document.getElementById("backup-banner");
  const last = STATE.lastBackupISO;
  if (!last) { banner.classList.remove("hidden"); return; }
  const days = Math.floor((new Date() - new Date(last)) / (1000*60*60*24));
  if (days >= 7) banner.classList.remove("hidden"); else banner.classList.add("hidden");
}
document.getElementById("btn-backup-now").onclick = () => document.getElementById("btn-export").click();
document.getElementById("btn-dismiss-backup").onclick = () => document.getElementById("backup-banner").classList.add("hidden");

// ---------- Install / PWA ----------
let deferredPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault(); deferredPrompt = e;
  const link = document.getElementById('install'); link.textContent = "Install (PWA)";
  link.onclick = async () => { if (!deferredPrompt) return; deferredPrompt.prompt(); deferredPrompt = null; };
});
if ('serviceWorker' in navigator) { window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(()=>{}); }); }

// ---------- CMS: Export/Import Lessons ----------
document.getElementById("btn-export-lessons").onclick = () => {
  const blob = new Blob([JSON.stringify(LESSONS, null, 2)], {type: "application/json"});
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = "lessons.json"; a.click();
  setTimeout(()=>URL.revokeObjectURL(url), 1000);
};
document.getElementById("file-import-lessons").addEventListener("change", async (e) => {
  const file = e.target.files[0]; if (!file) return;
  try { const text = await file.text(); const data = JSON.parse(text); if (!Array.isArray(data)) throw new Error("must be array"); LESSONS = data; buildTerms(); renderLessons(); renderDaily(); renderGlossary(); initFlashcards(); toast("Lessons loaded ✅"); }
  catch { toast("Import failed ❌"); }
});

// ---------- Helpers ----------
function toast(msg) {
  const t = document.createElement("div");
  t.textContent = msg; t.style.position = "fixed"; t.style.bottom = "16px"; t.style.left = "50%"; t.style.transform = "translateX(-50%)";
  t.style.background = "#001b33"; t.style.border = "1px solid #1f324a"; t.style.padding = "10px 14px"; t.style.borderRadius = "10px"; t.style.color = "#dbe7f3"; t.style.zIndex = 9999;
  document.body.appendChild(t); setTimeout(()=> t.remove(), 1600);
}
function fmt(x) { return Number(x).toLocaleString(undefined, {maximumFractionDigits: 2}); }

// ---------- Init ----------
document.getElementById("year").textContent = new Date().getFullYear();

(async function init() {
  LESSONS_EMBED = [{"unit": 1, "id": 1, "slug": "what-is-a-stock", "title": "What is a Stock?", "content": "A stock is ownership in a company.", "quiz": [{"q": "Owning a stock means you own\u2026", "options": ["A loan", "Part of the company"], "a": 1}, {"q": "All stocks pay dividends.", "options": ["True", "False"], "a": 1}], "terms": [{"term": "Market Cap", "def": "Price \u00d7 shares outstanding."}]}, {"unit": 1, "id": 2, "slug": "compound-interest", "title": "Compound Interest", "content": "Compounding is earning interest on interest.", "quiz": [{"q": "Compounding earns on\u2026", "options": ["Principal only", "Principal plus past interest"], "a": 1}, {"q": "Starting early gives\u2026", "options": ["More periods", "Fewer periods"], "a": 0}], "terms": [{"term": "Future Value", "def": "Projected value in the future."}]}]; // injected at build
  LESSONS = await loadLessons();
  buildTerms();
  renderDaily(); renderLessons(); renderGlossary(); renderProgress(); setUnitChips(); showTab("daily"); updateBackupBanner();
})();
