// O que todos os módulos usam: quem está logado, permissões, formato público do jogador e do jogo, avisos e auditoria.
import { all, get, run, runNow } from './db.js';
import { PROD, env } from './env.js';
import { HttpError, bad, parseJ } from './http.js';
import { setting, setSetting, val } from './config.js';
import { readToken, signToken } from './security-core.js';
import { emit } from './notifications.js';
import { itemName } from './skins.js';

const isoNow = () => new Date().toISOString();
export const FOREVER = '9999-12-31T00:00:00.000Z';
export const ADMIN_EMAIL = (env.ADMIN_EMAIL || '').toLowerCase();
export const hasStudio = u => !!u && (u.role === 'admin' || (!!u.studio_until && u.studio_until > isoNow()));
export const hasPremium = u => !!u && !!u.premium_until && u.premium_until > isoNow();
export const fmtUid = u => String(u.uid ?? 0).padStart(3, '0');
export const LEVEL_XP = 500;
export const levelOf = xp => Math.floor(xp / LEVEL_XP) + 1;

// ---------- permissões da equipe ----------
// O administrador tem todas; o moderador usa as que o administrador marcou (padrão abaixo).
export const PERMS = {
  users: 'Usuários',
  content: 'Moderação de conteúdo',
  reports: 'Denúncias',
  games: 'Jogos',
  msgs: 'Mensagem para um jogador',
  finance: 'Ver compras',
  audit: 'Ver auditoria',
};
const DEFAULT_MOD = ['users', 'content', 'reports', 'games', 'msgs'];
export function permsOf(u) {
  if (!u) return [];
  if (u.role === 'admin') return Object.keys(PERMS);
  if (u.role !== 'mod') return [];
  const p = parseJ(u.perms, null);
  return Array.isArray(p) ? p.filter(k => PERMS[k]) : DEFAULT_MOD;
}
export const isStaffUser = u => !!u && (u.role === 'admin' || u.role === 'mod');
export const staffCan = perm => req => {
  if (!permsOf(req.user).includes(perm))
    throw new HttpError(403, isStaffUser(req.user) ? 'Você não tem esta permissão' : 'Acesso restrito à equipe');
};
export const adminOnly = req => {
  if (req.user.role !== 'admin') bad('Acesso restrito a administradores', 403);
};
export const staffOnly = req => {
  if (!isStaffUser(req.user)) bad('Acesso restrito à equipe', 403);
};

// ---------- login ----------
export const sign = u => signToken({ id: u.id, v: u.token_ver || 0 }, val('sessionDays') * 86400);
async function userFromRequest(req) {
  const h = req.headers.authorization || '';
  const t = h.startsWith('Bearer ') ? await readToken(h.slice(7)) : null;
  if (!t) return null;
  const u = await get("SELECT *, (last_seen IS NULL OR last_seen < now() - interval '60 seconds') AS stale FROM users WHERE id = ?", t.id);
  if (!u || u.status !== 'active' || (t.v || 0) !== u.token_ver) return null;
  if (u.stale)
    await runNow(
      'UPDATE users SET last_seen = now(), last_ip = ?, last_ua = ? WHERE id = ?',
      req.ip,
      String(req.headers['user-agent'] || '').slice(0, 160),
      u.id,
    );
  return u;
}
export async function auth(req) {
  req.user = await userFromRequest(req);
  if (!req.user) bad('Faça login para continuar', 401);
}
export async function softAuth(req) {
  req.user = (await userFromRequest(req)) || undefined;
}

// Online = deu sinal nos últimos 3 minutos (o app manda um sinal a cada 2 enquanto está aberto).
export const ONLINE_SQL = "last_seen > now() - interval '3 minutes'";
export const isOnline = async id => !!(await get(`SELECT 1 AS x FROM users WHERE id = ? AND ${ONLINE_SQL}`, id));

// ---------- manutenção ----------
export const maintenance = () => {
  const m = setting('maintenance');
  return m && m.on ? m : null;
};
export const setMaintenance = v => setSetting('maintenance', v);
export async function maintenanceGate(req) {
  const m = maintenance();
  if (!m || /^\/api\/(health|maintenance|auth|app|push\/config|pay\/webhook|cron)(\/|$)/.test(req.path)) return;
  if (!isStaffUser(await userFromRequest(req))) throw new HttpError(503, 'Em manutenção: ' + (m.msg || 'voltamos já.'));
}

