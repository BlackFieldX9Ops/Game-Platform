// Avisos: central do app, preferências, aparelhos (navegador e Android), fila de envio com repetição e campanhas.
import crypto from 'node:crypto';
import webpush from 'web-push';
import { all, get, run, tx } from './db.js';
import { env, WEB_URL, later } from './env.js';
import { bad, int, parseJ } from './http.js';
import { val } from './config.js';
import { seal, secret } from './security-core.js';
import { pushAll, pushTo } from './realtime.js';

export const CATS = {
  update: { name: 'Atualizações da Game Platform', kind: 'update', def: true },
  newgame: { name: 'Novos jogos na biblioteca', kind: 'game', def: true },
  gameupd: { name: 'Atualizações de jogos instalados ou favoritos', kind: 'game', def: true },
  message: { name: 'Mensagens recebidas', kind: 'message', def: true },
  friend: { name: 'Solicitações de amizade', kind: 'friend', def: true },
  invite: { name: 'Convites para partidas', kind: 'gameinvite', def: true },
  event: { name: 'Eventos e competições', kind: 'event', def: true },
  achievement: { name: 'Conquistas desbloqueadas', kind: 'achievement', def: true },
  admin: { name: 'Avisos administrativos', kind: 'admin', def: true },
  maintenance: { name: 'Manutenção do servidor', kind: 'maint', def: true },
  security: { name: 'Segurança e acesso à conta', kind: 'security', def: true, locked: true },
  studio: { name: 'Novidades do Game Studio', kind: 'studio', def: true },
  pro: { name: 'Atividades de criadores PRO', kind: 'pro', def: true },
};
export const KIND_CAT = {
  friend: 'friend',
  joinreq: 'friend',
  follow: 'friend',
  gameinvite: 'invite',
  invite: 'invite',
  mention: 'message',
  reply: 'message',
  message: 'message',
  event: 'event',
  admin: 'admin',
  notice: 'admin',
  update: 'update',
  studio: 'studio',
  pro: 'pro',
  security: 'security',
  maint: 'maintenance',
  achievement: 'achievement',
  perm: 'security',
  code: 'security',
  newgame: 'newgame',
};
export const catOfKind = k => KIND_CAT[k] || '';
export const AUD = {
  all: { name: 'Todos os jogadores', sql: "status = 'active'" },
  premium: { name: 'Premium ativos', sql: "status = 'active' AND premium_until > ?", p: () => [new Date().toISOString()] },
  studio: {
    name: 'Quem tem Studio',
    sql: "status = 'active' AND role <> 'admin' AND studio_until > ?",
    p: () => [new Date().toISOString()],
  },
  creators: {
    name: 'Criadores com jogo publicado',
    sql: "status = 'active' AND id IN (SELECT owner_id FROM games WHERE status = 'published')",
  },
  staff: { name: 'Equipe (admin e moderadores)', sql: "status = 'active' AND role IN ('admin','mod')" },
};
const RETRY = [30_000, 120_000, 600_000, 3_600_000];
const nowSql = (ms = Date.now()) => new Date(ms).toISOString().replace('T', ' ').slice(0, 19);
export const hhmm = s => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(s || ''));
  return m && +m[1] < 24 && +m[2] < 60 ? +m[1] * 60 + +m[2] : null;
};

