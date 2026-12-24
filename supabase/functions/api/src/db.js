// Acesso ao Postgres. get/all/run aceitam "?" como marcador e usam a transação da requisição atual, se houver uma.
import { AsyncLocalStorage } from 'node:async_hooks';
import postgres from 'postgres';
import { env } from './env.js';

const pad = n => String(n).padStart(2, '0');
// Datas saem como "AAAA-MM-DD HH:MM:SS" em UTC (formato que o app já entende).
const stamp = v => {
  const d = new Date(v);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
};
const options = max => ({
  max,
  idle_timeout: 20,
  connect_timeout: 15,
  prepare: false,
  onnotice: () => {},
  connection: { search_path: 'gp, extensions, public', TimeZone: 'UTC' },
  types: {
    time: { to: 1184, from: [1184], serialize: v => (v instanceof Date ? v.toISOString() : String(v)), parse: stamp },
    numeric: { to: 1700, from: [1700, 20], serialize: String, parse: Number },
  },
});
const url = env.SUPABASE_DB_URL || env.DATABASE_URL;
export const sql = postgres(url, options(4));
const side = postgres(url, options(1)); // fora da transação: contadores de tentativas e auditoria de falhas
const current = new AsyncLocalStorage();

const cache = new Map();
function numbered(text) {
  let t = cache.get(text);
  if (t === undefined) {
    let i = 0;
    t = text.replace(/\?/g, () => '$' + ++i);
    if (cache.size < 2000) cache.set(text, t);
  }
  return t;
}
const clean = p => p.map(v => (v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : v));
const query = (conn, text, p) => conn.unsafe(numbered(text), clean(p));
const conn = () => current.getStore()?.tx || sql;

export const all = async (text, ...p) => Array.from(await query(conn(), text, p));
export const get = async (text, ...p) => (await query(conn(), text, p))[0];

// Tabelas com "id" automático: run() devolve o id criado.
const WITH_ID =
  /^\s*INSERT INTO (users|dev_outbox|games|reviews|spaces|space_events|room_msgs|posts|comments|messages|notifications|push_devices|campaigns|broadcasts|store_items|coin_log|sales|reports|logs|trash|app_versions|app_events)\b/i;
const exec = async (c, text, p) => {
  const wantsId = WITH_ID.test(text) && !/ON CONFLICT|RETURNING/i.test(text);
  const r = await query(c, wantsId ? text + ' RETURNING id' : text, p);
  return { changes: r.count, id: wantsId ? r[0].id : undefined };
};
export const run = (text, ...p) => exec(conn(), text, p);
export const runNow = (text, ...p) => exec(side, text, p); // vale mesmo se a requisição falhar depois

// Executa fn em uma transação. Com lockUser, as alterações do mesmo jogador entram em fila (sem gasto duplo de moedas).
export function tx(fn, lockUser = 0) {
  if (current.getStore()) return fn();
  return sql.begin(async t => {
    if (lockUser) await t.unsafe('select pg_advisory_xact_lock(7701, $1::int)', [lockUser]);
    return current.run({ tx: t }, fn);
  });
}
export const close = () => Promise.all([sql.end({ timeout: 2 }), side.end({ timeout: 2 })]);
