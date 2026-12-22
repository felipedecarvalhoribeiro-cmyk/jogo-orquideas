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
let choiceMode = 'mascot'; // 'mascot' (fase 1) ou 'phase2'
let playPhase = 1;
let selectedGardenPhase = 1;
let lastResult = null;

const LETTERS = ['A', 'B', 'C', 'D'];

// ---------- API ----------
async function api(path, opts = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  const res = await fetch(path, { ...opts, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.message || data.error || 'Aconteceu um erro. Tente de novo.');
    err.data = data;
    throw err;
  }
  return data;
}

// ---------- telas ----------
function show(id) {
  document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active'));
  $(id).classList.add('active');
  // PREVIEW identidade: o fundo muda por tela (menu amarelo vivo com
  // flores nas bordas; telas de jogo amarelo com flores). Só visual.
  document.body.dataset.screen = id;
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
  const text = `🌸 Jogue também o Desafio Mais Orquídeas! Aprenda a cultivar orquídeas e colecione as cartas das Cattleyas clássicas: ${baseUrl}`;
  await shareText(text);
}

// ---------- entrada ----------
let mode = 'login';
function setMode(m) {
  mode = m;
  $('tab-login').classList.toggle('on', m === 'login');
  $('tab-register').classList.toggle('on', m === 'register');
  $('field-name').style.display = m === 'register' ? 'block' : 'none';
  $('field-email').style.display = m === 'register' ? 'block' : 'none';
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
      const email = $('in-email-reg').value.trim();
      data = await api('/api/auth/register', { method: 'POST', body: JSON.stringify({ name, phone, password, email }) });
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

// ---------- esqueci a senha (código por e-mail) ----------
$('btn-forgot').onclick = () => {
  const box = $('forgot-box');
  box.style.display = box.style.display === 'none' ? 'block' : 'none';
  $('forgot-msg').textContent = '';
};

$('btn-send-code').onclick = async () => {
  const msg = $('forgot-msg');
  msg.textContent = '';
  const phone = $('in-forgot-phone').value.trim();
  if (!phone) { msg.textContent = 'Digite seu celular com DDD.'; return; }
  try {
    const data = await api('/api/forgot-password', { method: 'POST', body: JSON.stringify({ phone }) });
    msg.textContent = data.message || 'Se esse número tiver um e-mail cadastrado, o código chegou lá. Ele vale por 15 minutos.';
    $('forgot-code-box').style.display = 'block';
  } catch (ex) {
    msg.textContent = ex.message;
  }
};

$('btn-reset-password').onclick = async () => {
  const msg = $('forgot-msg');
  msg.textContent = '';
  const phone = $('in-forgot-phone').value.trim();
  const code = $('in-reset-code').value.trim();
  const newPassword = $('in-reset-password').value;
  const confirmPassword = $('in-reset-confirm').value;
  try {
    await api('/api/reset-password', { method: 'POST', body: JSON.stringify({ phone, code, newPassword, confirmPassword }) });
    msg.textContent = 'Senha trocada! Agora entre com a senha nova.';
    $('forgot-code-box').style.display = 'none';
    $('in-reset-code').value = '';
    $('in-reset-password').value = '';
    $('in-reset-confirm').value = '';
    setMode('login');
  } catch (ex) {
    msg.textContent = ex.message;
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

function renderMascotChoice(mode2 = 'mascot') {
  choiceMode = mode2;
  // Fase 2 tem texto próprio de Coelogyne (Felipão, 2026-12-21), com
  // título em fonte legível, sem caixa-alta decorativa.
  const isPhase2 = choiceMode === 'phase2';
  $('mascot-title').textContent = isPhase2
    ? 'Escolha sua Coelogyne 🌿'
    : 'Qual orquídea você quer no seu orquidário virtual? 🌸';
  $('mascot-title').classList.toggle('readable-title', isPhase2);
  $('mascot-intro').textContent = isPhase2
    ? 'Na Fase 2 você cultiva uma Coelogyne: ela bebe o dobro de água da Cattleya, gosta de vaso marrom e floresce em cacho pendente, caindo em cascata. Escolha a espécie que vai morar no seu orquidário virtual — ela é a sua primeira carta da fase.'
    : 'Ela vai morar no seu orquidário virtual e crescer com você: de semente até florir. A flor dela vai ter a cor da planta que você escolher.';
  const grid = $('mascot-grid');
  grid.innerHTML = '';
  pickedMascot = null;
  $('mascot-confirm').disabled = true;
  const list = plants.filter((p) => (p.phase || 1) === (choiceMode === 'phase2' ? 2 : 1));
  list.forEach((p) => {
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
    if (choiceMode === 'phase2') {
      await api('/api/phase2/plant', { method: 'POST', body: JSON.stringify({ plantId: pickedMascot }) });
      await enterApp();
      playPhase = 2;
      startGame();
    } else {
      await api('/api/mascot', { method: 'POST', body: JSON.stringify({ plantId: pickedMascot }) });
      await enterApp();
    }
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
    // Murchinha (falta) ou quase morta (excesso): foto de murchinha
    // quando a planta tem; senão, o tratamento de murcha na foto do
    // estágio, para TODAS as plantas parecerem murchinhas (Mestre,
    // 2026-12-09: 150% de um só é murcha, não morte — a pessoa precisa
    // ver que está passando do ponto).
    if (garden.state === 'wilted' || garden.state === 'atrisk') {
      // Murcha é só o vegetal, sem flor (Felipão, 2026-12-21): a flor
      // com a cor bonita só aparece com a planta saudável e florida.
      if (plant.wilted) return `<img class="garden-img" src="${plant.wilted}" alt="Orquídea murchinha, só o vegetal">`;
      if (plant.stages) return `<img class="garden-img wilted-veg" src="${plant.stages[Math.min(stage, 4) - 1]}" alt="Orquídea murchinha">`;
    }
    if (garden.state === 'flowered' && plant.stages) return `<img class="garden-img" src="${plant.stages[4]}" alt="Orquídea florida no orquidário">`;
    if (plant.stages) return `<img class="garden-img" src="${plant.stages[stage - 1]}" alt="Orquídea do seu orquidário virtual">`;
  }
  return mascotSVG(stage, plant);
}

// A planta na bancada: a foto transparente (PNG com fundo transparente)
// SEM o medalhão circular — o vaso aparece de verdade, sentado na tábua
// da prateleira. Mesma escolha de imagem do gardenPlantHTML (morta,
// murchinha, florida, estágio), só muda a apresentação.
function gardenPotImg(plant, stage, garden) {
  if (plant && garden) {
    if (garden.state === 'dead' && plant.dead) return `<img class="bench-pot-img" src="${plant.dead}" alt="Orquídea morta">`;
    if (garden.state === 'wilted' || garden.state === 'atrisk') {
      if (plant.wilted) return `<img class="bench-pot-img" src="${plant.wilted}" alt="Orquídea murchinha, só o vegetal">`;
      if (plant.stages) return `<img class="bench-pot-img wilted-veg" src="${plant.stages[Math.min(stage, 4) - 1]}" alt="Orquídea murchinha">`;
    }
    if (garden.state === 'flowered' && plant.stages) return `<img class="bench-pot-img" src="${plant.stages[4]}" alt="Orquídea florida no orquidário">`;
    if (plant.stages) return `<img class="bench-pot-img" src="${plant.stages[stage - 1]}" alt="Orquídea do seu orquidário virtual">`;
  }
  return mascotSVG(stage, plant);
}

// Cor da barrinha (Mestre, 2026-12-09): até 100% normal, 101–149%
// amarela, 150% ou mais vermelha. A largura trava em 100% (barrinha
// cheia) e o número mostra o percentual de verdade (110, 120, 150...).
function barClass(level) {
  if (level >= 150) return 'over';
  if (level > 100) return 'warn';
  return '';
}

function flowerBarHTML(g) {
  const pct = Math.max(0, Math.min(100, g.flowerProgress || 0));
  // Ciclo da flor (Felipão, 2026-12-21): com flor aberta a barra é o
  // tempo de flor restante e vai baixando; no zero a flor cai, a
  // planta descansa adulta e a barra recomeça a encher.
  const label = g.flowered
    ? `🌸 Flor aberta — cai em ~${g.flowerFallDaysLeft ?? Math.max(1, Math.ceil(pct / (100 / 30)))} dias`
    : g.resting
      ? `🌿 Flor caiu — adulta descansando, próxima floração em ~${g.flowerDaysLeft ?? Math.ceil((100 - pct) / 3)} dias`
      : `🌸 Floração em ~${g.flowerDaysLeft ?? Math.ceil((100 - pct) / 3)} dias`;
  return `<div class="garden-bar-row flower-row"><span>🌸 Floração</span><div class="garden-bar"><div class="fill-flower" style="width:${pct}%"></div></div><span>${pct}%</span></div>
      <p class="flower-eta">${label}</p>`;
}
function gardenStatusText(g) {
  if (!g) return '';
  if (g.state === 'dead') {
    if (g.deadCause === 'excess') return 'A planta morreu por excesso de água ou adubo. Cuidar demais também mata!';
    return 'A planta morreu por falta de cuidado.';
  }
  if (g.state === 'atrisk') {
    if (g.waterLevel >= 150 && g.fertilizerLevel >= 150) return 'Excesso de água e adubo! A planta está em risco de morte — deixe ela secar um pouco.';
    if (g.waterLevel >= 150) return 'Excesso de água! A planta está encharcada — deixe ela secar um pouco.';
    return 'Excesso de adubo! A planta está com as raízes queimadas — não adube por uns dias.';
  }
  if (g.state === 'wilted') return 'Sua orquídea está murchinha! Alguma barrinha zerou — regue e adube.';
  if (g.state === 'flowered') return 'Sua orquídea está florida no orquidário! 🌸 Cuide bem para a flor durar.';
  if (g.resting) return 'A flor caiu e sua orquídea está descansando adulta. Cuide dela para florescer de novo! 🌿';
  if (g.streak > 0) return `Semanas de cuidado: ${g.streak} de 4 — faltam ${4 - g.streak} para florir!`;
  return 'Cuide da sua orquídea: água cai 20% por dia, adubo 10% por dia. Regar soma +10%, adubar soma +20% — cuidado com o excesso!';
}

// Texto do botão de cuidado: mostra o incremento quando a barrinha já
// está cheia (cada clique soma e pode passar de 100%).
function careButtonLabel(kind, level, phase = 1) {
  if (kind === 'w') {
    if (level >= 200) return '💧 Cheia';
    if (level >= 100) return `💧 Regar (+${phase === 2 ? 20 : 10}%)`;
    return phase === 2 ? '💧 Regar (+20%)' : '💧 Regar';
  }
  if (level >= 200) return '🌿 Cheio';
  if (level >= 100) return '🌿 Adubar (+20%)';
  return '🌿 Adubar';
}

async function gardenCare(kind, phase = 1) {
  try {
    const base = phase === 2 ? '/api/garden2' : '/api/garden';
    const data = await api(base + (kind === 'w' ? '/water' : '/feed'), { method: 'POST' });
    if (phase === 2) me.garden2 = data.garden; else me.garden = data.garden;
    // Animação de regar/adubar: gotas de água ou grânulos de adubo
    // caindo em cima da planta por ~1s, e só depois a barrinha enche.
    // A lógica de rega/adubo não muda — só o visual.
    playCareAnimation(kind);
    await new Promise((r) => setTimeout(r, 1200));
    // Se a visão do orquidário estiver aberta, atualiza ela; senão, a home.
    if ($('screen-garden').classList.contains('active')) renderGardenView();
    else if ($('screen-home').classList.contains('active')) renderHomeGarden();
    // Se o detalhe da planta estiver aberto, atualiza ele também
    // (barrinhas, botões e estado depois da rega/adubo).
    if (!$('plant-modal').hidden) renderPlantDetail();
  } catch (ex) { alert(ex.message); }
}

// Gotas (regar) ou grânulos (adubar) caindo em cima da planta que está
// visível — na tela inicial, na visão do orquidário ou no detalhe da
// planta (quando o detalhe está aberto, a animação cai no medalhão dele).
// Só CSS/JS, sem biblioteca; não trava a ação (a rega/adubo já foi registrada).
function playCareAnimation(kind) {
  const box = !$('plant-modal').hidden
    ? document.querySelector('#plant-modal .mascot-box')
    : document.querySelector('#home-garden');
  if (!box) return;
  const fx = document.createElement('div');
  fx.className = 'care-fx';
  for (let i = 0; i < 10; i++) {
    const s = document.createElement('span');
    if (kind === 'w') {
      s.className = 'fx-drop';
      s.textContent = '💧';
    } else {
      s.className = 'fx-granule';
    }
    s.style.left = `${8 + Math.random() * 84}%`;
    s.style.animationDelay = `${Math.random() * 0.25}s`;
    fx.appendChild(s);
  }
  box.appendChild(fx);
  setTimeout(() => fx.remove(), 1500);
}

// ---------- orquidário virtual (visão com todos os vasos) ----------
// Hoje é um vaso só: a planta do jardim, por jogador. A bancada mostra
// SÓ o vaso com a planta (nada escrito); tocar no vaso abre o detalhe
// com o estado atual (barrinhas, murchinha/morta, nome só depois que
// floresce) e os botões de cuidado. A grade já está pronta para vários
// vasos — a Fase 2 vai adicionar um vaso por fase, sem redesenhar a
// tela. A arte da bancada com as plantinhas (que o Mestre vai mandar)
// vai substituir a exibição depois. O modelo de dados continua por
// jogador (nada de vaso por planta ainda — isso vem com a Fase 2 /
// multi-vaso).
$('btn-garden-back').onclick = () => renderHome();
// Fechar o detalhe da planta: no ✕, no botão Fechar, tocando fora do
// cartão ou com a tecla Esc.
$('plant-modal-close').onclick = closePlantDetail;
$('plant-modal').addEventListener('click', (ev) => { if (ev.target === $('plant-modal')) closePlantDetail(); });
document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && !$('plant-modal').hidden) closePlantDetail(); });

function renderBench(grid) {
  const p = me.player;
  const plant = plantById(p.mascotPlantId);
  const g = me.garden;
  grid.innerHTML = '';
  if (!plant || !g) {
    grid.innerHTML = '<p class="home-garden-empty">Você ainda não tem orquídea no orquidário. Jogue a Fase 1 para ganhar sua primeira planta! 🌸</p>';
    return false;
  }
  // Bancada com 9 lugares (Mestre, 2026-12-09): 3 prateleiras × 3 vasos.
  // A primeira planta fica no primeiro lugar, a segunda no segundo, e
  // assim por diante — cada fase nova ganha um vaso. Os vasos ficam
  // SENTADOS NA BANCADA: cada prateleira tem uma tábua de madeira embaixo
  // onde os vasos apoiam. O modelo do jardim ainda é uma planta por
  // jogador (multi-vaso vem com a Fase 2): só o 1º lugar está ocupado,
  // os outros 8 ficam vazios até as próximas fases. O lugar ocupado
  // mostra SÓ o vaso com a planta — nada escrito dentro dele (sem nome,
  // sem estágio, sem barrinhas, sem botões, sem mensagem de morte).
  // Tocar no vaso abre o detalhe da planta, com tudo isso.
  const bench = document.createElement('div');
  bench.className = 'bench';
  for (let shelf = 0; shelf < 3; shelf++) {
    const row = document.createElement('div');
    row.className = 'bench-shelf';
    for (let slot = 0; slot < 3; slot++) {
      const n = shelf * 3 + slot;
      const potPlant = n === 0 ? plant : n === 1 && me.player.phase2PlantId ? plantById(me.player.phase2PlantId) : null;
      const potGarden = n === 0 ? g : me.garden2;
      const potStage = n === 0 ? me.stage : me.stage2;
      if (potPlant && potGarden) {
        const d = document.createElement('div');
        d.className = 'bench-slot bench-pot';
        d.setAttribute('role', 'button');
        d.setAttribute('tabindex', '0');
        d.setAttribute('aria-label', `Ver detalhes da planta ${potPlant.phase === 2 ? potPlant.name : (potPlant.short || potPlant.name)}`);
        // Bancada limpa (Felipão, 2026-12-21): só a planta assentada na
        // prateleira — sem nome e sem barrinha aqui (eles ficavam entre
        // o vaso e a tábua e a planta parecia voando). Nome, barra de
        // floração, água, adubo e regar/adubar aparecem ao tocar no vaso.
        d.innerHTML = gardenPotImg(potPlant, potStage, potGarden);
        const ph = n + 1;
        d.onclick = () => openPlantDetail(ph);
        d.onkeydown = (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); openPlantDetail(ph); } };
        row.appendChild(d);
      } else {
        // Lugar vazio (Mestre, 2026-12-09): só um espaço vazio na
        // prateleira, sem vaso e sem ícone de vasinho — o vaso com a
        // planta só aparece aqui quando a pessoa ganha a planta daquela
        // fase (1ª planta no 1º lugar, 2ª no 2º, e assim por diante).
        const d = document.createElement('div');
        d.className = 'card bench-slot bench-empty';
        d.innerHTML = `
          <div class="bench-empty-label">Lugar ${n + 1}</div>
        `;
        row.appendChild(d);
      }
    }
    // Tábua da prateleira: os vasos ficam sentados nela.
    const plank = document.createElement('div');
    plank.className = 'bench-plank';
    row.appendChild(plank);
    bench.appendChild(row);
  }
  grid.appendChild(bench);
  return true;
}
function renderGardenView() { renderBench($('garden-grid')); }

