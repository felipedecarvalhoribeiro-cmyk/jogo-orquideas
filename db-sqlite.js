// Camada de dados — SQLite (node:sqlite, embutido no Node 22.5+).
// Backend local/de desenvolvimento. Zero dependências externas. O arquivo
// do banco é criado na primeira execução; o repositório é entregue com o
// banco vazio (sem data/game.db).
// Em produção (DATABASE_URL definido) o db.js usa o db-pg.js (Postgres).
// Os dois backends exportam a mesma interface; o servidor usa `await`
// em todas as chamadas, então tanto faz se a implementação é síncrona
// (SQLite) ou assíncrona (Postgres).
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');

const DB_PATH = process.env.GAME_DB || path.join(__dirname, 'data', 'game.db');
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec(`
  CREATE TABLE IF NOT EXISTS players (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    phone TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    mascot_plant_id TEXT,
    unlocked_cards TEXT NOT NULL DEFAULT '[]',
    completed_challenge INTEGER NOT NULL DEFAULT 0,
    best_correct INTEGER NOT NULL DEFAULT 0,
    best_time INTEGER,
    best_points INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    garden_watered_at TEXT,
    garden_fed_at TEXT,
    garden_plant_at TEXT,
    garden_dead INTEGER NOT NULL DEFAULT 0,
    garden_log TEXT NOT NULL DEFAULT '[]',
    garden_flowered INTEGER NOT NULL DEFAULT 0,
    garden_water_level INTEGER,
    garden_fertilizer_level INTEGER,
    garden_dead_cause TEXT,
    garden_flower_progress REAL,
    garden_flower_at TEXT,
    email TEXT,
    last_seen_rank INTEGER,
    completed_phase2 INTEGER NOT NULL DEFAULT 0,
    phase2_plant_id TEXT,
    best_correct2 INTEGER NOT NULL DEFAULT 0,
    garden2_watered_at TEXT,
    garden2_fed_at TEXT,
    garden2_plant_at TEXT,
    garden2_dead INTEGER NOT NULL DEFAULT 0,
    garden2_log TEXT NOT NULL DEFAULT '[]',
    garden2_flowered INTEGER NOT NULL DEFAULT 0,
    garden2_water_level INTEGER,
    garden2_fertilizer_level INTEGER,
    garden2_dead_cause TEXT,
    garden2_flower_progress REAL,
    garden2_flower_at TEXT
  );
  CREATE TABLE IF NOT EXISTS password_resets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    phone TEXT NOT NULL,
    code TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    used INTEGER NOT NULL DEFAULT 0,
    attempts INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    player_id INTEGER NOT NULL,
    expires_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS runs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    player_id INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'active',
    started_at TEXT NOT NULL,
    finished_at TEXT,
    correct_count INTEGER NOT NULL DEFAULT 0,
    elapsed_seconds INTEGER NOT NULL DEFAULT 0,
    points INTEGER NOT NULL DEFAULT 0,
    perfect INTEGER NOT NULL DEFAULT 0,
    flowered INTEGER NOT NULL DEFAULT 0,
    phase INTEGER NOT NULL DEFAULT 1,
    quiz_correct INTEGER NOT NULL DEFAULT 0,
    pest_correct INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS answers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    run_id INTEGER NOT NULL,
    step_index INTEGER NOT NULL,
    option_index INTEGER NOT NULL,
    correct INTEGER NOT NULL,
    UNIQUE(run_id, step_index)
  );
`);

