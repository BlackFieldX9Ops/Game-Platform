// Ações pesadas do painel pedem confirmação (código por e-mail ou senha), válida por 10 minutos. Também lista e encerra sessões.
import { all, get, run, runNow } from './db.js';
import { env, PROD } from './env.js';
import { HttpError, bad, int, wrap, wrapIO } from './http.js';
import { adminOnly, auth, logAct, logNow, staffOnly } from './ctx.js';
import { canMail, sendMail } from './mail.js';
import { checkPassword, limit, randomHex, same, sha256, sixDigits } from './security-core.js';

const TTL = 10 * 60_000;
const gate = () => PROD || env.CONFIRM_GATE !== 'off';
const row = (userId, kind) => get('SELECT * FROM staff_confirm WHERE user_id = ? AND kind = ?', userId, kind);
const put = (userId, kind, hash) =>
  run(
    'INSERT INTO staff_confirm (user_id, kind, hash, exp, tries, sent_at) VALUES (?,?,?,?,0,?) ON CONFLICT (user_id, kind) DO UPDATE SET hash = excluded.hash, exp = excluded.exp, tries = 0, sent_at = excluded.sent_at',
    userId,
    kind,
    hash,
    Date.now() + TTL,
    Date.now(),
  );

export async function confirmed(req) {
  if (!gate()) return true;
  const h = String(req.headers['x-confirm'] || ''),
    t = h && (await row(req.user.id, 'token'));
  return !!t && t.exp > Date.now() && same(sha256(h), t.hash);
}
export async function confirmCheck(req) {
  if (!(await confirmed(req))) throw new HttpError(428, 'Confirme sua identidade para continuar');
}
const mask = e => {
  const [a, b] = String(e).split('@');
  return a.slice(0, 2) + '***@' + b;
};

export function mountStaffConfirm(app) {
  app.get('/api/admin/confirm', auth, staffOnly, async (req, res) =>
    res.json({ gate: gate(), method: canMail() ? 'email' : 'password', active: await confirmed(req) }),
  );
  app.post(
    '/api/admin/confirm/request',
    auth,
    staffOnly,
    wrapIO(async (req, res) => {
      if (!canMail()) return res.json({ method: 'password' });
      const prev = await row(req.user.id, 'code');
      if (prev && Date.now() - prev.sent_at < 30_000) bad('Espere alguns segundos para pedir outro código', 429);
      const code = sixDigits();
      await put(req.user.id, 'code', sha256(req.user.id + ':' + code));
      const ok = await sendMail(
        req.user.email,
        `Código de confirmação: ${code}`,
        `Seu código para confirmar uma ação no painel do Game Platform: ${code}\n\nVale por 10 minutos. Se não foi você, troque a sua senha agora.`,
      );
      if (!ok) bad('Não foi possível enviar o e-mail agora', 502);
      res.json({ method: 'email', to: mask(req.user.email) });
    }),
  );
  app.post(
    '/api/admin/confirm/verify',
    auth,
    staffOnly,
    wrap(async (req, res) => {
      const b = req.body;
      if (b.password !== undefined) {
        await limit('confirm:' + req.user.id, 10, 15 * 60_000);
        if (!(await checkPassword(b.password, req.user.pass_hash))) {
          await logNow(req, 'Confirmação falhou', 'senha incorreta');
          bad('Senha incorreta', 401);
        }
      } else {
        const k = await row(req.user.id, 'code');
        if (!k || k.exp < Date.now()) bad('Código inválido ou vencido');
        if (k.tries >= 5) bad('Muitas tentativas. Peça um código novo.', 429);
        if (!same(k.hash, sha256(req.user.id + ':' + String(b.code || '').trim()))) {
          await runNow("UPDATE staff_confirm SET tries = tries + 1 WHERE user_id = ? AND kind = 'code'", req.user.id);
          bad('Código inválido ou vencido');
        }
        await run("DELETE FROM staff_confirm WHERE user_id = ? AND kind = 'code'", req.user.id);
      }
      const token = randomHex(24);
      await put(req.user.id, 'token', sha256(token));
      res.json({ token, expires: Date.now() + TTL });
    }),
  );

  // ---------- sessões da equipe ----------
  app.get('/api/admin/sessions', auth, adminOnly, async (_req, res) => {
    res.json({
      sessions: (
        await all(
          "SELECT id, name, role, last_seen, last_ip, last_ua FROM users WHERE role IN ('admin','mod') ORDER BY last_seen DESC NULLS LAST",
        )
      ).map(u => ({ ...u, ua: String(u.last_ua || '').slice(0, 90) })),
    });
  });
  app.post(
    '/api/admin/users/:id/logout',
    auth,
    adminOnly,
    wrap(async (req, res) => {
      await confirmCheck(req);
      const id = int(req.params.id, 'id'),
        t = await get('SELECT id, name FROM users WHERE id = ?', id);
      if (!t) bad('Usuário não encontrado', 404);
      await run('UPDATE users SET token_ver = token_ver + 1 WHERE id = ?', id);
      await logAct(req, 'Sessões encerradas', t.name, id);
      res.json({ ok: true, self: id === req.user.id });
    }),
  );
}