// ---------- detalhe da planta (abre ao tocar no vaso na bancada) ----------
// A bancada é limpa (só o vaso); os dados e os cuidados ficam aqui: nome,
// estágio, estado, barrinhas e botões de regar/adubar. A identificação
// só aparece quando a planta floresce no orquidário, como na tela inicial.
function openPlantDetail(phase = 1) {
  selectedGardenPhase = phase;
  renderPlantDetail();
  $('plant-modal').hidden = false;
  document.body.style.overflow = 'hidden';
}
function closePlantDetail() {
  $('plant-modal').hidden = true;
  document.body.style.overflow = '';
}
function renderPlantDetail() {
  const p = me.player;
  const plant = plantById(selectedGardenPhase === 2 ? p.phase2PlantId : p.mascotPlantId);
  const g = selectedGardenPhase === 2 ? me.garden2 : me.garden;
  const stage = selectedGardenPhase === 2 ? me.stage2 : me.stage;
  const stageName = selectedGardenPhase === 2 ? me.stage2Name : me.stageName;
  if (!plant || !g) return;
  const label = plant.phase === 2 ? plant.name : (plant.short || plant.name);
  const dead = g.state === 'dead';
  const body = $('plant-modal-body');
  body.innerHTML = `
    <div class="mascot-box">${gardenPlantHTML(plant, stage, g)}</div>
    <div class="stage-name" style="text-align:center">${stageName} — ${escapeHtml(label)}</div>
    <p style="text-align:center;margin:6px 0">${escapeHtml(gardenStatusText(g))}</p>
    ${dead ? '<p class="garden-dead">Jogue novamente para ganhar outra orquídea</p>' : `
    <div class="garden-bars">
      <div class="garden-bar-row"><span>💧 Água</span><div class="garden-bar"><div class="fill-water ${barClass(g.waterLevel)}" style="width:${Math.min(g.waterLevel, 100)}%"></div></div><span>${g.waterLevel}%</span></div>
      <div class="garden-bar-row"><span>🌿 Adubo</span><div class="garden-bar"><div class="fill-feed ${barClass(g.fertilizerLevel)}" style="width:${Math.min(g.fertilizerLevel, 100)}%"></div></div><span>${g.fertilizerLevel}%</span></div>
      ${flowerBarHTML(g)}
    </div>
    <div class="garden-care">
      <button class="btn-secondary" type="button" data-kind="w" ${g.canWater ? '' : 'disabled'}>${careButtonLabel('w', g.waterLevel, selectedGardenPhase)}</button>
      <button class="btn-secondary" type="button" data-kind="f" ${g.canFeed ? '' : 'disabled'}>${careButtonLabel('f', g.fertilizerLevel)}</button>
    </div>`}
    <button class="btn-primary" type="button" id="plant-modal-ok" style="width:100%;margin-top:10px">Fechar</button>
  `;
  body.querySelectorAll('button[data-kind]').forEach((b) => {
    b.onclick = () => gardenCare(b.getAttribute('data-kind'), selectedGardenPhase);
  });
  $('plant-modal-ok').onclick = closePlantDetail;
}