// Migração: bancos criados antes do orquidário ganham as colunas.
// (o SQLite embutido não aceita ADD COLUMN IF NOT EXISTS, então
// verifica antes com PRAGMA table_info.)
{
  const cols = db.prepare('PRAGMA table_info(players)').all().map((r) => r.name);
  const gardenCols = [
    ['garden_watered_at', 'TEXT'],
    ['garden_fed_at', 'TEXT'],
    ['garden_plant_at', 'TEXT'],
    ['garden_dead', 'INTEGER NOT NULL DEFAULT 0'],
    ['garden_log', "TEXT NOT NULL DEFAULT '[]'"],
    ['garden_flowered', 'INTEGER NOT NULL DEFAULT 0'],
    ['garden_water_level', 'INTEGER'],
    ['garden_fertilizer_level', 'INTEGER'],
    ['garden_dead_cause', 'TEXT'],
    ['garden_flower_progress', 'REAL'],
    ['garden_flower_at', 'TEXT'],
    // Ciclo da flor (Felipão, 2026-12-21): 1 = adulta descansando
    // depois que a flor caiu; 0 = no ciclo novo; NULL = jogador
    // antigo, ainda não entrou no ciclo (migração sem perder a flor).
    ['garden_resting', 'INTEGER'],
    ['email', 'TEXT'],
    ['last_seen_rank', 'INTEGER'],
    ['completed_phase2', 'INTEGER NOT NULL DEFAULT 0'],
    ['phase2_plant_id', 'TEXT'],
    ['best_correct2', 'INTEGER NOT NULL DEFAULT 0'],
    ['garden2_watered_at', 'TEXT'],
    ['garden2_fed_at', 'TEXT'],
    ['garden2_plant_at', 'TEXT'],
    ['garden2_dead', 'INTEGER NOT NULL DEFAULT 0'],
    ['garden2_log', "TEXT NOT NULL DEFAULT '[]'"],
    ['garden2_flowered', 'INTEGER NOT NULL DEFAULT 0'],
    ['garden2_water_level', 'INTEGER'],
    ['garden2_fertilizer_level', 'INTEGER'],
    ['garden2_dead_cause', 'TEXT'],
    ['garden2_flower_progress', 'REAL'],
    ['garden2_flower_at', 'TEXT'],
    ['garden2_resting', 'INTEGER'],
  ];
  for (const [name, type] of gardenCols) {
    if (!cols.includes(name)) db.exec(`ALTER TABLE players ADD COLUMN ${name} ${type}`);
  }
  const runCols = db.prepare('PRAGMA table_info(runs)').all().map((r) => r.name);
  for (const [name, type] of [['phase', 'INTEGER NOT NULL DEFAULT 1'], ['quiz_correct', 'INTEGER NOT NULL DEFAULT 0'], ['pest_correct', 'INTEGER NOT NULL DEFAULT 0']]) {
    if (!runCols.includes(name)) db.exec(`ALTER TABLE runs ADD COLUMN ${name} ${type}`);
  }
}

// ---- telefone ----
// Aceita 8 ou 9 dígitos depois do DDD. Normaliza: tira tudo que não é
// número; se ficou DDD + 8 dígitos, acrescenta o 9. Ex.: (11) 8765-4321
// vira 11987654321. O número normalizado é a chave do login.
function normalizePhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 10) return digits.slice(0, 2) + '9' + digits.slice(2);
  if (digits.length === 11) return digits;
  return null;
}

// ---- senha ----
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  const [salt, hash] = String(stored).split(':');
  if (!salt || !hash) return false;
  const check = crypto.scryptSync(password, salt, 64).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(check, 'hex'));
}

// ---- jogadores ----
function createPlayer(name, phone, password, email) {
  const now = new Date().toISOString();
  const stmt = db.prepare(
    'INSERT INTO players (name, phone, password_hash, created_at, email) VALUES (?, ?, ?, ?, ?)'
  );
  const info = stmt.run(name.trim(), phone, hashPassword(password), now, email || null);
  return getPlayerById(info.lastInsertRowid);
}

function getPlayerById(id) {
  return db.prepare('SELECT * FROM players WHERE id = ?').get(id) || null;
}

function getPlayerByPhone(phone) {
  return db.prepare('SELECT * FROM players WHERE phone = ?').get(phone) || null;
}

