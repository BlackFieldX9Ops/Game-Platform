// E-mail pela Resend. No ambiente de testes as mensagens vão para a tabela dev_outbox.
import { runNow } from './db.js';
import { PROD, env } from './env.js';

export const mailOn = () => !!env.RESEND_API_KEY;
export const canMail = () => mailOn() || !PROD;
const FROM = env.MAIL_FROM || 'Game Platform <onboarding@resend.dev>';
export async function sendMail(to, subject, text) {
  if (!mailOn()) {
    if (PROD) return false;
    await runNow('INSERT INTO dev_outbox (to_email, subject, body) VALUES (?,?,?)', to, subject, text);
    return true;
  }
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: 'Bearer ' + env.RESEND_API_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({ from: FROM, to: [to], subject, text }),
      signal: AbortSignal.timeout(12000),
    });
    return r.ok;
  } catch {
    return false;
  }
}
