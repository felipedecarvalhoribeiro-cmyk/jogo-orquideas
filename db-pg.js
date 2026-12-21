// Camada de dados — Postgres gerenciado (Neon/Supabase, plano grátis).
// Backend de produção, usado quando DATABASE_URL está definido.
// Mesma interface do db-sqlite.js; todas as funções são assíncronas
// (o servidor usa `await` em todas as chamadas do banco).
// O esquema é o mesmo do SQLite: jogadores, sessões, partidas,
// respostas. Timestamps guardados como texto ISO (igual ao SQLite),
// então as comparações de expiração se comportam do mesmo jeito.
// O ranking é contínuo: melhor partida terminada de cada jogador,
// por acertos e, empatando, pelo menor tempo. Sem temporadas.
'use strict';

const crypto = require('crypto');
const { Pool } = require('pg');

const DATABASE_URL = process.env.DATABASE_URL;
// SSL só quando a string de conexão pedir (sslmode=require e afins —
// é o que Neon e Supabase colocam na URL deles). Sem sslmode, ou com
// sslmode=disable (ex.: Postgres local), conecta sem SSL: um servidor
// sem SSL recusa a conexão se o cliente tentar SSL.
const sslModeMatch = (DATABASE_URL || '').match(/sslmode=([^&]+)/i);
const sslMode = sslModeMatch ? sslModeMatch[1].toLowerCase() : null;
const useSsl = !!sslMode && sslMode !== 'disable';

const pool = new Pool({
  connectionString: DATABASE_URL,
  ssl: useSsl ? { rejectUnauthorized: false } : false,
  max: 5,
});
pool.on('error', (err) => console.error('[db] erro no pool do Postgres:', err.message));

