// Desafio Mais Orquídeas — versão pública (frontend).
// Linguagem simples, botões grandes, tudo em pt-BR.
'use strict';

const $ = (id) => document.getElementById(id);
const TOKEN_KEY = 'desafio_token';

let token = localStorage.getItem(TOKEN_KEY) || null;
let me = null;          // perfil + progresso
let plants = [];        // lista das 5 plantas
let baseUrl = '';
let run = null;         // partida em andamento
let steps = [];         // passos públicos
let stepIndex = 0;
let elapsed = 0;
let timerId = null;
let pickedMascot = null;
let lastResult = null;

const LETTERS = ['A', 'B', 'C', 'D'];

// ---------- API ----------
async function api(path, opts = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  const res = await fetch(path, { ...opts, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Aconteceu um erro. Tente de novo.');
  return data;
}

// ---------- telas ----------
function show(id) {
  document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active'));
  $(id).classList.add('active');
  window.scrollTo(0, 0);
}

function fmtTime(s) {
  const m = Math.floor(s / 60);
  const r = String(s % 60).padStart(2, '0');
  return `${m}:${r}`;
}

// ---------- planta do orquidário virtual (ilustração por estágio, na cor da planta escolhida) ----------
function mascotSVG(stage, plant) {
  const petal = plant ? plant.flowerColor : '#f48fb1';
  const lip = plant ? plant.lipColor : '#c2185b';
  const outline = petal === '#ffffff' ? '#c9c9c9' : petal;
  const soil = '#5d4037';
  const leaf = '#4e9a51';
  const bulb = '#8bc34a';
  const stem = '#4e9a51';
  let inner = '';
  if (stage === 1) {
    inner = `
      <ellipse cx="100" cy="160" rx="62" ry="16" fill="${soil}"/>
      <ellipse cx="100" cy="146" rx="15" ry="19" fill="#8d6e63"/>
      <ellipse cx="100" cy="142" rx="7" ry="9" fill="#a1887f"/>`;
  } else if (stage === 2) {
    inner = `
      <ellipse cx="100" cy="160" rx="62" ry="16" fill="${soil}"/>
      <path d="M100 158 C100 120 92 104 74 96 C90 96 100 108 102 122 C106 106 118 96 132 96 C120 108 110 126 108 158 Z" fill="${leaf}"/>
      <path d="M100 158 L100 118" stroke="${stem}" stroke-width="5" stroke-linecap="round"/>`;
  } else if (stage === 3) {
    inner = `
      <ellipse cx="100" cy="160" rx="66" ry="16" fill="${soil}"/>
      <ellipse cx="72" cy="138" rx="13" ry="26" fill="${bulb}"/>
      <ellipse cx="100" cy="132" rx="13" ry="30" fill="${bulb}"/>
      <ellipse cx="128" cy="138" rx="13" ry="26" fill="${bulb}"/>
      <path d="M72 116 C58 84 62 66 48 52 C66 56 78 78 78 112 Z" fill="${leaf}"/>
      <path d="M100 104 C96 70 102 50 92 34 C110 44 112 74 106 104 Z" fill="${leaf}"/>
      <path d="M128 116 C142 84 138 66 152 52 C134 56 122 78 122 112 Z" fill="${leaf}"/>`;
  } else if (stage === 4) {
    inner = `
      <ellipse cx="100" cy="160" rx="66" ry="16" fill="${soil}"/>
      <ellipse cx="72" cy="138" rx="13" ry="26" fill="${bulb}"/>
      <ellipse cx="100" cy="132" rx="13" ry="30" fill="${bulb}"/>
      <ellipse cx="128" cy="138" rx="13" ry="26" fill="${bulb}"/>
      <path d="M72 116 C58 84 62 66 48 52 C66 56 78 78 78 112 Z" fill="${leaf}"/>
      <path d="M128 116 C142 84 138 66 152 52 C134 56 122 78 122 112 Z" fill="${leaf}"/>
      <path d="M100 104 L100 62" stroke="${stem}" stroke-width="5" stroke-linecap="round"/>
      <path d="M100 62 C86 62 80 76 84 92 C88 104 96 110 100 112 C104 110 112 104 116 92 C120 76 114 62 100 62 Z" fill="#e8f5e9" stroke="#9ccc65" stroke-width="2"/>
      <ellipse cx="100" cy="80" rx="8" ry="13" fill="${petal}" stroke="${outline}" stroke-width="1.5"/>`;
  } else {
    inner = `
      <ellipse cx="100" cy="160" rx="66" ry="16" fill="${soil}"/>
      <ellipse cx="72" cy="138" rx="13" ry="26" fill="${bulb}"/>
      <ellipse cx="100" cy="132" rx="13" ry="30" fill="${bulb}"/>
      <ellipse cx="128" cy="138" rx="13" ry="26" fill="${bulb}"/>
      <path d="M72 116 C58 84 62 66 48 52 C66 56 78 78 78 112 Z" fill="${leaf}"/>
      <path d="M128 116 C142 84 138 66 152 52 C134 56 122 78 122 112 Z" fill="${leaf}"/>
      <path d="M100 104 L100 66" stroke="${stem}" stroke-width="5" stroke-linecap="round"/>
      <g>
        <ellipse cx="100" cy="46" rx="13" ry="20" fill="${petal}" stroke="${outline}" stroke-width="1.5"/>
        <ellipse cx="76" cy="56" rx="12" ry="19" fill="${petal}" stroke="${outline}" stroke-width="1.5" transform="rotate(-38 76 56)"/>
        <ellipse cx="124" cy="56" rx="12" ry="19" fill="${petal}" stroke="${outline}" stroke-width="1.5" transform="rotate(38 124 56)"/>
        <ellipse cx="84" cy="80" rx="12" ry="17" fill="${petal}" stroke="${outline}" stroke-width="1.5" transform="rotate(-18 84 80)"/>
        <ellipse cx="116" cy="80" rx="12" ry="17" fill="${petal}" stroke="${outline}" stroke-width="1.5" transform="rotate(18 116 80)"/>
        <path d="M100 62 C88 62 82 74 86 86 C90 96 96 100 100 102 C104 100 110 96 114 86 C118 74 112 62 100 62 Z" fill="${lip}"/>
        <circle cx="100" cy="74" r="5" fill="#f7eb43"/>
      </g>`;
  }
  return `<svg viewBox="0 0 200 180" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Orquídea do seu orquidário virtual">${inner}</svg>`;
}

// ---------- compartilhar ----------
async function shareText(text) {
  if (navigator.share) {
    try { await navigator.share({ text }); return true; } catch (e) { if (e && e.name === 'AbortError') return true; }
  }
  try { await navigator.clipboard.writeText(text); alert('Texto copiado! Cole onde quiser compartilhar.'); return true; }
  catch (e) { prompt('Copie o texto:', text); return false; }
}

async function shareFile(blob, filename, text) {
  const file = new File([blob], filename, { type: blob.type });
  if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], text }); return true; }
    catch (e) { if (e && e.name === 'AbortError') return true; }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  await shareText(text);
  return true;
}

