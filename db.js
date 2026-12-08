// Camada de dados — escolhe o backend pelo ambiente:
//   DATABASE_URL definido → Postgres gerenciado (Neon/Supabase, produção)
//   sem DATABASE_URL      → SQLite local (node:sqlite, desenvolvimento)
// Os dois backends (db-pg.js e db-sqlite.js) exportam a mesma interface;
// o servidor usa `await` em todas as chamadas, então tanto faz se a
// implementação é síncrona (SQLite) ou assíncrona (Postgres).
// O ranking é contínuo nos dois: sem temporadas, sem prazo, sem arquivo.
'use strict';

module.exports = process.env.DATABASE_URL ? require('./db-pg') : require('./db-sqlite');
