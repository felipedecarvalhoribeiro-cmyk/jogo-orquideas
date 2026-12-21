// Desafio Mais Orquídeas — versão pública (standalone).
// Servidor Node.js sem nenhuma dependência externa: só módulos embutidos
// (http, fs, path, crypto) + node:sqlite para o banco.
// Rodar: npm install && npm start   (não há nada para instalar, é só o start)
// Variáveis de ambiente:
//   PORT            — porta do servidor (padrão 3000; hosts gratuitos injetam a deles)
//   PUBLIC_BASE_URL — endereço público do jogo, usado nos links de compartilhar
//                     (ex.: https://desafio-maisorquideas.onrender.com)
//   GAME_DB         — caminho do arquivo SQLite (padrão ./data/game.db)
//   DATABASE_URL    — quando definido, usa Postgres gerenciado
//                     (Neon/Supabase) em vez do SQLite local.
//   RESEND_API_KEY  — chave do Resend, para enviar o código de recuperação
//                     de senha por e-mail (sem ela, o "esqueci a senha"
//                     devolve erro claro em vez de quebrar).
//   RESEND_FROM     — remetente do e-mail, ex.:
//                     "Desafio Mais Orquídeas <oi@maisorquideas.com.br>".
//   RESEND_API_BASE_URL — base da API do Resend (só para testes).
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const {
  PLANTS,
  COELOGYNE_PLANTS,
  ALL_PLANTS,
  PHASES,
  couponCodeFor,
  buildSteps,
  unlockOrderFor,
  POINTS,
  STAGE_NAMES,
  presentedOptions,
} = require('./data');
const store = require('./db');
const mailer = require('./mailer');

const PORT = parseInt(process.env.PORT || '3000', 10);
const BASE_URL =
  process.env.PUBLIC_BASE_URL ||
  process.env.RENDER_EXTERNAL_URL ||
  (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : null) ||
  `http://localhost:${PORT}`;
const PUBLIC_DIR = path.join(__dirname, 'public');

// ---------- utilidades ----------

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > 1024 * 1024) return reject(new Error('body muito grande'));
      chunks.push(c);
    });
    req.on('end', () => {
      try {
        resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {});
      } catch (e) {
        reject(new Error('JSON inválido'));
      }
    });
    req.on('error', reject);
  });
}

function publicPlayer(p) {
  return {
    id: p.id,
    name: p.name,
    phone: p.phone,
    email: p.email || null,
    mascotPlantId: p.mascot_plant_id || null,
    phase2PlantId: p.phase2_plant_id || null,
    unlockedCards: JSON.parse(p.unlocked_cards || '[]'),
    completedChallenge: !!p.completed_challenge,
    completedPhase2: !!p.completed_phase2,
    bestCorrect: p.best_correct || 0,
    bestTime: p.best_time ?? null,
    bestPoints: p.best_points || 0,
    // Cupom só para quem gabaritou as duas fases. Fica visível na tela
    // Recompensas (e ao rever o resultado) até a validade — Felipão
    // perguntou onde o cupom aparece (2026-12-21); antes ele só surgia
    // na tela de resultado no instante de fechar a 2ª fase.
    prizeCode: p.completed_challenge && p.completed_phase2 ? couponCodeFor() : null,
  };
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
}

function plantById(id) {
  return ALL_PLANTS.find((p) => p.id === id) || null;
}

// ---------- orquidário virtual (cuidados semanais) ----------
// Regras do plano (Mestre, 2026-12-08, com excesso em 2026-12-09):
// - a planta precisa de água e adubo; sem cuidar por 1 semana ela murcha
//   (aviso), sem cuidar por 4 semanas ela morre.
// - regando e adubando 4 semanas seguidas, ela floresce no orquidário —
//   aí a identificação (o nome) aparece no vaso.
// - planta morta não volta: só jogando a fase de novo se ganha outro vaso.
// - EXCESSO (Mestre, 2026-12-09): regar soma +10% de água por clique e
//   adubar soma +20% de adubo por clique; o nível pode passar de 100%
//   (até 200%). 101–149% fica amarelo; 150% ou mais fica vermelho e a
//   planta fica quase morta (em risco). A planta MORRE com 200% de água
//   ou adubo, ou com os DOIS em 150%. Cuidar demais é tão ruim quanto
//   cuidar de menos — a drenagem continua igual (água 20%/dia, adubo
//   10%/dia) e a falta (0%) continua murchando como antes.
// O registro de cuidados (garden_log) guarda {t:'w'|'f', d:'AAAA-MM-DD'}.
// Os níveis guardados (garden_water_level / garden_fertilizer_level) são
// o nível no momento do último cuidado; o nível atual é esse valor menos
// a drenagem desde então. Semana = bloco de 7 dias desde a época Unix
// (consistente nos dois lados).
function weekNum(d) {
  return Math.floor(new Date(d).getTime() / (7 * 24 * 3600 * 1000));
}

function gardenStreak(log) {
  const weeks = {};
  for (const e of log || []) {
    const wn = weekNum(e.d + 'T00:00:00Z');
    weeks[wn] = weeks[wn] || {};
    weeks[wn][e.t] = true;
  }
  const done = Object.keys(weeks).map(Number).filter((wn) => weeks[wn].w && weeks[wn].f);
  if (!done.length) return 0;
  let wn = Math.max(...done);
  let streak = 0;
  while (weeks[wn] && weeks[wn].w && weeks[wn].f) {
    streak += 1;
    wn -= 1;
  }
  return streak;
}