// Orquidário virtual na tela inicial (Felipão, 2026-12-21): com a
// Fase 2, o cartão da orquídea única da Fase 1 saiu da inicial. Aqui
// fica só a bancada limpa com os vasos ganhos (Fase 1 e Fase 2),
// assentados na prateleira. Nome, barra de floração, água, adubo e
// regar/adubar de cada vaso aparecem ao tocar no vaso (detalhe).
// Coelogyne bebe o dobro: drena 40%/dia e regar soma +20%.
function renderHomeGarden() {
  renderBench($('home-garden-grid'));
}

function renderHome() {
  const p = me.player;
  renderHomeGarden();
  const unlocked = plants.filter((pl) => (pl.phase || 1) === 1 && p.unlockedCards.includes(pl.id)).length;
  const unlocked2 = plants.filter((pl) => pl.phase === 2 && p.unlockedCards.includes(pl.id)).length;
  $('home-progress').style.width = `${(unlocked / 5) * 100}%`;
  $('home-cards-count').textContent = `Fase 1: ${unlocked} de 5 cartas · Fase 2: ${unlocked2} de 4 cartas`;
  // Posição no ranking na tela inicial (ou o convite para entrar nele).
  const rk = me.ranking;
  $('home-rank').textContent = rk
    ? `🏆 Você está em ${rk.rank}º lugar no ranking — ${rk.points} pts em ${fmtTime(rk.time)}`
    : 'Você ainda não está no ranking — jogue para entrar!';
  // Aviso de ultrapassagem: só aparece quando a posição piorou desde a
  // última vez que o jogador abriu o jogo (o servidor já atualizou a
  // última posição vista, então o aviso aparece uma vez por ultrapassagem).
  const ov = me.overtake;
  if (ov) {
    $('home-overtake-text').textContent = `Você foi ultrapassado! Você estava em ${ov.from}º e agora está em ${ov.to}º lugar. Jogue de novo para recuperar sua posição!`;
    $('home-overtake').style.display = 'block';
  } else {
    $('home-overtake').style.display = 'none';
  }
  // Desistir da rodada só aparece quando há uma partida em andamento.
  $('btn-abandon').style.display = me.activeRun ? 'block' : 'none';
  // Rever o que errou só aparece quando há uma partida terminada.
  $('btn-last-result').style.display = me.lastResult ? 'block' : 'none';
  $('map-phase1').textContent = p.completedChallenge
    ? 'Concluída! Você venceu a Fase 1 🎉'
    : `Você está aqui — ${unlocked} de 5 cartas`;
  renderMap(p, unlocked);

  show('screen-home');
}