// ---------- chaves e provedores ----------
export async function vapidKeys() {
  if (env.VAPID_PUBLIC && env.VAPID_PRIVATE) return { publicKey: env.VAPID_PUBLIC, privateKey: env.VAPID_PRIVATE };
  return parseJ(await secret('vapid', () => JSON.stringify(webpush.generateVAPIDKeys())), {});
}
const SUBJECT = env.VAPID_SUBJECT || WEB_URL;
let sa = null;
try {
  const raw = env.FCM_SERVICE_ACCOUNT;
  if (raw) sa = JSON.parse(raw.trim().startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8'));
  if (sa && !(sa.client_email && sa.private_key && sa.project_id)) sa = null;
} catch {
  sa = null;
}
const MOCK = env.PUSH_MOCK || '';
export const providers = { fcm: !!sa, mock: !!MOCK };
export const fcmOn = () => !!sa || !!MOCK;

let tok = { v: '', exp: 0 };
async function fcmToken() {
  if (tok.v && tok.exp > Date.now() + 60_000) return tok.v;
  const t = Math.floor(Date.now() / 1000),
    b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const un =
    b64({ alg: 'RS256', typ: 'JWT' }) +
    '.' +
    b64({
      iss: sa.client_email,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: sa.token_uri || 'https://oauth2.googleapis.com/token',
      iat: t,
      exp: t + 3600,
    });
  const sig = crypto.createSign('RSA-SHA256').update(un).sign(sa.private_key, 'base64url');
  const r = await fetch(sa.token_uri || 'https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: un + '.' + sig }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw Object.assign(new Error('FCM auth ' + r.status), { retry: true });
  tok = { v: j.access_token, exp: Date.now() + (j.expires_in || 3000) * 1000 };
  return tok.v;
}
// devolve { ok } | { dead, error } | { retry, error }
async function deliver(dev, p) {
  if (MOCK) {
    try {
      const r = await fetch(MOCK, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ device: dev.id, kind: dev.kind, payload: p }),
      });
      if (r.status >= 200 && r.status < 300) return { ok: true };
      if (r.status === 404 || r.status === 410) return { dead: true, error: 'expirado (' + r.status + ')' };
      return { retry: true, error: 'HTTP ' + r.status };
    } catch (e) {
      return { retry: true, error: e.message };
    }
  }
  if (dev.kind === 'web') {
    try {
      const k = await vapidKeys();
      const q = webpush.generateRequestDetails({ endpoint: dev.token, keys: parseJ(dev.keys, {}) }, JSON.stringify(p), {
        TTL: p.important ? 86400 : 3600,
        urgency: p.priority ? 'high' : 'normal',
        vapidDetails: { subject: SUBJECT, publicKey: k.publicKey, privateKey: k.privateKey },
      });
      const r = await fetch(q.endpoint, { method: 'POST', headers: q.headers, body: q.body, signal: AbortSignal.timeout(15000) });
      if (r.ok) return { ok: true };
      if ([404, 410].includes(r.status)) return { dead: true, error: `expirado (${r.status})` };
      if ([400, 401, 403].includes(r.status)) return { dead: true, error: `recusado (${r.status})` };
      return { retry: true, error: 'HTTP ' + r.status };
    } catch (e) {
      return { retry: true, error: String(e.message).slice(0, 80) };
    }
  }
  if (!sa) return { dead: true, error: 'FCM não configurado' };
  try {
    const t = await fcmToken();
    const data = {};
    for (const [k, v] of Object.entries({ id: p.id, q: p.q, t: p.t, cat: p.cat, ref: p.ref, url: p.url })) data[k] = String(v ?? '');
    const r = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
      method: 'POST',
      headers: { authorization: 'Bearer ' + t, 'content-type': 'application/json' },
      body: JSON.stringify({
        message: {
          token: dev.token,
          notification: { title: p.title, body: p.body },
          data,
          android: { priority: p.priority ? 'HIGH' : 'NORMAL', ttl: '86400s', notification: { channel_id: p.channel, tag: 'gp-n' + p.id } },
        },
      }),
    });
    if (r.ok) return { ok: true };
    const j = await r.json().catch(() => ({})),
      code = (j.error && j.error.status) || '';
    if (r.status === 404 || code === 'NOT_FOUND' || code === 'UNREGISTERED' || code === 'INVALID_ARGUMENT')
      return { dead: true, error: 'token inválido (' + code + ')' };
    if (r.status === 401) tok = { v: '', exp: 0 };
    return { retry: true, error: 'FCM ' + r.status + ' ' + code };
  } catch (e) {
    return { retry: true, error: e.message.slice(0, 80) };
  }
}