// ---------- jogador ----------
const parseFav = v => {
  const a = parseJ(v || '[]', []);
  return Array.isArray(a) ? a.filter(x => typeof x === 'string').slice(0, 8) : [];
};
export { parseFav };
export const publicUser = u => ({
  id: u.id,
  uid: fmtUid(u),
  name: u.name,
  role: u.role,
  xp: u.xp,
  level: levelOf(u.xp),
  avatar: u.avatar || null,
  bio: u.bio || '',
  bannerImg: u.banner_img || null,
  favGames: parseFav(u.fav_games),
  platform: u.platform || '',
  studio: hasStudio(u),
  premium: hasPremium(u),
  coins: u.coins || 0,
  frame: u.frame || null,
  banner: u.banner || null,
  title: u.title || null,
  titleName: itemName(u.title),
  ncolor: u.ncolor || null,
  theme: u.theme || null,
  bubble: u.bubble || null,
  perms: permsOf(u),
});
export const ownUser = u => ({ ...publicUser(u), email: u.email, emailVerified: !!u.email_verified, google: !!u.google_id });
// XP com teto diário: ninguém sobe de nível repetindo a mesma chamada.
export const XP_DAY_MAX = 500;
export async function addXp(userId, amount) {
  const day = new Date().toISOString().slice(0, 10);
  const had = (await get('SELECT xp FROM xp_daily WHERE user_id = ? AND day = ?', userId, day))?.xp || 0;
  const give = Math.max(0, Math.min(amount, XP_DAY_MAX - had));
  if (give) {
    await run(
      'INSERT INTO xp_daily (user_id, day, xp) VALUES (?, ?, ?) ON CONFLICT (user_id, day) DO UPDATE SET xp = xp_daily.xp + excluded.xp',
      userId,
      day,
      give,
    );
    await run('UPDATE users SET xp = xp + ? WHERE id = ?', give, userId);
  }
  return give;
}

// ---------- jogos ----------
export const GAME_COLS = `g.id, g.cover, g.featured, g.orientation, g.title, g.description, g.category, g.age, g.dim, g.libs, g.plays, g.created_at, g.updated_at, g.owner_id, g.status, g.ai, g.tags, g.version, g.visibility, g.settings,
  u.name AS developer,
  (SELECT ROUND(AVG(stars), 1) FROM reviews r WHERE r.game_id = g.id) AS rating,
  (SELECT COUNT(*) FROM reviews r WHERE r.game_id = g.id) AS review_count`;
export const shapeGame = g => ({
  ...g,
  featured: !!g.featured,
  ai: !!g.ai,
  libs: parseJ(g.libs, []),
  tags: parseJ(g.tags, []),
  settings: parseJ(g.settings, {}),
});
const hasBought = (userId, gameId) => get('SELECT 1 AS x FROM purchases WHERE user_id = ? AND game_id = ?', userId, gameId);
// Quem pode ver o jogo: todos (publicado e não privado), ou o dono e os administradores em qualquer estado.
export async function loadGame(id, user) {
  const g = await get('SELECT * FROM games WHERE id = ?', id);
  // Jogo removido pela administração: só quem comprou (e a própria administração) ainda o enxerga.
  if (g && g.status === 'removed') {
    if (user && (user.role === 'admin' || (await hasBought(user.id, g.id)))) return g;
    bad('Jogo não encontrado', 404);
  }
  const mine = user && g && (user.id === g.owner_id || user.role === 'admin');
  if (!g || !(mine || (g.status === 'published' && g.visibility !== 'private'))) bad('Jogo não encontrado', 404);
  return g;
}
export const priceOf = g => Math.round(Number(parseJ(g.settings, {}).price)) || 0;
export const needsBuy = async (g, user) =>
  priceOf(g) > 0 && g.owner_id !== user.id && user.role !== 'admin' && !(await hasBought(user.id, g.id));
export const canEdit = (g, user) => g.owner_id === user.id || user.role === 'admin';

// ---------- avisos e auditoria ----------
export const notify = (userId, title, body = '', ref = '', cat = '') => emit(userId, title, body, { ref, cat, kind: ref ? 'game' : 'sys' });
export async function alertAdmins(title, body = '') {
  for (const a of await all("SELECT id FROM users WHERE role = 'admin' AND status = 'active'"))
    await emit(a.id, title, body, { kind: 'notice', cat: 'admin' });
}
const LOG = 'INSERT INTO logs (actor_id, actor, action, detail, target_id, role) VALUES (?,?,?,?,?,?)';
const logArgs = (req, action, detail, targetId) => [
  req.user.id,
  req.user.name,
  action,
  String(detail).slice(0, 480),
  targetId,
  req.user.role,
];
export const logAct = (req, action, detail = '', targetId = null) => run(LOG, ...logArgs(req, action, detail, targetId));
export const logNow = (req, action, detail = '', targetId = null) => runNow(LOG, ...logArgs(req, action, detail, targetId)); // fica mesmo se a ação for recusada
export const devAdmin = email => !PROD && !!ADMIN_EMAIL && email === ADMIN_EMAIL; // só no ambiente de testes