// ---------- recompensas (coleção de cartas, fora do menu inicial) ----------
// As cartas ganhadas não ficam mais no menu inicial (polui a tela). O
// menu inicial mostra só o contador ("X de 5 cartas desbloqueadas") e o
// progresso; a coleção mora aqui, na tela Recompensas, com as cartas
// ganhadas e as trancadas.
function renderRewards() {
  const p = me.player;
  const coupon = $('rewards-coupon');
  if (p.prizeCode) {
    coupon.style.display = 'block';
    coupon.innerHTML = `🎉 <b>Você gabaritou as duas fases!</b><br>Seu cupom de 15% na loja Mais Orquídeas é <b>${p.prizeCode}</b> (válido até 25/12/2026).`;
  } else {
    coupon.style.display = 'none';
    coupon.innerHTML = '';
  }
  const grid = $('rewards-grid');
  grid.innerHTML = '';
  // Cartas de conquista das fases zeradas/gabaritadas, junto da
  // coleção (Felipão, 2026-12-21): Mestre das Cattleyas e Mestre
  // das Coelogyne aparecem aqui quando conquistadas, não só na
  // tela de resultado.
  (p.achievements || []).forEach((achievement) => {
    const d = document.createElement('div');
    d.className = 'plant-card achievement-card';
    d.dataset.achievementPhase = String(achievement.phase);
    d.innerHTML = `<img src="${achievement.photo}" alt="Você é o ${achievement.name}" style="aspect-ratio:1086/1448;object-fit:cover"><div class="name">${achievement.name}</div>
       <div class="small">🏆 Carta de conquista · Fase ${achievement.phase}</div>
       <button class="btn-ghost" type="button" style="font-size:15px;padding:10px">📣 Compartilhar</button>`;
    d.querySelector('button').onclick = async (ev) => {
      ev.stopPropagation();
      const text = `${p.name} venceu o desafio das orquídeas e virou o ${achievement.name}! 🌸 Jogue também: ${baseUrl}`;
      try {
        const res = await fetch(achievement.photo);
        const blob = await res.blob();
        await shareFile(blob, `${achievement.id}.jpg`, text);
      } catch (e) {
        await shareText(text);
      }
    };
    grid.appendChild(d);
  });
  plants.forEach((pl) => {
    const has = p.unlockedCards.includes(pl.id);
    const d = document.createElement('div');
    d.className = 'plant-card' + (has ? '' : ' locked');
    d.innerHTML = has
      ? `<img src="${pl.photo}" alt="${pl.name}" style="aspect-ratio:901/1600;object-fit:cover"><div class="name">${pl.name}</div>
         <button class="btn-ghost" type="button" style="font-size:15px;padding:10px">📣 Compartilhar</button>`
      : `<div class="lock">🔒</div><div class="name">Carta secreta</div><div class="small">Responda para desbloquear</div>`;
    if (has) d.querySelector('button').onclick = (ev) => { ev.stopPropagation(); shareCard(pl); };
    grid.appendChild(d);
  });
  show('screen-rewards');
}
$('btn-rewards').onclick = () => renderRewards();
$('btn-rewards-back').onclick = () => renderHome();

