// Cópias de segurança: todas as tabelas em JSON compactado, no armazenamento privado "backups".
import { all, get } from './db.js';
import { SUPABASE_URL, keyHeaders } from './env.js';
import { bad, wrapIO } from './http.js';
import { adminOnly, auth, logAct } from './ctx.js';
import { confirmCheck } from './staff-confirm.js';
import { download, remove, upload } from './storage.js';

const NAME = /^gp-\d{12}(-manual)?\.json\.gz$/;
const SKIP = new Set(['secrets', 'rate_limits', 'staff_confirm', 'auth_codes', 'auth_exchange', 'dev_outbox', 'push_queue', 'playing']);
const KEEP = { auto: 7, manual: 5 };

export async function listBackups() {
  const r = await fetch(`${SUPABASE_URL}/storage/v1/object/list/backups`, {
    method: 'POST',
    headers: { ...keyHeaders(), 'content-type': 'application/json' },
    body: JSON.stringify({ prefix: '', limit: 100, sortBy: { column: 'name', order: 'desc' } }),
  });
  if (!r.ok) return [];
  return (await r.json())
    .filter(f => NAME.test(f.name))
    .map(f => ({ name: f.name, size: f.metadata?.size || 0, at: f.created_at || f.updated_at }));
}
export async function runBackup(manual = false) {
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 12),
    name = `gp-${stamp}${manual ? '-manual' : ''}.json.gz`;
  const tables = (await all("SELECT tablename AS t FROM pg_tables WHERE schemaname = 'gp' ORDER BY tablename"))
    .map(r => r.t)
    .filter(t => !SKIP.has(t));
  const parts = async function* () {
    yield `{"version":1,"at":"${new Date().toISOString()}","tables":{`;
    let first = true;
    for (const t of tables) {
      yield (first ? '' : ',') + JSON.stringify(t) + ':' + (await get(`SELECT coalesce(json_agg(x), '[]')::text AS j FROM gp."${t}" x`)).j;
      first = false;
    }
    yield '}}';
  };
  const gz = ReadableStream.from(parts()).pipeThrough(new TextEncoderStream()).pipeThrough(new CompressionStream('gzip'));
  await upload('backups', name, new Uint8Array(await new Response(gz).arrayBuffer()), 'application/gzip');
  const list = await listBackups(),
    old = m =>
      list
        .filter(b => b.name.includes('manual') === m)
        .slice(m ? KEEP.manual : KEEP.auto)
        .map(b => b.name);
  await remove('backups', [...old(false), ...old(true)]);
  return name;
}
export async function autoBackup() {
  const last = (await listBackups()).find(b => !b.name.includes('manual'));
  if (!last || Date.now() - Date.parse(last.at) > 20 * 3600e3) return runBackup();
}
export function mountBackups(app) {
  app.get('/api/admin/backups', auth, adminOnly, async (_req, res) =>
    res.json({ backups: await listBackups(), persistent: true, dir: 'backups' }),
  );
  app.post(
    '/api/admin/backups/run',
    auth,
    adminOnly,
    wrapIO(async (req, res) => {
      const name = await runBackup(true);
      await logAct(req, 'Backup criado', name);
      res.json({ ok: true, name, backups: await listBackups() });
    }),
  );
  app.get(
    '/api/admin/backups/:name',
    auth,
    adminOnly,
    wrapIO(async (req, res) => {
      await confirmCheck(req);
      if (!NAME.test(req.params.name)) bad('Backup inválido');
      const file = await download('backups', req.params.name);
      await logAct(req, 'Backup baixado', req.params.name);
      res.set({ 'content-type': 'application/gzip', 'content-disposition': `attachment; filename="${req.params.name}"` }).send(file.body);
    }),
  );
}