async function shareCard(plant) {
  const text = `Ganhei a carta ${plant.name} no Desafio Mais Orquídeas! 🌸 Jogue também: ${baseUrl}`;
  try {
    const res = await fetch(plant.photo);
    const blob = await res.blob();
    await shareFile(blob, `carta-${plant.id}.png`, text);
  } catch (e) {
    await shareText(text);
  }
}

async function referFriends() {
  const text = `🌸 Jogue também o Desafio Mais Orquídeas! Aprenda a cultivar orquídeas, colecione as cartas das Cattleyas clássicas e ganhe 15% de desconto: ${baseUrl}`;
  await shareText(text);
}

// ---------- entrada ----------
let mode = 'login';
function setMode(m) {
  mode = m;
  $('tab-login').classList.toggle('on', m === 'login');
  $('tab-register').classList.toggle('on', m === 'register');
  $('field-name').style.display = m === 'register' ? 'block' : 'none';
  $('auth-submit').textContent = m === 'register' ? 'Criar minha conta' : 'Entrar';
  $('auth-error').classList.remove('show');
}
$('tab-login').onclick = () => setMode('login');
$('tab-register').onclick = () => setMode('register');

$('auth-form').onsubmit = async (e) => {
  e.preventDefault();
  const err = $('auth-error');
  err.classList.remove('show');
  const phone = $('in-phone').value.trim();
  const password = $('in-password').value;
  try {
    let data;
    if (mode === 'register') {
      const name = $('in-name').value.trim();
      data = await api('/api/auth/register', { method: 'POST', body: JSON.stringify({ name, phone, password }) });
    } else {
      data = await api('/api/auth/login', { method: 'POST', body: JSON.stringify({ phone, password }) });
    }
    token = data.token;
    localStorage.setItem(TOKEN_KEY, token);
    await enterApp();
  } catch (ex) {
    err.textContent = ex.message;
    err.classList.add('show');
  }
};