// Entrada das fases pelo mapinha (Felipão, 2026-12-21): sem botões
// "Jogar Fase 1/2" no menu — a pessoa toca na parada da trilha.
async function openPhase(phase) {
  playPhase = phase;
  // Partida realmente em andamento na OUTRA fase: oferece desistir
  // ali mesmo em vez de só alertar (Felipão, 2026-12-21). Partida
  // zerada/terminada o servidor resolve sozinho, sem bloquear.
  if (me.activeRun && me.activeRun.phase !== phase && me.activeRun.stepIndex > 0) {
    const ok = confirm(`Você tem uma partida em andamento na Fase ${me.activeRun.phase} (pergunta ${me.activeRun.stepIndex + 1}). Desistir dela e jogar a Fase ${phase}?`);
    if (!ok) return;
    try {
      await api('/api/run/abandon', { method: 'POST' });
      me.activeRun = null;
    } catch (ex) { alert(ex.message); return; }
  }
  if (phase === 1) {
    if (me.activeRun) startGame();
    else show('screen-howto');
    return;
  }
  if (me.activeRun && me.activeRun.phase === 2) return startGame();
  // Fase 2 aberta pra todo mundo (Felipão, 2026-12-21), sem cadeado.
  if (!me.phase2 || !me.phase2.plantId) return renderMascotChoice('phase2');
  show('screen-howto');
}
$('btn-overtake-ok').onclick = () => { $('home-overtake').style.display = 'none'; };

