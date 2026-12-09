// Verificação de ponta a ponta da versão pública do Desafio Mais Orquídeas.
// Sobe o servidor num banco temporário, cadastra jogadoras de teste, joga
// uma partida perfeita (20/20), confere cartas, mascote, pontos, ranking,
// regra de replay e o texto de indicar amigos. Não toca no banco real.
// Rodar: node test/verify.js
'use strict';

const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const DATA = require('../data');

const PORT = 3456;
const BASE_URL = `http://localhost:${PORT}`;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'desafio-teste-'));
const DB = path.join(TMP, 'verify-game.db');

let passed = 0;
let failed = 0;
function check(name, ok, extra = '') {
  if (ok) { passed++; console.log(`  ✓ ${name}`); }
  else { failed++; console.log(`  ✗ ${name} ${extra}`); }
}

async function req(method, p, body, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  const res = await fetch(BASE_URL + p, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch (e) { /* não-JSON */ }
  return { status: res.status, json, text };
}

async function waitReady() {
  for (let i = 0; i < 50; i++) {
    try {
      const r = await fetch(BASE_URL + '/api/config');
      if (r.ok) return true;
    } catch (e) { /* ainda subindo */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  return false;
}

(async () => {
  const server = spawn('node', ['server.js'], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, PORT: String(PORT), PUBLIC_BASE_URL: BASE_URL, GAME_DB: DB },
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
    check('orquidário começa saudável, barrinhas cheias', me0.json && me0.json.garden && me0.json.garden.state === 'healthy' && me0.json.garden.waterLevel === 100 && me0.json.garden.fertilizerLevel === 100 && me0.json.garden.canWater === false && me0.json.garden.canFeed === false, JSON.stringify(me0.json && me0.json.garden));
    setGarden('UPDATE players SET garden_watered_at = ? WHERE id = ?', [daysAgo(3), regA.json.player.id]);
    const me1 = await req('GET', '/api/me', null, tokenA);
    check('água cai 20% por dia (3 dias = 40%)', me1.json && me1.json.garden && me1.json.garden.waterLevel === 40 && me1.json.garden.canWater === true, JSON.stringify(me1.json && me1.json.garden));
    const water = await req('POST', '/api/garden/water', {}, tokenA);
    check('regar enche a água até 100%', water.status === 200 && water.json.garden && water.json.garden.waterLevel === 100 && water.json.garden.canWater === false, JSON.stringify(water.json));
    const water2 = await req('POST', '/api/garden/water', {}, tokenA);
    check('regar com a barrinha cheia é recusado', water2.status === 400, JSON.stringify(water2.json));
    setGarden('UPDATE players SET garden_fed_at = ? WHERE id = ?', [daysAgo(5), regA.json.player.id]);
    const me2 = await req('GET', '/api/me', null, tokenA);
    check('adubo cai 10% por dia (5 dias = 50%)', me2.json && me2.json.garden && me2.json.garden.fertilizerLevel === 50 && me2.json.garden.canFeed === true, JSON.stringify(me2.json && me2.json.garden));
    const feed = await req('POST', '/api/garden/feed', {}, tokenA);
    check('adubar enche o adubo até 100%', feed.status === 200 && feed.json.garden && feed.json.garden.fertilizerLevel === 100 && feed.json.garden.canFeed === false, JSON.stringify(feed.json));
    setGarden('UPDATE players SET garden_watered_at = ?, garden_fed_at = ? WHERE id = ?', [daysAgo(6), new Date().toISOString(), regA.json.player.id]);
    const me3 = await req('GET', '/api/me', null, tokenA);
    check('água zerada murcha a planta', me3.json && me3.json.garden && me3.json.garden.state === 'wilted' && me3.json.garden.waterLevel === 0 && me3.json.garden.fertilizerLevel === 100, JSON.stringify(me3.json && me3.json.garden));
    const water3 = await req('POST', '/api/garden/water', {}, tokenA);
    check('regar a planta murcha recupera ela', water3.status === 200 && water3.json.garden && water3.json.garden.state === 'healthy', JSON.stringify(water3.json));
    const plantsList = await req('GET', '/api/plants');
    const byId = {};
    (plantsList.json || []).forEach((p) => { byId[p.id] = p; });
    check('as 5 plantas têm arte real com 5 estágios', byId.irene && byId.irene.stages && byId.irene.stages.length === 5 && byId.helen && byId.helen.stages && byId.helen.stages.length === 5 && byId.pastoral && byId.pastoral.stages && byId.pastoral.stages.length === 5 && byId.sweet && byId.sweet.stages && byId.sweet.stages.length === 5 && byId.chia && byId.chia.stages && byId.chia.stages.length === 5, JSON.stringify((plantsList.json || []).map((p) => [p.id, p.stages && p.stages.length])));
    check('irene tem murchinha e morta', byId.irene && byId.irene.wilted === '/assets/irene-murchinha.png' && byId.irene.dead === '/assets/irene-morta.png');
    check('helen, pastoral e sweet têm morta', byId.helen && byId.helen.dead === '/assets/helen-morta.png' && byId.pastoral && byId.pastoral.dead === '/assets/pastoral-morta.png' && byId.sweet && byId.sweet.dead === '/assets/sweet-morta.png');
    check('sweet tem saudável', byId.sweet && byId.sweet.healthy === '/assets/sweet-saudavel.png');
    const stageImg = await req('GET', '/assets/irene-flor.png');
    check('foto do estágio flor da Irene (200)', stageImg.status === 200);
    const deadImg = await req('GET', '/assets/helen-morta.png');
    check('foto da planta morta da Helen (200)', deadImg.status === 200);

    console.log('== Partida perfeita (20/20) ==');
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
    const correctIdx = (step, i) => {
      const it = step.kind === 'quiz'
        ? DATA.QUESTIONS.find((q) => q.id === step.ref)
        : DATA.PESTS.find((p) => p.id === step.ref);
      return DATA.presentedOptions(it, runIdA, i).correctIndex;
    };
    for (let i = 0; i < DATA.STEPS.length; i++) {
      const step = DATA.STEPS[i];
      last = await req('POST', '/api/run/answer', { optionIndex: correctIdx(step, i), elapsedSeconds: 30 + i * 3 }, tokenA);
      if (last.status !== 200) { check(`resposta ${i + 1}`, false, JSON.stringify(last.json)); break; }
      if (last.json.unlockedCard) seenUnlocks.push(last.json.unlockedCard.id);
      if (last.json.stageUp) stageUps.push([i, last.json.runStage]);
      if (i === 0) check('primeira resposta certa (+10)', last.json.correct === true && last.json.points === 10, JSON.stringify(last.json));
    }
    check('5 cartas desbloqueadas na ordem', JSON.stringify(seenUnlocks) === JSON.stringify(expectedUnlocks), JSON.stringify(seenUnlocks));
    check('alerta de nível: sobe de estágio aos 3, 6 e 9 acertos (mudinha, adulta, botão)', JSON.stringify(stageUps) === JSON.stringify([[2, 2], [5, 3], [8, 4]]), JSON.stringify(stageUps));
    check('partida perfeita finalizada', last.json.finished && last.json.finished.perfect === true, JSON.stringify(last.json.finished));
    check('mascote floresceu', last.json.finished && last.json.finished.flowered === true);
    check('pontuação do gabarito = 450', last.json.finished && last.json.finished.points === 450, `pontos=${last.json.finished && last.json.finished.points}`);
    check('20/20 acertos', last.json.finished && last.json.finished.correctCount === 20);

    console.log('== Perfil, ranking e replay ==');
    const me = await req('GET', '/api/me', null, tokenA);
    check('mascote no estágio 5 (Flor)', me.json && me.json.stage === 5, JSON.stringify(me.json && me.json.stage));
    check('gabarito floresce a planta no orquidário', me.json && me.json.garden && me.json.garden.state === 'flowered', JSON.stringify(me.json && me.json.garden));
    check('desafio marcado como concluído', me.json && me.json.player.completedChallenge === true);
    check('5 cartas na coleção', me.json && me.json.player.unlockedCards.length === 5);

    const ranking = await req('GET', '/api/ranking');
    check('ranking mostra a jogadora em 1º', ranking.json && ranking.json.ranking.length === 1 && ranking.json.ranking[0].correct === 20 && ranking.json.ranking[0].name === 'Maria Aparecida Teste', JSON.stringify(ranking.json));

    const replay = await req('POST', '/api/run/start', {}, tokenA);
    check('quem gabaritou pode jogar de novo (replay livre)', replay.status === 200, JSON.stringify(replay.json));
    // A ordem das alternativas muda de uma partida para outra: os passos
    // servidos no replay têm que diferir dos da primeira partida em ao
    // menos um passo.
    const replayState = await req('GET', '/api/run', null, tokenA);
    const orderDiffers = runState.json.steps.some((s, i) => JSON.stringify(s.options) !== JSON.stringify(replayState.json.steps[i].options));
    check('alternativas embaralhadas de novo a cada partida', orderDiffers);
    const ranking2 = await req('GET', '/api/ranking');
    check('ranking continua com 1 linha por jogador (melhor partida)', ranking2.json && ranking2.json.ranking.length === 1 && ranking2.json.ranking[0].correct === 20 && ranking2.json.ranking[0].points === 450, JSON.stringify(ranking2.json && ranking2.json.ranking));

    console.log('== Cupom só no primeiro gabarito ==');
    check('primeiro gabarito ganhou o cupom (prize)', last.json.finished && last.json.finished.prize === true, JSON.stringify(last.json.finished));
    let last2 = null;
    const runIdReplay = replay.json.runId;
    for (let i = 0; i < DATA.STEPS.length; i++) {
      const step = DATA.STEPS[i];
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
    check('ranking por pontos: melhor partida (20/20 em 63s, 450 pts)', ranking3.json && ranking3.json.ranking.length === 1 && ranking3.json.ranking[0].correct === 20 && ranking3.json.ranking[0].time === 63 && ranking3.json.ranking[0].points === 450, JSON.stringify(ranking3.json && ranking3.json.ranking));

    console.log('== Orquidário: planta morre sem cuidado, e volta jogando ==');
    // A flor do gabarito se perde se a planta murchar: regar de novo não
    // devolve a flor — é preciso gabaritar (ou 4 semanas de cuidado) de novo.
    setGarden('UPDATE players SET garden_watered_at = ?, garden_fed_at = ? WHERE id = ?', [daysAgo(6), new Date().toISOString(), regA.json.player.id]);
    const meWilt = await req('GET', '/api/me', null, tokenA);
    check('planta florida murcha sem água', meWilt.json && meWilt.json.garden && meWilt.json.garden.state === 'wilted', JSON.stringify(meWilt.json && meWilt.json.garden));
    const waterWilt = await req('POST', '/api/garden/water', {}, tokenA);
    check('regar a murcha recupera saudável, mas a flor se perdeu', waterWilt.status === 200 && waterWilt.json.garden && waterWilt.json.garden.state === 'healthy', JSON.stringify(waterWilt.json && waterWilt.json.garden));
    setGarden("UPDATE players SET garden_plant_at = ?, garden_watered_at = NULL, garden_fed_at = NULL, garden_log = '[]', garden_dead = 0 WHERE id = ?", [daysAgo(40), regA.json.player.id]);
    const meDead = await req('GET', '/api/me', null, tokenA);
    check('sem cuidado por 40 dias a planta morre', meDead.json && meDead.json.garden && meDead.json.garden.state === 'dead' && meDead.json.garden.waterLevel === 0 && meDead.json.garden.fertilizerLevel === 0, JSON.stringify(meDead.json && meDead.json.garden));
    const waterDead = await req('POST', '/api/garden/water', {}, tokenA);
    check('planta morta não aceita rega', waterDead.status === 400, JSON.stringify(waterDead.json));
    // Terminar uma partida ganha um vaso novo.
    const start3 = await req('POST', '/api/run/start', {}, tokenA);
    let last3 = null;
    for (let i = 0; i < DATA.STEPS.length; i++) {
      const step = DATA.STEPS[i];
      const item = step.kind === 'quiz'
        ? DATA.QUESTIONS.find((q) => q.id === step.ref)
        : DATA.PESTS.find((p) => p.id === step.ref);
      const ci = DATA.presentedOptions(item, start3.json.runId, i).correctIndex;
      last3 = await req('POST', '/api/run/answer', { optionIndex: ci, elapsedSeconds: 20 + i }, tokenA);
      if (last3.status !== 200) { check(`nova partida resposta ${i + 1}`, false, JSON.stringify(last3.json)); break; }
    }
    check('terceira partida terminada', last3.json && last3.json.finished && last3.json.finished.perfect === true);
    const meNew = await req('GET', '/api/me', null, tokenA);
    check('terminar a fase ganha um vaso novo (saudável)', meNew.json && meNew.json.garden && meNew.json.garden.state === 'healthy', JSON.stringify(meNew.json && meNew.json.garden));

    console.log('== Resposta errada ensina ==');
    await req('POST', '/api/mascot', { plantId: 'helen' }, tokenB);
    const startB = await req('POST', '/api/run/start', {}, tokenB);
    const wrongIdx = (DATA.presentedOptions(DATA.QUESTIONS[0], startB.json.runId, 0).correctIndex + 1) % 4;
    const wrong = await req('POST', '/api/run/answer', { optionIndex: wrongIdx, elapsedSeconds: 12 }, tokenB);
    check('resposta errada: 0 pontos e explicação', wrong.json.correct === false && wrong.json.points === 0 && wrong.json.explanation === DATA.QUESTIONS[0].explanation, JSON.stringify(wrong.json));

    console.log('== Indicar amigos ==');
    const referText = `🌸 Jogue também o Desafio Mais Orquídeas! Aprenda a cultivar orquídeas e colecione as cartas das Cattleyas clássicas: ${cfg.json.baseUrl}`;
    check('texto de indicar amigos contém o link público', referText.includes(BASE_URL));
    check('tela inicial não promete cupom', !home.text.includes('15%') && !home.text.includes('cupom'));
    check('tela de instruções existe (como jogar + tempo no ranking)', home.text.includes('Como jogar') && home.text.includes('O tempo conta') && home.text.includes('quem foi mais rápido fica na frente'));
    const card = await req('GET', '/assets/mestre-das-cattleyas.jpg');
    check('carta de conquista (Mestre das Cattleyas) existe e é servida', card.status === 200 && home.text.includes('mestre-das-cattleyas.jpg'));
    const appJs = await req('GET', '/app.js');
    check('app.js não promete cupom no final', appJs.status === 200 && !appJs.text.includes('cupom de 15%') && !appJs.text.includes('15% de desconto'));
    check('alerta de nível existe (dica de regar/adubar ao subir de estágio)', appJs.status === 200 && home.text.includes('unlock-tip') && appJs.text.includes('Regue e adube para fazer a semente brotar') && appJs.text.includes('Regue e adube para ela continuar com flor'));

    console.log(`\nResultado: ${passed} passaram, ${failed} falharam.`);
    process.exitCode = failed ? 1 : 0;
  } catch (e) {
    console.error('ERRO no teste:', e);
    console.log('Log do servidor:\n', serverLog);
    process.exitCode = 1;
  } finally {
    stop();
    try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
  }
})();