function gardenState(player, waterDrain = 20) {
  if (!player.mascot_plant_id) return null;
  const today = new Date().toISOString().slice(0, 10);
  let log = [];
  try {
    log = JSON.parse(player.garden_log || '[]');
  } catch (e) {
    log = [];
  }
  const wateredToday = log.some((e) => e.t === 'w' && e.d === today);
  const fedToday = log.some((e) => e.t === 'f' && e.d === today);
  // Níveis (Mestre, 2026-12-09): o valor guardado é o nível no momento
  // do último cuidado; ele cai com o tempo (água 20% por dia, adubo 10%
  // por dia) e pode passar de 100% (até 200%) com os cliques de cuidado.
  // Sem valor guardado (planta antiga), vale 100% no momento do plantio.
  const daysSince = (iso) => {
    if (!iso) return null;
    return Math.max(0, (Date.now() - new Date(iso).getTime()) / 86400000);
  };
  const plantAt = player.garden_plant_at || null;
  const levelNow = (stored, anchor, drain) => {
    const base = stored == null ? 100 : stored;
    const days = daysSince(anchor);
    if (days == null) return base;
    return Math.max(0, Math.round(base - drain * days));
  };
  const waterLevel = levelNow(player.garden_water_level, player.garden_watered_at || plantAt, waterDrain);
  const fertilizerLevel = levelNow(player.garden_fertilizer_level, player.garden_fed_at || plantAt, 10);
  const streak = gardenStreak(log);
  // Barra de floração (Felipão, 2026-12-21): enche com o tempo para a
  // pessoa saber quando vem a flor; erro faz diminuir aos poucos.
  // Regra: +3%/dia com a planta saudável, -2%/dia murcha/quase morta,
  // +2% por cuidado certo (1x/dia cada), +1% por acerto no quiz,
  // -5% por resposta errada ou cuidado em excesso (nível já >100%).
  // 100% = floresceu (junto com gabarito e 4 semanas de cuidado).
  // Migração de jogador antigo (bug Chia Lin florida com barra 0%,
  // 2026-12-21): quem já gabaritou/floresceu antes da coluna da barra
  // existir tem garden_flower_progress NULL. Sem tratamento, a barra
  // nascia 0 — e pior: o decaimento era calculado desde o plantio
  // (âncora antiga), despencando uma planta florida pra 0 no primeiro
  // acesso. Correção: progresso NULL + gabarito/flor = nasce 100, sem
  // decaimento retroativo (a contagem começa agora), e a barra tem
  // piso coerente com o estágio já alcançado (botão 75, adulta 50,
  // mudinha 25) — planta em estágio avançado nunca mostra 0%.
  const bestCorrect = player.garden_best_correct ?? player.best_correct ?? 0;
  const completedPhase = player.garden_completed ?? player.completed_challenge;
  const stageFloor = bestCorrect >= 9 ? 75 : bestCorrect >= 6 ? 50 : bestCorrect >= 3 ? 25 : 0;
  const migrating = player.garden_flower_progress == null;
  // Ciclo da flor (Felipão, 2026-12-21): depois de florescer, a barra
  // vira tempo de flor restante — desce devagar com os dias (flor
  // saudável dura ~30 dias: -100/30%/dia; estressada cai no dobro do
  // ritmo, ~15 dias). Cuidado certo segura (+2%), acerto +1%, erro ou
  // excesso acelera (-5%). No zero a flor cai, a planta volta pra
  // adulta descansando (garden_resting=1, nunca botão nem morte pela
  // barra) e a barra recomeça do zero enchendo pra próxima floração.
  // garden_resting NULL = jogador antigo que ainda não entrou no
  // ciclo: entra com a flor cheia (100%), sem decaimento retroativo —
  // ninguém perde a flor de imediato na virada da regra.
  const legacyCycle = player.garden_resting == null;
  const restingStored = player.garden_resting === 1;
  // Quem já passou pelo bug teve 0 gravado por cima de uma planta antiga
  // gabaritada (progresso zerado muito depois do plantio): restaura 100.
  // Vaso novo legítimo tem plantio e progresso na mesma hora, não entra.
  // Adulta descansando com barra 0 é legítima (flor acabou de cair).
  const corruptedZero = !migrating && !restingStored && completedPhase && player.garden_flower_progress <= 0
    && plantAt && player.garden_flower_at
    && (new Date(player.garden_flower_at) - new Date(plantAt)) > 86400000;
  const storedProgress = migrating || corruptedZero
    ? (player.garden_flowered || completedPhase ? 100 : stageFloor)
    : player.garden_flower_progress;
  const progressDays = migrating || corruptedZero ? 0 : (daysSince(player.garden_flower_at || plantAt) || 0);
  const stressed = waterLevel === 0 || fertilizerLevel === 0 || waterLevel >= 150 || fertilizerLevel >= 150;
  // Está com flor aberta? Excesso momentâneo NÃO rebaixa a planta
  // florida pra botão (bug Chia Lin, 2026-12-21) — murcha visual sim
  // (estado atrisk/wilted + arte murcha), perder o estágio de flor só
  // quando o tempo de flor zera ou na morte. Quem já teve o flag
  // apagado pelo comportamento antigo é recuperado: gabarito da fase
  // + barra no teto do estresse (90, onde o bug travava). Descansando
  // não refloresce por streak/gabarito antigos: só pela barra cheia.
  const bloomTrigger = !player.garden_dead && !restingStored && !!(
    player.garden_flowered || streak >= 4 || storedProgress >= 100
    || (completedPhase && storedProgress >= 90)
  );
  const FLOWER_DECAY = 100 / 30; // flor saudável dura ~30 dias
  let blooming = bloomTrigger;
  let resting = restingStored;
  let progress;
  let days;
  if (blooming && (legacyCycle || migrating || corruptedZero || !player.garden_flowered)) {
    // Flor nova, recuperada ou entrando no ciclo: tempo cheio, sem
    // decaimento retroativo desde âncoras antigas.
    progress = 100;
    days = 0;
  } else {
    progress = Math.max(0, Math.min(100, storedProgress));
    days = progressDays;
  }
  // Simula o tempo decorrido atravessando o ciclo: encher até
  // florescer, flor descer até cair, descansar e encher de novo.
  for (let i = 0; i < 12 && days > 0; i++) {
    if (blooming) {
      const rate = stressed ? FLOWER_DECAY * 2 : FLOWER_DECAY;
      if (progress - rate * days > 0) { progress -= rate * days; days = 0; break; }
      days -= progress / rate;
      blooming = false;
      resting = true;
      progress = 0;
    } else if (stressed) {
      progress = Math.max(resting ? 0 : stageFloor, Math.min(90, progress - 2 * days));
      days = 0;
    } else if (progress + 3 * days < 100) {
      progress = Math.max(resting ? 0 : stageFloor, progress + 3 * days);
      days = 0;
    } else {
      days -= (100 - progress) / 3;
      blooming = true;
      resting = false;
      progress = 100;
    }
  }
  if (!blooming && !stressed) progress = Math.max(resting ? 0 : stageFloor, Math.min(100, progress));
  const flowerProgressExact = Math.max(0, Math.min(100, progress));
  const base = {
    streak, waterLevel, fertilizerLevel, wateredToday, fedToday,
    flowered: blooming,
    resting: !blooming && resting,
    flowerProgress: Math.round(flowerProgressExact),
    flowerProgressExact: Math.round(flowerProgressExact * 10) / 10,
    flowerDaysLeft: blooming ? 0 : Math.ceil((100 - flowerProgressExact) / 3),
    flowerFallDaysLeft: blooming
      ? Math.max(1, Math.ceil(flowerProgressExact / (stressed ? FLOWER_DECAY * 2 : FLOWER_DECAY)))
      : null,
  };
  if (player.garden_dead) {
    return { ...base, flowered: false, resting: false, flowerProgress: 0, flowerProgressExact: 0, flowerFallDaysLeft: null, state: 'dead', deadCause: player.garden_dead_cause || 'lack', daysSinceCare: null, canWater: false, canFeed: false };
  }
  // Morte por excesso: 200% de água ou adubo, ou os DOIS em 150%.
  const excessDead = waterLevel >= 200 || fertilizerLevel >= 200 || (waterLevel >= 150 && fertilizerLevel >= 150);
  if (excessDead || (waterLevel === 0 && fertilizerLevel === 0)) {
    return { ...base, flowered: false, resting: false, flowerProgress: 0, flowerProgressExact: 0, flowerFallDaysLeft: null, state: 'dead', deadCause: excessDead ? 'excess' : 'lack', daysSinceCare: null, canWater: false, canFeed: false };
  }
  // O botão só desliga no máximo (200%): regar/adubar com a barrinha
  // cheia soma o incremento e pode passar de 100%.
  const canWater = waterLevel < 200;
  const canFeed = fertilizerLevel < 200;
  // Quase morta por excesso: 150% ou mais em água ou adubo.
  if (waterLevel >= 150 || fertilizerLevel >= 150) {
    return { ...base, state: 'atrisk', daysSinceCare: null, canWater, canFeed };
  }
  if (waterLevel === 0 || fertilizerLevel === 0) {
    return { ...base, state: 'wilted', daysSinceCare: null, canWater, canFeed };
  }
  // A planta floresce no orquidário de dois jeitos (Mestre, 2026-12-08):
  // gabaritando o jogo (garden_flowered) ou cuidando 4 semanas seguidas
  // (streak) — e de novo a cada ciclo, quando a barra reenche. Com a
  // flor aberta, estresse momentâneo só muda o visual pra murcha
  // (atrisk/wilted acima) e acelera a queda; o estágio continua Flor
  // até o tempo de flor zerar.
  if (blooming) {
    return { ...base, state: 'flowered', daysSinceCare: null, canWater, canFeed };
  }
  return { ...base, state: 'healthy', daysSinceCare: null, canWater, canFeed };
}