$('btn-howto-play').onclick = startGame;
$('btn-howto-back').onclick = () => renderHome();

// Desistir da rodada: confirma, abandona (sem registrar no ranking) e
// começa uma partida nova.
$('btn-abandon').onclick = async () => {
  if (!confirm('Tem certeza? Você vai perder o progresso desta rodada.')) return;
  try {
    await api('/api/run/abandon', { method: 'POST' });
    await startGame();
  } catch (ex) { alert(ex.message); }
};

// Rever o que errou na última partida (funciona mesmo depois de atualizar
// a página: o resultado vem do servidor).
$('btn-last-result').onclick = () => {
  if (me.lastResult) showResult(me.lastResult);
};

// ---------- minha conta (e-mail + trocar senha) ----------
$('btn-account').onclick = () => {
  const box = $('account-box');
  const opening = box.style.display === 'none';
  box.style.display = opening ? 'block' : 'none';
  if (opening) {
    $('in-email').value = me.player.email || '';
    $('account-msg').textContent = '';
  }
};

$('btn-save-email').onclick = async () => {
  const msg = $('account-msg');
  msg.textContent = '';
  try {
    const data = await api('/api/email', { method: 'POST', body: JSON.stringify({ email: $('in-email').value.trim() }) });
    me.player.email = data.email;
    msg.textContent = 'E-mail salvo! É nele que chega o código se você esquecer a senha.';
  } catch (ex) {
    msg.textContent = ex.message;
  }
};

$('btn-change-password').onclick = async () => {
  const msg = $('account-msg');
  msg.textContent = '';
  try {
    await api('/api/change-password', {
      method: 'POST',
      body: JSON.stringify({
        currentPassword: $('in-current-password').value,
        newPassword: $('in-new-password').value,
        confirmPassword: $('in-confirm-password').value,
      }),
    });
    msg.textContent = 'Senha trocada!';
    $('in-current-password').value = '';
    $('in-new-password').value = '';
    $('in-confirm-password').value = '';
  } catch (ex) {
    msg.textContent = ex.message;
  }
};

