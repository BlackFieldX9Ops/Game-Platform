// Servidor local completo: a mesma função "api" do Supabase + imitações do Storage e do Realtime + o site.
// Usado pelos testes e por "npm run dev". Precisa de um Postgres (PG_URL, padrão postgresql://postgres@localhost:5432).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import postgres from 'postgres';
import { WebSocketServer } from 'ws';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT) || 3000,
  BASE = `http://localhost:${PORT}`;
const PG = process.env.PG_URL || 'postgresql://postgres@localhost:5432';
export const dbName = file => 'gp_' + crypto.createHash('md5').update(path.resolve(file)).digest('hex').slice(0, 16);

const file = process.env.DB_FILE || 'dev',
  name = dbName(file),
  fresh = !!process.env.DB_FILE;
const admin = postgres(PG + '/postgres', { max: 1, onnotice: () => {} });
const exists = (await admin`select 1 from pg_database where datname = ${name}`).length;
if (!exists) {
  await admin.unsafe(`create database ${name} template template0`);
  const c = postgres(`${PG}/${name}`, { max: 1, onnotice: () => {} }),
    dir = path.join(root, 'supabase/migrations');
  for (const f of fs
    .readdirSync(dir)
    .filter(f => !f.includes('platform'))
    .sort())
    await c.unsafe(fs.readFileSync(path.join(dir, f), 'utf8'));
  await c.end();
}
await admin.end();

Object.assign(process.env, {
  GP_ENV: process.env.GP_ENV || 'dev',
  SUPABASE_URL: BASE,
  SUPABASE_DB_URL: `${PG}/${name}`,
  SUPABASE_SERVICE_ROLE_KEY: 'local',
  SUPABASE_ANON_KEY: 'local-public',
  PUBLIC_URL: process.env.PUBLIC_URL || BASE,
  WEB_URL: process.env.WEB_URL || BASE,
});
const { handler } = await import('../supabase/functions/api/src/app.js');
const { close } = await import('../supabase/functions/api/src/db.js');

const files = new Map(); // "balde/caminho" -> { data, type, at }
const signed = new Map();
const sockets = new Set();
const www = [process.env.STATIC_DIR, path.join(root, 'web/dist')].filter(Boolean).find(p => fs.existsSync(p));
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.css': 'text/css',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
};

async function storage(req, res, url, body) {
  const p = decodeURIComponent(url.pathname.slice('/storage/v1/object/'.length));
  const json = (o, s = 200) => {
    res.writeHead(s, { 'content-type': 'application/json', 'access-control-allow-origin': '*' });
    res.end(JSON.stringify(o));
  };
  const give = key => {
    const f = files.get(key);
    if (!f) return json({ error: 'not_found' }, 404);
    res.writeHead(200, { 'content-type': f.type, 'access-control-allow-origin': '*' });
    res.end(f.data);
  };
  if (p.startsWith('public/')) return p.startsWith('public/media/') ? give(p.slice(7)) : json({ error: 'privado' }, 400);
  if (p.startsWith('sign/') && req.method === 'GET') {
    const k = signed.get(url.searchParams.get('token'));
    return k ? give(k) : json({ error: 'assinatura' }, 400);
  }
  if (req.headers.apikey !== 'local') return json({ error: 'sem permissão' }, 403);
  if (p.startsWith('sign/')) {
    const t = crypto.randomUUID();
    signed.set(t, p.slice(5));
    return files.has(p.slice(5)) ? json({ signedURL: `/object/${p}?token=${t}` }) : json({}, 404);
  }
  if (p.startsWith('list/')) {
    const b = p.slice(5) + '/';
    return json(
      [...files]
        .filter(([k]) => k.startsWith(b))
        .map(([k, f]) => ({ name: k.slice(b.length), created_at: f.at, metadata: { size: f.data.length } }))
        .sort((a, b) => b.name.localeCompare(a.name)),
    );
  }
  if (req.method === 'DELETE') {
    for (const f of JSON.parse(body.toString()).prefixes) files.delete(`${p}/${f}`);
    return json([]);
  }
  if (req.method === 'POST') {
    files.set(p, { data: body, type: req.headers['content-type'], at: new Date().toISOString() });
    return json({ Key: p });
  }
  return give(p);
}

const server = http.createServer(async (req, res) => {
  try {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = Buffer.concat(chunks),
      url = new URL(req.url, BASE);
    if (url.pathname.startsWith('/storage/v1/object/')) return await storage(req, res, url, body);
    if (url.pathname === '/realtime/v1/api/broadcast') {
      for (const m of JSON.parse(body.toString()).messages)
        for (const s of sockets)
          if (s.topics.has(m.topic))
            s.send(
              JSON.stringify({
                topic: 'realtime:' + m.topic,
                event: 'broadcast',
                ref: null,
                payload: { type: 'broadcast', event: m.event, payload: m.payload },
              }),
            );
      res.writeHead(202);
      return res.end();
    }
    if (/^\/(functions\/v1\/)?api\//.test(url.pathname)) {
      const r = await handler(
        new Request(url, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : body }),
      );
      res.writeHead(r.status, Object.fromEntries(r.headers));
      return res.end(Buffer.from(await r.arrayBuffer()));
    }
    const f = www && path.join(www, url.pathname === '/' ? 'index.html' : path.normalize(url.pathname));
    if (!f || !f.startsWith(www) || !fs.existsSync(f)) {
      res.writeHead(404);
      return res.end('não encontrado');
    }
    res.writeHead(200, {
      'content-type': MIME[path.extname(f)] || 'application/octet-stream',
      'access-control-allow-origin': '*',
      'cache-control': 'no-store',
    });
    // no ambiente local a página fala com este mesmo endereço, não com o servidor publicado
    res.end(
      f.endsWith('index.html')
        ? fs.readFileSync(f, 'utf8').replace(/(<meta name="gp-(?:server|web)" content=")[^"]*/g, '$1')
        : fs.readFileSync(f),
    );
  } catch (e) {
    console.error(e);
    res.writeHead(500);
    res.end();
  }
});
new WebSocketServer({ server, path: '/realtime/v1/websocket' }).on('connection', ws => {
  ws.topics = new Set();
  sockets.add(ws);
  ws.on('close', () => sockets.delete(ws));
  ws.on('message', raw => {
    const m = JSON.parse(raw);
    if (m.event === 'phx_join') ws.topics.add(m.topic.replace(/^realtime:/, ''));
    ws.send(JSON.stringify({ topic: m.topic, event: 'phx_reply', ref: m.ref, payload: { status: 'ok', response: {} } }));
  });
});
server.listen(PORT, () => console.log(`Game Platform em ${BASE}`));
if (process.env.PUSH_WORKER !== 'off') {
  const { pump } = await import('../supabase/functions/api/src/notifications.js');
  setInterval(pump, process.env.PUSH_FAST_RETRY ? 400 : 3000).unref();
}

async function stop() {
  server.close();
  await close().catch(() => {});
  if (fresh) {
    const a = postgres(PG + '/postgres', { max: 1 });
    await a.unsafe(`drop database if exists ${name} with (force)`).catch(() => {});
    await a.end();
  }
  process.exit(0);
}
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