// ---- preferências ----
const defPrefs = () => ({
  enabled: true,
  cats: {},
  sound: true,
  vibrate: true,
  priority: [],
  quiet: { on: val('quietDefault'), from: val('quietFrom'), to: val('quietTo') },
});
const mergePrefs = data => {
  const d = defPrefs(),
    s = parseJ(data || '{}', {});
  return {
    ...d,
    ...s,
    quiet: { ...d.quiet, ...(s.quiet || {}) },
    cats: s.cats || {},
    priority: Array.isArray(s.priority) ? s.priority : [],
  };
};
export const prefsOf = async uid => mergePrefs((await get('SELECT data FROM notif_prefs WHERE user_id = ?', uid))?.data);
const catOn = (pf, cat) => !CATS[cat] || CATS[cat].locked || (pf.cats[cat] === undefined ? CATS[cat].def : !!pf.cats[cat]);
const inQuiet = (pf, tz, at = Date.now()) => {
  if (!pf.quiet.on) return false;
  const a = hhmm(pf.quiet.from),
    b = hhmm(pf.quiet.to);
  if (a === null || b === null || a === b) return false;
  const m = (((Math.floor(at / 60000) + (Number(tz) || 0)) % 1440) + 1440) % 1440;
  return a < b ? m >= a && m < b : m >= a || m < b;
};
const channelOf = (pf, prio) =>
  prio ? 'gp_priority' : pf.sound && pf.vibrate ? 'gp_default' : pf.sound ? 'gp_sound' : pf.vibrate ? 'gp_vibrate' : 'gp_silent';

// ---------- fila de envio ----------
export const openToken = async q => (await seal('push:' + q)).slice(0, 16);
// Uma consulta busca os aparelhos de todos os destinatários; depois cada um passa pelas próprias preferências.
export async function enqueue(notifId, userIds, cat, n, campaignId = null) {
  const locked = CATS[cat].locked,
    cap = val('pushDailyLimit');
  if (!userIds.length || (!locked && val('pushOffCats').includes(cat))) return 0;
  const devs = await all(
    `SELECT d.id, d.user_id, d.tz, d.kind, p.data, (u.last_seen > now() - interval '3 minutes') AS online,
      (SELECT COUNT(DISTINCT q.notif_id) FROM push_queue q WHERE q.user_id = d.user_id AND q.created_at > now() - interval '1 day') AS today
    FROM push_devices d JOIN users u ON u.id = d.user_id LEFT JOIN notif_prefs p ON p.user_id = d.user_id
    WHERE d.active = 1 AND d.user_id IN (SELECT value::int FROM json_array_elements_text(?::text::json))`,
    JSON.stringify(userIds),
  );
  let queued = 0;
  for (const d of devs) {
    const pf = mergePrefs(d.data);
    if (!locked && (!pf.enabled || !catOn(pf, cat) || (cap > 0 && cat !== 'maintenance' && d.today >= cap))) continue;
    const prio = pf.priority.includes(cat) || locked || !!n.important;
    if (!n.force && !prio && inQuiet(pf, d.tz)) continue;
    const payload = {
      id: notifId,
      title: n.title,
      body: n.body,
      cat,
      ref: n.ref || '',
      url: '?n=' + notifId,
      important: !!n.important,
      priority: prio,
      silent: !pf.sound,
      vibrate: pf.vibrate ? [120, 60, 120] : [],
      channel: channelOf(pf, prio),
      kind: d.kind,
    };
    const r = await run(
      "INSERT INTO push_queue (notif_id, campaign_id, device_id, user_id, status, next_at, payload) VALUES (?,?,?,?,'queued',?,?) ON CONFLICT DO NOTHING",
      notifId,
      campaignId,
      d.id,
      d.user_id,
      Date.now() + (d.online && !env.PUSH_FAST_RETRY ? 5000 : 0),
      JSON.stringify(payload),
    );
    if (r.changes) queued++;
  }
  if (queued) wanted = true;
  return queued;
}
let wanted = false;
// Chamado no fim de cada requisição: se algo entrou na fila, envia sem atrasar a resposta.
export function pumpIfNeeded() {
  if (wanted) {
    wanted = false;
    later(pump());
  }
}