function updatePlayer(id, fields) {
  const keys = Object.keys(fields);
  if (!keys.length) return;
  const sets = keys.map((k) => `${k} = ?`).join(', ');
  db.prepare(`UPDATE players SET ${sets} WHERE id = ?`).run(
    ...keys.map((k) => fields[k]),
    id
  );
}

// ---- sessões ----
function createSession(playerId) {
  const token = crypto.randomBytes(32).toString('hex');
  const expires = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  db.prepare('INSERT INTO sessions (token, player_id, expires_at) VALUES (?, ?, ?)').run(
    token,
    playerId,
    expires
  );
  return token;
}

function getPlayerByToken(token) {
  if (!token) return null;
  const row = db.prepare(
    'SELECT p.* FROM sessions s JOIN players p ON p.id = s.player_id WHERE s.token = ? AND s.expires_at > ?'
  ).get(token, new Date().toISOString());
  return row || null;
}

// ---- partidas ----
function getActiveRun(playerId) {
  return (
    db.prepare("SELECT * FROM runs WHERE player_id = ? AND status = 'active' ORDER BY id DESC LIMIT 1").get(playerId) || null
  );
}

function createRun(playerId, phase = 1) {
  const now = new Date().toISOString();
  const info = db.prepare('INSERT INTO runs (player_id, started_at, phase) VALUES (?, ?, ?)').run(playerId, now, phase);
  return db.prepare('SELECT * FROM runs WHERE id = ?').get(info.lastInsertRowid);
}

function getRunAnswers(runId) {
  return db.prepare('SELECT * FROM answers WHERE run_id = ? ORDER BY step_index').all(runId);
}

function recordAnswer(runId, stepIndex, optionIndex, correct) {
  db.prepare('INSERT INTO answers (run_id, step_index, option_index, correct) VALUES (?, ?, ?, ?)').run(
    runId,
    stepIndex,
    optionIndex,
    correct ? 1 : 0
  );
}

function updateRun(id, fields) {
  const keys = Object.keys(fields);
  if (!keys.length) return;
  const sets = keys.map((k) => `${k} = ?`).join(', ');
  db.prepare(`UPDATE runs SET ${sets} WHERE id = ?`).run(...keys.map((k) => fields[k]), id);
}

function countRuns(playerId, phase) {
  if (phase) return db.prepare('SELECT COUNT(*) AS n FROM runs WHERE player_id = ? AND phase = ?').get(playerId, phase).n;
  return db.prepare('SELECT COUNT(*) AS n FROM runs WHERE player_id = ?').get(playerId).n;
}

function getLastFinishedRun(playerId) {
  return (
    db.prepare("SELECT * FROM runs WHERE player_id = ? AND status = 'finished' ORDER BY id DESC LIMIT 1").get(playerId) || null
  );
}

// ---- recuperação de senha (códigos por e-mail) ----
// Código de 6 dígitos, 15 min, uso único. Limite de geração: 3 por hora
// por telefone. Tentativas erradas contam; com 5 erros o código é apagado.
function createPasswordReset(phone, code, expiresAt) {
  const now = new Date().toISOString();
  const info = db.prepare(
    'INSERT INTO password_resets (phone, code, expires_at, created_at) VALUES (?, ?, ?, ?)'
  ).run(phone, code, expiresAt, now);
  return db.prepare('SELECT * FROM password_resets WHERE id = ?').get(info.lastInsertRowid);
}

function getPasswordReset(phone, code) {
  return (
    db.prepare(
      'SELECT * FROM password_resets WHERE phone = ? AND code = ? AND used = 0 AND expires_at > ? ORDER BY id DESC LIMIT 1'
    ).get(phone, code, new Date().toISOString()) || null
  );
}

function getLatestPasswordReset(phone) {
  return (
    db.prepare(
      'SELECT * FROM password_resets WHERE phone = ? AND used = 0 AND expires_at > ? ORDER BY id DESC LIMIT 1'
    ).get(phone, new Date().toISOString()) || null
  );
}