// ---------- fluxo principal ----------
async function enterApp() {
  const cfg = await api('/api/config');
  baseUrl = cfg.baseUrl;
  plants = await api('/api/plants');
  const data = await api('/api/me');
  me = data;
  if (!me.player.mascotPlantId) return renderMascotChoice();
  renderHome();
}

function renderMascotChoice() {
  const grid = $('mascot-grid');
  grid.innerHTML = '';
  pickedMascot = null;
  $('mascot-confirm').disabled = true;
  plants.forEach((p) => {
    const d = document.createElement('div');
    d.className = 'plant-card';
    d.innerHTML = `<img src="${p.photo}" alt="${p.name}"><div class="name">${p.name}</div>`;
    d.onclick = () => {
      pickedMascot = p.id;
      grid.querySelectorAll('.plant-card').forEach((c) => c.classList.remove('picked'));
      d.classList.add('picked');
      $('mascot-confirm').disabled = false;
    };
    grid.appendChild(d);
  });
  show('screen-mascot');
}

$('mascot-confirm').onclick = async () => {
  if (!pickedMascot) return;
  try {
    await api('/api/mascot', { method: 'POST', body: JSON.stringify({ plantId: pickedMascot }) });
    await enterApp();
  } catch (ex) { alert(ex.message); }
};

function plantById(id) { return plants.find((p) => p.id === id); }

// ---------- planta do orquidário virtual ----------
// A planta do jogo: usa a arte real do Mestre (foto por estágio) quando
// a planta tem, senão a ilustração SVG na cor da flor. O estado do
// orquidário manda na imagem: morta mostra a planta morta, murchinha a
// murcha, florida no orquidário mostra a flor; senão, o estágio do desafio.
function gardenPlantHTML(plant, stage, garden) {
  if (plant && garden) {
    if (garden.state === 'dead' && plant.dead) return `<img class="garden-img" src="${plant.dead}" alt="Orquídea morta">`;
    if (garden.state === 'wilted' && plant.wilted) return `<img class="garden-img" src="${plant.wilted}" alt="Orquídea murchinha">`;
    if (garden.state === 'flowered' && plant.stages) return `<img class="garden-img" src="${plant.stages[4]}" alt="Orquídea florida no orquidário">`;
    if (plant.stages) return `<img class="garden-img" src="${plant.stages[stage - 1]}" alt="Orquídea do seu orquidário virtual">`;
  }
  return mascotSVG(stage, plant);
}