// cria a notificação do app (e o push, se a categoria permitir)
export async function emit(userId, title, body = '', o = {}) {
  const cat = o.cat || catOfKind(o.kind) || '',
    kind = o.kind || (CATS[cat] && CATS[cat].kind) || 'sys';
  if (userId !== null && o.dedupe) {
    const old = await get(
      `SELECT id FROM notifications WHERE user_id = ? AND dedupe = ? AND created_at > now() + ?::interval`,
      userId,
      o.dedupe,
      `-${o.window || 10} minutes`,
    );
    if (old) return old.id;
  }
  const id = Number(
    (
      await run(
        'INSERT INTO notifications (user_id, title, body, kind, ref, category, dedupe, campaign_id) VALUES (?,?,?,?,?,?,?,?)',
        userId,
        String(title).slice(0, 80),
        String(body).slice(0, 300),
        kind,
        o.ref || '',
        cat,
        o.dedupe || '',
        o.campaign || null,
      )
    ).id,
  );
  if (userId !== null) {
    pushTo(userId, { type: 'notif', id });
  }
  if (cat && CATS[cat] && userId !== null && o.push !== false)
    await enqueue(id, [userId], cat, { title, body, ref: o.ref, important: o.important, force: o.force });
  return id;
}

// ---- campanhas (admin e eventos do sistema) ----
const audIds = async k => (await all(`SELECT id FROM users WHERE ${AUD[k].sql}`, ...(AUD[k].p ? AUD[k].p() : []))).map(r => r.id);
export async function deliverCampaign(id) {
  // só uma instância consegue pegar a campanha
  const cp = await get("UPDATE campaigns SET status = 'sending' WHERE id = ? AND status = 'scheduled' RETURNING *", id);
  if (!cp) return null;
  const cat = CATS[cp.category] ? cp.category : 'admin',
    kind = cp.important ? 'notice' : CATS[cat].kind;
  let ids;
  if (cp.audience === 'user') ids = [cp.user_id];
  else {
    ids = await audIds(cp.audience);
  }
  const n = { title: cp.title, body: cp.body, ref: cp.ref, important: !!cp.important };
  if (cp.audience === 'all') {
    const nid = Number(
      (
        await run(
          'INSERT INTO notifications (user_id, title, body, kind, ref, category, campaign_id) VALUES (NULL,?,?,?,?,?,?)',
          cp.title,
          cp.body,
          kind,
          cp.ref,
          cat,
          id,
        )
      ).id,
    );
    await enqueue(nid, ids, cat, n, id);
    pushAll({ type: 'notif', id: nid });
  } else {
    for (const uid of ids) {
      const nid = Number(
        (
          await run(
            'INSERT INTO notifications (user_id, title, body, kind, ref, category, campaign_id) VALUES (?,?,?,?,?,?,?)',
            uid,
            cp.title,
            cp.body,
            kind,
            cp.ref,
            cat,
            id,
          )
        ).id,
      );
      await enqueue(nid, [uid], cat, n, id);
      pushTo(uid, { type: 'notif', id: nid });
    }
  }
  await run("UPDATE campaigns SET status = 'sent', count = ?, sent_at = now() WHERE id = ?", ids.length, id);
  return { id, count: ids.length };
}
export async function createCampaign(actor, b) {
  const cat = CATS[b.category] ? b.category : 'admin';
  const aud = String(b.audience || 'all');
  if (aud !== 'user' && !AUD[aud]) bad('Público inválido');
  const title = typeof b.title === 'string' ? b.title.trim() : '',
    body = typeof b.body === 'string' ? b.body.trim() : '';
  if (title.length < 2 || title.length > 60) bad('Título de 2 a 60 letras');
  if (body.length < 2 || body.length > 300) bad('Mensagem de 2 a 300 letras');
  let uid = null;
  if (aud === 'user') {
    const u = await get('SELECT id FROM users WHERE id = ?', int(b.userId, 'userId'));
    if (!u) bad('Usuário não encontrado', 404);
    uid = u.id;
  }
  let at = null;
  if (b.scheduleAt) {
    const t = Date.parse(b.scheduleAt);
    if (!Number.isFinite(t)) bad('Data de agendamento inválida');
    if (t > Date.now() + 30_000) {
      if (t > Date.now() + 365 * 86400e3) bad('Agende para no máximo 1 ano');
      at = nowSql(t);
    }
  }
  const ref = typeof b.ref === 'string' && /^(game|user|space|post|settings|update|store):?[\w-]{0,30}$/.test(b.ref) ? b.ref : '';
  const id = Number(
    (
      await run(
        'INSERT INTO campaigns (actor_id, actor, title, body, category, audience, user_id, important, ref, scheduled_at, status) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
        actor ? actor.id : null,
        actor ? actor.name : 'Sistema',
        title,
        body,
        cat,
        aud,
        uid,
        b.important ? 1 : 0,
        ref,
        at,
        'scheduled',
      )
    ).id,
  );
  if (at) return { id, scheduled: true, at };
  const r = await deliverCampaign(id);
  try {
    await run(
      'INSERT INTO broadcasts (actor_id, actor, audience, user_id, title, body, important, count) VALUES (?,?,?,?,?,?,?,?)',
      actor ? actor.id : null,
      actor ? actor.name : 'Sistema',
      aud,
      uid,
      title,
      body,
      b.important ? 1 : 0,
      r.count,
    );
  } catch {}
  return { id, scheduled: false, count: r.count };
}
export const system = async (title, body, category, o = {}) => {
  try {
    return await createCampaign(null, { title, body, category, audience: o.audience || 'all', important: o.important, ref: o.ref });
  } catch {
    return null;
  }
};

