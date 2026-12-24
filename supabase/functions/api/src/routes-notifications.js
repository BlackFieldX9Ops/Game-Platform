// Rotas de avisos: preferências, aparelhos, central do app e campanhas do painel.
import { all, get, run } from './db.js';
import { bad, int, wrap } from './http.js';
import { adminOnly, auth, logAct, permsOf } from './ctx.js';
import { limit } from './security-core.js';
import { confirmCheck } from './staff-confirm.js';
import { AUD, CATS, catOfKind, createCampaign, emit, fcmOn, hhmm, openToken, prefsOf, providers, vapidKeys } from './notifications.js';

export function mountNotifications(app) {
  // ---- API do jogador ----
  app.get('/api/push/config', async (_req, res) =>
    res.json({
      webPush: (await vapidKeys()).publicKey,
      fcm: fcmOn(),
      categories: Object.entries(CATS).map(([id, v]) => ({ id, name: v.name, def: v.def, locked: !!v.locked })),
      channels: [
        { id: 'gp_default', name: 'Padrão', sound: true, vibrate: true },
        { id: 'gp_sound', name: 'Só som', sound: true, vibrate: false },
        { id: 'gp_vibrate', name: 'Só vibração', sound: false, vibrate: true },
        { id: 'gp_silent', name: 'Silencioso', sound: false, vibrate: false },
        { id: 'gp_priority', name: 'Prioritárias', sound: true, vibrate: true, high: true },
      ],
    }),
  );
  app.post(
    '/api/push/register',
    auth,
    wrap(async (req, res) => {
      const b = req.body || {},
        kind = b.kind === 'fcm' ? 'fcm' : 'web';
      let token,
        keys = '';
      if (kind === 'web') {
        const s = b.subscription || {};
        if (
          typeof s.endpoint !== 'string' ||
          !/^https:\/\//.test(s.endpoint) ||
          s.endpoint.length > 600 ||
          !s.keys ||
          typeof s.keys.p256dh !== 'string' ||
          typeof s.keys.auth !== 'string'
        )
          bad('Inscrição de notificação inválida');
        token = s.endpoint;
        keys = JSON.stringify({ p256dh: s.keys.p256dh.slice(0, 200), auth: s.keys.auth.slice(0, 100) });
      } else {
        if (!fcmOn()) bad('Notificações do Android ainda não estão ativas no servidor', 503);
        token = typeof b.token === 'string' ? b.token.trim() : '';
        if (token.length < 20 || token.length > 400) bad('Token inválido');
      }
      const tz = Math.max(-840, Math.min(840, Math.round(Number(b.tz) || 0))),
        ua = String(req.headers['user-agent'] || '').slice(0, 120),
        plat = String(b.platform || (kind === 'fcm' ? 'android' : 'web')).slice(0, 16);
      const old = await get('SELECT id FROM push_devices WHERE token = ?', token);
      if (old)
        await run(
          'UPDATE push_devices SET user_id = ?, keys = ?, platform = ?, ua = ?, tz = ?, active = 1, failures = 0 WHERE id = ?',
          req.user.id,
          keys,
          plat,
          ua,
          tz,
          old.id,
        );
      else {
        await run(
          'INSERT INTO push_devices (user_id, kind, token, keys, platform, ua, tz) VALUES (?,?,?,?,?,?,?)',
          req.user.id,
          kind,
          token,
          keys,
          plat,
          ua,
          tz,
        );
        for (const x of await all('SELECT id FROM push_devices WHERE user_id = ? ORDER BY id DESC OFFSET 10', req.user.id))
          await run('DELETE FROM push_devices WHERE id = ?', x.id);
      }
      res.json({ ok: true });
    }),
  );
  app.post(
    '/api/push/unregister',
    auth,
    wrap(async (req, res) => {
      const t = String((req.body && (req.body.token || (req.body.subscription && req.body.subscription.endpoint))) || '');
      await run('DELETE FROM push_devices WHERE token = ? AND user_id = ?', t, req.user.id);
      res.json({ ok: true });
    }),
  );
  app.get('/api/push/devices', auth, async (req, res) =>
    res.json({
      devices: (
        await all(
          'SELECT id, kind, platform, ua, active, last_ok, created_at FROM push_devices WHERE user_id = ? ORDER BY id DESC',
          req.user.id,
        )
      ).map(d => ({ ...d, active: !!d.active })),
    }),
  );
  app.get('/api/push/prefs', auth, async (req, res) => res.json({ prefs: await prefsOf(req.user.id) }));
  app.put(
    '/api/push/prefs',
    auth,
    wrap(async (req, res) => {
      const b = req.body || {},
        cur = await prefsOf(req.user.id),
        nx = { ...cur };
      if (b.enabled !== undefined) nx.enabled = !!b.enabled;
      if (b.sound !== undefined) nx.sound = !!b.sound;
      if (b.vibrate !== undefined) nx.vibrate = !!b.vibrate;
      if (b.cats && typeof b.cats === 'object')
        for (const [k, v] of Object.entries(b.cats)) if (CATS[k] && !CATS[k].locked) nx.cats[k] = !!v;
      if (Array.isArray(b.priority)) nx.priority = [...new Set(b.priority.map(String).filter(k => CATS[k]))];
      if (b.quiet && typeof b.quiet === 'object') {
        const q = { ...cur.quiet };
        if (b.quiet.on !== undefined) q.on = !!b.quiet.on;
        for (const k of ['from', 'to'])
          if (b.quiet[k] !== undefined) {
            if (hhmm(b.quiet[k]) === null) bad('Horário inválido (use HH:MM)');
            q[k] = String(b.quiet[k]).padStart(5, '0');
          }
        nx.quiet = q;
      }
      if (b.tz !== undefined)
        await run(
          'UPDATE push_devices SET tz = ? WHERE user_id = ?',
          Math.max(-840, Math.min(840, Math.round(Number(b.tz) || 0))),
          req.user.id,
        );
      await run(
        'INSERT INTO notif_prefs (user_id, data, updated_at) VALUES (?,?,now()) ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at',
        req.user.id,
        JSON.stringify(nx),
      );
      res.json({ prefs: nx });
    }),
  );
  app.post(
    '/api/push/test',
    auth,
    wrap(async (req, res) => {
      await limit('pushtest:' + req.user.id, 1, 10_000, 'Espere alguns segundos para testar de novo');
      const id = await emit(req.user.id, 'Teste de notificação', 'Se você viu isto fora do app, está tudo certo.', {
        cat: 'update',
        force: true,
      });
      res.json({
        ok: true,
        id,
        devices: (await get('SELECT COUNT(*) AS n FROM push_devices WHERE user_id = ? AND active = 1', req.user.id)).n,
      });
    }),
  );
  app.post(
    '/api/push/open',
    wrap(async (req, res) => {
      const q = Number(req.body && req.body.q),
        t = String((req.body && req.body.t) || '');
      if (Number.isInteger(q) && q > 0 && t === (await openToken(q)))
        await run('UPDATE push_queue SET opened_at = now() WHERE id = ? AND opened_at IS NULL', q);
      res.json({ ok: true });
    }),
  );

  // ---- central do app ----
  const unreadSql =
    '(n.user_id = ? OR n.user_id IS NULL) AND n.id NOT IN (SELECT notif_id FROM notif_dismissed WHERE user_id = ?) AND ((n.user_id IS NOT NULL AND n.read_at IS NULL) OR (n.user_id IS NULL AND n.id NOT IN (SELECT notif_id FROM notif_reads WHERE user_id = ?)))';
  app.get('/api/notifications/summary', auth, async (req, res) => {
    const rows = await all(
      `SELECT n.id, n.kind, n.category FROM notifications n WHERE ${unreadSql} AND n.created_at > now() - interval '30 days' ORDER BY n.id DESC LIMIT 300`,
      req.user.id,
      req.user.id,
      req.user.id,
    );
    const by = {};
    for (const r of rows) {
      const k = r.category || catOfKind(r.kind) || 'other';
      by[k] = (by[k] || 0) + 1;
    }
    res.json({ unread: rows.length, byCategory: by });
  });
  app.post(
    '/api/notifications/read-all',
    auth,
    wrap(async (req, res) => {
      const cat = req.body && req.body.category ? String(req.body.category) : '';
      const rows = (
        await all(
          `SELECT n.id, n.user_id, n.kind, n.category FROM notifications n WHERE ${unreadSql} LIMIT 500`,
          req.user.id,
          req.user.id,
          req.user.id,
        )
      ).filter(r => !cat || (r.category || catOfKind(r.kind)) === cat);
      for (const r of rows) {
        if (r.user_id === null)
          await run('INSERT INTO notif_reads (user_id, notif_id) VALUES (?,?) ON CONFLICT DO NOTHING', req.user.id, r.id);
        else await run('UPDATE notifications SET read_at = now() WHERE id = ?', r.id);
      }
      res.json({ ok: true, marked: rows.length });
    }),
  );
  app.post(
    '/api/notifications/:id/read',
    auth,
    wrap(async (req, res) => {
      const n = await get('SELECT id, user_id FROM notifications WHERE id = ?', int(req.params.id, 'id'));
      if (!n || (n.user_id !== null && n.user_id !== req.user.id)) bad('Notificação não encontrada', 404);
      if (req.body && req.body.read === false) {
        if (n.user_id === null) await run('DELETE FROM notif_reads WHERE user_id = ? AND notif_id = ?', req.user.id, n.id);
        else await run('UPDATE notifications SET read_at = NULL WHERE id = ?', n.id);
      } else if (n.user_id === null)
        await run('INSERT INTO notif_reads (user_id, notif_id) VALUES (?,?) ON CONFLICT DO NOTHING', req.user.id, n.id);
      else await run('UPDATE notifications SET read_at = COALESCE(read_at, now()) WHERE id = ?', n.id);
      res.json({ ok: true });
    }),
  );
  app.post(
    '/api/notifications/achievement',
    auth,
    wrap(async (req, res) => {
      const id = String((req.body && req.body.id) || '')
          .replace(/[^\w-]/g, '')
          .slice(0, 30),
        title = String((req.body && req.body.title) || '').slice(0, 50);
      if (!id || title.length < 2) bad('Conquista inválida');
      res.json({
        ok: true,
        id: await emit(req.user.id, 'Conquista desbloqueada', title, {
          cat: 'achievement',
          ref: 'ach:' + id,
          dedupe: 'ach:' + id,
          window: 525600,
        }),
      });
    }),
  );

  // ---- painel administrativo ----
  const campRow = r => ({
    ...r,
    important: !!r.important,
    audienceName: r.audience === 'user' ? r.to_name || 'Usuário' : (AUD[r.audience] || {}).name || r.audience,
    categoryName: (CATS[r.category] || {}).name || r.category,
  });
  app.get('/api/admin/notif/overview', auth, adminOnly, async (_req, res) => {
    const st = await all("SELECT status, COUNT(*) AS n FROM push_queue WHERE created_at >= now() - interval '24 hours' GROUP BY status");
    res.json({
      configured: { web: true, ...providers },
      publicKey: (await vapidKeys()).publicKey,
      devices: await all('SELECT kind, active, COUNT(*) AS n FROM push_devices GROUP BY kind, active'),
      last24h: Object.fromEntries(st.map(r => [r.status, r.n])),
      opened24h: (
        await get("SELECT COUNT(*) AS n FROM push_queue WHERE opened_at IS NOT NULL AND created_at >= now() - interval '24 hours'")
      ).n,
      failures: await all(
        "SELECT q.id, q.status, q.attempts, q.error, q.created_at, d.kind, u.name AS user FROM push_queue q JOIN push_devices d ON d.id = q.device_id JOIN users u ON u.id = q.user_id WHERE q.status IN ('failed','dead') ORDER BY q.id DESC LIMIT 15",
      ),
    });
  });
  app.get('/api/admin/notif/campaigns', auth, adminOnly, async (_req, res) => {
    const rows = await all(
      'SELECT c.*, u.name AS to_name FROM campaigns c LEFT JOIN users u ON u.id = c.user_id ORDER BY c.id DESC LIMIT 60',
    );
    const stat = await all(
      'SELECT campaign_id, status, COUNT(*) AS n, COUNT(opened_at) AS o FROM push_queue WHERE campaign_id IS NOT NULL GROUP BY campaign_id, status',
    );
    const by = {};
    for (const s of stat) {
      const x = (by[s.campaign_id] = by[s.campaign_id] || { queued: 0, sent: 0, failed: 0, dead: 0, skipped: 0, opened: 0 });
      x[s.status] = s.n;
      x.opened += s.o || 0;
    }
    res.json({
      campaigns: rows.map(r => ({
        ...campRow(r),
        delivery: by[r.id] || { queued: 0, sent: 0, failed: 0, dead: 0, skipped: 0, opened: 0 },
      })),
    });
  });
  app.get(
    '/api/admin/notif/campaigns/:id',
    auth,
    adminOnly,
    wrap(async (req, res) => {
      const id = int(req.params.id, 'id'),
        c0 = await get('SELECT c.*, u.name AS to_name FROM campaigns c LEFT JOIN users u ON u.id = c.user_id WHERE c.id = ?', id);
      if (!c0) bad('Campanha não encontrada', 404);
      res.json({
        campaign: campRow(c0),
        failures: await all(
          "SELECT q.id, q.status, q.attempts, q.error, d.kind, u.name AS user FROM push_queue q JOIN push_devices d ON d.id = q.device_id JOIN users u ON u.id = q.user_id WHERE q.campaign_id = ? AND q.status IN ('failed','dead') LIMIT 50",
          id,
        ),
      });
    }),
  );
  app.post(
    '/api/admin/notif/send',
    auth,
    wrap(async (req, res) => {
      const b = req.body || {},
        aud = String(b.audience || 'all');
      if (aud === 'user') {
        if (!permsOf(req.user).includes('msgs')) bad('Sem permissão para enviar mensagens', 403);
      } else {
        if (req.user.role !== 'admin') bad('Só o administrador envia para grupos', 403);
        await confirmCheck(req);
      }
      const r = await createCampaign(req.user, b);
      await logAct(
        req,
        r.scheduled ? 'Notificação agendada' : 'Notificação enviada',
        `${aud === 'user' ? 'um jogador' : AUD[aud].name} · ${String(b.title || '').slice(0, 50)}${r.scheduled ? ' · ' + r.at + ' UTC' : ''}`,
      );
      res.json({ ok: true, ...r });
    }),
  );
  app.post(
    '/api/admin/notif/campaigns/:id/cancel',
    auth,
    adminOnly,
    wrap(async (req, res) => {
      await confirmCheck(req);
      const cp = await get('SELECT * FROM campaigns WHERE id = ?', int(req.params.id, 'id'));
      if (!cp) bad('Campanha não encontrada', 404);
      if (cp.status !== 'scheduled') bad('Só dá para cancelar o que ainda não foi enviado');
      await run("UPDATE campaigns SET status = 'cancelled', cancelled_at = now() WHERE id = ? AND status = 'scheduled'", cp.id);
      await logAct(req, 'Notificação cancelada', cp.title);
      res.json({ ok: true });
    }),
  );
  app.post(
    '/api/admin/notif/retry',
    auth,
    adminOnly,
    wrap(async (req, res) => {
      const r = await run(
        "UPDATE push_queue SET status = 'queued', attempts = 0, next_at = 0, error = '' WHERE status = 'failed' AND created_at >= now() - interval '3 days'",
      );
      res.json({ ok: true, requeued: r.changes });
    }),
  );

  /* ---------- notificações: validade de 24 h, avisos importantes e apagar ---------- */
  // Importantes (atualização, permissão, código, compra de passe/pacote/skin/premium) não expiram: só somem quando o jogador apaga.
  const IMPORTANT = ['update', 'perm', 'code', 'purchase', 'premium', 'notice'];
  app.get('/api/notifications', auth, async (req, res) => {
    const cat = typeof req.query.category === 'string' ? req.query.category : '';
    let rows = await all(
      `SELECT n.id, n.title, n.body, n.kind, n.ref, n.category, n.created_at,
      CASE WHEN n.user_id IS NULL THEN EXISTS (SELECT 1 FROM notif_reads r WHERE r.notif_id = n.id AND r.user_id = ?) ELSE n.read_at IS NOT NULL END AS seen
    FROM notifications n WHERE (n.user_id = ? OR n.user_id IS NULL) AND n.id NOT IN (SELECT notif_id FROM notif_dismissed WHERE user_id = ?) AND (n.kind IN ('update','perm','code','purchase','premium','notice') OR n.created_at > now() - interval '24 hours') ORDER BY n.id DESC LIMIT 100`,
      req.user.id,
      req.user.id,
      req.user.id,
    );
    rows = rows.map(n => ({ ...n, read: !!n.seen, seen: undefined, category: n.category || catOfKind(n.kind) }));
    if (cat) rows = rows.filter(n => n.category === cat);
    if (req.query.unread === '1') rows = rows.filter(n => !n.read);
    res.json({ notifications: rows.slice(0, 60).map(n => ({ ...n, read: !!n.read, important: IMPORTANT.includes(n.kind) })) });
  });
  app.delete(
    '/api/notifications/:id',
    auth,
    wrap(async (req, res) => {
      const n = await get('SELECT id, user_id FROM notifications WHERE id = ?', int(req.params.id, 'id'));
      if (!n || (n.user_id !== null && n.user_id !== req.user.id)) bad('Notificação não encontrada', 404);
      if (n.user_id === null)
        await run('INSERT INTO notif_dismissed (user_id, notif_id) VALUES (?,?) ON CONFLICT DO NOTHING', req.user.id, n.id);
      else await run('DELETE FROM notifications WHERE id = ?', n.id);
      res.json({ ok: true });
    }),
  );
}