function gardenStatusText(g) {
  if (!g) return '';
  if (g.state === 'dead') return 'A planta morreu por falta de cuidado.';
  if (g.state === 'wilted') return 'Sua orquídea está murchinha! Regue e adube para ela se recuperar.';
  if (g.state === 'flowered') return 'Sua orquídea floresceu no orquidário! 🌸';
  if (g.streak > 0) return `Cuidando há ${g.streak} semana${g.streak > 1 ? 's' : ''} seguida${g.streak > 1 ? 's' : ''} — ${4 - g.streak} para florir!`;
  if (g.daysSinceCare === 0) return 'Cuide da sua orquídea toda semana: regue e adube.';
  return `Último cuidado há ${g.daysSinceCare} dia${g.daysSinceCare > 1 ? 's' : ''}.`;
}

function renderGarden(g) {
  const dead = g && g.state === 'dead';
  $('garden-dead').style.display = dead ? 'block' : 'none';
  $('garden-status').textContent = gardenStatusText(g);
  $('garden-care').style.display = dead ? 'none' : 'flex';
  if (g) {
    $('btn-water').disabled = !g.canWater;
    $('btn-feed').disabled = !g.canFeed;
    $('btn-water').textContent = g.wateredToday ? '💧 Regada hoje ✓' : '💧 Regar';
    $('btn-feed').textContent = g.fedToday ? '🌿 Adubada hoje ✓' : '🌿 Adubar';
  }
}

async function gardenCare(kind) {
  try {
    const data = await api(kind === 'w' ? '/api/garden/water' : '/api/garden/feed', { method: 'POST' });
    me.garden = data.garden;
    renderHome();
  } catch (ex) { alert(ex.message); }
}
$('btn-water').onclick = () => gardenCare('w');
$('btn-feed').onclick = () => gardenCare('f');

function renderHome() {
  const p = me.player;
  const plant = plantById(p.mascotPlantId);
  const g = me.garden;
  $('home-mascot').innerHTML = gardenPlantHTML(plant, me.stage, g);
  // A identificação só aparece no vaso quando a planta floresce no orquidário.
  const label = g && g.state === 'flowered' && plant ? plant.name : 'Sua orquídea';
  $('home-stage').textContent = `Seu orquidário: ${me.stageName} — ${label}`;
  renderGarden(g);
  const unlocked = p.unlockedCards.length;
  $('home-progress').style.width = `${(unlocked / 5) * 100}%`;
  $('home-cards-count').textContent = `${unlocked} de 5 cartas desbloqueadas`;
  $('map-phase1').textContent = p.completedChallenge
    ? 'Concluída! Você venceu a Fase 1 🎉'
    : `Você está aqui — ${unlocked} de 5 cartas`;
  renderMap(p, unlocked);
  $('btn-play').textContent = me.activeRun ? '▶ Continuar jogando' : '▶ Jogar';

  const grid = $('collection-grid');
  grid.innerHTML = '';
  plants.forEach((pl) => {
    const has = p.unlockedCards.includes(pl.id);
    const d = document.createElement('div');
    d.className = 'plant-card' + (has ? '' : ' locked');
    d.innerHTML = has
      ? `<img src="${pl.photo}" alt="${pl.name}"><div class="name">${pl.name}</div>
         <button class="btn-ghost" type="button" style="font-size:15px;padding:10px">📣 Compartilhar</button>`
      : `<div class="lock">🔒</div><div class="name">Carta secreta</div><div class="small">Responda para desbloquear</div>`;
    if (has) d.querySelector('button').onclick = (ev) => { ev.stopPropagation(); shareCard(pl); };
    grid.appendChild(d);
  });
  show('screen-home');
}

$('btn-play').onclick = startGame;

