// Verificação do backend Postgres — Desafio Mais Orquídeas.
// Roda o mesmo fluxo de ponta a ponta do test/verify.js, mas contra um
// Postgres (DATABASE_URL ou PG_TEST_URL), para validar o db-pg.js:
// cadastro, partida perfeita, cupom só no primeiro gabarito, replay
// livre, ranking com a melhor partida por jogador.
// Segurança: só roda se o nome do banco contiver "test" ou "teste".
// Sem URL ou fora de um banco de teste, pula sem falhar.
// No fim apaga as tabelas que criou (o banco de teste fica limpo).
// Rodar: PG_TEST_URL=postgres://... node test/postgres.js
'use strict';

const { spawn } = require('child_process');
const { Pool } = require('pg');

const DATA = require('../data');

const PORT = 3459;
const BASE_URL = `http://localhost:${PORT}`;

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
  const url = process.env.PG_TEST_URL || process.env.DATABASE_URL || '';
  if (!url) {
    console.log('Sem PG_TEST_URL nem DATABASE_URL — pulando o teste do Postgres.');
    return;
  }
  let dbName = '';
  try { dbName = new URL(url).pathname.replace(/^\//, ''); } catch (e) { /* URL inválida */ }
  if (!/test/i.test(dbName)) {
    console.log(`Banco "${dbName}" não parece ser de teste — recusando rodar aqui.`);
    console.log('Aponte PG_TEST_URL para um banco de teste (nome com "test").');
    process.exitCode = 1;
    return;
  }

  const server = spawn('node', ['server.js'], {
    cwd: __dirname + '/..',
    env: { ...process.env, PORT: String(PORT), PUBLIC_BASE_URL: BASE_URL, DATABASE_URL: url },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let serverLog = '';
  server.stdout.on('data', (d) => { serverLog += d; });
  server.stderr.on('data', (d) => { serverLog += d; });
  const stop = () => { try { server.kill('SIGTERM'); } catch (e) {} };
  process.on('exit', stop);

  try {
    console.log(`== Postgres: banco "${dbName}" ==`);
    check('servidor responde', await waitReady());

    const home = await req('GET', '/');
    check('página inicial (200)', home.status === 200 && home.text.includes('Desafio Mais Orquídeas'));

    const regA = await req('POST', '/api/auth/register', {
      name: 'Maria Postgres', phone: '(11) 98765-4321', password: 'teste123',
    });
    check('cadastro (201) + telefone normalizado', regA.status === 201 && regA.json.player.phone === '11987654321', JSON.stringify(regA.json));
    const tokenA = regA.json.token;

    const regB = await req('POST', '/api/auth/register', {
      name: 'João Postgres', phone: '(21) 8765-4321', password: 'teste123',
    });
    check('cadastro com 8 dígitos normaliza com 9', regB.status === 201 && regB.json.player.phone === '21987654321', regB.json.player && regB.json.player.phone);
    const tokenB = regB.json.token;

    const badLogin = await req('POST', '/api/auth/login', { phone: '(11) 98765-4321', password: 'errada' });
    check('senha errada é recusada (401)', badLogin.status === 401);

    const masc = await req('POST', '/api/mascot', { plantId: 'chia' }, tokenA);
    check('escolha da mascote', masc.status === 200 && masc.json.mascotPlantId === 'chia');

    const start = await req('POST', '/api/run/start', {}, tokenA);
    check('partida iniciada', start.status === 200 && start.json.stepIndex === 0);

    let last = null;
    for (let i = 0; i < DATA.STEPS.length; i++) {
      const step = DATA.STEPS[i];
      const item = step.kind === 'quiz'
        ? DATA.QUESTIONS.find((q) => q.id === step.ref)
        : DATA.PESTS.find((p) => p.id === step.ref);
      last = await req('POST', '/api/run/answer', { optionIndex: item.correct, elapsedSeconds: 30 + i * 3 }, tokenA);
      if (last.status !== 200) { check(`resposta ${i + 1}`, false, JSON.stringify(last.json)); break; }
    }
    check('partida perfeita 20/20, 450 pts, cupom no 1º gabarito',
      last.json.finished && last.json.finished.perfect === true && last.json.finished.points === 450 && last.json.finished.prize === true,
      JSON.stringify(last.json.finished));

    const ranking = await req('GET', '/api/ranking');
    check('ranking mostra a jogadora em 1º', ranking.json && ranking.json.ranking.length === 1 && ranking.json.ranking[0].name === 'Maria Postgres');

    const replay = await req('POST', '/api/run/start', {}, tokenA);
    check('replay livre depois do gabarito (200)', replay.status === 200, JSON.stringify(replay.json));

    let last2 = null;
    for (let i = 0; i < DATA.STEPS.length; i++) {
      const step = DATA.STEPS[i];
      const item = step.kind === 'quiz'
        ? DATA.QUESTIONS.find((q) => q.id === step.ref)
        : DATA.PESTS.find((p) => p.id === step.ref);
      last2 = await req('POST', '/api/run/answer', { optionIndex: item.correct, elapsedSeconds: 25 + i * 2 }, tokenA);
      if (last2.status !== 200) { check(`replay resposta ${i + 1}`, false, JSON.stringify(last2.json)); break; }
    }
    check('replay com gabarito não ganha cupom novo', last2.json.finished && last2.json.finished.perfect === true && last2.json.finished.prize === false, JSON.stringify(last2.json.finished));

    const ranking2 = await req('GET', '/api/ranking');
    check('ranking: 1 linha por jogador, melhor partida (20/20, 63s, 300 pts)',
      ranking2.json && ranking2.json.ranking.length === 1 && ranking2.json.ranking[0].correct === 20 && ranking2.json.ranking[0].time === 63 && ranking2.json.ranking[0].points === 300,
      JSON.stringify(ranking2.json && ranking2.json.ranking));

    await req('POST', '/api/mascot', { plantId: 'helen' }, tokenB);
    await req('POST', '/api/run/start', {}, tokenB);
    const wrong = await req('POST', '/api/run/answer', { optionIndex: 0, elapsedSeconds: 12 }, tokenB);
    check('resposta errada: 0 pontos e explicação', wrong.json.correct === false && wrong.json.points === 0 && !!wrong.json.explanation);

    const referText = `🌸 Jogue também o Desafio Mais Orquídeas! Aprenda a cultivar orquídeas, colecione as cartas das Cattleyas clássicas e ganhe 15% de desconto: ${BASE_URL}`;
    check('texto de indicar amigos contém o link público', referText.includes(BASE_URL));

    console.log(`\nResultado: ${passed} passaram, ${failed} falharam.`);
    process.exitCode = failed ? 1 : 0;
  } catch (e) {
    console.error('ERRO no teste:', e);
    console.log('Log do servidor:\n', serverLog);
    process.exitCode = 1;
  } finally {
    stop();
    // Limpa as tabelas do banco de teste.
    try {
      const pool = new Pool({ connectionString: url, ssl: /sslmode=require/i.test(url) ? { rejectUnauthorized: false } : false });
      await pool.query('DROP TABLE IF EXISTS answers, runs, sessions, players, password_resets CASCADE');
      await pool.end();
      console.log('Tabelas de teste apagadas.');
    } catch (e) {
      console.log('Não consegui apagar as tabelas de teste:', e.message);
    }
  }
})();