// ---- eventos do produto ----
export async function newGame(g, owner) {
  try {
    if (
      await get(
        "SELECT id FROM notifications WHERE user_id IS NULL AND dedupe = ? AND created_at > now() - interval '10 minutes'",
        'newgame:' + owner.id,
      )
    )
      return;
    const studio = owner.studio_until && owner.studio_until > new Date().toISOString();
    const friends = new Set(
      (
        await all(
          "SELECT CASE WHEN requester_id = ? THEN addressee_id ELSE requester_id END AS f FROM friends WHERE status = 'accepted' AND (requester_id = ? OR addressee_id = ?)",
          owner.id,
          owner.id,
          owner.id,
        )
      ).map(r => r.f),
    );
    const everyone = (await all("SELECT id FROM users WHERE status = 'active' AND id != ? LIMIT 5000", owner.id))
      .map(r => r.id)
      .filter(i => !friends.has(i));
    const nid = Number(
      (
        await run(
          "INSERT INTO notifications (user_id, title, body, kind, ref, category, dedupe) VALUES (NULL,?,?,'game',?,'newgame',?)",
          'Novo jogo na Loja',
          `${g.title}, de ${owner.name}.`,
          'game:' + g.id,
          'newgame:' + owner.id,
        )
      ).id,
    );
    await enqueue(nid, everyone, 'newgame', { title: 'Novo jogo na Loja', body: `${g.title}, de ${owner.name}.`, ref: 'game:' + g.id });
    for (const f of friends)
      await emit(f, studio ? 'Criador PRO publicou um jogo' : 'Seu amigo publicou um jogo', `${owner.name} publicou ${g.title}.`, {
        cat: 'pro',
        ref: 'game:' + g.id,
        dedupe: 'pro:' + g.id,
      });
  } catch (e) {
    console.error('push newGame', e.message);
  }
}
export async function gameUpdated(g, version) {
  try {
    const ids = (
      await all(
        'SELECT DISTINCT user_id FROM (SELECT user_id FROM library WHERE game_id = ? UNION SELECT user_id FROM wishlist WHERE game_id = ?) WHERE user_id != ?',
        g.id,
        g.id,
        g.owner_id,
      )
    ).map(r => r.user_id);
    for (const uid of ids.slice(0, 2000))
      await emit(uid, 'Jogo atualizado', `${g.title} chegou à versão ${version}.`, {
        cat: 'gameupd',
        ref: 'game:' + g.id,
        dedupe: `gameupd:${g.id}:${version}`,
        window: 1440,
      });
  } catch (e) {
    console.error('push gameUpdated', e.message);
  }
}
export const notifyUpdate = async (name, notes) =>
  await system('Nova versão da Game Platform', `${name}${notes ? ': ' + notes : ''}`.slice(0, 280), 'update', {
    important: true,
    ref: 'update',
  });