// Se a planta passou de 4 semanas sem cuidado, marca como morta no banco.
// Murcha/quase morte por estresse momentâneo NÃO apaga a flor
// (garden_flowered fica 1; só o visual vira murcha — Felipão,
// 2026-12-21). A flor só se perde na morte. A causa da morte fica
// guardada (falta ou excesso) para a mensagem certa na tela.
// Fase 2 (Coelogyne): mesmo orquidário, segundo vaso (garden2_*), com
// drenagem de água dobrada (40%/dia — 2x mais água que a Cattleya).
function garden2View(player) {
  return {
    ...player,
    mascot_plant_id: player.phase2_plant_id,
    garden_watered_at: player.garden2_watered_at,
    garden_fed_at: player.garden2_fed_at,
    garden_plant_at: player.garden2_plant_at,
    garden_dead: player.garden2_dead,
    garden_log: player.garden2_log,
    garden_flowered: player.garden2_flowered,
    garden_water_level: player.garden2_water_level,
    garden_fertilizer_level: player.garden2_fertilizer_level,
    garden_dead_cause: player.garden2_dead_cause,
    garden_flower_progress: player.garden2_flower_progress,
    garden_flower_at: player.garden2_flower_at,
    garden_resting: player.garden2_resting,
    garden_best_correct: player.best_correct2,
    garden_completed: player.completed_phase2,
  };
}
async function refreshGarden(player, phase = 1) {
  const view = phase === 2 ? garden2View(player) : player;
  const g = gardenState(view, phase === 2 ? 40 : 20);
  const pre = phase === 2 ? 'garden2' : 'garden';
  if (g && g.state === 'dead' && !view.garden_dead) {
    await store.updatePlayer(player.id, { [`${pre}_dead`]: 1, [`${pre}_dead_cause`]: g.deadCause || 'lack' });
  }
  if (g) {
    const fields = {
      [`${pre}_flower_progress`]: g.flowerProgressExact,
      [`${pre}_flower_at`]: new Date().toISOString(),
      // Persiste/restaura o "com flor aberta" (inclusive de quem o bug
      // antigo apagou) e o descanso pós-queda; a morte zera os dois.
      [`${pre}_flowered`]: g.flowered ? 1 : 0,
      [`${pre}_resting`]: g.resting ? 1 : 0,
    };
    await store.updatePlayer(player.id, fields);
  }
  return g;
}

// Ajuste pontual da barra (acerto +1 / erro -5 / cuidado certo +2 /
// excesso -5), valendo pros dois lados do ciclo: enchendo pra florir
// ou segurando/acelerando a queda da flor aberta. Zerar com flor
// aberta derruba a flor na hora (adulta descansando, barra do zero);
// encher até 100 floresce com tempo de flor cheio.
function flowerDeltaFields(pre, g, delta) {
  const next = Math.max(0, Math.min(100, g.flowerProgressExact + delta));
  const fell = g.flowered && next <= 0;
  const bloomed = !g.flowered && next >= 100;
  return {
    fields: {
      [`${pre}_flower_progress`]: fell ? 0 : next,
      [`${pre}_flower_at`]: new Date().toISOString(),
      [`${pre}_flowered`]: fell ? 0 : (g.flowered || bloomed) ? 1 : 0,
      [`${pre}_resting`]: fell ? 1 : bloomed ? 0 : g.resting ? 1 : 0,
    },
    next: fell ? 0 : next,
    flowered: fell ? false : !!(g.flowered || bloomed),
    resting: fell ? true : bloomed ? false : !!g.resting,
  };
}
async function adjustFlowerProgress(player, phase, delta) {
  const plantId = phase === 2 ? player.phase2_plant_id : player.mascot_plant_id;
  if (!plantId || !delta) return null;
  const g = await refreshGarden(player, phase);
  if (!g || g.state === 'dead') return g;
  const pre = phase === 2 ? 'garden2' : 'garden';
  const adj = flowerDeltaFields(pre, g, delta);
  await store.updatePlayer(player.id, adj.fields);
  return {
    ...g,
    flowered: adj.flowered,
    resting: adj.resting,
    state: adj.flowered && g.state === 'healthy' ? 'flowered' : adj.resting && g.state === 'flowered' ? 'healthy' : g.state,
    flowerProgress: Math.round(adj.next),
    flowerProgressExact: adj.next,
    flowerDaysLeft: adj.flowered ? 0 : Math.ceil((100 - adj.next) / 3),
    flowerFallDaysLeft: adj.flowered ? Math.max(1, Math.ceil(adj.next / (100 / 30))) : null,
  };
}
function progressStage(g) {
  if (!g) return 1;
  const p = g.flowerProgress || 0;
  return p >= 75 ? 4 : p >= 50 ? 3 : p >= 25 ? 2 : 1;
}

// Estágio da planta: 1 semente, 2 mudinha, 3 adulta, 4 botão. A flor (5)
// não é um estágio do desafio — ela é o estado do orquidário (gabarito
// ou 4 semanas de cuidado) e aparece quando o jardim está florido.
// Um estágio a cada 3 acertos, até o botão.
// Estágio sobe a cada 3 acertos DE CULTIVO (praga não conta).
function mascotStage(player, activeRun, phase = 1) {
  const best = phase === 2 ? player.best_correct2 || 0 : player.best_correct || 0;
  const runQuiz = activeRun && (activeRun.phase || 1) === phase
    ? (activeRun.quiz_correct ?? activeRun.correct_count ?? 0) : 0;
  const n = Math.max(best, runQuiz);
  return Math.min(1 + Math.floor(n / 3), 4);
}
function phaseOfRun(run) { return (run && run.phase) || 1; }
function stepsForRun(run, player) {
  // Sorteio das perguntas pela semente da partida (run.id): cada partida
  // vê perguntas diferentes do banco, sem repetir dentro da partida.
  return buildSteps(phaseOfRun(run), player && player.phase2_plant_id, run && run.id);
}
function phaseTotals(phase) {
  const ph = PHASES[phase];
  // Total da PARTIDA (sorteadas), não do banco: gabarito = 15/15 ou 12/12.
  return { totalQuiz: ph.quizPerRun, totalPests: ph.pests.length };
}

async function authPlayer(req) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  return await store.getPlayerByToken(token);
}

function stepByIndex(i, run, player) {
  const phase = phaseOfRun(run);
  const s = stepsForRun(run, player)[i];
  const ph = PHASES[phase];
  if (s.kind === 'quiz') return ph.questions.find((q) => q.id === s.ref);
  return ph.pests.find((p) => p.id === s.ref);
}

