// Verificação de ponta a ponta da versão pública do Desafio Mais Orquídeas.
// Sobe o servidor num banco temporário, cadastra jogadoras de teste, joga
// uma partida perfeita (15 perguntas + 5 pragas), confere cartas, mascote, pontos, ranking,
// regra de replay e o texto de indicar amigos. Não toca no banco real.
// Rodar: node test/verify.js
'use strict';

const { spawn } = require('child_process');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

const DATA = require('../data');

const PORT = 3456;
const BASE_URL = `http://localhost:${PORT}`;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'desafio-teste-'));
const DB = path.join(TMP, 'verify-game.db');

// Mock do Resend: registra os e-mails enviados e responde 200, sem sair
// para a internet. O servidor do jogo aponta para ele por
// RESEND_API_BASE_URL. Nos testes, o código de recuperação é lido do
// e-mail registrado aqui.
let sentEmails = [];
const mockResend = http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => {
    let json = null;
    try { json = JSON.parse(body); } catch (e) { /* corpo não-JSON */ }
    sentEmails.push({ path: req.url, auth: req.headers.authorization, body: json, raw: body });
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ id: 'mock-email-id' }));
  });
});

let passed = 0;
let failed = 0;
function check(name, ok, extra = '') {
  if (ok) { passed++; console.log(`  ✓ ${name}`); }
  else { failed++; console.log(`  ✗ ${name} ${extra}`); }
}