let initPromise = null;
function ensureInit() {
  if (!initPromise) {
    initPromise = pool
      .query(
        `
        CREATE TABLE IF NOT EXISTS players (
          id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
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
        -- Migração: bancos criados antes do orquidário ganham as colunas.
        ALTER TABLE players ADD COLUMN IF NOT EXISTS garden_watered_at TEXT;
        ALTER TABLE players ADD COLUMN IF NOT EXISTS garden_fed_at TEXT;
        ALTER TABLE players ADD COLUMN IF NOT EXISTS garden_plant_at TEXT;
        ALTER TABLE players ADD COLUMN IF NOT EXISTS garden_dead INTEGER NOT NULL DEFAULT 0;
        ALTER TABLE players ADD COLUMN IF NOT EXISTS garden_log TEXT NOT NULL DEFAULT '[]';
        ALTER TABLE players ADD COLUMN IF NOT EXISTS garden_flowered INTEGER NOT NULL DEFAULT 0;
        ALTER TABLE players ADD COLUMN IF NOT EXISTS garden_water_level INTEGER;
        ALTER TABLE players ADD COLUMN IF NOT EXISTS garden_fertilizer_level INTEGER;
        ALTER TABLE players ADD COLUMN IF NOT EXISTS garden_dead_cause TEXT;
        ALTER TABLE players ADD COLUMN IF NOT EXISTS garden_flower_progress REAL;
        ALTER TABLE players ADD COLUMN IF NOT EXISTS garden_flower_at TEXT;
        ALTER TABLE players ADD COLUMN IF NOT EXISTS garden_resting INTEGER;
        ALTER TABLE players ADD COLUMN IF NOT EXISTS email TEXT;
        ALTER TABLE players ADD COLUMN IF NOT EXISTS last_seen_rank INTEGER;
        ALTER TABLE players ADD COLUMN IF NOT EXISTS completed_phase2 INTEGER NOT NULL DEFAULT 0;
        ALTER TABLE players ADD COLUMN IF NOT EXISTS phase2_plant_id TEXT;
        ALTER TABLE players ADD COLUMN IF NOT EXISTS best_correct2 INTEGER NOT NULL DEFAULT 0;
        ALTER TABLE players ADD COLUMN IF NOT EXISTS garden2_watered_at TEXT;
        ALTER TABLE players ADD COLUMN IF NOT EXISTS garden2_fed_at TEXT;
        ALTER TABLE players ADD COLUMN IF NOT EXISTS garden2_plant_at TEXT;
        ALTER TABLE players ADD COLUMN IF NOT EXISTS garden2_dead INTEGER NOT NULL DEFAULT 0;
        ALTER TABLE players ADD COLUMN IF NOT EXISTS garden2_log TEXT NOT NULL DEFAULT '[]';
        ALTER TABLE players ADD COLUMN IF NOT EXISTS garden2_flowered INTEGER NOT NULL DEFAULT 0;
        ALTER TABLE players ADD COLUMN IF NOT EXISTS garden2_water_level INTEGER;
        ALTER TABLE players ADD COLUMN IF NOT EXISTS garden2_fertilizer_level INTEGER;
        ALTER TABLE players ADD COLUMN IF NOT EXISTS garden2_dead_cause TEXT;
        ALTER TABLE players ADD COLUMN IF NOT EXISTS garden2_flower_progress REAL;
        ALTER TABLE players ADD COLUMN IF NOT EXISTS garden2_flower_at TEXT;
        ALTER TABLE players ADD COLUMN IF NOT EXISTS garden2_resting INTEGER;
        -- Códigos de recuperação de senha (6 dígitos, 15 min, uso único).
        CREATE TABLE IF NOT EXISTS password_resets (
          id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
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
          id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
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
        ALTER TABLE runs ADD COLUMN IF NOT EXISTS phase INTEGER NOT NULL DEFAULT 1;
        ALTER TABLE runs ADD COLUMN IF NOT EXISTS quiz_correct INTEGER NOT NULL DEFAULT 0;
        ALTER TABLE runs ADD COLUMN IF NOT EXISTS pest_correct INTEGER NOT NULL DEFAULT 0;
        CREATE TABLE IF NOT EXISTS answers (
          id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          run_id INTEGER NOT NULL,
          step_index INTEGER NOT NULL,
          option_index INTEGER NOT NULL,
          correct INTEGER NOT NULL,
          UNIQUE(run_id, step_index)
        );
        `
      )
      .catch((e) => {
        initPromise = null;
        throw e;
      });
  }
  return initPromise;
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
async function createPlayer(name, phone, password, email) {
  await ensureInit();
  const now = new Date().toISOString();
  const { rows } = await pool.query(
    'INSERT INTO players (name, phone, password_hash, created_at, email) VALUES ($1, $2, $3, $4, $5) RETURNING *',
    [name.trim(), phone, hashPassword(password), now, email || null]
  );
  return rows[0];
}

async function getPlayerById(id) {
  await ensureInit();
  const { rows } = await pool.query('SELECT * FROM players WHERE id = $1', [id]);
  return rows[0] || null;
}

async function getPlayerByPhone(phone) {
  await ensureInit();
  const { rows } = await pool.query('SELECT * FROM players WHERE phone = $1', [phone]);
  return rows[0] || null;
}

async function updatePlayer(id, fields) {
  const keys = Object.keys(fields);
  if (!keys.length) return;
  await ensureInit();
  const sets = keys.map((k, i) => `${k} = $${i + 1}`).join(', ');
  await pool.query(`UPDATE players SET ${sets} WHERE id = $${keys.length + 1}`, [
    ...keys.map((k) => fields[k]),
    id,
  ]);
}

// ---- sessões ----
async function createSession(playerId) {
  await ensureInit();
  const token = crypto.randomBytes(32).toString('hex');
  const expires = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  await pool.query('INSERT INTO sessions (token, player_id, expires_at) VALUES ($1, $2, $3)', [
    token,
    playerId,
    expires,
  ]);
  return token;
}

async function getPlayerByToken(token) {
  if (!token) return null;
  await ensureInit();
  const { rows } = await pool.query(
    'SELECT p.* FROM sessions s JOIN players p ON p.id = s.player_id WHERE s.token = $1 AND s.expires_at > $2',
    [token, new Date().toISOString()]
  );
  return rows[0] || null;
}

// ---- partidas ----
async function getActiveRun(playerId) {
  await ensureInit();
  const { rows } = await pool.query(
    "SELECT * FROM runs WHERE player_id = $1 AND status = 'active' ORDER BY id DESC LIMIT 1",
    [playerId]
  );
  return rows[0] || null;
}

async function createRun(playerId, phase = 1) {
  await ensureInit();
  const now = new Date().toISOString();
  const { rows } = await pool.query(
    'INSERT INTO runs (player_id, started_at, phase) VALUES ($1, $2, $3) RETURNING *',
    [playerId, now, phase]
  );
  return rows[0];
}

async function getRunAnswers(runId) {
  await ensureInit();
  const { rows } = await pool.query(
    'SELECT * FROM answers WHERE run_id = $1 ORDER BY step_index',
    [runId]
  );
  return rows;
}

async function recordAnswer(runId, stepIndex, optionIndex, correct) {
  await ensureInit();
  await pool.query(
    'INSERT INTO answers (run_id, step_index, option_index, correct) VALUES ($1, $2, $3, $4)',
    [runId, stepIndex, optionIndex, correct ? 1 : 0]
  );
}

async function updateRun(id, fields) {
  const keys = Object.keys(fields);
  if (!keys.length) return;
  await ensureInit();
  const sets = keys.map((k, i) => `${k} = $${i + 1}`).join(', ');
  await pool.query(`UPDATE runs SET ${sets} WHERE id = $${keys.length + 1}`, [
    ...keys.map((k) => fields[k]),
    id,
  ]);
}

async function countRuns(playerId, phase) {
  await ensureInit();
  const { rows } = phase
    ? await pool.query('SELECT COUNT(*) AS n FROM runs WHERE player_id = $1 AND phase = $2', [playerId, phase])
    : await pool.query('SELECT COUNT(*) AS n FROM runs WHERE player_id = $1', [playerId]);
  return Number(rows[0].n);
}

async function getLastFinishedRun(playerId) {
  await ensureInit();
  const { rows } = await pool.query(
    "SELECT * FROM runs WHERE player_id = $1 AND status = 'finished' ORDER BY id DESC LIMIT 1",
    [playerId]
  );
  return rows[0] || null;
}

// ---- recuperação de senha (códigos por e-mail) ----
// Código de 6 dígitos, 15 min, uso único. Limite de geração: 3 por hora
// por telefone. Tentativas erradas contam; com 5 erros o código é apagado.
async function createPasswordReset(phone, code, expiresAt) {
  await ensureInit();
  const now = new Date().toISOString();
  const { rows } = await pool.query(
    'INSERT INTO password_resets (phone, code, expires_at, created_at) VALUES ($1, $2, $3, $4) RETURNING *',
    [phone, code, expiresAt, now]
  );
  return rows[0];
}

async function getPasswordReset(phone, code) {
  await ensureInit();
  const { rows } = await pool.query(
    'SELECT * FROM password_resets WHERE phone = $1 AND code = $2 AND used = 0 AND expires_at > $3 ORDER BY id DESC LIMIT 1',
    [phone, code, new Date().toISOString()]
  );
  return rows[0] || null;
}

async function getLatestPasswordReset(phone) {
  await ensureInit();
  const { rows } = await pool.query(
    'SELECT * FROM password_resets WHERE phone = $1 AND used = 0 AND expires_at > $2 ORDER BY id DESC LIMIT 1',
    [phone, new Date().toISOString()]
  );
  return rows[0] || null;
}

async function countRecentPasswordResets(phone, sinceIso) {
  await ensureInit();
  const { rows } = await pool.query(
    'SELECT COUNT(*) AS n FROM password_resets WHERE phone = $1 AND created_at > $2',
    [phone, sinceIso]
  );
  return Number(rows[0].n);
}

async function markPasswordResetUsed(id) {
  await ensureInit();
  await pool.query('UPDATE password_resets SET used = 1 WHERE id = $1', [id]);
}

async function deletePasswordReset(id) {
  await ensureInit();
  await pool.query('DELETE FROM password_resets WHERE id = $1', [id]);
}

async function incrementPasswordResetAttempts(id) {
  await ensureInit();
  const { rows } = await pool.query(
    'UPDATE password_resets SET attempts = attempts + 1 WHERE id = $1 RETURNING attempts',
    [id]
  );
  return rows[0] ? Number(rows[0].attempts) : 0;
}

// ---- ranking ----
// Ranking contínuo: cada jogador entra com a soma da sua melhor
// partida terminada de cada fase (mais pontos; empatando, o menor
// tempo). Quem só terminou uma fase mantém os pontos dela — a outra
// entra como zero até ser jogada. Antes a consulta filtrava só a
// fase 1, então gabaritar a fase 2 não mudava o ranking.
async function getRanking(limit = 100) {
  await ensureInit();
  const { rows } = await pool.query(
    `SELECT player_id, name, correct, time, points,
            correct1, correct2, points1, points2, time1, time2, finished_at
     FROM (
       SELECT player_id, name,
              SUM(correct)::int AS correct,
              SUM(time)::int AS time,
              SUM(points)::int AS points,
              MAX(CASE WHEN phase = 1 THEN correct ELSE 0 END)::int AS correct1,
              MAX(CASE WHEN phase = 2 THEN correct ELSE 0 END)::int AS correct2,
              MAX(CASE WHEN phase = 1 THEN points ELSE 0 END)::int AS points1,
              MAX(CASE WHEN phase = 2 THEN points ELSE 0 END)::int AS points2,
              MAX(CASE WHEN phase = 1 THEN time ELSE 0 END)::int AS time1,
              MAX(CASE WHEN phase = 2 THEN time ELSE 0 END)::int AS time2,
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
       ) s WHERE rn = 1
       GROUP BY player_id, name
     ) ranked
     ORDER BY points DESC, time ASC, finished_at ASC, player_id ASC LIMIT $1`,
    [limit]
  );
  return rows;
}

async function close() {
  await pool.end();
}

module.exports = {
  pool,
  close,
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