// Versão pública de um passo: pergunta + alternativas, SEM resposta certa,
// SEM explicação e, nos ataques, SEM o nome da praga. As alternativas vêm
// na ordem embaralhada da partida (runId), então a letra certa muda a
// cada partida e ninguém decora.
function publicStep(i, run, player) {
  const s = stepsForRun(run, player)[i];
  const item = stepByIndex(i, run, player);
  const runId = run.id;
  const presented = presentedOptions(item, runId, i);
  if (s.kind === 'quiz') {
    return {
      index: i,
      kind: 'quiz',
      block: item.block,
      plantId: item.plantId,
      question: item.question,
      options: presented.options,
    };
  }
  return { index: i, kind: 'pest', question: item.question, options: presented.options };
}

// ---------- revisão das erradas ----------
// As respostas ficam guardadas no banco (answers), então a revisão é
// montada no servidor mapeando step_index para os dados de data.js —
// funciona mesmo depois de atualizar a página. A alternativa marcada
// pelo jogador é a da ordem embaralhada daquela partida (runId), por
// isso o texto da resposta dele e o da certa vêm de presentedOptions.
// Nos ataques, a pergunta é só a descrição do sintoma; a explicação
// (depois de responder) revela qual praga era.
async function wrongAnswersForRun(run) {
  const player = await store.getPlayerById(run.player_id);
  const steps = stepsForRun(run, player);
  const answers = await store.getRunAnswers(run.id);
  const wrong = [];
  for (const a of answers) {
    if (a.correct) continue;
    const s = steps[a.step_index];
    const item = stepByIndex(a.step_index, run, player);
    const presented = presentedOptions(item, run.id, a.step_index);
    wrong.push({
      stepIndex: a.step_index,
      kind: s.kind,
      question: item.question,
      yourAnswer: presented.options[a.option_index],
      correctAnswer: presented.options[presented.correctIndex],
      explanation: item.explanation,
    });
  }
  return wrong;
}

// Resumo da última partida terminada (para rever o resultado depois de
// atualizar a página). Quem gabaritou as duas fases revê aqui também o
// cupom (prize/prizeCode), igual à tela de resultado ao terminar.
async function lastFinishedSummary(player) {
  const run = await store.getLastFinishedRun(player.id);
  if (!run) return null;
  const totals = phaseTotals(phaseOfRun(run));
  return {
    phase: phaseOfRun(run),
    correctCount: run.quiz_correct ?? run.correct_count,
    quizCorrect: run.quiz_correct ?? run.correct_count,
    pestCorrect: run.pest_correct || 0,
    ...totals,
    totalSteps: totals.totalQuiz + totals.totalPests,
    points: run.points,
    elapsedSeconds: run.elapsed_seconds,
    perfect: !!run.perfect,
    flowered: !!run.flowered,
    prize: !!(run.perfect && player.completed_challenge && player.completed_phase2),
    prizeCode: run.perfect && player.completed_challenge && player.completed_phase2
      ? couponCodeFor() : null,
    wrongAnswers: await wrongAnswersForRun(run),
  };
}

// Posição do jogador no ranking (pontos, depois tempo). Null quando ele
// ainda não terminou nenhuma partida.
async function myRankingInfo(playerId) {
  const rows = await store.getRanking(100);
  const idx = rows.findIndex((r) => r.player_id === playerId);
  if (idx < 0) return null;
  const r = rows[idx];
  return { rank: idx + 1, points: r.points, time: r.time, correct: r.correct };
}

// ---------- rotas da API ----------

