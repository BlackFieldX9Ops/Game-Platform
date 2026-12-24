// Peças de segurança: senha (no banco, com bcrypt), token de login, limites de tentativas e segredos.
import crypto from 'node:crypto';
import { get, run, runNow } from './db.js';
import { bad } from './http.js';
import { env } from './env.js';

export const sha256 = v => crypto.createHash('sha256').update(v).digest('hex');
export const randomHex = n => crypto.randomBytes(n).toString('hex');
export const sixDigits = () => String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
const same = (a, b) => {
  const x = Buffer.from(String(a)),
    y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};
export { same };

// bcrypt roda no Postgres (pgcrypto): a função tem pouco tempo de processador no plano grátis.
export const hashPassword = async pw => (await get("SELECT crypt(?::text, gen_salt('bf', 10)) AS h", String(pw))).h;
export const checkPassword = async (pw, hash) =>
  !!(await get('SELECT (crypt(?::text, ?::text) = ?::text)::int AS ok', String(pw ?? ''), hash, hash)).ok;

const secrets = new Map();
export async function secret(key, make) {
  if (secrets.has(key)) return secrets.get(key);
  let v = key === 'jwt' && env.JWT_SECRET ? env.JWT_SECRET : (await get('SELECT value FROM secrets WHERE key = ?', key))?.value;
  if (v === undefined && make) {
    await runNow('INSERT INTO secrets (key, value) VALUES (?, ?) ON CONFLICT (key) DO NOTHING', key, make());
    v = (await get('SELECT value FROM secrets WHERE key = ?', key)).value;
  }
  secrets.set(key, v);
  return v;
}
const hmac = (text, key) => crypto.createHmac('sha256', key).update(text).digest('base64url');
export const seal = async text => hmac(text, await secret('jwt')); // assinatura curta (tópicos, links)
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
export async function signToken(data, seconds) {
  const p = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ ...data, exp: Math.floor(Date.now() / 1000) + seconds });
  return p + '.' + hmac(p, await secret('jwt'));
}
export async function readToken(token) {
  const [h, p, s] = String(token || '').split('.');
  if (!h || !p || !s || !same(s, hmac(h + '.' + p, await secret('jwt')))) return null;
  try {
    const o = JSON.parse(Buffer.from(p, 'base64url').toString());
    return o.exp * 1000 > Date.now() ? o : null;
  } catch {
    return null;
  }
}

// Limite por chave em janela de tempo, compartilhado entre todas as instâncias da função.
export async function limit(key, max, windowMs, msg = 'Muitas tentativas. Tente de novo em alguns minutos.') {
  const t = Date.now();
  await runNow(
    'INSERT INTO rate_limits (key, n, reset_at) VALUES (?, 1, ?) ON CONFLICT (key) DO UPDATE SET n = CASE WHEN rate_limits.reset_at < ? THEN 1 ELSE rate_limits.n + 1 END, reset_at = CASE WHEN rate_limits.reset_at < ? THEN excluded.reset_at ELSE rate_limits.reset_at END',
    key,
    t + windowMs,
    t,
    t,
  );
  if ((await get('SELECT n FROM rate_limits WHERE key = ?', key)).n > max) bad(msg, 429);
}
export const limiter = (name, max, windowMs, msg) => req => limit(`${name}:${req.ip || '-'}`, max, windowMs, msg);
export const clearLimit = key => run('DELETE FROM rate_limits WHERE key = ?', key);