// ---------- mapa das fases (caminho sinuoso, estilo Candy Crush) ----------
// Uma parada por ESPÉCIE/desafio, não uma por carta: o desafio das
// Cattleyas (Fase 1, com as 5 cartas dentro dele) é a primeira bolinha;
// a Fase 2 é a próxima espécie, ainda mistério. As cartas ficam na
// coleção "Suas cartas" abaixo do mapa.
function renderMap(p, unlocked) {
  const done = !!p.completedChallenge;
  let html = '';
  // Parada 1: o desafio das Cattleyas (Fase 1)
  html += `<div class="path-stop pos-left">
    <div class="path-stop-inner">
      ${!done ? '<div class="path-here">📍 Você está aqui</div>' : ''}
      <div class="path-node${!done ? ' next' : ''}"><span class="big-q">${done ? '✅' : '🌸'}</span></div>
      <div class="path-label">Fase 1 · Cattleyas</div>
      <div class="path-sub">${done ? 'Concluída! 🎉' : `${unlocked} de 5 cartas`}</div>
    </div>
  </div>`;
  // Parada 2: a próxima espécie (Fase 2, mistério)
  html += `<div class="path-stop pos-right locked">
    <div class="path-stop-inner">
      ${done ? '<div class="path-here">📍 Você está aqui</div>' : ''}
      <div class="path-node locked fase2"><span class="big-q">?</span></div>
      <div class="path-label">Fase 2 · Mistério</div>
      <div class="path-sub">Outra espécie, em breve</div>
    </div>
  </div>`;
  $('map-path').innerHTML = html;
}
$('btn-ranking').onclick = () => renderRanking('screen-home');
$('btn-refer').onclick = referFriends;
$('btn-result-ranking').onclick = () => renderRanking('screen-result');
$('btn-result-refer').onclick = referFriends;
$('btn-ranking-back').onclick = () => (lastResult ? show('screen-result') : renderHome());
$('btn-ranking-home').onclick = () => enterApp();
$('btn-result-home').onclick = () => enterApp();

$('btn-replay').onclick = async () => {
  try {
    await api('/api/run/start', { method: 'POST' });
    await loadRun();
  } catch (ex) { alert(ex.message); }
};