async function handleApi(req, res, pathname) {
  // Plantas das fases 1 e 2 (dados públicos: nome, foto e cor da flor).
  if (req.method === 'GET' && pathname === '/api/plants') {
    return sendJson(
      res,
      200,
      ALL_PLANTS.map((p) => ({
        id: p.id,
        name: p.name,
        short: p.short,
        photo: p.photo,
        flowerColor: p.flowerColor,
        lipColor: p.lipColor,
        phase: p.phase || 1,
        waterFactor: p.waterFactor || 1,
        placeholderArt: !!p.placeholderArt,
        stages: p.stages || null,
        wilted: p.wilted || null,
        dead: p.dead || null,
        healthy: p.healthy || null,
      }))
    );
  }

  // Config pública (o endereço usado nos links de compartilhar).
  if (req.method === 'GET' && pathname === '/api/config') {
    return sendJson(res, 200, { baseUrl: BASE_URL });
  }


  // Manutenção pontual TEMPORÁRIA (2026-12-21, pedido do Felipão):
  // manter o tempo dele e registrar gabarito na fase 2 (12/12 + 4/4,
  // 4 cartas Coelogyne) na conta dele (id 9). Protegida por token de
  // uso único (só o hash fica no código); remover logo após o ajuste.
  if (pathname === '/api/maint/fase2-gabarito' && (req.method === 'GET' || req.method === 'POST')) {
    const given = String(req.headers['x-maint-token'] || '');
    const hash = crypto.createHash('sha256').update(given).digest('hex');
    if (hash !== '038604c83580eb020a8ea57815815b2413072c119da77a2a47cb7c306420867d') return sendJson(res, 404, { error: 'not found' });
    if (!store.pool) return sendJson(res, 500, { error: 'sem Postgres' });
    const player = await store.getPlayerById(9);
    if (!player || !/felipe de carvalho ribeiro cavallari/i.test(player.name || '')) {
      return sendJson(res, 409, { error: 'conta 9 não confere', name: player && player.name });
    }
    const runsQ = await store.pool.query(
      'SELECT id, phase, status, started_at, finished_at, correct_count, quiz_correct, pest_correct, elapsed_seconds, points, perfect, flowered FROM runs WHERE player_id = $1 ORDER BY id',
      [player.id]
    );
    const view = async () => {
      const fresh = await store.getPlayerById(player.id);
      const runs = (await store.pool.query(
        'SELECT id, phase, status, started_at, finished_at, correct_count, quiz_correct, pest_correct, elapsed_seconds, points, perfect, flowered FROM runs WHERE player_id = $1 ORDER BY id',
        [player.id]
      )).rows;
      return {
        player: publicPlayer(fresh),
        completedChallenge: !!fresh.completed_challenge,
        completedPhase2: !!fresh.completed_phase2,
        bestCorrect: fresh.best_correct, bestCorrect2: fresh.best_correct2,
        bestTime: fresh.best_time, bestPoints: fresh.best_points,
        phase2Plant: fresh.phase2_plant_id,
        garden2: {
          flowered: fresh.garden2_flowered, resting: fresh.garden2_resting,
          dead: fresh.garden2_dead, water: fresh.garden2_water_level,
          fertilizer: fresh.garden2_fertilizer_level,
          flowerProgress: fresh.garden2_flower_progress,
        },
        runs,
        lastResult: await lastFinishedSummary(fresh),
      };
    };
    if (req.method === 'GET') return sendJson(res, 200, { before: await view() });
    const before = await view();
    // Partida da fase 2 a gabaritar: ativa, senão a última da fase 2,
    // senão cria uma com o tempo que ele já tem (best_time da fase 1).
    let run = runsQ.rows.filter((r) => r.phase === 2 && r.status === 'active').pop()
      || runsQ.rows.filter((r) => r.phase === 2).pop() || null;
    const keptElapsed = run ? run.elapsed_seconds : (player.best_time || 0);
    if (!run) run = await store.createRun(player.id, 2);
    const steps = stepsForRun(run, player);
    for (let i = 0; i < steps.length; i++) {
      const item = stepByIndex(i, run, player);
      const ci = presentedOptions(item, run.id, i).correctIndex;
      await store.pool.query(
        `INSERT INTO answers (run_id, step_index, option_index, correct)
         VALUES ($1, $2, $3, 1)
         ON CONFLICT (run_id, step_index)
         DO UPDATE SET option_index = EXCLUDED.option_index, correct = 1`,
        [run.id, i, ci]
      );
    }
    const now = new Date().toISOString();
    await store.updateRun(run.id, {
      status: 'finished', finished_at: now,
      correct_count: 12, quiz_correct: 12, pest_correct: 4,
      elapsed_seconds: keptElapsed, points: 390, perfect: 1, flowered: 1,
    });
    const unlocked = JSON.parse(player.unlocked_cards || '[]');
    for (const id of ['cristata', 'ochroleuca', 'intermedia', 'flaccida']) {
      if (!unlocked.includes(id)) unlocked.push(id);
    }
    await store.updatePlayer(player.id, {
      unlocked_cards: JSON.stringify(unlocked),
      completed_phase2: 1, best_correct2: 12,
      garden2_flowered: 1, garden2_resting: 0, garden2_dead: 0,
      garden2_dead_cause: null,
      garden2_water_level: 100, garden2_watered_at: now,
      garden2_fertilizer_level: 100, garden2_fed_at: now,
      garden2_flower_progress: 100, garden2_flower_at: now,
    });
    const after = await view();
    return sendJson(res, 200, {
      before, after, keptElapsed,
      prize: !!(after.completedChallenge && after.completedPhase2),
      prizeCode: after.player.prizeCode,
    });
  }

  // Cadastro. E-mail é opcional — só serve para recuperar a senha.
  if (req.method === 'POST' && pathname === '/api/auth/register') {
    const body = await readBody(req);
    const name = String(body.name || '').trim();
    const phone = await store.normalizePhone(body.phone);
    const password = String(body.password || '');
    const email = String(body.email || '').trim();
    if (name.length < 2) return sendJson(res, 400, { error: 'Escreva seu nome completo.' });
    if (!phone) return sendJson(res, 400, { error: 'Celular inválido. Use DDD + número (ex.: 11 98765-4321).' });
    if (password.length < 4) return sendJson(res, 400, { error: 'A senha precisa ter pelo menos 4 letras ou números.' });
    if (email && !isValidEmail(email)) return sendJson(res, 400, { error: 'Esse e-mail não parece válido. Confira e tente de novo.' });
    if (await store.getPlayerByPhone(phone)) {
      return sendJson(res, 409, { error: 'Esse número já tem cadastro. Faça login.' });
    }
    const player = await store.createPlayer(name, phone, password, email || null);
    const token = await store.createSession(player.id);
    return sendJson(res, 201, { token, player: publicPlayer(player) });
  }

  // Login.
  if (req.method === 'POST' && pathname === '/api/auth/login') {
    const body = await readBody(req);
    const phone = await store.normalizePhone(body.phone);
    const player = phone ? await store.getPlayerByPhone(phone) : null;
    if (!player || !await store.verifyPassword(String(body.password || ''), player.password_hash)) {
      return sendJson(res, 401, { error: 'Número ou senha não conferem. Tente de novo.' });
    }
    const token = await store.createSession(player.id);
    return sendJson(res, 200, { token, player: publicPlayer(player) });
  }

  // Esqueci a senha: pede um código de 6 dígitos por e-mail (vale 15 min,
  // uso único). A resposta é sempre a mesma, tenha o número cadastro e
  // e-mail ou não — para ninguém descobrir quem tem conta. Limite: no
  // máximo 3 códigos por hora por telefone.
  if (req.method === 'POST' && pathname === '/api/forgot-password') {
    const body = await readBody(req);
    const phone = await store.normalizePhone(body.phone);
    const generic = {
      ok: true,
      message: 'Se esse número tiver um e-mail cadastrado, o código chegou lá. Ele vale por 15 minutos.',
    };
    if (!phone) return sendJson(res, 200, generic);
    const target = await store.getPlayerByPhone(phone);
    if (!target || !target.email) return sendJson(res, 200, generic);
    const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const recent = await store.countRecentPasswordResets(phone, since);
    if (recent >= 3) {
      return sendJson(res, 429, { error: 'Você já pediu vários códigos. Espere um pouco e tente de novo.' });
    }
    const code = String(Math.floor(100000 + Math.random() * 900000));
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    const row = await store.createPasswordReset(phone, code, expiresAt);
    try {
      await mailer.sendResetCode(target.email, code);
    } catch (e) {
      // O envio falhou (ex.: Resend sem chave): apaga o código e devolve
      // erro claro, sem quebrar o app.
      await store.deletePasswordReset(row.id);
      return sendJson(res, 503, { error: e.message || 'Não consegui enviar o e-mail com o código. Tente de novo em instantes.' });
    }
    return sendJson(res, 200, generic);
  }

  // Trocar a senha com o código que chegou por e-mail.
  if (req.method === 'POST' && pathname === '/api/reset-password') {
    const body = await readBody(req);
    const phone = await store.normalizePhone(body.phone);
    const code = String(body.code || '').trim();
    const next = String(body.newPassword || '');
    const confirm = String(body.confirmPassword || '');
    if (!phone || !/^\d{6}$/.test(code)) {
      return sendJson(res, 400, { error: 'Código inválido. Confira o código que chegou no seu e-mail.' });
    }
    const row = await store.getPasswordReset(phone, code);
    if (!row) {
      // Código errado: conta a tentativa no código válido mais recente;
      // com 5 erros, o código é apagado.
      const latest = await store.getLatestPasswordReset(phone);
      if (latest) {
        const attempts = await store.incrementPasswordResetAttempts(latest.id);
        if (attempts >= 5) await store.deletePasswordReset(latest.id);
      }
      return sendJson(res, 400, { error: 'Código inválido ou expirado. Peça um código novo.' });
    }
    if (next.length < 4) return sendJson(res, 400, { error: 'A senha nova precisa ter pelo menos 4 letras ou números.' });
    if (next !== confirm) return sendJson(res, 400, { error: 'A confirmação da senha nova não é igual à senha nova.' });
    const target = await store.getPlayerByPhone(phone);
    if (!target) return sendJson(res, 400, { error: 'Código inválido ou expirado. Peça um código novo.' });
    await store.markPasswordResetUsed(row.id);
    await store.updatePlayer(target.id, { password_hash: store.hashPassword(next) });
    return sendJson(res, 200, { ok: true });
  }

  // Ranking — público, é o placar de todos os jogadores. Contínuo:
  // sem temporadas nem prazo, o ranking nunca zera.
  if (req.method === 'GET' && pathname === '/api/ranking') {
    const rows = await store.getRanking(100);
    const publicRows = rows.map((r, i) => ({
      rank: i + 1,
      name: r.name,
      correct: r.correct,
      time: r.time,
      points: r.points,
    }));
    const me = await authPlayer(req);
    let myRank = null;
    if (me) {
      const found = rows.findIndex((r) => r.player_id === me.id);
      myRank = found >= 0 ? found + 1 : null;
    }
    return sendJson(res, 200, {
      ranking: publicRows,
      myRank,
    });
  }

  // Daqui para baixo, precisa estar logado.
  const player = await authPlayer(req);
  if (!player) return sendJson(res, 401, { error: 'Faça login para continuar.' });

  // Meu perfil + progresso.
  if (req.method === 'GET' && pathname === '/api/me') {
    const activeRun = await store.getActiveRun(player.id);
    const garden = await refreshGarden(player);
    const garden2 = player.phase2_plant_id ? await refreshGarden(player, 2) : null;
    // Estágio coerente com o ciclo: flor aberta = Flor (5), mesmo
    // estressada; flor caiu = adulta descansando (3) até a barra
    // reencher até botão (4) e florescer de novo — nunca volta a
    // semente/mudinha/botão direto da queda.
    const stageOf = (g, phase) => {
      if (g && g.flowered) return 5;
      if (g && g.resting) return Math.max(3, progressStage(g));
      return Math.max(mascotStage(player, activeRun, phase), progressStage(g));
    };
    const stage2 = stageOf(garden2, 2);
    const stage = stageOf(garden, 1);
    const ranking = await myRankingInfo(player.id);
    // Aviso de ultrapassagem (Mestre, 2026-12-09): se a posição no
    // ranking piorou desde a última vez que o jogador abriu o jogo
    // (last_seen_rank), avisa na tela inicial — uma vez por
    // ultrapassagem, tom amigável. A última vista é atualizada aqui
    // mesmo (quando a tela inicial carrega), então o aviso não aparece
    // toda vez, só quando piorar de novo. Sem posição no ranking
    // (sem rodada terminada) não há o que comparar.
    let overtake = null;
    if (ranking && player.last_seen_rank != null && ranking.rank > player.last_seen_rank) {
      overtake = { from: player.last_seen_rank, to: ranking.rank };
    }
    if (ranking && ranking.rank !== player.last_seen_rank) {
      await store.updatePlayer(player.id, { last_seen_rank: ranking.rank });
    }
    return sendJson(res, 200, {
      player: publicPlayer(player),
      stage,
      stageName: STAGE_NAMES[stage - 1],
      garden,
      garden2,
      stage2,
      stage2Name: STAGE_NAMES[stage2 - 1],
      phase2: {
        plantId: player.phase2_plant_id || null,
        completed: !!player.completed_phase2,
        // Fase 2 aberta pra todo mundo (Felipão, 2026-12-21): sem trava
        // das 5 cartas da fase 1. O cupom segue só pra quem gabaritar
        // as duas fases.
        available: true,
      },
      // Posição no ranking (null quando ainda não terminou nenhuma partida)
      // e o resultado da última partida terminada (com as erradas), para
      // rever o que errou mesmo depois de atualizar a página.
      ranking,
      overtake,
      lastResult: await lastFinishedSummary(player),
      activeRun: activeRun
        ? {
            id: activeRun.id,
            phase: phaseOfRun(activeRun),
            stepIndex: (await store.getRunAnswers(activeRun.id)).length,
            correctCount: activeRun.quiz_correct ?? activeRun.correct_count,
            quizCorrect: activeRun.quiz_correct ?? activeRun.correct_count,
            pestCorrect: activeRun.pest_correct || 0,
            points: activeRun.points,
            elapsedSeconds: activeRun.elapsed_seconds,
          }
        : null,
    });
  }

  // Trocar a senha (logado): pede a senha atual e a nova duas vezes.
  if (req.method === 'POST' && pathname === '/api/change-password') {
    const body = await readBody(req);
    const current = String(body.currentPassword || '');
    const next = String(body.newPassword || '');
    const confirm = String(body.confirmPassword || '');
    if (!await store.verifyPassword(current, player.password_hash)) {
      return sendJson(res, 401, { error: 'A senha atual não confere. Tente de novo.' });
    }
    if (next.length < 4) return sendJson(res, 400, { error: 'A senha nova precisa ter pelo menos 4 letras ou números.' });
    if (next !== confirm) return sendJson(res, 400, { error: 'A confirmação da senha nova não é igual à senha nova.' });
    await store.updatePlayer(player.id, { password_hash: store.hashPassword(next) });
    return sendJson(res, 200, { ok: true });
  }

  // Definir ou trocar o e-mail (logado): é ele que recebe o código de
  // recuperação de senha. E-mail vazio apaga o e-mail cadastrado.
  if (req.method === 'POST' && pathname === '/api/email') {
    const body = await readBody(req);
    const email = String(body.email || '').trim();
    if (email && !isValidEmail(email)) {
      return sendJson(res, 400, { error: 'Esse e-mail não parece válido. Confira e tente de novo.' });
    }
    await store.updatePlayer(player.id, { email: email || null });
    return sendJson(res, 200, { ok: true, email: email || null });
  }

  // Desistir da rodada: marca a partida ativa como abandonada (ela não
  // entra no ranking, não muda best marks, cartas nem o orquidário — só
  // terminar uma rodada reseta o orquidário morto). Depois, é só começar
  // uma partida nova.
  if (req.method === 'POST' && pathname === '/api/run/abandon') {
    const run = await store.getActiveRun(player.id);
    if (!run) return sendJson(res, 400, { error: 'Nenhuma partida em andamento.' });
    await store.updateRun(run.id, { status: 'abandoned' });
    return sendJson(res, 200, { ok: true });
  }

  // Escolher a mascote (só antes da primeira partida).
  if (req.method === 'POST' && pathname === '/api/mascot') {
    const body = await readBody(req);
    const plant = plantById(body.plantId);
    if (!plant || (plant.phase || 1) !== 1) return sendJson(res, 400, { error: 'Escolha uma das 5 plantas.' });
    if (player.mascot_plant_id && await store.countRuns(player.id) > 0) {
      return sendJson(res, 400, { error: 'A planta do orquidário já foi escolhida.' });
    }
    await store.updatePlayer(player.id, {
      mascot_plant_id: plant.id,
      garden_plant_at: new Date().toISOString(),
      garden_dead: 0,
      garden_dead_cause: null,
      garden_watered_at: null,
      garden_fed_at: null,
      garden_water_level: 100,
      garden_fertilizer_level: 100,
      garden_log: '[]', garden_flower_progress: 0, garden_flower_at: new Date().toISOString(), garden_flowered: 0, garden_resting: 0,
    });
    return sendJson(res, 200, { ok: true, mascotPlantId: plant.id });
  }

  // Escolher a Coelogyne inicial da Fase 2 (só antes da 1ª partida da
  // fase 2). Ela é a 1ª carta da fase e o 2º vaso do orquidário.
  if (req.method === 'POST' && pathname === '/api/phase2/plant') {
    const body = await readBody(req);
    const plant = plantById(body.plantId);
    if (!plant || plant.phase !== 2) return sendJson(res, 400, { error: 'Escolha uma das 4 Coelogyne.' });
    if (player.phase2_plant_id && await store.countRuns(player.id, 2) > 0) {
      return sendJson(res, 400, { error: 'A Coelogyne inicial já foi escolhida.' });
    }
    await store.updatePlayer(player.id, {
      phase2_plant_id: plant.id,
      garden2_plant_at: new Date().toISOString(),
      garden2_dead: 0, garden2_dead_cause: null,
      garden2_watered_at: null, garden2_fed_at: null,
      garden2_water_level: 100, garden2_fertilizer_level: 100, garden2_log: '[]', garden2_flower_progress: 0, garden2_flower_at: new Date().toISOString(), garden2_flowered: 0, garden2_resting: 0,
    });
    return sendJson(res, 200, { ok: true, phase2PlantId: plant.id });
  }

  // Cuidar da planta do orquidário: regar soma +10% de água e adubar
  // soma +20% de adubo (Mestre, 2026-12-09). Cada clique soma o
  // incremento e o nível pode passar de 100% (até 200%): 101–149% fica
  // amarelo, 150% ou mais fica vermelho e a planta fica quase morta;
  // 200% (ou os dois em 150%) mata a planta.
  if (req.method === 'POST' && ['/api/garden/water', '/api/garden/feed', '/api/garden2/water', '/api/garden2/feed'].includes(pathname)) {
    const kind = pathname.endsWith('/water') ? 'w' : 'f';
    const phase = pathname.startsWith('/api/garden2/') ? 2 : 1;
    const pre = phase === 2 ? 'garden2' : 'garden';
    if (phase === 2 ? !player.phase2_plant_id : !player.mascot_plant_id) {
      return sendJson(res, 400, { error: 'Escolha a planta do seu orquidário virtual primeiro.' });
    }
    const g = await refreshGarden(player, phase);
    if (g.state === 'dead') {
      return sendJson(res, 400, { error: 'A planta morreu. Jogue de novo para ganhar outra orquídea.' });
    }
    const level = kind === 'w' ? g.waterLevel : g.fertilizerLevel;
    const inc = kind === 'w' ? (phase === 2 ? 20 : 10) : 20; // Coelogyne: rega em dobro
    if (level >= 200) {
      return sendJson(res, 400, {
        error: kind === 'w' ? 'A água já está no máximo (200%)!' : 'O adubo já está no máximo (200%)!',
      });
    }
    const today = new Date().toISOString().slice(0, 10);
    let log = [];
    try {
      log = JSON.parse(player[`${pre}_log`] || '[]');
    } catch (e) {
      log = [];
    }
    log.push({ t: kind, d: today });
    const now = new Date().toISOString();
    const newLevel = Math.min(200, level + inc);
    // Barra de floração: cuidado certo +2% (1x/dia cada); cuidar com o
    // nível já acima de 100% é erro de cuidado e tira -5% aos poucos.
    const alreadyToday = kind === 'w' ? g.wateredToday : g.fedToday;
    const flowerDelta = level > 100 ? -5 : alreadyToday ? 0 : 2;
    const fields = {
      [`${pre}_log`]: JSON.stringify(log),
      // Com flor aberta: cuidado certo segura a flor (+2 no tempo
      // restante), excesso acelera a queda (-5) e pode derrubar.
      ...flowerDeltaFields(pre, g, flowerDelta).fields,
    };
    if (kind === 'w') { fields[`${pre}_watered_at`] = now; fields[`${pre}_water_level`] = newLevel; }
    else { fields[`${pre}_fed_at`] = now; fields[`${pre}_fertilizer_level`] = newLevel; }
    await store.updatePlayer(player.id, fields);
    const fresh = await store.getPlayerById(player.id);
    // A rega/adubo pode ter matado a planta por excesso: persiste a
    // morte (e a perda da flor) na hora, não só na próxima abertura.
    const g2 = await refreshGarden(fresh, phase);
    return sendJson(res, 200, { ok: true, garden: g2, phase });
  }

  // Começar (ou continuar) uma partida. Replay livre: pode jogar de
  // novo quando quiser, até quem já fez 100% — o ranking mostra a
  // melhor partida de cada jogador.
  if (req.method === 'POST' && pathname === '/api/run/start') {
    const body = await readBody(req).catch(() => ({}));
    const phase = body.phase === 2 ? 2 : 1;
    if (!player.mascot_plant_id) {
      return sendJson(res, 400, { error: 'no_mascot', message: 'Escolha a planta do seu orquidário virtual primeiro.' });
    }
    if (phase === 2) {
      // Sem trava: qualquer jogador joga a Fase 2 (Felipão, 2026-12-21).
      if (!player.phase2_plant_id) {
        return sendJson(res, 400, { error: 'no_phase2_plant', message: 'Escolha a Coelogyne inicial da Fase 2 primeiro.' });
      }
    }
    let run = await store.getActiveRun(player.id);
    if (run) {
      // Partida "em andamento" que na verdade já terminou (todas as
      // respostas dadas, status não virou — legado) ou nem começou
      // (0 respostas, criada só de tocar no mapinha) NÃO bloqueia
      // trocar de fase (Felipão, 2026-12-21: terminou a Fase 1 e o
      // jogo barrava a Fase 2). A terminada é fechada como finished;
      // a zerada é abandonada em silêncio, sem nada a perder.
      const runSteps = stepsForRun(run, player);
      const runAnswers = await store.getRunAnswers(run.id);
      if (runAnswers.length >= runSteps.length) {
        const totals = phaseTotals(phaseOfRun(run));
        const quizCorrect = run.quiz_correct ?? run.correct_count ?? 0;
        const pestCorrect = run.pest_correct || 0;
        const perfect = quizCorrect === totals.totalQuiz && pestCorrect === totals.totalPests;
        await store.updateRun(run.id, {
          status: 'finished',
          finished_at: run.finished_at || new Date().toISOString(),
          perfect: perfect ? 1 : 0,
        });
        run = null;
      } else if (runAnswers.length === 0 && phaseOfRun(run) !== phase) {
        await store.updateRun(run.id, { status: 'abandoned' });
        run = null;
      }
    }
    if (run && phaseOfRun(run) !== phase) {
      const runAnswers = await store.getRunAnswers(run.id);
      return sendJson(res, 409, {
        error: 'active_run_other_phase',
        message: 'Você tem uma partida em andamento na outra fase.',
        activePhase: phaseOfRun(run),
        stepIndex: runAnswers.length,
        totalSteps: stepsForRun(run, player).length,
      });
    }
    if (!run) run = await store.createRun(player.id, phase);
    const stepIndex = (await store.getRunAnswers(run.id)).length;
    return sendJson(res, 200, {
      runId: run.id,
      phase,
      stepIndex,
      correctCount: run.quiz_correct ?? run.correct_count,
      quizCorrect: run.quiz_correct ?? run.correct_count,
      pestCorrect: run.pest_correct || 0,
      points: run.points,
      elapsedSeconds: run.elapsed_seconds,
    });
  }

  // Estado da partida em andamento (passos públicos, sem respostas).
  if (req.method === 'GET' && pathname === '/api/run') {
    const run = await store.getActiveRun(player.id);
    if (!run) return sendJson(res, 404, { error: 'Nenhuma partida em andamento.' });
    const answers = await store.getRunAnswers(run.id);
    const steps = stepsForRun(run, player);
    return sendJson(res, 200, {
      runId: run.id,
      phase: phaseOfRun(run),
      stepIndex: answers.length,
      correctCount: run.quiz_correct ?? run.correct_count,
      quizCorrect: run.quiz_correct ?? run.correct_count,
      pestCorrect: run.pest_correct || 0,
      ...phaseTotals(phaseOfRun(run)),
      points: run.points,
      elapsedSeconds: run.elapsed_seconds,
      totalSteps: steps.length,
      steps: steps.map((_, i) => publicStep(i, run, player)),
      answers: answers.map((a) => ({ stepIndex: a.step_index, correct: !!a.correct })),
    });
  }

  // Responder o passo atual.
  // REGRA (Felipão, 2026-12-21): 3 acertos de CULTIVO = 1 carta; o ataque
  // de praga vem depois do bloco e NÃO conta nos 3 da próxima carta.
  // Gabarito/perfeito = todas as perguntas de cultivo certas E todos os
  // ataques resolvidos (fase 1: 15 + 5; fase 2: 12 + 4). O cupom de 15%
  // só vale para quem gabaritar as DUAS fases (prize na 2ª que fechar).
  if (req.method === 'POST' && pathname === '/api/run/answer') {
    const body = await readBody(req);
    const run = await store.getActiveRun(player.id);
    if (!run) return sendJson(res, 400, { error: 'Nenhuma partida em andamento.' });
    const phase = phaseOfRun(run);
    const steps = stepsForRun(run, player);
    const totals = phaseTotals(phase);
    const answers = await store.getRunAnswers(run.id);
    const stepIndex = answers.length;
    if (stepIndex >= steps.length) {
      return sendJson(res, 400, { error: 'Partida já terminada.' });
    }
    const optionIndex = Number(body.optionIndex);
    if (!Number.isInteger(optionIndex) || optionIndex < 0 || optionIndex > 3) {
      return sendJson(res, 400, { error: 'Escolha uma das 4 alternativas.' });
    }
    const elapsed = Math.max(0, parseInt(body.elapsedSeconds || '0', 10) || 0);
    const step = steps[stepIndex];
    const item = stepByIndex(stepIndex, run, player);
    const presented = presentedOptions(item, run.id, stepIndex);
    const correct = optionIndex === presented.correctIndex;
    await store.recordAnswer(run.id, stepIndex, optionIndex, correct);
    // Barra de floração do vaso da fase: acerto +1%, erro -5% (gradual).
    await adjustFlowerProgress(player, phase, correct ? 1 : -5);

    let points = run.points;
    let quizCorrect = run.quiz_correct ?? run.correct_count ?? 0;
    let pestCorrect = run.pest_correct || 0;
    const quizBefore = quizCorrect;
    let unlockedCard = null;
    if (correct) {
      points += POINTS.correct;
      if (step.kind === 'pest') {
        pestCorrect += 1; // praga: pontos, mas NÃO conta para a carta
      } else {
        quizCorrect += 1;
        const order = unlockOrderFor(phase, player.phase2_plant_id);
        if (quizCorrect % 3 === 0 && quizCorrect <= order.length * 3) {
          points += POINTS.unlock;
          const unlocked = JSON.parse(player.unlocked_cards || '[]');
          const phaseUnlocked = order.filter((id) => unlocked.includes(id));
          if (phaseUnlocked.length < order.length) {
            const nextId = order[phaseUnlocked.length];
            if (!unlocked.includes(nextId)) {
              unlocked.push(nextId);
              await store.updatePlayer(player.id, { unlocked_cards: JSON.stringify(unlocked) });
            }
            unlockedCard = plantById(nextId);
          }
          if (quizCorrect === totals.totalQuiz) points += POINTS.completeAll;
        }
      }
    }

    const isLast = stepIndex === steps.length - 1;
    let finished = null;
    if (isLast) {
      const perfect = quizCorrect === totals.totalQuiz && pestCorrect === totals.totalPests;
      let flowered = 0;
      if (perfect) {
        flowered = 1;
        points += POINTS.flower;
      }
      await store.updateRun(run.id, {
        status: 'finished',
        finished_at: new Date().toISOString(),
        correct_count: quizCorrect,
        quiz_correct: quizCorrect,
        pest_correct: pestCorrect,
        elapsed_seconds: elapsed,
        points,
        perfect: perfect ? 1 : 0,
        flowered,
      });
      const fresh = await store.getPlayerById(player.id);
      // Cupom de 15%: só quem gabaritar as DUAS fases, uma única vez —
      // o prize dispara na fase que fechar o segundo gabarito.
      const prize = perfect && (
        (phase === 1 && fresh.completed_phase2 && !fresh.completed_challenge) ||
        (phase === 2 && fresh.completed_challenge && !fresh.completed_phase2)
      );
      if (phase === 1) {
        const better =
          points > fresh.best_points ||
          (points === fresh.best_points && (fresh.best_time == null || elapsed < fresh.best_time));
        if (better) {
          await store.updatePlayer(player.id, {
            best_correct: quizCorrect, best_time: elapsed, best_points: points,
          });
        }
      } else if (quizCorrect > (fresh.best_correct2 || 0)) {
        await store.updatePlayer(player.id, { best_correct2: quizCorrect });
      }
      const pre = phase === 2 ? 'garden2' : 'garden';
      if (perfect) {
        await store.updatePlayer(player.id, {
          [phase === 2 ? 'completed_phase2' : 'completed_challenge']: 1,
          [`${pre}_flowered`]: 1, [`${pre}_flower_progress`]: 100, [`${pre}_flower_at`]: new Date().toISOString(), [`${pre}_resting`]: 0,
        });
      }
      // Planta morta no orquidário da fase: terminar a fase ganha vaso novo.
      if (fresh[`${pre}_dead`]) {
        await store.updatePlayer(player.id, {
          [`${pre}_dead`]: 0, [`${pre}_dead_cause`]: null, [`${pre}_flowered`]: 0,
          [`${pre}_plant_at`]: new Date().toISOString(),
          [`${pre}_watered_at`]: null, [`${pre}_fed_at`]: null,
          [`${pre}_water_level`]: 100, [`${pre}_fertilizer_level`]: 100,
          [`${pre}_log`]: '[]', [`${pre}_flower_progress`]: 0, [`${pre}_flower_at`]: new Date().toISOString(), [`${pre}_resting`]: 0,
        });
      }
      finished = {
        phase, perfect, flowered: !!flowered, prize,
        prizeCode: prize ? couponCodeFor() : null,
        correctCount: quizCorrect, quizCorrect, pestCorrect,
        ...totals, totalSteps: steps.length,
        points, elapsedSeconds: elapsed,
        wrongAnswers: await wrongAnswersForRun(run),
      };
    } else {
      await store.updateRun(run.id, {
        correct_count: quizCorrect, quiz_correct: quizCorrect,
        pest_correct: pestCorrect, elapsed_seconds: elapsed, points,
      });
    }

    const freshPlayer = await store.getPlayerById(player.id);
    const runStageBefore = Math.min(1 + Math.floor(quizBefore / 3), 4);
    const runStage = Math.min(1 + Math.floor(quizCorrect / 3), 4);
    const stageNow = mascotStage(freshPlayer,
      isLast ? null : { phase, quiz_correct: quizCorrect }, phase);
    return sendJson(res, 200, {
      correct,
      correctIndex: presented.correctIndex,
      explanation: item.explanation,
      phase,
      correctCount: quizCorrect, quizCorrect, pestCorrect,
      points,
      stage: stageNow,
      stageName: STAGE_NAMES[stageNow - 1],
      runStage,
      stageUp: runStage > runStageBefore,
      unlockedCard,
      stepIndex: stepIndex + 1,
      finished,
    });
  }

  return sendJson(res, 404, { error: 'Rota não encontrada.' });
}

// ---------- arquivos estáticos ----------

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

function serveStatic(req, res, pathname) {
  let rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const file = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!file.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    return res.end('Acesso negado.');
  }
  fs.readFile(file, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Não encontrado.');
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  });
}

// ---------- handler (servidor local e função serverless da Vercel) ----------

async function handler(req, res) {
  try {
    const url = new URL(req.url, `http://localhost:${PORT}`);
    if (url.pathname.startsWith('/api/')) {
      await handleApi(req, res, url.pathname);
    } else {
      serveStatic(req, res, url.pathname);
    }
  } catch (e) {
    console.error(e);
    if (!res.headersSent) sendJson(res, 500, { error: 'Erro no servidor. Tente de novo.' });
  }
}

module.exports = handler;
module.exports.BASE_URL = BASE_URL;
