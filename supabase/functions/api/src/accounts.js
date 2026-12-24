// Contas: cadastro, login, perfil, Google, senha, confirmação de e-mail, progresso entre aparelhos e exclusão da conta.
import { all, get, run, runNow, tx } from './db.js';
import { API_URL, WEB_URL, env } from './env.js';
import { bad, parseJ, str, wrap, wrapIO } from './http.js';
import { badWord, val } from './config.js';
import { ADMIN_EMAIL, auth, devAdmin, notify, ownUser, parseFav, publicUser, sign } from './ctx.js';
import { emit } from './notifications.js';
import { canMail, sendMail } from './mail.js';
import { connection } from './realtime.js';
import { checkPassword, hashPassword, limiter, randomHex, readToken, sha256, signToken, sixDigits } from './security-core.js';
import { PHOTO, dropMedia, remove, saveMedia } from './storage.js';
import { isMediaUrl } from './storage-url.js';

const authLimit = limiter('auth', 30, 15 * 60_000);
const NAME_RE = /^[\p{L}\p{N}_.-]+$/u,
  EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const PLATFORMS = ['', 'celular', 'pc', 'console', 'todos'];
const byId = id => get('SELECT * FROM users WHERE id = ?', id);
const emailIn = b => str(b.email, 'E-mail', 5, 120).toLowerCase();

const G = {
  id: env.GOOGLE_CLIENT_ID || '',
  secret: env.GOOGLE_CLIENT_SECRET || '',
  tokenUrl: env.GOOGLE_TOKEN_URL || 'https://oauth2.googleapis.com/token',
  authUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
};
const googleOn = () => !!(G.id && G.secret && API_URL);
const callbackUrl = () => API_URL + '/api/auth/google/callback';

// Administrador só depois de provar que o e-mail é dele (código por e-mail ou Google).
async function promoteIfOwner(u) {
  if (!ADMIN_EMAIL || u.role === 'admin' || !u.email_verified || String(u.email).toLowerCase() !== ADMIN_EMAIL) return u;
  await get('SELECT gp.make_admin(?::text) AS m', ADMIN_EMAIL);
  return byId(u.id);
}
async function welcome(id) {
  await notify(id, 'Bem-vindo à Game Platform', 'Jogue, crie e compartilhe seus jogos.');
  const coins = val('welcomeCoins');
  if (coins > 0) {
    await run('UPDATE users SET coins = coins + ? WHERE id = ?', coins, id);
    await run('INSERT INTO coin_log (user_id, delta, note) VALUES (?,?,?)', id, coins, 'Boas-vindas');
  }
  return byId(id);
}

// ---------- códigos de 6 números por e-mail ----------
async function issueCode(email, kind) {
  const code = sixDigits();
  await run(
    'INSERT INTO auth_codes (email, kind, code_hash, expires_at, attempts) VALUES (?,?,?,?,0) ON CONFLICT (email, kind) DO UPDATE SET code_hash = excluded.code_hash, expires_at = excluded.expires_at, attempts = 0',
    email,
    kind,
    sha256(`${email}:${kind}:${code}`),
    Date.now() + 15 * 60_000,
  );
  const what = kind === 'reset' ? 'recuperar a sua senha' : 'confirmar o seu e-mail';
  return sendMail(
    email,
    `Seu código do Game Platform: ${code}`,
    `Use este código para ${what}: ${code}\n\nEle vale por 15 minutos. Se não foi você, ignore esta mensagem.`,
  );
}
async function checkCode(email, kind, code) {
  const row = await get('SELECT * FROM auth_codes WHERE email = ? AND kind = ?', email, kind);
  if (!row || row.expires_at < Date.now()) bad('Código inválido ou vencido');
  if (row.attempts >= 5) bad('Muitas tentativas. Peça um código novo.', 429);
  if (row.code_hash !== sha256(`${email}:${kind}:${String(code || '').trim()}`)) {
    await runNow('UPDATE auth_codes SET attempts = attempts + 1 WHERE email = ? AND kind = ?', email, kind);
    bad('Código inválido ou vencido');
  }
  await run('DELETE FROM auth_codes WHERE email = ? AND kind = ?', email, kind);
}