// ---- worker de envio ----
let busy = false;
export async function pump() {
  if (busy) return;
  busy = true;
  try {
    // agendadas
    for (const cp of await all(
      "SELECT id FROM campaigns WHERE status = 'scheduled' AND scheduled_at IS NOT NULL AND scheduled_at <= now() LIMIT 5",
    ))
      await tx(() => deliverCampaign(cp.id));
    // reserva os envios: duas instâncias da função nunca pegam o mesmo
    const due = await all(
      `WITH pick AS (SELECT q.id FROM push_queue q JOIN push_devices d ON d.id = q.device_id WHERE q.status = 'queued' AND q.next_at <= ? AND d.active = 1 ORDER BY q.id LIMIT 40 FOR UPDATE OF q SKIP LOCKED),
      taken AS (UPDATE push_queue SET next_at = ? WHERE id IN (SELECT id FROM pick) RETURNING id, notif_id, attempts, payload, device_id)
      SELECT t.id, t.notif_id, t.attempts, t.payload, d.id AS did, d.kind, d.token, d.keys, d.failures FROM taken t JOIN push_devices d ON d.id = t.device_id`,
      Date.now(),
      Date.now() + 60_000,
    );
    await Promise.all(
      due.map(async q => {
        const p = parseJ(q.payload, {}),
          n = await get('SELECT id, user_id FROM notifications WHERE id = ?', q.notif_id);
        if (!n) {
          await run("UPDATE push_queue SET status = 'skipped', error = 'removida' WHERE id = ?", q.id);
          return;
        }
        if (n.user_id !== null && (await get('SELECT read_at FROM notifications WHERE id = ?', n.id)).read_at && p.cat !== 'security') {
          await run("UPDATE push_queue SET status = 'skipped', error = 'já lida' WHERE id = ?", q.id);
          return;
        }
        const r = await deliver({ id: q.did, kind: q.kind, token: q.token, keys: q.keys }, { ...p, q: q.id, t: await openToken(q.id) });
        if (r.ok) {
          await run("UPDATE push_queue SET status = 'sent', attempts = attempts + 1, sent_at = now(), error = '' WHERE id = ?", q.id);
          await run('UPDATE push_devices SET failures = 0, last_ok = now() WHERE id = ?', q.did);
        } else if (r.dead) {
          await run("UPDATE push_queue SET status = 'dead', attempts = attempts + 1, error = ? WHERE id = ?", r.error, q.id);
          await run('UPDATE push_devices SET active = 0 WHERE id = ?', q.did);
        } else {
          const at = q.attempts + 1;
          if (at > RETRY.length) {
            await run("UPDATE push_queue SET status = 'failed', attempts = ?, error = ? WHERE id = ?", at, r.error, q.id);
          } else
            await run(
              'UPDATE push_queue SET attempts = ?, next_at = ?, error = ? WHERE id = ?',
              at,
              Date.now() + (env.PUSH_FAST_RETRY ? 300 : RETRY[at - 1]),
              r.error,
              q.id,
            );
          await run('UPDATE push_devices SET failures = failures + 1 WHERE id = ?', q.did);
          if (q.failures + 1 >= 12) await run('UPDATE push_devices SET active = 0 WHERE id = ?', q.did);
        }
      }),
    );
  } catch (e) {
    console.error('push pump', e.message);
  }
  busy = false;
}