async function reqBase(base, method, p, body, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  const res = await fetch(base + p, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch (e) { /* não-JSON */ }
  return { status: res.status, json, text };
}

async function req(method, p, body, token) {
  return reqBase(BASE_URL, method, p, body, token);
}

async function waitReadyBase(base) {
  for (let i = 0; i < 50; i++) {
    try {
      const r = await fetch(base + '/api/config');
      if (r.ok) return true;
    } catch (e) { /* ainda subindo */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  return false;
}

async function waitReady() {
  return waitReadyBase(BASE_URL);
}

(async () => {
  await new Promise((r) => mockResend.listen(0, r));
  const mockPort = mockResend.address().port;
  const server = spawn('node', ['server.js'], {
    cwd: path.join(__dirname, '..'),
    env: {
      ...process.env,
      PORT: String(PORT),
      PUBLIC_BASE_URL: BASE_URL,
      GAME_DB: DB,
      RESEND_API_KEY: 'test-key',
      RESEND_FROM: 'Desafio Mais Orquídeas <teste@maisorquideas.com.br>',
      RESEND_API_BASE_URL: `http://localhost:${mockPort}`,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let serverLog = '';
  server.stdout.on('data', (d) => { serverLog += d; });
  server.stderr.on('data', (d) => { serverLog += d; });

  const stop = () => { try { server.kill('SIGTERM'); } catch (e) {} };
  process.on('exit', stop);

  try {
    console.log('== Subindo o servidor de teste ==');
    check('servidor responde', await waitReady());

    console.log('== Arquivos estáticos ==');
    const home = await req('GET', '/');
    check('página inicial (200)', home.status === 200 && home.text.includes('Desafio Mais Orquídeas'));
    const img = await req('GET', '/assets/sweet-anniversary-circulo.png');
    check('foto da Sweet Anniversary (200)', img.status === 200);
    const marca = await req('GET', '/assets/marca.jpg');
    check('arte da marca (200)', marca.status === 200);

    console.log('== Config ==');
    const cfg = await req('GET', '/api/config');
    check('baseUrl configurado', cfg.json && cfg.json.baseUrl === BASE_URL, JSON.stringify(cfg.json));

    console.log('== Cadastro e login ==');
    const regA = await req('POST', '/api/auth/register', {
      name: 'Maria Aparecida Teste', phone: '(11) 98765-4321', password: 'teste123',
    });
    check('cadastro da jogadora A (201)', regA.status === 201 && !!regA.json.token, JSON.stringify(regA.json));
    check('telefone normalizado (11 dígitos)', regA.json.player && regA.json.player.phone === '11987654321', regA.json.player && regA.json.player.phone);
    const tokenA = regA.json.token;

    // Telefone com 8 dígitos depois do DDD ganha o 9.
    const regB = await req('POST', '/api/auth/register', {
      name: 'João Teste', phone: '(21) 8765-4321', password: 'teste123',
    });
    check('cadastro com 8 dígitos normaliza com 9', regB.status === 201 && regB.json.player.phone === '21987654321', regB.json.player && regB.json.player.phone);
    const tokenB = regB.json.token;

    const badLogin = await req('POST', '/api/auth/login', { phone: '(11) 98765-4321', password: 'errada' });
    check('senha errada é recusada (401)', badLogin.status === 401);
    const loginB = await req('POST', '/api/auth/login', { phone: '(21) 8765-4321', password: 'teste123' });
    check('login aceita o número sem o 9', loginB.status === 200 && !!loginB.json.token);

    console.log('== Mascote ==');
    const masc = await req('POST', '/api/mascot', { plantId: 'chia' }, tokenA);
    check('escolha da mascote (Chia Lin)', masc.status === 200 && masc.json.mascotPlantId === 'chia', JSON.stringify(masc.json));

    console.log('== Orquidário (cuidados) ==');
    const { DatabaseSync } = require('node:sqlite');
    const setGarden = (sql, params) => {
      const d = new DatabaseSync(DB);
      d.prepare(sql).run(...params);
      d.close();
    };
    const daysAgo = (n) => new Date(Date.now() - n * 86400000).toISOString();
    const me0 = await req('GET', '/api/me', null, tokenA);
    check('orquidário começa saudável, barrinhas cheias (botões ligados até 200%)', me0.json && me0.json.garden && me0.json.garden.state === 'healthy' && me0.json.garden.waterLevel === 100 && me0.json.garden.fertilizerLevel === 100 && me0.json.garden.canWater === true && me0.json.garden.canFeed === true, JSON.stringify(me0.json && me0.json.garden));
    setGarden('UPDATE players SET garden_watered_at = ? WHERE id = ?', [daysAgo(3), regA.json.player.id]);
    const me1 = await req('GET', '/api/me', null, tokenA);
    check('água cai 20% por dia (3 dias = 40%)', me1.json && me1.json.garden && me1.json.garden.waterLevel === 40 && me1.json.garden.canWater === true, JSON.stringify(me1.json && me1.json.garden));
    const water = await req('POST', '/api/garden/water', {}, tokenA);
    check('regar soma +10% de água (40% → 50%)', water.status === 200 && water.json.garden && water.json.garden.waterLevel === 50 && water.json.garden.canWater === true, JSON.stringify(water.json));
    const waterP2 = await req('POST', '/api/garden/water', {}, tokenA);
    check('regar de novo soma mais 10% (50% → 60%)', waterP2.status === 200 && waterP2.json.garden && waterP2.json.garden.waterLevel === 60, JSON.stringify(waterP2.json));
    setGarden('UPDATE players SET garden_fed_at = ? WHERE id = ?', [daysAgo(5), regA.json.player.id]);
    const meP2 = await req('GET', '/api/me', null, tokenA);
    check('adubo cai 10% por dia (5 dias = 50%)', meP2.json && meP2.json.garden && meP2.json.garden.fertilizerLevel === 50 && meP2.json.garden.canFeed === true, JSON.stringify(meP2.json && meP2.json.garden));
    const feed = await req('POST', '/api/garden/feed', {}, tokenA);
    check('adubar soma +20% de adubo (50% → 70%)', feed.status === 200 && feed.json.garden && feed.json.garden.fertilizerLevel === 70 && feed.json.garden.canFeed === true, JSON.stringify(feed.json));
    setGarden('UPDATE players SET garden_watered_at = ?, garden_fed_at = ? WHERE id = ?', [daysAgo(6), new Date().toISOString(), regA.json.player.id]);
    const me3 = await req('GET', '/api/me', null, tokenA);
    check('água zerada murcha a planta', me3.json && me3.json.garden && me3.json.garden.state === 'wilted' && me3.json.garden.waterLevel === 0 && me3.json.garden.fertilizerLevel === 70, JSON.stringify(me3.json && me3.json.garden));
    const water3 = await req('POST', '/api/garden/water', {}, tokenA);
    check('regar a planta murcha recupera ela', water3.status === 200 && water3.json.garden && water3.json.garden.state === 'healthy', JSON.stringify(water3.json));
    const plantsList = await req('GET', '/api/plants');
    const byId = {};
    (plantsList.json || []).forEach((p) => { byId[p.id] = p; });
    check('as 5 plantas têm arte real com 5 estágios', byId.irene && byId.irene.stages && byId.irene.stages.length === 5 && byId.helen && byId.helen.stages && byId.helen.stages.length === 5 && byId.pastoral && byId.pastoral.stages && byId.pastoral.stages.length === 5 && byId.sweet && byId.sweet.stages && byId.sweet.stages.length === 5 && byId.chia && byId.chia.stages && byId.chia.stages.length === 5, JSON.stringify((plantsList.json || []).map((p) => [p.id, p.stages && p.stages.length])));
    check('irene tem murchinha e morta', byId.irene && byId.irene.wilted === '/assets/irene-murchinha.png?v=2' && byId.irene.dead === '/assets/irene-morta.png');
    check('helen, pastoral e sweet têm morta', byId.helen && byId.helen.dead === '/assets/helen-morta.png' && byId.pastoral && byId.pastoral.dead === '/assets/pastoral-morta.png' && byId.sweet && byId.sweet.dead === '/assets/sweet-morta.png');
    check('sweet tem saudável', byId.sweet && byId.sweet.healthy === '/assets/sweet-saudavel.png');
    const stageImg = await req('GET', '/assets/irene-flor.png');
    check('foto do estágio flor da Irene (200)', stageImg.status === 200);
    const deadImg = await req('GET', '/assets/helen-morta.png');
    check('foto da planta morta da Helen (200)', deadImg.status === 200);

    console.log('== Partida perfeita (15 perguntas + 5 pragas) ==');
    const start = await req('POST', '/api/run/start', {}, tokenA);
    check('partida iniciada', start.status === 200 && start.json.stepIndex === 0, JSON.stringify(start.json));

    const runState = await req('GET', '/api/run', null, tokenA);
    check('20 passos na partida', runState.json && runState.json.totalSteps === 20, JSON.stringify(runState.json && runState.json.totalSteps));
    const stepsJson = JSON.stringify(runState.json.steps);
    check('passos não revelam resposta nem explicação', !stepsJson.includes('"correct"') && !stepsJson.includes('explanation'));
    const pestNames = ['cochonilha', 'pulgão', 'lesma', 'ácaro', 'fungo'];
    let pestLeak = false;
    runState.json.steps.forEach((s) => {
      if (s.kind === 'pest') {
        const t = JSON.stringify(s).toLowerCase();
        if (pestNames.some((n) => t.includes(n))) pestLeak = true;
      }
    });
    check('ataques de praga não revelam o nome da praga', !pestLeak);

    const expectedUnlocks = ['helen', 'sweet', 'irene', 'pastoral', 'chia'];
    const seenUnlocks = [];
    const stageUps = [];
    let last = null;
    // A ordem das alternativas é embaralhada por partida: a certa de cada
    // passo é o índice embaralhado, calculado para o id desta partida.
    const runIdA = start.json.runId;
    const stepsA = DATA.buildSteps(1, null, runIdA);
    const correctIdx = (step, i) => {
      const it = step.kind === 'quiz'
        ? DATA.QUESTIONS.find((q) => q.id === step.ref)
        : DATA.PESTS.find((p) => p.id === step.ref);
      return DATA.presentedOptions(it, runIdA, i).correctIndex;
    };
    for (let i = 0; i < stepsA.length; i++) {
      const step = stepsA[i];
      last = await req('POST', '/api/run/answer', { optionIndex: correctIdx(step, i), elapsedSeconds: 30 + i * 3 }, tokenA);
      if (last.status !== 200) { check(`resposta ${i + 1}`, false, JSON.stringify(last.json)); break; }
      if (last.json.unlockedCard) seenUnlocks.push(last.json.unlockedCard.id);
      if (last.json.stageUp) stageUps.push([i, last.json.runStage]);
      if (i === 0) check('primeira resposta certa (+10)', last.json.correct === true && last.json.points === 10, JSON.stringify(last.json));
    }
    check('5 cartas desbloqueadas na ordem', JSON.stringify(seenUnlocks) === JSON.stringify(expectedUnlocks), JSON.stringify(seenUnlocks));
    check('alerta de nível: sobe aos 3, 6 e 9 acertos DE CULTIVO (praga não conta)', JSON.stringify(stageUps) === JSON.stringify([[2, 2], [6, 3], [10, 4]]), JSON.stringify(stageUps));
    check('partida perfeita finalizada', last.json.finished && last.json.finished.perfect === true, JSON.stringify(last.json.finished));
    check('mascote floresceu', last.json.finished && last.json.finished.flowered === true);
    check('pontuação do gabarito = 450', last.json.finished && last.json.finished.points === 450, `pontos=${last.json.finished && last.json.finished.points}`);
    check('gabarito: 15/15 perguntas e 5/5 pragas', last.json.finished && last.json.finished.quizCorrect === 15 && last.json.finished.pestCorrect === 5);

    console.log('== Perfil, ranking e replay ==');
    const me = await req('GET', '/api/me', null, tokenA);
    check('mascote no estágio 5 (Flor)', me.json && me.json.stage === 5, JSON.stringify(me.json && me.json.stage));
    check('gabarito floresce a planta no orquidário', me.json && me.json.garden && me.json.garden.state === 'flowered', JSON.stringify(me.json && me.json.garden));
    check('desafio marcado como concluído', me.json && me.json.player.completedChallenge === true);
    check('5 cartas da fase 1 na coleção', me.json && me.json.player.unlockedCards.length === 5);
    check('Recompensas: gabarito da fase 1 libera Mestre das Cattleyas',
      JSON.stringify(me.json.player.achievements) === JSON.stringify([{
        phase: 1,
        id: 'mestre-das-cattleyas',
        name: 'Mestre das Cattleyas',
        photo: '/assets/mestre-das-cattleyas.jpg',
      }]),
      JSON.stringify(me.json.player.achievements));

    const ranking = await req('GET', '/api/ranking');
    check('ranking mostra a jogadora em 1º', ranking.json && ranking.json.ranking.length === 1 && ranking.json.ranking[0].correct === 15 && ranking.json.ranking[0].name === 'Maria Aparecida Teste', JSON.stringify(ranking.json));
    check('ranking antes da fase 2: só os pontos da fase 1, fase 2 zerada',
      ranking.json.ranking[0].points === 450 && ranking.json.ranking[0].points1 === 450
      && ranking.json.ranking[0].points2 === 0 && ranking.json.ranking[0].correct1 === 15
      && ranking.json.ranking[0].correct2 === 0,
      JSON.stringify(ranking.json.ranking[0]));

    const replay = await req('POST', '/api/run/start', {}, tokenA);
    check('quem gabaritou pode jogar de novo (replay livre)', replay.status === 200, JSON.stringify(replay.json));
    // A ordem das alternativas muda de uma partida para outra: os passos
    // servidos no replay têm que diferir dos da primeira partida em ao
    // menos um passo.
    const replayState = await req('GET', '/api/run', null, tokenA);
    const orderDiffers = runState.json.steps.some((s, i) => JSON.stringify(s.options) !== JSON.stringify(replayState.json.steps[i].options));
    check('alternativas embaralhadas de novo a cada partida', orderDiffers);
    const ranking2 = await req('GET', '/api/ranking');
    check('ranking continua com 1 linha por jogador (melhor partida)', ranking2.json && ranking2.json.ranking.length === 1 && ranking2.json.ranking[0].correct === 15 && ranking2.json.ranking[0].points === 450, JSON.stringify(ranking2.json && ranking2.json.ranking));

    console.log('== Cupom só gabaritando as duas fases ==');
    check('gabarito só da fase 1 NÃO ganha cupom ainda', last.json.finished && last.json.finished.prize === false, JSON.stringify(last.json.finished));
    let last2 = null;
    const runIdReplay = replay.json.runId;
    const stepsReplay = DATA.buildSteps(1, null, runIdReplay);
    for (let i = 0; i < stepsReplay.length; i++) {
      const step = stepsReplay[i];
      const item = step.kind === 'quiz'
        ? DATA.QUESTIONS.find((q) => q.id === step.ref)
        : DATA.PESTS.find((p) => p.id === step.ref);
      const ci = DATA.presentedOptions(item, runIdReplay, i).correctIndex;
      last2 = await req('POST', '/api/run/answer', { optionIndex: ci, elapsedSeconds: 25 + i * 2 }, tokenA);
      if (last2.status !== 200) { check(`replay resposta ${i + 1}`, false, JSON.stringify(last2.json)); break; }
    }
    check('replay com gabarito não ganha cupom novo', last2.json.finished && last2.json.finished.perfect === true && last2.json.finished.prize === false, JSON.stringify(last2.json.finished));
    check('replay com gabarito vale 450 pts como o primeiro', last2.json.finished && last2.json.finished.points === 450, JSON.stringify(last2.json.finished));
    const ranking3 = await req('GET', '/api/ranking');
    // Ranking por pontos e tempo: a melhor partida é a de mais pontos;
    // empatando, a mais rápida. O replay (63s) vence o primeiro gabarito
    // (87s) e vale 450 pts como o primeiro — os bônus de carta (+20) e de
    // completar (+50) valem em toda partida, para os pontos dependerem só
    // do desempenho e um gabarito não valer menos que um 19/20.
    check('ranking por pontos: melhor partida (15/15 em 63s, 450 pts)', ranking3.json && ranking3.json.ranking.length === 1 && ranking3.json.ranking[0].correct === 15 && ranking3.json.ranking[0].time === 63 && ranking3.json.ranking[0].points === 450, JSON.stringify(ranking3.json && ranking3.json.ranking));

    console.log('== Orquidário: planta morre sem cuidado, e volta jogando ==');
    // Murcha momentânea não apaga a flor (Felipão, 2026-12-21): visual
    // murcho enquanto falta água, e regando ela volta florida — sem
    // rebaixar pra botão. A flor só se perde na morte.
    setGarden('UPDATE players SET garden_watered_at = ?, garden_fed_at = ? WHERE id = ?', [daysAgo(6), new Date().toISOString(), regA.json.player.id]);
    const meWilt = await req('GET', '/api/me', null, tokenA);
    check('planta florida murcha sem água (visual murcho, estágio segue Flor)', meWilt.json && meWilt.json.garden && meWilt.json.garden.state === 'wilted' && meWilt.json.garden.flowered === true && meWilt.json.stage === 5, JSON.stringify(meWilt.json && meWilt.json.garden));
    const waterWilt = await req('POST', '/api/garden/water', {}, tokenA);
    check('regar a murcha volta florida (flor não se perde no estresse)', waterWilt.status === 200 && waterWilt.json.garden && waterWilt.json.garden.state === 'flowered' && waterWilt.json.garden.flowerProgress === 100, JSON.stringify(waterWilt.json && waterWilt.json.garden));
    setGarden("UPDATE players SET garden_plant_at = ?, garden_watered_at = NULL, garden_fed_at = NULL, garden_log = '[]', garden_dead = 0 WHERE id = ?", [daysAgo(40), regA.json.player.id]);
    const meDead = await req('GET', '/api/me', null, tokenA);
    check('sem cuidado por 40 dias a planta morre', meDead.json && meDead.json.garden && meDead.json.garden.state === 'dead' && meDead.json.garden.waterLevel === 0 && meDead.json.garden.fertilizerLevel === 0, JSON.stringify(meDead.json && meDead.json.garden));
    const waterDead = await req('POST', '/api/garden/water', {}, tokenA);
    check('planta morta não aceita rega', waterDead.status === 400, JSON.stringify(waterDead.json));
    // Terminar uma partida ganha um vaso novo.
    const start3 = await req('POST', '/api/run/start', {}, tokenA);
    let last3 = null;
    const steps3 = DATA.buildSteps(1, null, start3.json.runId);
    for (let i = 0; i < steps3.length; i++) {
      const step = steps3[i];
      const item = step.kind === 'quiz'
        ? DATA.QUESTIONS.find((q) => q.id === step.ref)
        : DATA.PESTS.find((p) => p.id === step.ref);
      const ci = DATA.presentedOptions(item, start3.json.runId, i).correctIndex;
      last3 = await req('POST', '/api/run/answer', { optionIndex: ci, elapsedSeconds: 20 + i }, tokenA);
      if (last3.status !== 200) { check(`nova partida resposta ${i + 1}`, false, JSON.stringify(last3.json)); break; }
    }
    check('terceira partida terminada', last3.json && last3.json.finished && last3.json.finished.perfect === true);
    const meNew = await req('GET', '/api/me', null, tokenA);
    check('terminar a fase ganha um vaso novo (saudável, 100/100)', meNew.json && meNew.json.garden && meNew.json.garden.state === 'healthy' && meNew.json.garden.waterLevel === 100 && meNew.json.garden.fertilizerLevel === 100, JSON.stringify(meNew.json && meNew.json.garden));

    console.log('== Resposta errada ensina ==');
    await req('POST', '/api/mascot', { plantId: 'helen' }, tokenB);
    const startB = await req('POST', '/api/run/start', {}, tokenB);
    const stepsB = DATA.buildSteps(1, null, startB.json.runId);
    const firstQB = DATA.QUESTIONS.find((q) => q.id === stepsB[0].ref);
    const wrongIdx = (DATA.presentedOptions(firstQB, startB.json.runId, 0).correctIndex + 1) % 4;
    const wrong = await req('POST', '/api/run/answer', { optionIndex: wrongIdx, elapsedSeconds: 12 }, tokenB);
    check('resposta errada: 0 pontos e explicação', wrong.json.correct === false && wrong.json.points === 0 && wrong.json.explanation === firstQB.explanation, JSON.stringify(wrong.json));

    console.log('== Revisão das erradas no resultado ==');
    // A jogadora B já errou a pergunta 1. Erra também o ataque p1 (passo 3)
    // e a pergunta 10 (passo 12); acerta o resto.
    const runIdB = startB.json.runId;
    const wrongStepsB = [3, 12];
    const correctIdxB = (step, i) => {
      const item = step.kind === 'quiz'
        ? DATA.QUESTIONS.find((q) => q.id === step.ref)
        : DATA.PESTS.find((p) => p.id === step.ref);
      return DATA.presentedOptions(item, runIdB, i).correctIndex;
    };
    let lastB = null;
    for (let i = 1; i < stepsB.length; i++) {
      const step = stepsB[i];
      const ci = correctIdxB(step, i);
      const oi = wrongStepsB.includes(i) ? (ci + 1) % 4 : ci;
      lastB = await req('POST', '/api/run/answer', { optionIndex: oi, elapsedSeconds: 10 + i }, tokenB);
      if (lastB.status !== 200) { check(`partida B resposta ${i + 1}`, false, JSON.stringify(lastB.json)); break; }
    }
    // 13 perguntas + 4 pragas: 170 + 4 cartas x 20 = 250 pts (praga não conta p/ carta).
    check('partida B terminada (13/15 perguntas, 4/5 pragas, 250 pts)', lastB.json.finished && lastB.json.finished.quizCorrect === 13 && lastB.json.finished.pestCorrect === 4 && lastB.json.finished.points === 250, JSON.stringify(lastB.json.finished));
    const wrongB = lastB.json.finished && lastB.json.finished.wrongAnswers;
    check('resultado traz as 3 erradas', Array.isArray(wrongB) && wrongB.length === 3, JSON.stringify(wrongB));
    const q1 = firstQB;
    const p1 = DATA.PESTS[0];
    const q10 = DATA.QUESTIONS.find((q) => q.id === stepsB[12].ref);
    const presentedQ1 = DATA.presentedOptions(q1, runIdB, 0);
    check('errada 1: pergunta, resposta dada, certa e explicação', wrongB && wrongB[0].kind === 'quiz' && wrongB[0].question === q1.question && wrongB[0].yourAnswer === presentedQ1.options[(presentedQ1.correctIndex + 1) % 4] && wrongB[0].correctAnswer === presentedQ1.options[presentedQ1.correctIndex] && wrongB[0].explanation === q1.explanation, JSON.stringify(wrongB && wrongB[0]));
    check('errada 2: ataque mostra só o sintoma, explicação revela a praga', wrongB && wrongB[1].kind === 'pest' && wrongB[1].question === p1.question && wrongB[1].explanation === p1.explanation, JSON.stringify(wrongB && wrongB[1]));
    check('errada 3: pergunta sorteada do passo 12', wrongB && wrongB[2].question === q10.question, JSON.stringify(wrongB && wrongB[2]));
    const meB = await req('GET', '/api/me', null, tokenB);
    check('depois de atualizar, /api/me traz o último resultado com as erradas', meB.json && meB.json.lastResult && meB.json.lastResult.correctCount === 13 && meB.json.lastResult.points === 250 && Array.isArray(meB.json.lastResult.wrongAnswers) && meB.json.lastResult.wrongAnswers.length === 3, JSON.stringify(meB.json && meB.json.lastResult));

    console.log('== Posição no ranking na tela inicial ==');
    const meA = await req('GET', '/api/me', null, tokenA);
    // A melhor partida da A é a terceira (gabarito em 39s, na seção do
    // orquidário); o ranking é por pontos e, empatando, pelo menor tempo.
    check('jogadora A: 1º lugar, 450 pts em 0:39', meA.json && meA.json.ranking && meA.json.ranking.rank === 1 && meA.json.ranking.points === 450 && meA.json.ranking.time === 39, JSON.stringify(meA.json && meA.json.ranking));
    check('jogadora B: 2º lugar, 250 pts em 0:29', meB.json && meB.json.ranking && meB.json.ranking.rank === 2 && meB.json.ranking.points === 250 && meB.json.ranking.time === 29, JSON.stringify(meB.json && meB.json.ranking));
    const regE = await req('POST', '/api/auth/register', { name: 'Sem Partida', phone: '(31) 98765-4321', password: 'teste123' });
    check('cadastro da jogadora E (sem partida)', regE.status === 201, JSON.stringify(regE.json));
    const meE = await req('GET', '/api/me', null, regE.json.token);
    check('sem partida terminada: sem ranking e sem último resultado', meE.json && meE.json.ranking === null && meE.json.lastResult === null, JSON.stringify({ ranking: meE.json && meE.json.ranking, lastResult: meE.json && meE.json.lastResult }));
    check('tela inicial tem a posição no ranking, desistir, rever erradas e minha conta', home.text.includes('id="home-rank"') && home.text.includes('id="btn-abandon"') && home.text.includes('id="btn-last-result"') && home.text.includes('id="btn-account"') && home.text.includes('id="forgot-box"') && home.text.includes('O que você errou'));
    const appJs2 = await req('GET', '/app.js');
    check('app.js mostra a posição no ranking e a revisão das erradas', appJs2.status === 200 && appJs2.text.includes('Você está em') && appJs2.text.includes('lugar no ranking') && appJs2.text.includes('Você ainda não está no ranking') && appJs2.text.includes('result-wrong'));

    console.log('== Orquidário virtual (visão) ==');
    check('orquidário virtual na inicial, sem botão dele no menu (Felipão, 2026-12-21)', !home.text.includes('id="btn-garden"') && home.text.includes('Meu orquidário virtual') && home.text.includes('id="screen-garden"') && home.text.includes('id="garden-grid"'));
    check('sem botões Jogar Fase 1/2: entrada pelo mapinha clicável', !home.text.includes('id="btn-play"') && !home.text.includes('id="btn-play2"') && home.text.includes('Toque numa fase do mapinha para jogar') && appJs2.text.includes('openPhase') && appJs2.text.includes('data-phase') && appJs2.text.includes('Toque para jogar'));
    check('mapinha fase 2 personalizado com Coelogyne; bancada limpa sem nome/barrinha (Felipão, 2026-12-21)', appJs2.text.includes('trail-cluster-coelogyne') && !appJs2.text.includes('bench-pot-name') && !appJs2.text.includes('bench-flower'));
    check('app.js renderiza a visão do orquidário (grade, pronta para vários vasos)', appJs2.text.includes('renderGardenView') && appJs2.text.includes('garden-grid') && appJs2.text.includes('bench-pot'));
    // Detalhe da planta (Mestre, 2026-12-09): a bancada mostra só o vaso;
    // tocar nele abre o detalhe com nome, estágio, barrinhas e botões.
    check('tocar no vaso abre o detalhe da planta (nome, barrinhas e botões)', appJs2.text.includes('openPlantDetail') && appJs2.text.includes('plant-modal') && appJs2.text.includes('renderPlantDetail') && appJs2.text.includes('gardenStatusText(g)'));
    check('visão usa a arte de estágio e o estado do jardim (murchinha/morta; nome só no detalhe ao clicar)', appJs2.text.includes('gardenPlantHTML(plant, stage, g)') && appJs2.text.includes('renderHomeGarden') && appJs2.text.includes('home-garden-grid') && appJs2.text.includes('gardenStatusText(g)') && appJs2.text.includes('openPlantDetail(ph)') && !home.text.includes('home-garden-care'));

    console.log('== Animação de regar/adubar ==');
    check('app.js tem a animação de cuidado (gotas e grânulos)', appJs2.text.includes('playCareAnimation') && appJs2.text.includes('fx-drop') && appJs2.text.includes('fx-granule') && appJs2.text.includes('💧'));
    const styleCss = await req('GET', '/style.css');
    check('style.css tem a animação de queda (fx-fall)', styleCss.status === 200 && styleCss.text.includes('@keyframes fx-fall') && styleCss.text.includes('.care-fx'));

    console.log('== Excesso de água e adubo ==');
    // A jogadora A acabou de ganhar um vaso novo (100/100, saudável).
    // Regar soma +10% por clique e o nível pode passar de 100%.
    const w1 = await req('POST', '/api/garden/water', {}, tokenA);
    check('regar com a barrinha cheia soma +10% (100% → 110%)', w1.status === 200 && w1.json.garden && w1.json.garden.waterLevel === 110 && w1.json.garden.state === 'healthy' && w1.json.garden.canWater === true, JSON.stringify(w1.json && w1.json.garden));
    let lastW = w1;
    for (let i = 0; i < 3; i++) {
      lastW = await req('POST', '/api/garden/water', {}, tokenA);
    }
    check('110–140% continua saudável', lastW.status === 200 && lastW.json.garden && lastW.json.garden.waterLevel === 140 && lastW.json.garden.state === 'healthy', JSON.stringify(lastW.json && lastW.json.garden));
    const w150 = await req('POST', '/api/garden/water', {}, tokenA);
    check('150% de água: planta quase morta (em risco)', w150.status === 200 && w150.json.garden && w150.json.garden.waterLevel === 150 && w150.json.garden.state === 'atrisk' && w150.json.garden.canWater === true, JSON.stringify(w150.json && w150.json.garden));
    // A planta quase morta se recupera sozinha quando a água baixa.
    setGarden('UPDATE players SET garden_watered_at = ? WHERE id = ?', [daysAgo(1), regA.json.player.id]);
    const meAtRisk = await req('GET', '/api/me', null, tokenA);
    check('1 dia depois a água baixou para 130% e a planta se recuperou', meAtRisk.json && meAtRisk.json.garden && meAtRisk.json.garden.waterLevel === 130 && meAtRisk.json.garden.state === 'healthy', JSON.stringify(meAtRisk.json && meAtRisk.json.garden));
    // Leva a água até 200% e a planta morre por excesso.
    let lastW2 = null;
    for (let i = 0; i < 7; i++) {
      lastW2 = await req('POST', '/api/garden/water', {}, tokenA);
    }
    check('200% de água: planta morre por excesso', lastW2.status === 200 && lastW2.json.garden && lastW2.json.garden.waterLevel === 200 && lastW2.json.garden.state === 'dead' && lastW2.json.garden.deadCause === 'excess', JSON.stringify(lastW2.json && lastW2.json.garden));
    const waterDeadEx = await req('POST', '/api/garden/water', {}, tokenA);
    check('planta morta por excesso não aceita rega', waterDeadEx.status === 400, JSON.stringify(waterDeadEx.json));
    const meDeadEx = await req('GET', '/api/me', null, tokenA);
    check('morte por excesso fica registrada (causa excess)', meDeadEx.json && meDeadEx.json.garden && meDeadEx.json.garden.state === 'dead' && meDeadEx.json.garden.deadCause === 'excess', JSON.stringify(meDeadEx.json && meDeadEx.json.garden));
    // Vaso novo via banco: zera a morte e volta os níveis para 100%.
    setGarden("UPDATE players SET garden_plant_at = ?, garden_watered_at = NULL, garden_fed_at = NULL, garden_log = '[]', garden_dead = 0, garden_dead_cause = NULL, garden_water_level = 100, garden_fertilizer_level = 100 WHERE id = ?", [new Date().toISOString(), regA.json.player.id]);
    const meFresh = await req('GET', '/api/me', null, tokenA);
    check('vaso novo (100/100, saudável)', meFresh.json && meFresh.json.garden && meFresh.json.garden.state === 'healthy' && meFresh.json.garden.waterLevel === 100 && meFresh.json.garden.fertilizerLevel === 100, JSON.stringify(meFresh.json && meFresh.json.garden));
    // Só o adubo em 150% (água em 100%): quase morta, não morta.
    setGarden('UPDATE players SET garden_fertilizer_level = ?, garden_fed_at = ? WHERE id = ?', [150, new Date().toISOString(), regA.json.player.id]);
    const meFeed150 = await req('GET', '/api/me', null, tokenA);
    check('só o adubo em 150%: quase morta, não morta', meFeed150.json && meFeed150.json.garden && meFeed150.json.garden.fertilizerLevel === 150 && meFeed150.json.garden.waterLevel === 100 && meFeed150.json.garden.state === 'atrisk', JSON.stringify(meFeed150.json && meFeed150.json.garden));
    setGarden('UPDATE players SET garden_fertilizer_level = ?, garden_fed_at = ? WHERE id = ?', [100, new Date().toISOString(), regA.json.player.id]);
    // Água em 150% (5 regas) e adubo em 130%: quase morta, não morta.
    for (let i = 0; i < 5; i++) await req('POST', '/api/garden/water', {}, tokenA);
    setGarden('UPDATE players SET garden_fertilizer_level = ?, garden_fed_at = ? WHERE id = ?', [130, new Date().toISOString(), regA.json.player.id]);
    const meBoth = await req('GET', '/api/me', null, tokenA);
    check('água 150% e adubo 130%: quase morta, não morta', meBoth.json && meBoth.json.garden && meBoth.json.garden.waterLevel === 150 && meBoth.json.garden.fertilizerLevel === 130 && meBoth.json.garden.state === 'atrisk', JSON.stringify(meBoth.json && meBoth.json.garden));
    const feedBoth = await req('POST', '/api/garden/feed', {}, tokenA);
    check('adubo em 150% com a água em 150%: planta morre', feedBoth.status === 200 && feedBoth.json.garden && feedBoth.json.garden.waterLevel === 150 && feedBoth.json.garden.fertilizerLevel === 150 && feedBoth.json.garden.state === 'dead' && feedBoth.json.garden.deadCause === 'excess', JSON.stringify(feedBoth.json && feedBoth.json.garden));
    // Cliente: barrinha amarela/vermelha, aviso de excesso e botão com incremento.
    check('app.js tem a cor da barrinha, o aviso de excesso e o incremento no botão', appJs2.text.includes('barClass') && appJs2.text.includes("'warn'") && appJs2.text.includes("'over'") && appJs2.text.includes('Excesso de água') && appJs2.text.includes('Regar (+${phase === 2 ? 20 : 10}%)') && appJs2.text.includes('Adubar (+20%)'));
    check('style.css tem amarelo e vermelho para a barrinha de excesso', styleCss.text.includes('.warn') && styleCss.text.includes('.over') && styleCss.text.includes('#ffc107') && styleCss.text.includes('#e53935'));
    // Cliente: o visual de murcha no 'atrisk' vale para TODAS as plantas
    // (Mestre, 2026-12-09) — a Irene usa a foto de murchinha; Helen,
    // Pastoral, Sweet e Chia (sem foto de murchinha) usam o tratamento
    // de murcha na foto do estágio. Avalia a função de verdade, com os
    // dados reais das plantas (a mesma função alimenta a tela inicial e
    // a visão "Meu orquidário virtual").
    const fnStart = appJs2.text.indexOf('function gardenPlantHTML(plant, stage, garden) {');
    const fnEnd = appJs2.text.indexOf('\n}\n', fnStart);
    const gardenPlantHTML = new Function('mascotSVG', `${appJs2.text.slice(fnStart, fnEnd + 3)}; return gardenPlantHTML;`)(() => '<svg/>');
    const atriskGarden = { state: 'atrisk', waterLevel: 150, fertilizerLevel: 100 };
    const wiltedGarden = { state: 'wilted', waterLevel: 0, fertilizerLevel: 70 };
    const atriskFlowered = { state: 'atrisk', flowered: true, waterLevel: 151, fertilizerLevel: 100 };
    const wiltedFlowered = { state: 'wilted', flowered: true, waterLevel: 0, fertilizerLevel: 70 };
    const healthyGarden = { state: 'healthy', waterLevel: 80, fertilizerLevel: 80 };
    const deadGarden = { state: 'dead', deadCause: 'excess', waterLevel: 200, fertilizerLevel: 100 };
    const floweredGarden = { state: 'flowered', waterLevel: 90, fertilizerLevel: 90 };
    const noWiltPhoto = ['helen', 'sweet', 'pastoral', 'chia'];
    // Felipão, 2026-12-21: murcha e morta = só o vegetal, sem flor;
    // a flor com a cor bonita só aparece saudável e florida.
    const allCattleya = [...noWiltPhoto, 'irene'];
    check('florida em excesso 150%: murcha só vegetal, sem flor', allCattleya.every((id) => {
      const h = gardenPlantHTML(byId[id], 5, atriskFlowered);
      return h.includes(byId[id].wilted) && !h.includes(byId[id].stages[4]) && !h.includes('morta');
    }));
    check('florida murcha por falta: murcha só vegetal, sem flor', allCattleya.every((id) => {
      const h = gardenPlantHTML(byId[id], 5, wiltedFlowered);
      return h.includes(byId[id].wilted) && !h.includes(byId[id].stages[4]);
    }));
    check('murcha sem floração: vegetal murcho sem flor', allCattleya.every((id) => {
      const h = gardenPlantHTML(byId[id], 3, wiltedGarden);
      return h.includes(byId[id].wilted) && !h.includes(byId[id].stages[4]);
    }));
    check('excesso sem floração: vegetal murcho sem flor', allCattleya.every((id) => {
      const h = gardenPlantHTML(byId[id], 4, atriskGarden);
      return h.includes(byId[id].wilted) && !h.includes(byId[id].stages[4]);
    }));
    check('planta saudável não leva o tratamento de murcha', noWiltPhoto.every((id) => {
      const h = gardenPlantHTML(byId[id], 3, healthyGarden);
      return !h.includes('wilted-fx') && h.includes(byId[id].stages[2]);
    }));
    check('planta morta continua mostrando a foto de morta (sem wilted-fx)', noWiltPhoto.every((id) => {
      const h = gardenPlantHTML(byId[id], 3, deadGarden);
      return h.includes('morta') && !h.includes('wilted-fx');
    }));
    check('planta florida não leva o tratamento de murcha', noWiltPhoto.every((id) => {
      const h = gardenPlantHTML(byId[id], 3, floweredGarden);
      return !h.includes('wilted-fx') && h.includes(byId[id].stages[4]);
    }));
    check('sem filtro cinza de murcha no CSS (arte murcha de verdade)', !styleCss.text.includes('wilted-fx') && !styleCss.text.includes('grayscale(90%)'));

    console.log('== Desistir da rodada ==');
    const regC = await req('POST', '/api/auth/register', {
      name: 'Catarina Teste', phone: '(41) 98765-4321', password: 'teste123', email: 'catarina@exemplo.com',
    });
    check('cadastro com e-mail (201) e e-mail no perfil', regC.status === 201 && regC.json.player.email === 'catarina@exemplo.com', JSON.stringify(regC.json && regC.json.player));
    const tokenC = regC.json.token;
    const badEmailReg = await req('POST', '/api/auth/register', {
      name: 'Email Ruim', phone: '(51) 98765-4321', password: 'teste123', email: 'nao-e-email',
    });
    check('cadastro com e-mail inválido é recusado (400)', badEmailReg.status === 400, JSON.stringify(badEmailReg.json));
    await req('POST', '/api/mascot', { plantId: 'helen' }, tokenC);
    const startC = await req('POST', '/api/run/start', {}, tokenC);
    check('partida C iniciada', startC.status === 200 && startC.json.stepIndex === 0, JSON.stringify(startC.json));
    const stepsC = DATA.buildSteps(1, null, startC.json.runId);
    for (let i = 0; i < 2; i++) {
      const step = stepsC[i];
      const item = DATA.QUESTIONS.find((q) => q.id === step.ref);
      const ci = DATA.presentedOptions(item, startC.json.runId, i).correctIndex;
      const a = await req('POST', '/api/run/answer', { optionIndex: ci, elapsedSeconds: 5 + i }, tokenC);
      check(`partida C resposta ${i + 1}`, a.status === 200, JSON.stringify(a.json));
    }
    const abandon = await req('POST', '/api/run/abandon', {}, tokenC);
    check('desistir da rodada (200)', abandon.status === 200 && abandon.json.ok === true, JSON.stringify(abandon.json));
    const meC = await req('GET', '/api/me', null, tokenC);
    check('depois de desistir: sem partida ativa, sem resultado, sem ranking', meC.json && meC.json.activeRun === null && meC.json.lastResult === null && meC.json.ranking === null, JSON.stringify({ activeRun: meC.json && meC.json.activeRun, lastResult: meC.json && meC.json.lastResult, ranking: meC.json && meC.json.ranking }));
    check('desistir não muda cartas nem best marks', meC.json && meC.json.player.unlockedCards.length === 0 && meC.json.player.bestPoints === 0 && meC.json.player.bestCorrect === 0, JSON.stringify(meC.json && meC.json.player));
    check('desistir não mexe no orquidário (continua saudável)', meC.json && meC.json.garden && meC.json.garden.state === 'healthy', JSON.stringify(meC.json && meC.json.garden));
    const rankingAfterAbandon = await req('GET', '/api/ranking');
    check('desistir não entra no ranking (só A e B)', rankingAfterAbandon.json && rankingAfterAbandon.json.ranking.length === 2, JSON.stringify(rankingAfterAbandon.json && rankingAfterAbandon.json.ranking));
    const abandonAgain = await req('POST', '/api/run/abandon', {}, tokenC);
    check('desistir sem partida em andamento é recusado (400)', abandonAgain.status === 400, JSON.stringify(abandonAgain.json));
    const startC2 = await req('POST', '/api/run/start', {}, tokenC);
    check('depois de desistir dá para começar uma partida nova', startC2.status === 200 && startC2.json.stepIndex === 0 && startC2.json.runId !== startC.json.runId, JSON.stringify(startC2.json));

    console.log('== Trocar de fase sem bloqueio indevido (Felipão, 2026-12-21) ==');
    const regTroca = await req('POST', '/api/auth/register', {
      name: 'Davi Teste', phone: '(85) 98765-4321', password: 'teste123',
    });
    const tokenTroca = regTroca.json.token;
    await req('POST', '/api/mascot', { plantId: 'chia' }, tokenTroca);
    await req('POST', '/api/phase2/plant', { plantId: 'flaccida' }, tokenTroca);
    // Partida zerada na Fase 1 (só tocou no mapinha) não bloqueia a Fase 2.
    const startTroca1 = await req('POST', '/api/run/start', { phase: 1 }, tokenTroca);
    check('partida D fase 1 zerada iniciada', startTroca1.status === 200 && startTroca1.json.stepIndex === 0, JSON.stringify(startTroca1.json));
    const startTroca2 = await req('POST', '/api/run/start', { phase: 2 }, tokenTroca);
    check('partida zerada na outra fase não bloqueia trocar (200)', startTroca2.status === 200 && startTroca2.json.phase === 2, JSON.stringify(startTroca2.json));
    // Com progresso de verdade na Fase 2, trocar devolve 409 com código
    // pra tela oferecer desistir ali mesmo.
    const stepsTroca2 = DATA.buildSteps(2, 'flaccida', startTroca2.json.runId);
    const itemTroca2 = stepsTroca2[0].kind === 'quiz'
      ? DATA.PHASE2_QUESTIONS.find((q) => q.id === stepsTroca2[0].ref)
      : DATA.PHASE2_PESTS.find((p) => p.id === stepsTroca2[0].ref);
    await req('POST', '/api/run/answer', { optionIndex: DATA.presentedOptions(itemTroca2, startTroca2.json.runId, 0).correctIndex, elapsedSeconds: 5 }, tokenTroca);
    const blockedTroca = await req('POST', '/api/run/start', { phase: 1 }, tokenTroca);
    check('partida com progresso na outra fase: 409 active_run_other_phase', blockedTroca.status === 409 && blockedTroca.json.error === 'active_run_other_phase' && blockedTroca.json.activePhase === 2 && blockedTroca.json.stepIndex === 1, JSON.stringify(blockedTroca.json));
    // Desistindo, joga a outra fase; terminando a Fase 1, a Fase 2 abre direto.
    await req('POST', '/api/run/abandon', {}, tokenTroca);
    const startTroca3 = await req('POST', '/api/run/start', { phase: 1 }, tokenTroca);
    check('depois de desistir, fase 1 abre', startTroca3.status === 200 && startTroca3.json.phase === 1, JSON.stringify(startTroca3.json));
    let lastTroca = null;
    const stepsTroca3 = DATA.buildSteps(1, null, startTroca3.json.runId);
    for (let i = 0; i < stepsTroca3.length; i++) {
      const step = stepsTroca3[i];
      const item = step.kind === 'quiz'
        ? DATA.QUESTIONS.find((q) => q.id === step.ref)
        : DATA.PESTS.find((p) => p.id === step.ref);
      lastTroca = await req('POST', '/api/run/answer', { optionIndex: (DATA.presentedOptions(item, startTroca3.json.runId, i).correctIndex + 1) % 4, elapsedSeconds: 5 + i }, tokenTroca);
      if (lastTroca.status !== 200) { check(`partida D resposta ${i + 1}`, false, JSON.stringify(lastTroca.json)); break; }
    }
    check('partida D fase 1 terminada', lastTroca.json.finished && lastTroca.json.finished.perfect === false, JSON.stringify(lastTroca.json.finished));
    const startTroca4 = await req('POST', '/api/run/start', { phase: 2 }, tokenTroca);
    check('terminou a fase 1 → joga a fase 2 direto (200)', startTroca4.status === 200 && startTroca4.json.phase === 2 && startTroca4.json.stepIndex === 0, JSON.stringify(startTroca4.json));
    check('app.js oferece desistir ao trocar de fase', appJs2.text.includes('active_run_other_phase') && appJs2.text.includes('Desistir dela e jogar a Fase'));

    console.log('== Aviso de ultrapassagem no ranking ==');
    // A jogadora B está em 2º (250 pts). Abrir o jogo grava a posição vista.
    const meB1 = await req('GET', '/api/me', null, tokenB);
    check('primeira abertura: sem aviso (sem posição anterior)', meB1.json && meB1.json.overtake === null && meB1.json.ranking && meB1.json.ranking.rank === 2, JSON.stringify(meB1.json && { overtake: meB1.json.overtake, ranking: meB1.json.ranking }));
    // A jogadora C termina uma partida perfeita (450 pts) e passa a B.
    let lastC = null;
    const stepsC2 = DATA.buildSteps(1, null, startC2.json.runId);
    for (let i = 0; i < stepsC2.length; i++) {
      const step = stepsC2[i];
      const item = step.kind === 'quiz'
        ? DATA.QUESTIONS.find((q) => q.id === step.ref)
        : DATA.PESTS.find((p) => p.id === step.ref);
      const ci = DATA.presentedOptions(item, startC2.json.runId, i).correctIndex;
      lastC = await req('POST', '/api/run/answer', { optionIndex: ci, elapsedSeconds: 600 + i }, tokenC);
      if (lastC.status !== 200) { check(`partida C resposta ${i + 1}`, false, JSON.stringify(lastC.json)); break; }
    }
    check('partida C terminada (gabarito, 450 pts)', lastC.json.finished && lastC.json.finished.perfect === true && lastC.json.finished.points === 450, JSON.stringify(lastC.json.finished));
    const meB2 = await req('GET', '/api/me', null, tokenB);
    check('B foi ultrapassada: aviso de 2º para 3º', meB2.json && meB2.json.overtake && meB2.json.overtake.from === 2 && meB2.json.overtake.to === 3 && meB2.json.ranking && meB2.json.ranking.rank === 3, JSON.stringify(meB2.json && { overtake: meB2.json.overtake, ranking: meB2.json.ranking }));
    const meB3 = await req('GET', '/api/me', null, tokenB);
    check('aviso aparece uma vez só (segunda abertura sem aviso)', meB3.json && meB3.json.overtake === null, JSON.stringify(meB3.json && meB3.json.overtake));
    // Melhorar a posição não mostra aviso.
    const startB2 = await req('POST', '/api/run/start', {}, tokenB);
    let lastB2 = null;
    const stepsB2 = DATA.buildSteps(1, null, startB2.json.runId);
    for (let i = 0; i < stepsB2.length; i++) {
      const step = stepsB2[i];
      const item = step.kind === 'quiz'
        ? DATA.QUESTIONS.find((q) => q.id === step.ref)
        : DATA.PESTS.find((p) => p.id === step.ref);
      const ci = DATA.presentedOptions(item, startB2.json.runId, i).correctIndex;
      lastB2 = await req('POST', '/api/run/answer', { optionIndex: ci, elapsedSeconds: 5 + i }, tokenB);
      if (lastB2.status !== 200) { check(`replay B resposta ${i + 1}`, false, JSON.stringify(lastB2.json)); break; }
    }
    check('replay B: gabarito em 24s', lastB2.json.finished && lastB2.json.finished.perfect === true && lastB2.json.finished.points === 450, JSON.stringify(lastB2.json.finished));
    const meB4 = await req('GET', '/api/me', null, tokenB);
    check('melhorar a posição não mostra aviso (B em 1º)', meB4.json && meB4.json.overtake === null && meB4.json.ranking && meB4.json.ranking.rank === 1, JSON.stringify(meB4.json && { overtake: meB4.json.overtake, ranking: meB4.json.ranking }));
    check('sem posição no ranking não há aviso', meE.json && meE.json.overtake === null, JSON.stringify(meE.json && meE.json.overtake));
    check('tela inicial tem o aviso de ultrapassagem (dispensável)', home.text.includes('id="home-overtake"') && home.text.includes('Entendi, vou jogar de novo!'));
    check('app.js mostra o aviso com a posição anterior e a atual', appJs2.text.includes('Você foi ultrapassado') && appJs2.text.includes('recuperar sua posição'));

    console.log('== Trocar senha (logado) ==');
    const changeWrong = await req('POST', '/api/change-password', { currentPassword: 'errada', newPassword: 'novasenha', confirmPassword: 'novasenha' }, tokenB);
    check('senha atual errada é recusada (401)', changeWrong.status === 401, JSON.stringify(changeWrong.json));
    const changeShort = await req('POST', '/api/change-password', { currentPassword: 'teste123', newPassword: 'abc', confirmPassword: 'abc' }, tokenB);
    check('senha nova curta é recusada (400)', changeShort.status === 400, JSON.stringify(changeShort.json));
    const changeMismatch = await req('POST', '/api/change-password', { currentPassword: 'teste123', newPassword: 'novasenha', confirmPassword: 'outra' }, tokenB);
    check('confirmação diferente é recusada (400)', changeMismatch.status === 400, JSON.stringify(changeMismatch.json));
    const changeOk = await req('POST', '/api/change-password', { currentPassword: 'teste123', newPassword: 'novasenha', confirmPassword: 'novasenha' }, tokenB);
    check('troca de senha (200)', changeOk.status === 200 && changeOk.json.ok === true, JSON.stringify(changeOk.json));
    const loginNew = await req('POST', '/api/auth/login', { phone: '(21) 8765-4321', password: 'novasenha' });
    check('login com a senha nova funciona', loginNew.status === 200 && !!loginNew.json.token, JSON.stringify(loginNew.json));
    const loginOld = await req('POST', '/api/auth/login', { phone: '(21) 8765-4321', password: 'teste123' });
    check('senha antiga não entra mais (401)', loginOld.status === 401, JSON.stringify(loginOld.json));

    console.log('== E-mail da conta ==');
    const regD = await req('POST', '/api/auth/register', {
      name: 'Daniela Teste', phone: '(61) 98765-4321', password: 'teste123', email: 'daniela@exemplo.com',
    });
    check('cadastro da jogadora D com e-mail', regD.status === 201 && regD.json.player.email === 'daniela@exemplo.com', JSON.stringify(regD.json && regD.json.player));
    const tokenD = regD.json.token;
    const badEmail = await req('POST', '/api/email', { email: 'nao-e-email' }, tokenD);
    check('trocar e-mail para um inválido é recusado (400)', badEmail.status === 400, JSON.stringify(badEmail.json));
    const emailOk = await req('POST', '/api/email', { email: 'daniela-nova@exemplo.com' }, tokenD);
    check('trocar e-mail (200)', emailOk.status === 200 && emailOk.json.email === 'daniela-nova@exemplo.com', JSON.stringify(emailOk.json));
    const meD = await req('GET', '/api/me', null, tokenD);
    check('/api/me mostra o e-mail novo', meD.json && meD.json.player.email === 'daniela-nova@exemplo.com', JSON.stringify(meD.json && meD.json.player));

    console.log('== Recuperação de senha por e-mail ==');
    // Jogadora B não tem e-mail: resposta genérica e nenhum e-mail enviado.
    const forgotB = await req('POST', '/api/forgot-password', { phone: '(21) 8765-4321' });
    check('sem e-mail cadastrado: resposta genérica (200) e nenhum e-mail', forgotB.status === 200 && forgotB.json.ok === true && sentEmails.length === 0, JSON.stringify(forgotB.json));
    const forgotC = await req('POST', '/api/forgot-password', { phone: '(41) 98765-4321' });
    check('pedido de código (200)', forgotC.status === 200 && forgotC.json.ok === true, JSON.stringify(forgotC.json));
    check('1 e-mail enviado para a Catarina, com remetente e assunto', sentEmails.length === 1 && sentEmails[0].body && JSON.stringify(sentEmails[0].body.to) === JSON.stringify(['catarina@exemplo.com']) && sentEmails[0].body.from === 'Desafio Mais Orquídeas <teste@maisorquideas.com.br>' && /código/i.test(sentEmails[0].body.subject || ''), JSON.stringify(sentEmails[0]));
    const codeMatch = (sentEmails[0].body.text || '').match(/\b(\d{6})\b/);
    check('e-mail traz um código de 6 números', !!codeMatch, sentEmails[0].body && sentEmails[0].body.text);
    const codeC = codeMatch[1];
    const resetWrong = await req('POST', '/api/reset-password', { phone: '(41) 98765-4321', code: '000000', newPassword: 'senhaC1', confirmPassword: 'senhaC1' });
    check('código errado é recusado (400)', resetWrong.status === 400, JSON.stringify(resetWrong.json));
    const resetOk = await req('POST', '/api/reset-password', { phone: '(41) 98765-4321', code: codeC, newPassword: 'senhaC1', confirmPassword: 'senhaC1' });
    check('código certo troca a senha (200)', resetOk.status === 200 && resetOk.json.ok === true, JSON.stringify(resetOk.json));
    const loginCNew = await req('POST', '/api/auth/login', { phone: '(41) 98765-4321', password: 'senhaC1' });
    check('login com a senha recuperada funciona', loginCNew.status === 200 && !!loginCNew.json.token, JSON.stringify(loginCNew.json));
    const reuse = await req('POST', '/api/reset-password', { phone: '(41) 98765-4321', code: codeC, newPassword: 'outra1', confirmPassword: 'outra1' });
    check('código usado não vale de novo (400)', reuse.status === 400, JSON.stringify(reuse.json));
    // Limite: 3 códigos por hora. Já foi 1 (o da Catarina); mais 2 passam, o 4º é barrado.
    const forgotC2 = await req('POST', '/api/forgot-password', { phone: '(41) 98765-4321' });
    check('2º código dentro da hora (200)', forgotC2.status === 200, JSON.stringify(forgotC2.json));
    const forgotC3 = await req('POST', '/api/forgot-password', { phone: '(41) 98765-4321' });
    check('3º código dentro da hora (200)', forgotC3.status === 200, JSON.stringify(forgotC3.json));
    const forgotC4 = await req('POST', '/api/forgot-password', { phone: '(41) 98765-4321' });
    check('4º código dentro da hora é barrado (429)', forgotC4.status === 429, JSON.stringify(forgotC4.json));
    check('só 3 e-mails foram enviados para a Catarina', sentEmails.filter((e) => JSON.stringify(e.body.to) === JSON.stringify(['catarina@exemplo.com'])).length === 3, `e-mails=${sentEmails.length}`);
    // Código expirado: pede um código para a Daniela e envelhece ele no banco.
    const forgotD = await req('POST', '/api/forgot-password', { phone: '(61) 98765-4321' });
    check('pedido de código para a Daniela (200)', forgotD.status === 200, JSON.stringify(forgotD.json));
    const codeD = (sentEmails[sentEmails.length - 1].body.text || '').match(/\b(\d{6})\b/)[1];
    setGarden('UPDATE password_resets SET expires_at = ? WHERE phone = ?', [new Date(Date.now() - 60000).toISOString(), '61987654321']);
    const resetExpired = await req('POST', '/api/reset-password', { phone: '(61) 98765-4321', code: codeD, newPassword: 'senhaD1', confirmPassword: 'senhaD1' });
    check('código expirado é recusado (400)', resetExpired.status === 400, JSON.stringify(resetExpired.json));

    console.log('== Recuperação sem Resend configurado ==');
    const TMP2 = fs.mkdtempSync(path.join(os.tmpdir(), 'desafio-teste-sem-resend-'));
    const DB2 = path.join(TMP2, 'verify-game2.db');
    const PORT2 = 3457;
    const BASE2 = `http://localhost:${PORT2}`;
    const server2 = spawn('node', ['server.js'], {
      cwd: path.join(__dirname, '..'),
      env: { ...process.env, PORT: String(PORT2), PUBLIC_BASE_URL: BASE2, GAME_DB: DB2 },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    try {
      check('segundo servidor (sem Resend) responde', await waitReadyBase(BASE2));
      const reg2 = await reqBase(BASE2, 'POST', '/api/auth/register', { name: 'Sem Resend', phone: '(71) 98765-4321', password: 'teste123', email: 'semresend@exemplo.com' });
      check('cadastro no segundo servidor', reg2.status === 201, JSON.stringify(reg2.json));
      const forgot2 = await reqBase(BASE2, 'POST', '/api/forgot-password', { phone: '(71) 98765-4321' });
      check('sem Resend: erro claro 503, app não quebra', forgot2.status === 503 && /e-mail|configurad/i.test((forgot2.json && forgot2.json.error) || ''), JSON.stringify(forgot2.json));
    } finally {
      try { server2.kill('SIGTERM'); } catch (e) {}
      try { fs.rmSync(TMP2, { recursive: true, force: true }); } catch (e) {}
    }


    console.log('== Fase 2 Coelogyne (regra nova + cupom nas duas fases) ==');
    // Jogadora A já gabaritou a fase 1: escolhe flaccida para começar.
    const choose2 = await req('POST', '/api/phase2/plant', { plantId: 'flaccida' }, tokenA);
    check('escolha da Coelogyne inicial (flaccida)', choose2.status === 200 && choose2.json.phase2PlantId === 'flaccida', JSON.stringify(choose2.json));
    const meFase2 = await req('GET', '/api/me', null, tokenA);
    check('orquidário com 2º vaso (Coelogyne saudável)', meFase2.json && meFase2.json.garden2 && meFase2.json.garden2.state === 'healthy' && meFase2.json.phase2.available === true, JSON.stringify(meFase2.json && meFase2.json.garden2));
    const start2 = await req('POST', '/api/run/start', { phase: 2 }, tokenA);
    check('partida fase 2 iniciada', start2.status === 200 && start2.json.phase === 2, JSON.stringify(start2.json));
    const run2 = await req('GET', '/api/run', null, tokenA);
    check('fase 2: 16 passos (12 perguntas + 4 pragas)', run2.json && run2.json.totalSteps === 16 && run2.json.totalQuiz === 12 && run2.json.totalPests === 4, JSON.stringify(run2.json));
    check('fase 2 começa pelo bloco da escolhida (flaccida)', run2.json && run2.json.steps[0].plantId === 'flaccida', JSON.stringify(run2.json && run2.json.steps[0]));
    const steps2 = DATA.buildSteps(2, 'flaccida', start2.json.runId);
    const unlocks2 = [];
    let lastP2 = null;
    for (let i = 0; i < steps2.length; i++) {
      const st = steps2[i];
      const item = st.kind === 'quiz'
        ? DATA.PHASE2_QUESTIONS.find((q) => q.id === st.ref)
        : DATA.PHASE2_PESTS.find((x) => x.id === st.ref);
      const ci = DATA.presentedOptions(item, start2.json.runId, i).correctIndex;
      lastP2 = await req('POST', '/api/run/answer', { optionIndex: ci, elapsedSeconds: 20 + i }, tokenA);
      if (lastP2.status !== 200) { check(`fase2 resposta ${i + 1}`, false, JSON.stringify(lastP2.json)); break; }
      if (lastP2.json.unlockedCard) unlocks2.push(lastP2.json.unlockedCard.id);
      if (i === 3) check('praga da fase 2 não conta para a carta (quiz segue 3)', lastP2.json.quizCorrect === 3 && lastP2.json.pestCorrect === 1 && !lastP2.json.unlockedCard, JSON.stringify(lastP2.json));
    }
    check('fase 2: 4 cartas na ordem (escolhida primeiro)', JSON.stringify(unlocks2) === JSON.stringify(['flaccida', 'cristata', 'ochroleuca', 'intermedia']), JSON.stringify(unlocks2));
    check('fase 2 gabaritada (12/12 + 4/4)', lastP2.json.finished && lastP2.json.finished.perfect === true && lastP2.json.finished.quizCorrect === 12 && lastP2.json.finished.pestCorrect === 4, JSON.stringify(lastP2.json.finished));
    check('gabarito nas duas fases (prize) sem cupom exibido (removido 2026-12-25)', lastP2.json.finished && lastP2.json.finished.prize === true && !lastP2.json.finished.prizeCode, JSON.stringify(lastP2.json.finished));
    const me2b = await req('GET', '/api/me', null, tokenA);
    check('coleção com 9 cartas e fase 2 concluída', me2b.json && me2b.json.player.unlockedCards.length === 9 && me2b.json.player.completedPhase2 === true, JSON.stringify(me2b.json && me2b.json.player));
    check('Coelogyne floresceu no 2º vaso', me2b.json && me2b.json.garden2 && me2b.json.garden2.state === 'flowered', JSON.stringify(me2b.json && me2b.json.garden2));
    const waterFase2 = await req('POST', '/api/garden2/water', {}, tokenA);
    check('regar Coelogyne soma +20% (dobro da Cattleya)', waterFase2.status === 200 && waterFase2.json.garden && waterFase2.json.garden.waterLevel === 120, JSON.stringify(waterFase2.json));
    const arte = await req('GET', '/assets/coelogyne-flaccida-flor.png');
    check('arte real Coelogyne servida (PNG)', arte.status === 200);
    // Cartas recompensa da fase 2 no mesmo padrão amarelo da fase 1 e
    // carta de conquista própria por fase (Felipão, 2026-12-21).
    check('cartas Coelogyne usam arte de carta (padrão fase 1)',
      DATA.COELOGYNE_PLANTS.every((pl) => pl.photo === `/assets/coelogyne-${pl.id}-carta.jpg`));
    for (const pl of DATA.COELOGYNE_PLANTS) {
      const carta = await req('GET', pl.photo);
      check(`carta recompensa ${pl.id} servida`, carta.status === 200);
    }
    const conquista2 = await req('GET', '/assets/mestre-das-coelogyne.jpg');
    const appJsConquista = await req('GET', '/app.js');
    check('carta de conquista da fase 2 (Mestre das Coelogyne) servida e usada no gabarito da fase 2',
      conquista2.status === 200 && appJsConquista.text.includes('mestre-das-coelogyne.jpg')
      && appJsConquista.text.includes('Mestre das Coelogyne'));
    // Cupom removido em 2026-12-25: prize segue true, mas nenhum código
    // é exposto em /api/me nem no último resultado revisto.
    check('cupom removido: player.prizeCode e lastResult.prizeCode nulos',
      !me2b.json.player.prizeCode
      && me2b.json.lastResult && me2b.json.lastResult.prize === true
      && !me2b.json.lastResult.prizeCode,
      JSON.stringify({ prizeCode: me2b.json.player.prizeCode, lastResult: me2b.json.lastResult }));
    check('sem bloco de cupom na tela Recompensas nem oferta nas telas',
      !home.text.includes('rewards-coupon') && !appJsConquista.text.includes('rewards-coupon')
      && !home.text.toLowerCase().includes('cupom') && !appJsConquista.text.toLowerCase().includes('cupom'));
    check('Recompensas: gabarito nas duas fases libera as duas cartas de conquista',
      JSON.stringify(me2b.json.player.achievements.map((a) => [a.phase, a.id, a.photo])) === JSON.stringify([
        [1, 'mestre-das-cattleyas', '/assets/mestre-das-cattleyas.jpg'],
        [2, 'mestre-das-coelogyne', '/assets/mestre-das-coelogyne.jpg'],
      ])
      && appJsConquista.text.includes('p.achievements')
      && appJsConquista.text.includes('achievement-card')
      && appJsConquista.text.includes('Carta de conquista'),
      JSON.stringify(me2b.json.player.achievements));
    const rankingDuasFases = await req('GET', '/api/ranking');
    const linhaA = rankingDuasFases.json.ranking.find((r) => r.name === 'Maria Aparecida Teste');
    check('ranking soma as duas fases: 450 + 390 = 840 pts, 27 acertos, tempo total',
      linhaA && linhaA.rank === 1 && linhaA.points === 840
      && linhaA.points1 === 450 && linhaA.points2 === 390
      && linhaA.correct === 27 && linhaA.correct1 === 15 && linhaA.correct2 === 12
      && linhaA.time === linhaA.time1 + linhaA.time2,
      JSON.stringify(linhaA));
    check('posição na inicial reflete o ranking combinado',
      me2b.json.ranking && me2b.json.ranking.rank === 1 && me2b.json.ranking.points === 840
      && me2b.json.ranking.correct1 === 15 && me2b.json.ranking.correct2 === 12,
      JSON.stringify(me2b.json.ranking));

    console.log('== Fase 2 aberta pra todo mundo (sem trava, cupom só nas duas) ==');
    // Jogadora nova, 0 cartas da fase 1: fase 2 abre mesmo assim.
    const regG = await req('POST', '/api/auth/register', { name: 'Nova Fase2', phone: '(31) 98765-0002', password: 'teste123' });
    const tokenG = regG.json.token;
    await req('POST', '/api/mascot', { plantId: 'chia' }, tokenG);
    const meG0 = await req('GET', '/api/me', null, tokenG);
    check('jogadora nova (0 cartas): fase 2 disponível sem trava', meG0.json.phase2.available === true && meG0.json.player.unlockedCards.length === 0, JSON.stringify(meG0.json.phase2));
    const chooseG = await req('POST', '/api/phase2/plant', { plantId: 'cristata' }, tokenG);
    check('jogadora nova escolhe Coelogyne sem ter cartas da fase 1', chooseG.status === 200 && chooseG.json.phase2PlantId === 'cristata', JSON.stringify(chooseG.json));
    const startG = await req('POST', '/api/run/start', { phase: 2 }, tokenG);
    check('jogadora nova inicia partida da fase 2 direto', startG.status === 200 && startG.json.phase === 2, JSON.stringify(startG.json));
    const stepsG = DATA.buildSteps(2, 'cristata', startG.json.runId);
    let lastG = null;
    for (let i = 0; i < stepsG.length; i++) {
      const st = stepsG[i];
      const item = st.kind === 'quiz'
        ? DATA.PHASE2_QUESTIONS.find((q) => q.id === st.ref)
        : DATA.PHASE2_PESTS.find((x) => x.id === st.ref);
      const ci = DATA.presentedOptions(item, startG.json.runId, i).correctIndex;
      lastG = await req('POST', '/api/run/answer', { optionIndex: ci, elapsedSeconds: 20 + i }, tokenG);
      if (lastG.status !== 200) { check(`fase2 nova resposta ${i + 1}`, false, JSON.stringify(lastG.json)); break; }
    }
    check('gabarito só da fase 2 NÃO ganha cupom (precisa das duas)', lastG.json.finished && lastG.json.finished.perfect === true && !lastG.json.finished.prize && !lastG.json.finished.prizeCode, JSON.stringify(lastG.json.finished));
    const meG = await req('GET', '/api/me', null, tokenG);
    check('Recompensas: gabarito só da fase 2 libera só Mestre das Coelogyne',
      JSON.stringify(meG.json.player.achievements.map((a) => a.id)) === JSON.stringify(['mestre-das-coelogyne']),
      JSON.stringify(meG.json.player.achievements));
    const rankingSoFase2 = await req('GET', '/api/ranking');
    const linhaG = rankingSoFase2.json.ranking.find((r) => r.name === 'Nova Fase2');
    check('ranking inclui quem só terminou a fase 2, sem inventar fase 1',
      linhaG && linhaG.points === 390 && linhaG.points1 === 0 && linhaG.points2 === 390
      && linhaG.correct === 12 && linhaG.correct1 === 0 && linhaG.correct2 === 12,
      JSON.stringify(linhaG));
    const appJs3 = await req('GET', '/app.js');
    check('mapinha sem cadeado da fase 2 (sem "Complete a Fase 1")', appJs3.status === 200 && !appJs3.text.includes('Complete a Fase 1') && !appJs3.text.includes('Complete as 5 cartas'));

    console.log('== Barra de floração por vaso ==');
    const regF = await req('POST', '/api/auth/register', { name: 'Flor Teste', phone: '(31) 98765-0001', password: 'teste123' });
    const tokenF = regF.json.token;
    await req('POST', '/api/mascot', { plantId: 'chia' }, tokenF);
    const meF0 = await req('GET', '/api/me', null, tokenF);
    check('barra de floração começa perto de 0 com previsão de dias', meF0.json.garden.flowerProgress <= 1 && meF0.json.garden.flowerDaysLeft >= 33, JSON.stringify(meF0.json.garden));
    setGarden('UPDATE players SET garden_flower_progress = 50, garden_flower_at = ?, garden_water_level = 100, garden_fertilizer_level = 100, garden_watered_at = ?, garden_fed_at = ? WHERE id = ?', [daysAgo(10), new Date().toISOString(), new Date().toISOString(), regF.json.player.id]);
    const meF1 = await req('GET', '/api/me', null, tokenF);
    check('barra enche +3%/dia saudável (50 + 10 dias = 80%) e estágio acompanha (botão)', meF1.json.garden.flowerProgress === 80 && meF1.json.stage === 4, JSON.stringify(meF1.json.garden) + ' stage=' + meF1.json.stage);
    const careF = await req('POST', '/api/garden/water', {}, tokenF);
    check('cuidado certo soma +2% na floração (80 → 82)', careF.json.garden.flowerProgress === 82, JSON.stringify(careF.json.garden));
    const careF2 = await req('POST', '/api/garden/water', {}, tokenF);
    check('cuidado em excesso (água >100%) tira -5% aos poucos (82 → 77)', careF2.json.garden.flowerProgress === 77, JSON.stringify(careF2.json.garden));
    const startF = await req('POST', '/api/run/start', { phase: 1 }, tokenF);
    const stepsF = DATA.buildSteps(1, null, startF.json.runId);
    const firstQF = DATA.QUESTIONS.find((q) => q.id === stepsF[0].ref);
    const wrongF = (DATA.presentedOptions(firstQF, startF.json.runId, 0).correctIndex + 1) % 4;
    await req('POST', '/api/run/answer', { optionIndex: wrongF, elapsedSeconds: 10 }, tokenF);
    const meF2 = await req('GET', '/api/me', null, tokenF);
    check('resposta errada tira -5% da floração (77 → 72, sem zerar)', meF2.json.garden.flowerProgress === 72, JSON.stringify(meF2.json.garden));
    const ciF = DATA.presentedOptions(DATA.QUESTIONS.find((q) => q.id === stepsF[1].ref), startF.json.runId, 1).correctIndex;
    await req('POST', '/api/run/answer', { optionIndex: ciF, elapsedSeconds: 12 }, tokenF);
    const meF3 = await req('GET', '/api/me', null, tokenF);
    check('acerto soma +1% na floração (72 → 73)', meF3.json.garden.flowerProgress === 73, JSON.stringify(meF3.json.garden));
    check('app.js mostra barra de floração no detalhe ao clicar (não na bancada)', appJs2.text.includes('flowerBarHTML(g)') && !appJs2.text.includes('bench-flower') && appJs2.text.includes('Floração em ~'));

    console.log('== Bug: planta florida com barra 0% (migração, Felipão 2026-12-21) ==');
    // Jogador antigo: gabaritou e floresceu antes da coluna da barra
    // existir (progresso NULL, plantio há 60 dias). A barra nasce 100,
    // sem decaimento retroativo desde o plantio.
    const regOld = await req('POST', '/api/auth/register', { name: 'Antigo Teste', phone: '(31) 98765-0003', password: 'teste123' });
    const tokenOld = regOld.json.token;
    await req('POST', '/api/mascot', { plantId: 'chia' }, tokenOld);
    setGarden(`UPDATE players SET completed_challenge = 1, best_correct = 15,
      garden_flowered = 1, garden_flower_progress = NULL, garden_flower_at = NULL,
      garden_plant_at = ?, garden_water_level = 100, garden_fertilizer_level = 100,
      garden_watered_at = ?, garden_fed_at = ? WHERE id = ?`,
      [daysAgo(60), new Date().toISOString(), new Date().toISOString(), regOld.json.player.id]);
    const meOld = await req('GET', '/api/me', null, tokenOld);
    check('migração: Chia florida antiga nasce com barra 100% (nunca 0% com flor aberta)',
      meOld.json.garden.state === 'flowered' && meOld.json.garden.flowerProgress === 100 && meOld.json.stage === 5,
      JSON.stringify(meOld.json.garden) + ' stage=' + meOld.json.stage);
    // Quem já passou pelo bug: 0 gravado por cima de planta antiga
    // gabaritada é restaurado para 100.
    setGarden('UPDATE players SET garden_flowered = 0, garden_flower_progress = 0, garden_flower_at = ? WHERE id = ?',
      [new Date().toISOString(), regOld.json.player.id]);
    const meOld2 = await req('GET', '/api/me', null, tokenOld);
    check('bug já gravado (0 em planta antiga gabaritada) é restaurado pra 100%',
      meOld2.json.garden.flowerProgress === 100 && meOld2.json.garden.state === 'flowered',
      JSON.stringify(meOld2.json.garden));
    // Estágio avançado sem gabarito: piso coerente com o botão (75%).
    const regStage = await req('POST', '/api/auth/register', { name: 'Botao Teste', phone: '(31) 98765-0004', password: 'teste123' });
    const tokenStage = regStage.json.token;
    await req('POST', '/api/mascot', { plantId: 'chia' }, tokenStage);
    setGarden(`UPDATE players SET best_correct = 9, garden_flower_progress = 0,
      garden_flower_at = ?, garden_plant_at = ?, garden_water_level = 100,
      garden_fertilizer_level = 100, garden_watered_at = ?, garden_fed_at = ? WHERE id = ?`,
      [new Date().toISOString(), new Date().toISOString(), new Date().toISOString(), new Date().toISOString(), regStage.json.player.id]);
    const meStage = await req('GET', '/api/me', null, tokenStage);
    check('estágio botão (9 acertos) tem piso de 75% na barra, nunca 0%',
      meStage.json.garden.flowerProgress === 75 && meStage.json.stage === 4,
      JSON.stringify(meStage.json.garden) + ' stage=' + meStage.json.stage);
    // Caso Felipão (print 2026-12-21): Chia Lin gabaritado, flag de
    // florida apagado pelo comportamento antigo, barra travada em 90%
    // e excesso de água 151% — mostrava "Botão" com flor aberta e
    // "floração em ~4 dias". Correto: estágio Flor, barra 100%, sem
    // previsão, estado atrisk (visual murcha) sem perder a flor.
    setGarden(`UPDATE players SET completed_challenge = 1, best_correct = 15,
      garden_flowered = 0, garden_dead = 0, garden_flower_progress = 90,
      garden_flower_at = ?, garden_water_level = 151, garden_fertilizer_level = 137,
      garden_watered_at = ?, garden_fed_at = ? WHERE id = ?`,
      [new Date().toISOString(), new Date().toISOString(), new Date().toISOString(), regOld.json.player.id]);
    const meExcess = await req('GET', '/api/me', null, tokenOld);
    check('florida com excesso 151%: estágio Flor (não Botão), barra 100%, sem previsão, murcha visual',
      meExcess.json.stage === 5 && meExcess.json.stageName === 'Flor'
      && meExcess.json.garden.state === 'atrisk' && meExcess.json.garden.flowered === true
      && meExcess.json.garden.flowerProgress === 100 && meExcess.json.garden.flowerDaysLeft === 0,
      JSON.stringify(meExcess.json.garden) + ' stage=' + meExcess.json.stage + ' ' + meExcess.json.stageName);
    const careExcess = await req('POST', '/api/garden/water', {}, tokenOld);
    // Regra nova (ciclo da flor): excesso acelera a queda (-5 no tempo
    // de flor), mas não rebaixa o estágio — segue Flor, murcha visual.
    check('regar em excesso acelera a queda da flor (100 → 95) sem rebaixar o estágio',
      careExcess.json.garden.flowerProgress === 95 && careExcess.json.garden.flowered === true
      && careExcess.json.garden.state === 'atrisk',
      JSON.stringify(careExcess.json.garden));
    // Flag restaurado e persistido: mesmo sem o gabarito no registro,
    // normalizando a água ela volta a aparecer florida (não botão).
    setGarden(`UPDATE players SET completed_challenge = 0,
      garden_water_level = 100, garden_fertilizer_level = 100,
      garden_watered_at = ?, garden_fed_at = ? WHERE id = ?`,
      [new Date().toISOString(), new Date().toISOString(), regOld.json.player.id]);
    const meRestored = await req('GET', '/api/me', null, tokenOld);
    check('flag de florida restaurado/persistido: volta florida ao normalizar, estágio Flor',
      meRestored.json.garden.state === 'flowered' && meRestored.json.garden.flowerProgress === 95
      && meRestored.json.stage === 5,
      JSON.stringify(meRestored.json.garden) + ' stage=' + meRestored.json.stage);

    console.log('== Ciclo da flor: tempo de flor, queda e recomeço (Felipão, 2026-12-21) ==');
    // Conta do Felipão entrando no ciclo: florida legada (resting NULL,
    // barra 100, âncora antiga) entra com tempo de flor cheio, sem
    // perder a flor de imediato.
    setGarden(`UPDATE players SET garden_resting = NULL, garden_flowered = 1,
      garden_flower_progress = 100, garden_flower_at = ?,
      garden_water_level = 100, garden_fertilizer_level = 100,
      garden_watered_at = ?, garden_fed_at = ? WHERE id = ?`,
      [daysAgo(20), new Date().toISOString(), new Date().toISOString(), regOld.json.player.id]);
    const meCycle0 = await req('GET', '/api/me', null, tokenOld);
    check('florida antiga entra no ciclo com tempo cheio (100%, cai em ~30 dias)',
      meCycle0.json.garden.flowered === true && meCycle0.json.garden.flowerProgress === 100
      && meCycle0.json.garden.flowerFallDaysLeft === 30 && meCycle0.json.stage === 5,
      JSON.stringify(meCycle0.json.garden));
    // 15 dias saudável: tempo de flor desce metade (100 → 50).
    setGarden('UPDATE players SET garden_flower_at = ?, garden_watered_at = ?, garden_fed_at = ? WHERE id = ?',
      [daysAgo(15), new Date().toISOString(), new Date().toISOString(), regOld.json.player.id]);
    const meCycle1 = await req('GET', '/api/me', null, tokenOld);
    check('flor saudável desce devagar: 15 dias = 50% do tempo de flor',
      meCycle1.json.garden.flowered === true && meCycle1.json.garden.flowerProgress === 50
      && meCycle1.json.garden.flowerFallDaysLeft === 15 && meCycle1.json.stage === 5,
      JSON.stringify(meCycle1.json.garden));
    // Cuidado certo segura a flor (+2); excesso acelera (-5).
    setGarden("UPDATE players SET garden_log = '[]' WHERE id = ?", [regOld.json.player.id]);
    const careHold = await req('POST', '/api/garden/water', {}, tokenOld);
    check('cuidado certo segura a flor (50 → 52)', careHold.json.garden.flowerProgress === 52, JSON.stringify(careHold.json.garden));
    const careAccel = await req('POST', '/api/garden/water', {}, tokenOld);
    check('excesso acelera a queda da flor (52 → 47)', careAccel.json.garden.flowerProgress === 47, JSON.stringify(careAccel.json.garden));
    // Erro no quiz também acelera (-5).
    const startCycF = await req('POST', '/api/run/start', { phase: 1 }, tokenOld);
    const stepsCycF = DATA.buildSteps(1, null, startCycF.json.runId);
    const wrongCycF = (DATA.presentedOptions(DATA.QUESTIONS.find((q) => q.id === stepsCycF[0].ref), startCycF.json.runId, 0).correctIndex + 1) % 4;
    await req('POST', '/api/run/answer', { optionIndex: wrongCycF, elapsedSeconds: 10 }, tokenOld);
    const meCycle2 = await req('GET', '/api/me', null, tokenOld);
    check('resposta errada acelera a queda da flor (47 → 42)', meCycle2.json.garden.flowerProgress === 42, JSON.stringify(meCycle2.json.garden));
    await req('POST', '/api/run/abandon', {}, tokenOld).catch(() => {});
    // Tempo zera: flor cai, volta adulta descansando (estágio 3, nunca
    // botão), barra recomeça do zero enchendo (+3%/dia).
    setGarden(`UPDATE players SET garden_flower_progress = 10, garden_flower_at = ?,
      garden_water_level = 100, garden_fertilizer_level = 100,
      garden_watered_at = ?, garden_fed_at = ? WHERE id = ?`,
      [daysAgo(13), new Date().toISOString(), new Date().toISOString(), regOld.json.player.id]);
    const meFell = await req('GET', '/api/me', null, tokenOld);
    check('tempo de flor zerou: flor caiu, adulta descansando, barra recomeçando (3 dias de queda + 10 de enchimento = 30%)',
      meFell.json.garden.flowered === false && meFell.json.garden.resting === true
      && meFell.json.garden.flowerProgress === 30 && meFell.json.stage === 3
      && meFell.json.stageName === 'Planta adulta',
      JSON.stringify(meFell.json.garden) + ' stage=' + meFell.json.stage);
    // Ciclo completo: descansando enche até botão e floresce de novo
    // com tempo cheio, sem streak/gabarito novos.
    setGarden('UPDATE players SET garden_flower_progress = 97, garden_flower_at = ?, garden_watered_at = ?, garden_fed_at = ? WHERE id = ?',
      [daysAgo(1), new Date().toISOString(), new Date().toISOString(), regOld.json.player.id]);
    const meRebloom = await req('GET', '/api/me', null, tokenOld);
    check('ciclo completo: adulta descansando reenche e floresce de novo (tempo cheio)',
      meRebloom.json.garden.flowered === true && meRebloom.json.garden.resting === false
      && meRebloom.json.garden.flowerProgress === 100 && meRebloom.json.stage === 5,
      JSON.stringify(meRebloom.json.garden));
    // Coelogyne (2º vaso): mesmo ciclo — flor desce e cai pra adulta.
    const regCyc2 = await req('POST', '/api/auth/register', { name: 'Ciclo Dois', phone: '(31) 98765-0005', password: 'teste123' });
    const tokenCyc2 = regCyc2.json.token;
    await req('POST', '/api/mascot', { plantId: 'chia' }, tokenCyc2);
    await req('POST', '/api/phase2/plant', { plantId: 'flaccida' }, tokenCyc2);
    setGarden(`UPDATE players SET garden2_flowered = 1, garden2_resting = 0,
      garden2_flower_progress = 20, garden2_flower_at = ?,
      garden2_water_level = 100, garden2_fertilizer_level = 100,
      garden2_watered_at = ?, garden2_fed_at = ? WHERE id = ?`,
      [daysAgo(9), new Date().toISOString(), new Date().toISOString(), regCyc2.json.player.id]);
    const meCyc2 = await req('GET', '/api/me', null, tokenCyc2);
    check('Coelogyne: flor cai no zero e volta adulta descansando reenchendo (6 dias queda + 3 enchimento = 9%)',
      meCyc2.json.garden2.flowered === false && meCyc2.json.garden2.resting === true
      && meCyc2.json.garden2.flowerProgress === 9 && meCyc2.json.stage2 === 3,
      JSON.stringify(meCyc2.json.garden2) + ' stage2=' + meCyc2.json.stage2);
    const appJsCycle = await req('GET', '/app.js');
    check('app.js mostra tempo de flor e descanso adulta', appJsCycle.text.includes('Flor aberta — cai em ~') && appJsCycle.text.includes('adulta descansando'));

    console.log('== Banco de perguntas e sorteio por partida (Felipão, 2026-12-21) ==');
    check('banco fase 1: 30 perguntas (15 + 15 novas), 6 por planta',
      DATA.QUESTIONS.length === 30 && DATA.UNLOCK_ORDER.every((id) => DATA.QUESTIONS.filter((q) => q.plantId === id).length === 6));
    check('banco fase 2: 24 perguntas de Coelogyne (12 + 12 novas), 6 por espécie',
      DATA.PHASE2_QUESTIONS.length === 24 && DATA.PHASE2_ORDER.every((id) => DATA.PHASE2_QUESTIONS.filter((q) => q.plantId === id).length === 6));
    check('perguntas novas com 4 alternativas, certa válida e explicação',
      [...DATA.QUESTIONS, ...DATA.PHASE2_QUESTIONS].every((q) => q.options.length === 4 && q.correct >= 0 && q.correct < 4 && q.explanation.length > 10));
    const draws1 = [1, 2, 3, 4, 5].map((r) => DATA.buildSteps(1, null, r).filter((x) => x.kind === 'quiz').map((x) => x.ref));
    check('sorteio fase 1: 15 por partida, sem repetir dentro da partida',
      draws1.every((d) => d.length === 15 && new Set(d).size === 15));
    check('sorteio fase 1: partidas diferentes veem perguntas diferentes',
      new Set(draws1.map((d) => d.join(','))).size === draws1.length);
    const draws2 = [1, 2, 3, 4, 5].map((r) => DATA.buildSteps(2, 'flaccida', r).filter((x) => x.kind === 'quiz').map((x) => x.ref));
    check('sorteio fase 2: 12 por partida, sem repetir, partidas diferentes diferem',
      draws2.every((d) => d.length === 12 && new Set(d).size === 12)
      && new Set(draws2.map((d) => d.join(','))).size === draws2.length);
    check('sorteio é determinístico (mesma partida, mesmas perguntas)',
      JSON.stringify(DATA.buildSteps(1, null, 42)) === JSON.stringify(DATA.buildSteps(1, null, 42)));
    const appJs4 = await req('GET', '/app.js');
    check('tela de escolha da fase 2 com texto de Coelogyne e título legível',
      appJs4.text.includes('Escolha sua Coelogyne') && appJs4.text.includes('dobro de água da Cattleya')
      && appJs4.text.includes('cacho pendente') && appJs4.text.includes('readable-title')
      && home.text.includes('id="mascot-title"') && home.text.includes('id="mascot-intro"'));

    console.log('== Indicar amigos ==');
    const referText = `🌸 Jogue também o Desafio Mais Orquídeas! Aprenda a cultivar orquídeas e colecione as cartas das Cattleyas clássicas: ${cfg.json.baseUrl}`;
    check('texto de indicar amigos contém o link público', referText.includes(BASE_URL));
    check('código do cupom não vaza na tela inicial/instruções', !home.text.includes('DESAFIO15'));
    check('tela de instruções existe (como jogar + ranking somando as fases)', home.text.includes('Como jogar') && home.text.includes('O tempo conta') && home.text.includes('ranking soma a melhor partida de cada fase') && home.text.includes('menor tempo total'));
    const card = await req('GET', '/assets/mestre-das-cattleyas.jpg');
    check('carta de conquista (Mestre das Cattleyas) existe e é servida', card.status === 200 && home.text.includes('mestre-das-cattleyas.jpg'));
    const appJs = await req('GET', '/app.js');
    check('app.js mostra só parabéns ao gabaritar as duas fases (sem cupom)', appJs.status === 200 && appJs.text.includes('Parabéns! Você gabaritou as duas fases') && !appJs.text.toLowerCase().includes('cupom'));
    check('alerta de nível existe (dica de regar/adubar ao subir de estágio)', appJs.status === 200 && home.text.includes('unlock-tip') && appJs.text.includes('Regue e adube para fazer a semente brotar') && appJs.text.includes('Regue e adube para ela florir'));
    check('ranking só tem Voltar ao início, sem botão Voltar (Mestre, 2026-12-09)', home.text.includes('btn-ranking-home') && !home.text.includes('btn-ranking-back') && appJs.status === 200 && !appJs.text.includes('btn-ranking-back'));
    check('linha do ranking em grade, nome em até 2 linhas sem quebrar letra a letra (Felipão, 2026-12-21)',
      styleCss.text.includes('.rank-row {') && styleCss.text.includes('grid-template-columns: 44px minmax(0, 1fr)')
      && styleCss.text.includes('-webkit-line-clamp: 2') && !styleCss.text.includes('overflow-wrap: anywhere'));

    console.log(`\nResultado: ${passed} passaram, ${failed} falharam.`);
    process.exitCode = failed ? 1 : 0;
  } catch (e) {
    console.error('ERRO no teste:', e);
    console.log('Log do servidor:\n', serverLog);
    process.exitCode = 1;
  } finally {
    stop();
    try { mockResend.close(); } catch (e) {}
    try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
  }
})();