// ---------- ranking ----------
async function renderRanking(from) {
  try {
    const data = await api('/api/ranking');
    $('ranking-note').textContent = 'Quem acerta mais e em menos tempo fica na frente.';
    const list = $('ranking-list');
    if (!data.ranking.length) {
      list.innerHTML = '<p>Ninguém terminou uma partida ainda. Seja a primeira pessoa!</p>';
    } else {
      list.innerHTML = data.ranking.map((r) => `
        <div class="rank-row ${data.myRank === r.rank ? 'me' : ''}">
          <span class="pos">${r.rank}º</span>
          <span class="who">${escapeHtml(r.name)}</span>
          <span class="pts">${r.correct}/20 · ${fmtTime(r.time)} · ${r.points} pts</span>
        </div>`).join('');
    }
    lastResult = from === 'screen-result';
    show('screen-ranking');
  } catch (ex) { alert(ex.message); }
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// ---------- jogo ----------
async function startGame() {
  try {
    await api('/api/run/start', { method: 'POST' });
    await loadRun();
  } catch (ex) {
    alert(ex.message);
  }
}

async function loadRun() {
  const data = await api('/api/run');
  run = data;
  steps = data.steps;
  stepIndex = data.stepIndex;
  elapsed = data.elapsedSeconds || 0;
  renderStep();
  startTimer();
  show('screen-game');
}

function startTimer() {
  stopTimer();
  $('game-timer').textContent = '⏱ ' + fmtTime(elapsed);
  timerId = setInterval(() => {
    elapsed += 1;
    $('game-timer').textContent = '⏱ ' + fmtTime(elapsed);
  }, 1000);
}
function stopTimer() { if (timerId) { clearInterval(timerId); timerId = null; } }

function renderStep() {
  const step = steps[stepIndex];
  if (!step) return;
  $('game-step').textContent = `Pergunta ${stepIndex + 1} de ${steps.length}`;
  $('game-points').textContent = `${run.points} pts`;
  $('game-pest-banner').style.display = step.kind === 'pest' ? 'block' : 'none';
  $('game-card-name').textContent = step.kind === 'pest'
    ? '⚠️ Cuidado! Sua planta está em perigo'
    : `Carta: ${plantById(step.plantId).name}`;
  $('game-question').textContent = step.question;
  $('game-feedback').className = 'feedback';
  $('game-feedback').innerHTML = '';
  $('game-next').style.display = 'none';
  const box = $('game-options');
  box.innerHTML = '';
  step.options.forEach((opt, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'opt';
    b.innerHTML = `<span class="letter">${LETTERS[i]}</span>${escapeHtml(opt)}`;
    b.onclick = () => answer(i);
    box.appendChild(b);
  });
}

async function answer(optionIndex) {
  const btns = [...$('game-options').children];
  btns.forEach((b) => (b.disabled = true));
  try {
    const res = await api('/api/run/answer', {
      method: 'POST',
      body: JSON.stringify({ optionIndex, elapsedSeconds: elapsed }),
    });
    btns.forEach((b, i) => {
      if (i === res.correctIndex) b.classList.add('right');
      if (i === optionIndex && !res.correct) b.classList.add('wrong');
    });
    run.points = res.points;
    $('game-points').textContent = `${res.points} pts`;
    const fb = $('game-feedback');
    fb.className = 'feedback show ' + (res.correct ? 'ok' : 'no');
    fb.innerHTML = `<b>${res.correct ? '🎉 Acertou! +10 pontos' : 'Não foi dessa vez'}</b><br>${escapeHtml(res.explanation)}`;
    const next = $('game-next');
    next.style.display = 'block';
    next.onclick = async () => {
      if (res.unlockedCard) return showUnlock(res.unlockedCard, res);
      if (res.finished) return showResult(res.finished);
      stepIndex = res.stepIndex;
      renderStep();
    };
  } catch (ex) {
    alert(ex.message);
    btns.forEach((b) => (b.disabled = false));
  }
}

$('game-quit').onclick = () => { stopTimer(); enterApp(); };

function showUnlock(plant, res) {
  $('unlock-photo').src = plant.photo;
  $('unlock-name').textContent = plant.name;
  $('unlock-text').textContent = `Você ganhou a carta ${plant.name}! Ela já está na sua coleção.`;
  $('unlock-share').onclick = () => shareCard(plant);
  $('unlock-continue').onclick = () => {
    if (res.finished) return showResult(res.finished);
    stepIndex = res.stepIndex;
    renderStep();
    show('screen-game');
    startTimer();
  };
  stopTimerKeep();
  show('screen-unlock');
}

function stopTimerKeep() { stopTimer(); }

// ---------- resultado ----------
function showResult(fin) {
  stopTimer();
  lastResult = true;
  $('result-title').textContent = fin.perfect ? 'Você venceu! 🎉' : 'Fim da partida';
  $('result-score').textContent = `Você acertou ${fin.correctCount} de ${fin.totalSteps} e fez ${fin.points} pontos.`;
  $('result-time').textContent = `Tempo: ${fmtTime(fin.elapsedSeconds)}`;
  if (fin.flowered && fin.prize) {
    $('result-flower').textContent = '🌸 Sua orquídea floresceu no orquidário! Você ganhou o cupom de 15% de desconto.';
  } else if (fin.flowered) {
    $('result-flower').textContent = '🌸 Sua orquídea floresceu de novo no orquidário! O cupom de 15% vale só na primeira vez que você vence — você já ganhou o seu.';
  } else {
    $('result-flower').textContent = 'Sua orquídea ainda não floresceu. Jogue de novo para tentar o gabarito!';
  }
  $('btn-replay').style.display = 'block';
  // A imagem de conquista traz o selo do cupom de 15%: só aparece quando
  // o jogador ganhou o prêmio (primeiro gabarito). Gabarito repetido não
  // ganha outro cupom, então não mostra a imagem de novo.
  if (fin.perfect && fin.prize) {
    $('result-achievement').style.display = 'block';
    drawAchievement(fin);
  } else {
    $('result-achievement').style.display = 'none';
  }
  show('screen-result');
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

async function drawAchievement(fin) {
  const canvas = $('achievement-canvas');
  const ctx = canvas.getContext('2d');
  const W = 1080, H = 1350;
  ctx.fillStyle = '#0d2e45';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = '#f7eb43';
  ctx.lineWidth = 14;
  ctx.strokeRect(20, 20, W - 40, H - 40);

  try {
    const logo = await loadImage('/assets/marca.jpg');
    ctx.save();
    ctx.beginPath();
    ctx.arc(W / 2, 250, 150, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(logo, W / 2 - 150, 100, 300, 300);
    ctx.restore();
    ctx.strokeStyle = '#f7eb43';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(W / 2, 250, 150, 0, Math.PI * 2);
    ctx.stroke();
  } catch (e) { /* sem logo, segue o texto */ }

  const plant = plantById(me.player.mascotPlantId);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f7eb43';
  ctx.font = 'bold 54px Arial';
  ctx.fillText('Venceu o Desafio', W / 2, 520);
  ctx.fillText('Mais Orquídeas', W / 2, 585);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 52px Arial';
  ctx.fillText(me.player.name, W / 2, 680);
  ctx.font = '40px Arial';
  ctx.fillText(`${fin.points} pontos  •  ${fmtTime(fin.elapsedSeconds)}`, W / 2, 750);

  try {
    const photo = await loadImage(plant.photo);
    // Recorta um quadrado do centro da foto (sem achatar) para caber no
    // círculo — as artes das cartas são verticais (9:16).
    const side = Math.min(photo.naturalWidth, photo.naturalHeight);
    const sx = (photo.naturalWidth - side) / 2;
    const sy = (photo.naturalHeight - side) / 2;
    ctx.save();
    ctx.beginPath();
    ctx.arc(W / 2, 950, 130, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(photo, sx, sy, side, side, W / 2 - 130, 820, 260, 260);
    ctx.restore();
  } catch (e) { /* sem foto, segue */ }

  ctx.fillStyle = '#f7eb43';
  ctx.beginPath();
  ctx.arc(W / 2, 1170, 78, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0d2e45';
  ctx.font = 'bold 44px Arial';
  ctx.fillText('15%', W / 2, 1160);
  ctx.font = 'bold 26px Arial';
  ctx.fillText('DE DESCONTO', W / 2, 1198);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 38px Arial';
  ctx.fillText('Jogue também!', W / 2, 1290);
  ctx.font = '28px Arial';
  ctx.fillStyle = '#b9d2e0';
  ctx.fillText(baseUrl, W / 2, 1330);

  canvas._blob = await new Promise((res) => canvas.toBlob(res, 'image/png'));
}

$('btn-share-achievement').onclick = async () => {
  const canvas = $('achievement-canvas');
  const blob = canvas._blob || (await new Promise((res) => canvas.toBlob(res, 'image/png')));
  const text = `${me.player.name} venceu o desafio das orquídeas! 🌸 Jogue também: ${baseUrl}`;
  await shareFile(blob, 'conquista-maisorquideas.png', text);
};

$('btn-download-achievement').onclick = async () => {
  const canvas = $('achievement-canvas');
  const blob = canvas._blob || (await new Promise((res) => canvas.toBlob(res, 'image/png')));
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'conquista-maisorquideas.png';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
};

// ---------- início ----------
(async function init() {
  try {
    const cfg = await api('/api/config');
    baseUrl = cfg.baseUrl;
    plants = await api('/api/plants');
    if (token) {
      try { await enterApp(); return; }
      catch (e) { token = null; localStorage.removeItem(TOKEN_KEY); }
    }
    show('screen-auth');
  } catch (e) {
    document.body.innerHTML = '<p style="padding:20px">Não consegui falar com o servidor do jogo. Tente de novo em instantes.</p>';
  }
})();