export function mountAccounts(app) {
  // ---------- cadastro e login ----------
  app.post(
    '/api/auth/register',
    authLimit,
    wrap(async (req, res) => {
      const name = str(req.body.name, 'Nome', 3, 20);
      if (!NAME_RE.test(name)) bad('O nome só pode ter letras, números, _ . e -');
      const email = emailIn(req.body);
      if (!EMAIL_RE.test(email)) bad('E-mail inválido');
      if (!val('signupOpen')) bad('Os cadastros estão fechados no momento. Tente mais tarde.', 403);
      const password = str(req.body.password, 'Senha', val('minPassword'), 72);
      if (val('blockedDomains').includes(email.split('@')[1])) bad('Este tipo de e-mail não pode ser usado para criar conta', 403);
      if (badWord(name)) bad('Esse nome não é permitido');
      if (await get('SELECT 1 AS x FROM users WHERE email = ?', email)) bad('Esse e-mail já está cadastrado', 409);
      if (await get('SELECT 1 AS x FROM users WHERE name = ?', name)) bad('Esse nome já está em uso', 409);
      const r = await run(
        'INSERT INTO users (name, email, pass_hash, role) VALUES (?,?,?,?)',
        name,
        email,
        await hashPassword(password),
        devAdmin(email) ? 'admin' : 'user',
      );
      const u = await welcome(r.id);
      res.status(201).json({ token: await sign(u), user: publicUser(u) });
    }),
  );
  app.post(
    '/api/auth/login',
    authLimit,
    wrap(async (req, res) => {
      const u = await get('SELECT * FROM users WHERE email = ?', emailIn(req.body));
      if (!u || !(await checkPassword(req.body.password, u.pass_hash))) bad('E-mail ou senha incorretos', 401);
      if (u.status !== 'active') {
        const until = u.status_until ? ' até ' + u.status_until.slice(0, 10).split('-').reverse().join('/') : '';
        bad(
          u.status === 'banned'
            ? 'Conta banida. Fale com a administração.'
            : `Conta suspensa${until}${u.status_reason ? ': ' + u.status_reason : ''}`,
          403,
        );
      }
      res.json({ token: await sign(u), user: publicUser(u) });
    }),
  );
  app.get('/api/auth/config', (_req, res) => res.json({ google: googleOn(), mail: canMail() }));

  // ---------- perfil ----------
  app.get('/api/me', auth, (req, res) => res.json({ user: ownUser(req.user) }));
  app.patch(
    '/api/me',
    auth,
    wrap(async (req, res) => {
      const b = req.body,
        cur = req.user;
      let { name, avatar, platform } = cur,
        bio = cur.bio || '',
        banner = cur.banner_img,
        fav = parseFav(cur.fav_games);
      if (b.name !== undefined) {
        name = str(b.name, 'Nome', 3, 20);
        if (!NAME_RE.test(name)) bad('O nome só pode ter letras, números, _ . e -');
        if (badWord(name)) bad('Esse nome não é permitido');
        const taken = await get('SELECT id FROM users WHERE name = ?', name);
        if (taken && taken.id !== cur.id) bad('Esse nome já está em uso', 409);
      }
      if (b.bio !== undefined) {
        if (typeof b.bio !== 'string') bad('Texto inválido');
        bio = b.bio.trim().slice(0, 120);
        if (badWord(bio)) bad('Sua bio tem uma palavra que não é permitida.');
      }
      if (b.favGames !== undefined) {
        if (!Array.isArray(b.favGames)) bad('Lista de jogos inválida');
        fav = [...new Set(b.favGames.map(x => String(x).trim().replace(/\s+/g, ' ').slice(0, 24)).filter(x => x.length >= 2))].slice(0, 8);
      }
      if (b.platform !== undefined) {
        if (!PLATFORMS.includes(b.platform)) bad('Plataforma inválida');
        platform = b.platform;
      }
      const image = async (key, now, folder, max, msg) =>
        !(key in b) || isMediaUrl(b[key]) ? now : b[key] ? saveMedia(folder, b[key], { max, msg, types: PHOTO }) : null;
      avatar = await image('avatar', avatar, 'avatars', 80_000, 'Foto inválida (use JPG, PNG ou WebP pequenos)');
      banner = await image('bannerImg', banner, 'banners', 220_000, 'Capa inválida (use JPG, PNG ou WebP)');
      await run(
        'UPDATE users SET name = ?, bio = ?, avatar = ?, banner_img = ?, fav_games = ?, platform = ? WHERE id = ?',
        name,
        bio,
        avatar,
        banner,
        JSON.stringify(fav),
        platform,
        cur.id,
      );
      await dropMedia(avatar !== cur.avatar && cur.avatar, banner !== cur.banner_img && cur.banner_img);
      res.json({ user: publicUser(await byId(cur.id)) });
    }),
  );
  // Sinal de vida (define quem aparece como online) e dados da conexão em tempo real.
  app.post('/api/presence', auth, async (req, res) => {
    const on = req.body.on !== false;
    await run(`UPDATE users SET last_seen = now() - interval '${on ? 0 : 10} minutes' WHERE id = ?`, req.user.id);
    if (!on) await run('DELETE FROM playing WHERE user_id = ?', req.user.id);
    res.json({ ok: true });
  });
  app.get('/api/realtime', auth, async (req, res) => res.json(await connection(req.user)));

  // ---------- meus dados: exportar e excluir ----------
  app.get('/api/me/export', auth, async (req, res) => {
    const id = req.user.id,
      { pass_hash, perms, token_ver, stale, ...user } = req.user;
    const rows = async (t, w = 'user_id = ?', n = 1) => all(`SELECT * FROM ${t} WHERE ${w} ORDER BY 1 LIMIT 5000`, ...Array(n).fill(id));
    res.set('content-disposition', 'attachment; filename="meus-dados.json"').json({
      user,
      games: (await rows('games', 'owner_id = ?')).map(({ code_path, ...g }) => g),
      posts: await rows('posts'),
      comments: await rows('comments'),
      reviews: await rows('reviews'),
      messages: await rows('messages', 'from_id = ? OR to_id = ?', 2),
      purchases: await rows('purchases'),
      orders: await rows('orders'),
      coins: await rows('coin_log'),
      scores: await rows('scores'),
    });
  });
  app.delete(
    '/api/me',
    auth,
    authLimit,
    wrap(async (req, res) => {
      const u = req.user;
      if (u.role === 'admin') bad('Contas de administrador não podem ser excluídas pelo app', 403);
      if (
        String(req.body.phrase || '')
          .trim()
          .toUpperCase() !== 'EXCLUIR'
      )
        bad('Digite EXCLUIR para confirmar');
      if (!u.google_id && !(await checkPassword(req.body.password, u.pass_hash))) bad('Senha incorreta', 401);
      // jogos já vendidos continuam com quem comprou, sob uma conta sem dados pessoais
      const sold = await get('SELECT 1 AS x FROM games g JOIN purchases p ON p.game_id = g.id WHERE g.owner_id = ? LIMIT 1', u.id);
      const games = await all(
        'SELECT code_path, cover FROM games g WHERE owner_id = ? AND NOT EXISTS (SELECT 1 FROM purchases p WHERE p.game_id = g.id)',
        u.id,
      );
      if (sold) {
        await run("UPDATE games SET status = 'removed', featured = 0 WHERE owner_id = ? AND id IN (SELECT game_id FROM purchases)", u.id);
        await run('DELETE FROM games WHERE owner_id = ? AND id NOT IN (SELECT game_id FROM purchases)', u.id);
        for (const t of [
          'posts',
          'comments',
          'reviews',
          'progress',
          'push_devices',
          'user_items',
          'scores',
          'library',
          'wishlist',
          'space_members',
          'room_msgs',
        ])
          await run(`DELETE FROM ${t} WHERE user_id = ?`, u.id);
        await run('DELETE FROM messages WHERE from_id = ? OR to_id = ?', u.id, u.id);
        await run('DELETE FROM friends WHERE requester_id = ? OR addressee_id = ?', u.id, u.id);
        await run('DELETE FROM follows WHERE follower_id = ? OR followed_id = ?', u.id, u.id);
        await run(
          "UPDATE users SET name = ?, email = ?, pass_hash = '!', google_id = NULL, avatar = NULL, banner_img = NULL, bio = '', fav_games = '[]', status = 'banned', status_reason = 'conta excluída', token_ver = token_ver + 1, last_ip = NULL, last_ua = NULL WHERE id = ?",
          'excluida-' + u.id,
          `excluida-${u.id}@invalido`,
          u.id,
        );
      } else await run('DELETE FROM users WHERE id = ?', u.id);
      await remove(
        'games',
        games.map(g => g.code_path),
      );
      await dropMedia(u.avatar, u.banner_img, ...games.map(g => g.cover));
      res.json({ ok: true });
    }),
  );

  // ---------- recuperar senha e confirmar e-mail ----------
  app.post(
    '/api/auth/forgot',
    authLimit,
    wrapIO(async (req, res) => {
      const email = emailIn(req.body);
      if (await get("SELECT 1 AS x FROM users WHERE email = ? AND status = 'active'", email)) await issueCode(email, 'reset');
      res.json({ ok: true }); // resposta igual exista a conta ou não
    }),
  );
  app.post(
    '/api/auth/reset',
    authLimit,
    wrap(async (req, res) => {
      const email = emailIn(req.body),
        password = str(req.body.password, 'Senha', val('minPassword'), 72);
      const u = await get("SELECT * FROM users WHERE email = ? AND status = 'active'", email);
      if (!u) bad('Código inválido ou vencido');
      await checkCode(email, 'reset', req.body.code);
      // trocar a senha encerra os logins antigos em todos os aparelhos
      await run(
        'UPDATE users SET pass_hash = ?, email_verified = 1, token_ver = token_ver + 1 WHERE id = ?',
        await hashPassword(password),
        u.id,
      );
      await emit(u.id, 'Senha alterada', 'A senha da sua conta foi redefinida. Se não foi você, fale com a administração.', {
        cat: 'security',
        important: true,
        kind: 'security',
      });
      const now = await promoteIfOwner(await byId(u.id));
      res.json({ token: await sign(now), user: ownUser(now) });
    }),
  );
  app.post(
    '/api/auth/verify/send',
    auth,
    authLimit,
    wrapIO(async (req, res) => {
      if (req.user.email_verified) return res.json({ ok: true, already: true });
      if (!(await issueCode(req.user.email, 'verify'))) bad('Não foi possível enviar o e-mail agora', 503);
      res.json({ ok: true });
    }),
  );
  app.post(
    '/api/auth/verify',
    auth,
    authLimit,
    wrap(async (req, res) => {
      await checkCode(String(req.user.email).toLowerCase(), 'verify', req.body.code);
      await run('UPDATE users SET email_verified = 1 WHERE id = ?', req.user.id);
      await promoteIfOwner(await byId(req.user.id));
      res.json({ ok: true });
    }),
  );

  // ---------- Google ----------
  // O Supabase não entrega páginas HTML: o resultado volta sempre para o site (auth.html), que devolve ao app.
  const back = (res, params) => res.redirect(`${WEB_URL}/auth.html#${new URLSearchParams(params)}`);
  app.get('/api/auth/google/start', async (req, res) => {
    if (!googleOn()) bad('Entrar com Google ainda não foi configurado neste servidor', 501);
    const state = await signToken({ app: req.query.app === '1' ? 1 : 0, n: randomHex(8), k: 'google' }, 600);
    res.redirect(
      G.authUrl +
        '?' +
        new URLSearchParams({
          client_id: G.id,
          redirect_uri: callbackUrl(),
          response_type: 'code',
          scope: 'openid email profile',
          state,
          prompt: 'select_account',
        }),
    );
  });
  async function uniqueName(base) {
    let n = String(base || 'Jogador')
      .normalize('NFKD')
      .replace(/[^\p{L}\p{N}_.-]/gu, '')
      .slice(0, 16);
    if (n.length < 3) n = 'Jogador';
    for (let i = 1, cand = n; ; cand = n.slice(0, 20 - String(++i).length) + i)
      if (!(await get('SELECT 1 AS x FROM users WHERE name = ?', cand))) return cand;
  }
  app.get(
    '/api/auth/google/callback',
    wrapIO(async (req, res) => {
      const st = await readToken(req.query.state);
      if (!st || st.k !== 'google') return back(res, { erro: 'link' });
      if (req.query.error || !req.query.code || !googleOn()) return back(res, { erro: 'recusado', app: st.app });
      let prof;
      try {
        const r = await fetch(G.tokenUrl, {
          method: 'POST',
          headers: { 'content-type': 'application/x-www-form-urlencoded' },
          signal: AbortSignal.timeout(12000),
          body: new URLSearchParams({
            code: String(req.query.code),
            client_id: G.id,
            client_secret: G.secret,
            redirect_uri: callbackUrl(),
            grant_type: 'authorization_code',
          }),
        });
        prof = parseJ(Buffer.from(String((await r.json()).id_token).split('.')[1], 'base64url').toString(), null);
      } catch {
        return back(res, { erro: 'google', app: st.app });
      }
      if (!prof || prof.aud !== G.id || !prof.email || prof.email_verified === false) return back(res, { erro: 'email', app: st.app });
      const email = String(prof.email).toLowerCase(),
        sub = String(prof.sub);
      const out = await tx(async () => {
        let u = (await get('SELECT * FROM users WHERE google_id = ?', sub)) || (await get('SELECT * FROM users WHERE email = ?', email));
        if (u && u.status !== 'active') return { erro: 'conta' };
        const random = await hashPassword(randomHex(24));
        if (!u) {
          if (!val('signupOpen')) return { erro: 'fechado' };
          const r = await run(
            'INSERT INTO users (name, email, pass_hash, role, email_verified, google_id) VALUES (?,?,?,?,1,?)',
            await uniqueName(prof.given_name || prof.name || email.split('@')[0]),
            email,
            random,
            'user',
            sub,
          );
          u = await welcome(r.id);
        } else if (!u.email_verified) {
          // Alguém pode ter cadastrado este e-mail antes sem ser o dono: a senha antiga e os logins abertos deixam de valer.
          await run(
            'UPDATE users SET google_id = ?, email_verified = 1, pass_hash = ?, token_ver = token_ver + 1 WHERE id = ?',
            sub,
            random,
            u.id,
          );
        } else if (!u.google_id) await run('UPDATE users SET google_id = ? WHERE id = ?', sub, u.id);
        await promoteIfOwner(await byId(u.id));
        const code = randomHex(24);
        await run('INSERT INTO auth_exchange (code, user_id, expires_at) VALUES (?,?,?)', code, u.id, Date.now() + 2 * 60_000);
        return { code };
      });
      back(res, { ...out, app: st.app });
    }),
  );
  app.post(
    '/api/auth/exchange',
    authLimit,
    wrap(async (req, res) => {
      const row = await get('DELETE FROM auth_exchange WHERE code = ? RETURNING *', String(req.body.code || '')); // uso único
      if (!row || row.expires_at < Date.now()) bad('Código de login vencido. Tente de novo.');
      const u = await get("SELECT * FROM users WHERE id = ? AND status = 'active'", row.user_id);
      if (!u) bad('Conta indisponível', 403);
      res.json({ token: await sign(u), user: ownUser(u) });
    }),
  );

  // ---------- progresso entre aparelhos ----------
  app.get('/api/me/progress', auth, async (req, res) => {
    const r = await get('SELECT data, updated_at FROM progress WHERE user_id = ?', req.user.id);
    res.json({ data: r ? parseJ(r.data, null) : null, updated_at: r ? r.updated_at : null });
  });
  app.put(
    '/api/me/progress',
    auth,
    wrap(async (req, res) => {
      const d = req.body.data;
      if (!d || typeof d !== 'object' || Array.isArray(d)) bad('Dados inválidos');
      const json = JSON.stringify(d);
      if (json.length > 400_000) bad('Progresso grande demais', 413);
      const r = await get(
        'INSERT INTO progress (user_id, data, updated_at) VALUES (?,?,now()) ON CONFLICT (user_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at RETURNING updated_at',
        req.user.id,
        json,
      );
      res.json({ ok: true, updated_at: r.updated_at });
    }),
  );
}
