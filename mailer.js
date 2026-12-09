// Envio de e-mail (recuperação de senha) via Resend, sem SDK: só fetch.
// Configuração por variáveis de ambiente:
//   RESEND_API_KEY      — chave da API do Resend (obrigatória para enviar)
//   RESEND_FROM         — remetente, ex.: "Desafio Mais Orquídeas <oi@maisorquideas.com.br>"
//   RESEND_API_BASE_URL — base da API (padrão https://api.resend.com; só
//                         para testes, onde um servidor local faz o papel
//                         do Resend)
// Sem RESEND_API_KEY (ou sem RESEND_FROM), o envio falha com erro claro
// (não quebra o app): quem chama devolve o erro ao jogador. Nenhuma chave
// é guardada aqui — só lida do ambiente na hora de enviar.
'use strict';

async function sendResetCode(email, code) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM;
  if (!apiKey || !from) {
    const err = new Error(
      'O envio de e-mail ainda não está configurado. Fale com a loja pelo WhatsApp para trocar sua senha.'
    );
    err.code = 'EMAIL_NOT_CONFIGURED';
    throw err;
  }
  const base = (process.env.RESEND_API_BASE_URL || 'https://api.resend.com').replace(/\/$/, '');
  let res;
  try {
    res = await fetch(`${base}/emails`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [email],
        subject: 'Seu código para trocar a senha — Desafio Mais Orquídeas',
        text:
          `Seu código para trocar a senha do Desafio Mais Orquídeas é: ${code}\n\n` +
          'Ele vale por 15 minutos. Se você não pediu, ignore este e-mail.',
      }),
    });
  } catch (e) {
    const err = new Error('Não consegui enviar o e-mail com o código. Tente de novo em instantes.');
    err.code = 'EMAIL_SEND_FAILED';
    throw err;
  }
  if (!res.ok) {
    const err = new Error('Não consegui enviar o e-mail com o código. Tente de novo em instantes.');
    err.code = 'EMAIL_SEND_FAILED';
    throw err;
  }
  return true;
}

module.exports = { sendResetCode };