// ---------- mapa das fases (mapinha 2D cartoon, estilo Candy Crush) ----------
// Uma parada por ESPÉCIE/desafio, não uma por carta: o desafio das
// Cattleyas (Fase 1, com as 5 cartas dentro dele) é a primeira bolinha;
// a Fase 2 é a próxima espécie, ainda mistério. As cartas ficam na
// coleção "Suas cartas" abaixo do mapa.
// O mapa é visto de cima (Mestre, 2026-12-09): um jardim cartoon com um
// caminho sinuoso de bolinhas, e cada nível é uma bolinha no caminho —
// o nó do nível 1 cercado de catleiazinhas, o do nível 2 cercado das
// outras plantas. O caminho é um SVG por cima do fundo (um jardim
// cartoon visto de cima, sem caminho pintado), para as bolinhas ficarem
// exatamente sobre ele.
function renderMap(p, unlocked) {
  const done = !!p.completedChallenge;
  const cattleyaFlowers = plants.filter((pl) => (pl.phase || 1) === 1).map((pl) => pl.stages && pl.stages[4]).filter(Boolean);
  const cluster1 = cattleyaFlowers.map((src) => `<img src="${src}" alt="Cattleya">`).join('');
  // Fase 2 personalizada com as Coelogyne (Felipão, 2026-12-21): arte da
  // flor de cada espécie — vaso marrom e floração pendente, diferente
  // das Cattleyas da Fase 1.
  const coelogyneFlowers = plants.filter((pl) => pl.phase === 2).map((pl) => pl.stages && pl.stages[4]).filter(Boolean);
  const cluster2 = coelogyneFlowers.map((src) => `<img src="${src}" alt="Coelogyne">`).join('');
  // Caminho sinuoso (em % do mapa): começa no topo, passa pela bolinha
  // da Fase 1 (26%, 23%), serpenteia até a bolinha da Fase 2 (74%, 69%)
  // e termina embaixo. As paradas ficam centradas nesses pontos.
  const pathD = 'M 50 2 C 50 12, 26 14, 26 23 C 26 45, 74 47, 74 69 C 74 82, 50 88, 50 98';
  let html = '';
  html += `<svg class="path-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
    <path d="${pathD}" fill="none" stroke="#0d2e45" stroke-width="3" stroke-linecap="round" opacity="0.3"/>
    <path d="${pathD}" fill="none" stroke="#ffffff" stroke-width="1.8" stroke-dasharray="0.1 2.2" stroke-linecap="round"/>
  </svg>`;
  // Parada 1: o desafio das Cattleyas (Fase 1)
  html += `<button type="button" class="path-stop node-1" data-phase="1" aria-label="Jogar Fase 1, Cattleyas">
    <span class="path-stop-inner">
      <span class="trail-cluster">${cluster1}</span>
      ${!done ? '<span class="path-here">📍 Você está aqui</span>' : ''}
      <span class="path-node${!done ? ' next' : ''}"><span class="big-q">${done ? '✅' : '🌸'}</span></span>
      <span class="path-label">Fase 1 · Cattleyas</span>
      <span class="path-sub">${done ? 'Concluída! 🎉' : `${unlocked} de 5 cartas`}</span>
      <span class="path-play">▶ Toque para jogar</span>
    </span>
  </button>`;
  // Parada 2: Coelogyne (Fase 2)
  const unlocked2 = plants.filter((pl) => pl.phase === 2 && p.unlockedCards.includes(pl.id)).length;
  const done2 = !!p.completedPhase2;
  html += `<button type="button" class="path-stop node-2" data-phase="2" aria-label="Jogar Fase 2, Coelogyne">
    <span class="path-stop-inner">
      <span class="trail-cluster trail-cluster-coelogyne">${cluster2}</span>
      ${done && !done2 ? '<span class="path-here">📍 Você está aqui</span>' : ''}
      <span class="path-node fase2"><span class="big-q">${done2 ? '✅' : '🌿'}</span></span>
      <span class="path-label">Fase 2 · Coelogyne</span>
      <span class="path-sub">${done2 ? 'Concluída! 🎉' : `${unlocked2} de 4 cartas`}</span>
      <span class="path-play">▶ Toque para jogar</span>
    </span>
  </button>`;
  $('map-path').innerHTML = html;
  $('map-path').querySelectorAll('.path-stop[data-phase]').forEach((b) => {
    b.onclick = () => openPhase(Number(b.getAttribute('data-phase')));
  });
}
$('btn-ranking').onclick = () => renderRanking('screen-home');
$('btn-refer').onclick = referFriends;
$('btn-result-ranking').onclick = () => renderRanking('screen-result');
$('btn-result-refer').onclick = referFriends;
$('btn-ranking-home').onclick = () => enterApp();
$('btn-result-home').onclick = () => enterApp();

$('btn-replay').onclick = async () => {
  try {
    await api('/api/run/start', { method: 'POST', body: JSON.stringify({ phase: playPhase }) });
    await loadRun();
  } catch (ex) { alert(ex.message); }
};

