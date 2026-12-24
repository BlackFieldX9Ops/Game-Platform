// Roteador mínimo (rotas, intermediários e respostas) sobre Request/Response padrão da web.
import { tx } from './db.js';
import { expandMedia } from './storage-url.js';

export class HttpError extends Error {
  constructor(status, msg) {
    super(msg);
    this.status = status;
  }
}
export const bad = (msg, status = 400) => {
  throw new HttpError(status, msg);
};
export function str(v, name, min, max) {
  if (typeof v !== 'string') bad(`${name} é obrigatório`);
  const t = v.trim();
  if (t.length < min || t.length > max) bad(`${name} deve ter entre ${min} e ${max} caracteres`);
  return t;
}
export const int = (v, name) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1 || n > 2147483647) bad(`${name} inválido`);
  return n;
};
export const parseJ = (s, d) => {
  try {
    return JSON.parse(s);
  } catch {
    return d;
  }
};

// Rotas que alteram dados rodam em transação; se algo falha, nada fica pela metade.
export const wrap = fn => {
  const h = (req, res) => (req.method === 'GET' ? fn(req, res) : tx(() => fn(req, res), req.user?.id));
  return h;
};
// Rotas que esperam serviços externos (pagamento, e-mail, GitHub) não seguram uma transação aberta.
export const wrapIO = fn => (req, res) => fn(req, res);

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, content-type, apikey, x-client-info, x-confirm',
  'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  'access-control-expose-headers': 'content-disposition',
  'access-control-max-age': '86400',
};
class Res {
  code = 200;
  headers = new Headers({ ...CORS, 'x-content-type-options': 'nosniff', 'cache-control': 'no-store' });
  body = null;
  done = false;
  status(c) {
    this.code = c;
    return this;
  }
  set(k, v) {
    for (const [a, b] of Object.entries(typeof k === 'object' ? k : { [k]: v })) this.headers.set(a, b);
    return this;
  }
  json(o) {
    this.headers.set('content-type', 'application/json; charset=utf-8');
    return this.send(expandMedia(JSON.stringify(o)));
  }
  send(b) {
    this.body = b;
    this.done = true;
    return this;
  }
  end() {
    return this.send(null);
  }
  redirect(url) {
    this.code = 302;
    this.headers.set('location', url);
    return this.end();
  }
  toResponse() {
    return new Response(this.body, { status: this.code, headers: this.headers });
  }
}

const MAX_BODY = 30 * 1024 * 1024;
export function createApp() {
  const routes = [],
    befores = [];
  const add =
    method =>
    (path, ...handlers) => {
      const keys = [],
        re = new RegExp('^' + path.replace(/:(\w+)/g, (_, k) => (keys.push(k), '([^/]+)')) + '/?$');
      routes.push({ method, re, keys, handlers });
    };
  async function readBody(request) {
    if (['GET', 'HEAD'].includes(request.method)) return {};
    if (Number(request.headers.get('content-length')) > MAX_BODY) bad('Conteúdo grande demais', 413);
    const text = await request.text();
    if (text.length > MAX_BODY) bad('Conteúdo grande demais', 413);
    if (!text) return {};
    let body;
    try {
      body = JSON.parse(text);
    } catch {
      bad('JSON inválido');
    }
    return body && typeof body === 'object' ? body : {};
  }
  async function handle(request) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    const res = new Res(),
      url = new URL(request.url);
    const path = url.pathname.replace(/^\/functions\/v1(?=\/)/, '');
    try {
      const hit = routes.find(r => r.method === request.method && r.re.test(path));
      const req = {
        method: request.method,
        path,
        url,
        query: Object.fromEntries(url.searchParams),
        headers: Object.fromEntries(request.headers),
        params: {},
        body: {},
        ip: (
          request.headers.get('cf-connecting-ip') ||
          request.headers.get('x-real-ip') ||
          (request.headers.get('x-forwarded-for') || '').split(',')[0]
        )
          .trim()
          .slice(0, 45),
      };
      for (const b of befores) await b(req);
      if (!hit) bad('Rota não encontrada', 404);
      const m = hit.re.exec(path);
      try {
        hit.keys.forEach((k, i) => {
          req.params[k] = decodeURIComponent(m[i + 1]);
        });
      } catch {
        bad('Endereço inválido');
      }
      req.body = await readBody(request);
      for (const h of hit.handlers) {
        await h(req, res);
        if (res.done) break;
      }
    } catch (err) {
      if (!(err instanceof HttpError)) console.error(request.method, path, err);
      const e = new Res()
        .status(err instanceof HttpError ? err.status : 500)
        .json({ error: err instanceof HttpError ? err.message : 'Erro interno do servidor' });
      return e.toResponse();
    }
    return res.toResponse();
  }
  return {
    get: add('GET'),
    post: add('POST'),
    put: add('PUT'),
    patch: add('PATCH'),
    delete: add('DELETE'),
    before: f => befores.push(f),
    handle,
    routes,
  };
}
