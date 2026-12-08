// Desafio Mais Orquídeas — versão pública (standalone).
// Servidor local: sobe o handler em HTTP na porta PORT.
// Na Vercel, o mesmo handler roda como função serverless em api/index.js.
'use strict';

const http = require('http');
const path = require('path');
const handler = require('./handler');

const PORT = parseInt(process.env.PORT || '3000', 10);

const server = http.createServer(handler);
server.listen(PORT, () => {
  console.log(`Desafio Mais Orquídeas rodando em ${handler.BASE_URL}`);
  console.log(`Banco: ${process.env.DATABASE_URL ? 'Postgres (DATABASE_URL)' : process.env.GAME_DB || path.join(__dirname, 'data', 'game.db')}`);
});