// ---------- ranking ----------
async function renderRanking(from) {
  try {
    const data = await api('/api/ranking');
    $('ranking-note').textContent = 'Soma da melhor partida de cada fase. Quem faz mais pontos fica na frente; empatando, o menor tempo total.';
    const list = $('ranking-list');
    if (!data.ranking.length) {
      list.innerHTML = '<p>Ninguém terminou uma partida ainda. Seja a primeira pessoa!</p>';
    } else {
      list.innerHTML = data.ranking.map((r) => `
        <div class="rank-row ${data.myRank === r.rank ? 'me' : ''}">
          <span class="pos">${r.rank}º</span>
          <span class="who" title="${escapeHtml(r.name)}">${escapeHtml(r.name)}</span>
          <span class="pts">Fase 1: ${r.correct1 || 0}/15 · Fase 2: ${r.correct2 || 0}/12<br>${fmtTime(r.time)} no total · ${r.points} pts</span>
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
    await api('/api/run/start', { method: 'POST', body: JSON.stringify({ phase: playPhase }) });
    await loadRun();
  } catch (ex) {
    // Partida em andamento na outra fase: oferece desistir ali mesmo.
    if (ex.data && ex.data.error === 'active_run_other_phase') {
      const ok = confirm(`Você tem uma partida em andamento na Fase ${ex.data.activePhase} (pergunta ${ex.data.stepIndex + 1} de ${ex.data.totalSteps}). Desistir dela e jogar a Fase ${playPhase}?`);
      if (!ok) return;
      try {
        await api('/api/run/abandon', { method: 'POST' });
        await api('/api/run/start', { method: 'POST', body: JSON.stringify({ phase: playPhase }) });
        await loadRun();
      } catch (ex2) { alert(ex2.message); }
      return;
    }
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
  // Alerta de nível (Mestre, 2026-12-08): cada vez que a planta sobe de
  // estágio, lembra de regar e adubar para ela continuar crescendo.
  const tips = {
    2: '🌱 Sua planta virou mudinha! Regue e adube para fazer a semente brotar!',
    3: '🌿 Sua planta cresceu! Regue e adube para ela continuar crescendo!',
    4: '🌸 Sua planta está com botão! Regue e adube para ela florir!',
  };
  const tip = $('unlock-tip');
  if (res.stageUp && tips[res.runStage]) {
    tip.textContent = tips[res.runStage];
    tip.style.display = 'block';
  } else {
    tip.style.display = 'none';
  }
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
  playPhase = fin.phase || playPhase;
  $('result-score').textContent = fin.totalQuiz
    ? `Você acertou ${fin.quizCorrect} de ${fin.totalQuiz} perguntas e resolveu ${fin.pestCorrect} de ${fin.totalPests} pragas — ${fin.points} pontos.`
    : `Você acertou ${fin.correctCount} de ${fin.totalSteps} e fez ${fin.points} pontos.`;
  $('result-time').textContent = `Tempo: ${fmtTime(fin.elapsedSeconds)}`;
  if (fin.prize && fin.prizeCode) {
    $('result-flower').textContent = `🎉 Você gabaritou as duas fases e ganhou o cupom de 15%! Use o código ${fin.prizeCode} na loja Mais Orquídeas (válido até 25/12/2026).`;
  } else if (fin.prize || fin.flowered) {
    $('result-flower').textContent = fin.prize ? '🌸 Parabéns! Você gabaritou as duas fases e sua orquídea floresceu no orquidário!' : '🌸 Parabéns! Sua orquídea floresceu no orquidário! Gabarite a outra fase também para ganhar o cupom de 15%.';
  } else {
    $('result-flower').textContent = 'Sua orquídea ainda não floresceu. Jogue de novo para tentar o gabarito!';
  }
  $('btn-replay').style.display = 'block';
  // Revisão das erradas: a pergunta (ou o sintoma do ataque), o que o
  // jogador respondeu, a resposta certa e a explicação. Vem do servidor
  // junto com o resultado — a explicação é o texto que já existe no jogo.
  const wrongBox = $('result-wrong');
  const wrongList = $('result-wrong-list');
  const wrong = fin.wrongAnswers || [];
  if (wrong.length) {
    wrongBox.style.display = 'block';
    wrongList.innerHTML = wrong.map((w) => `
      <div class="card wrong-item">
        <p class="wrong-q">${w.kind === 'pest' ? '⚠️ Ataque de praga' : 'Pergunta'}: ${escapeHtml(w.question)}</p>
        <p>Você respondeu: <b>${escapeHtml(w.yourAnswer)}</b></p>
        <p>Resposta certa: <b>${escapeHtml(w.correctAnswer)}</b></p>
        <p class="wrong-exp">${escapeHtml(w.explanation)}</p>
      </div>`).join('');
  } else {
    wrongBox.style.display = 'none';
    wrongList.innerHTML = '';
  }
  // Carta de conquista por fase, no mesmo padrão (Felipão, 2026-12-21):
  // fase 1 = Mestre das Cattleyas, fase 2 = Mestre das Coelogyne.
  if (fin.perfect) {
    const phase2 = (fin.phase || playPhase) === 2;
    currentAchievement = phase2
      ? { src: '/assets/mestre-das-coelogyne.jpg', file: 'mestre-das-coelogyne.jpg', label: 'Mestre das Coelogyne' }
      : { src: '/assets/mestre-das-cattleyas.jpg', file: 'mestre-das-cattleyas.jpg', label: 'Mestre das Cattleyas' };
    $('achievement-img').src = currentAchievement.src;
    $('achievement-img').alt = `Você é o ${currentAchievement.label}`;
    $('result-achievement').style.display = 'block';
  } else {
    $('result-achievement').style.display = 'none';
  }
  show('screen-result');
}

let currentAchievement = { src: '/assets/mestre-das-cattleyas.jpg', file: 'mestre-das-cattleyas.jpg', label: 'Mestre das Cattleyas' };
async function achievementBlob() {
  const res = await fetch(currentAchievement.src);
  return res.blob();
}

$('btn-share-achievement').onclick = async () => {
  const blob = await achievementBlob();
  const text = `${me.player.name} venceu o desafio das orquídeas e virou o ${currentAchievement.label}! 🌸 Jogue também: ${baseUrl}`;
  await shareFile(blob, currentAchievement.file, text);
};

$('btn-download-achievement').onclick = async () => {
  const blob = await achievementBlob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = currentAchievement.file;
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
