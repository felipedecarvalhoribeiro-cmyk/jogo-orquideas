// Entrada serverless da Vercel: o mesmo handler do servidor local.
// O vercel.json reescreve /api/* para cá; os arquivos de public/
// são servidos estaticamente pela Vercel.
'use strict';

module.exports = require('../handler');
