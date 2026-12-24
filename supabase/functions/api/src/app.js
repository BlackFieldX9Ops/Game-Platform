// Monta a API: cada área registra as próprias rotas.
import { get, run } from './db.js';
import { bad, createApp, wrapIO } from './http.js';
import { loadConfig } from './config.js';
import { maintenance, maintenanceGate } from './ctx.js';
import { later } from './env.js';
import { same, secret } from './security-core.js';
import { withRealtime } from './realtime.js';
import { pump, pumpIfNeeded } from './notifications.js';
import { autoBackup } from './backups.js';
import { VERSION, autoSync, mountVersions } from './versions.js';
import { mountAccounts } from './accounts.js';
import { mountGames } from './games.js';
import { mountCommunity } from './community.js';
import { mountNotifications } from './routes-notifications.js';
import { mountStore } from './store.js';
import { mountPayments } from './payments.js';
import { mountSkins } from './skins.js';
import { mountAdmin } from './admin.js';
import { mountPlatform } from './platform.js';
import { mountBackups } from './backups.js';
import { mountStaffConfirm } from './staff-confirm.js';

// Suspensões com prazo terminam sozinhas (cada instância confere no máximo a cada 10 s).
let swept = 0;
async function endSuspensions() {
  if (Date.now() - swept < 10_000) return;
  swept = Date.now();
  await run(
    "UPDATE users SET status = 'active', status_until = NULL, status_reason = '' WHERE status = 'suspended' AND status_until <= now()",
  );
}

const app = createApp();
app.before(req => (req.path === '/api/health' ? null : endSuspensions()));
app.before(async req => {
  if (req.path !== '/api/health') await loadConfig();
});
app.before(req => (req.path === '/api/health' ? null : maintenanceGate(req)));

app.get('/api/health', async (_req, res) => {
  await get('SELECT 1 AS x');
  await loadConfig();
  const m = maintenance();
  res.json({ ok: true, version: VERSION, ...(m ? { maintenance: { on: true, msg: m.msg || '' } } : {}) });
});
app.get('/api/maintenance', (_req, res) => {
  const m = maintenance();
  res.json({ on: !!m, msg: m ? m.msg || '' : '' });
});
// Tarefas periódicas: o agendador do banco chama a cada 5 minutos com uma senha que só ele e a função conhecem.
app.post(
  '/api/cron',
  wrapIO(async (req, res) => {
    if (!same(req.headers['x-cron'] || '', await secret('cron'))) bad('Rota não encontrada', 404);
    await get('SELECT gp.cleanup()::text AS x');
    await pump();
    later(autoBackup());
    later(autoSync());
    res.json({ ok: true });
  }),
);

mountAccounts(app);
mountGames(app);
mountCommunity(app);
mountNotifications(app);
mountStore(app);
mountPayments(app);
mountSkins(app);
mountAdmin(app);
mountPlatform(app);
mountBackups(app);
mountStaffConfirm(app);
mountVersions(app);

export const handler = request => withRealtime(() => app.handle(request), pumpIfNeeded);