function countRecentPasswordResets(phone, sinceIso) {
  return db.prepare(
    'SELECT COUNT(*) AS n FROM password_resets WHERE phone = ? AND created_at > ?'
  ).get(phone, sinceIso).n;
}

function markPasswordResetUsed(id) {
  db.prepare('UPDATE password_resets SET used = 1 WHERE id = ?').run(id);
}

function deletePasswordReset(id) {
  db.prepare('DELETE FROM password_resets WHERE id = ?').run(id);
}

function incrementPasswordResetAttempts(id) {
  db.prepare('UPDATE password_resets SET attempts = attempts + 1 WHERE id = ?').run(id);
  const row = db.prepare('SELECT attempts FROM password_resets WHERE id = ?').get(id);
  return row ? Number(row.attempts) : 0;
}

// ---- ranking ----
// Ranking contínuo: não há temporadas nem prazo — o ranking nunca zera
// e o reinício do servidor não apaga nada (o banco é externo em produção).
// Cada jogador entra com a soma da sua melhor partida terminada de cada
// fase (mais pontos; empatando, o menor tempo). Quem só terminou uma
// fase mantém os pontos dela — a outra entra como zero até ser jogada.
// Antes a consulta filtrava só a fase 1, então gabaritar a fase 2 não
// mudava posição, pontos nem tempo no ranking (Felipão, 2026-12-21).
function getRanking(limit = 100) {
  return db
    .prepare(
      `SELECT player_id, name, correct, time, points,
              correct1, correct2, points1, points2, time1, time2, finished_at
       FROM (
         SELECT player_id, name,
                SUM(correct) AS correct,
                SUM(time) AS time,
                SUM(points) AS points,
                MAX(CASE WHEN phase = 1 THEN correct ELSE 0 END) AS correct1,
                MAX(CASE WHEN phase = 2 THEN correct ELSE 0 END) AS correct2,
                MAX(CASE WHEN phase = 1 THEN points ELSE 0 END) AS points1,
                MAX(CASE WHEN phase = 2 THEN points ELSE 0 END) AS points2,
                MAX(CASE WHEN phase = 1 THEN time ELSE 0 END) AS time1,
                MAX(CASE WHEN phase = 2 THEN time ELSE 0 END) AS time2,
                MAX(finished_at) AS finished_at
         FROM (
           SELECT r.player_id AS player_id, p.name AS name,
                  COALESCE(r.phase, 1) AS phase,
                  CASE
                    WHEN COALESCE(r.phase, 1) = 2 AND r.correct_count > 12 THEN 12
                    WHEN COALESCE(r.phase, 1) = 1 AND r.correct_count > 15 THEN 15
                    ELSE r.correct_count
                  END AS correct,
                  r.elapsed_seconds AS time,
                  r.points AS points, r.finished_at AS finished_at,
                  ROW_NUMBER() OVER (
                    PARTITION BY r.player_id, COALESCE(r.phase, 1)
                    ORDER BY r.points DESC, r.elapsed_seconds ASC, r.finished_at ASC
                  ) AS rn
           FROM runs r JOIN players p ON p.id = r.player_id
           WHERE r.status = 'finished' AND COALESCE(r.phase, 1) IN (1, 2)
         ) WHERE rn = 1
         GROUP BY player_id, name
       )
       ORDER BY points DESC, time ASC, finished_at ASC, player_id ASC LIMIT ?`
    )
    .all(limit);
}

module.exports = {
  db,
  normalizePhone,
  hashPassword,
  verifyPassword,
  createPlayer,
  getPlayerById,
  getPlayerByPhone,
  updatePlayer,
  createSession,
  getPlayerByToken,
  getActiveRun,
  createRun,
  getRunAnswers,
  recordAnswer,
  updateRun,
  countRuns,
  getLastFinishedRun,
  createPasswordReset,
  getPasswordReset,
  getLatestPasswordReset,
  countRecentPasswordResets,
  markPasswordResetUsed,
  deletePasswordReset,
  incrementPasswordResetAttempts,
  getRanking,
};
