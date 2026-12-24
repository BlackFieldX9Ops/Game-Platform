// Compras com dinheiro: InfinitePay (link de pagamento), Pix manual, teste ou desligado (padrão até o administrador configurar).
import { all, get, run, tx } from './db.js';
import { API_URL, PROD, WEB_URL, env } from './env.js';
import { bad, wrap, wrapIO } from './http.js';
import { setSetting, setting } from './config.js';
import { FOREVER, adminOnly, alertAdmins, auth, logAct, staffCan } from './ctx.js';
import { catalog, couponFor, freeCoupon, grant, priceWith, state, useCoupon } from './store.js';
import { confirmCheck } from './staff-confirm.js';

const PAY_DEF = { mode: PROD ? 'off' : 'test', handle: '', apiKey: '', pixKey: '', pixName: '', pixCity: '', note: '', minCents: 100 };
export const payCfg = () => ({ ...PAY_DEF, ...setting('pay_cfg', {}) });
const savePay = o => setSetting('pay_cfg', o);
const API = () => (env.INFINITEPAY_API || 'https://api.checkout.infinitepay.io').replace(/\/+$/, '');
const payPublic = cfg => ({
  mode: cfg.mode,
  handle: cfg.handle,
  hasKey: !!cfg.apiKey,
  pixKey: cfg.pixKey,
  pixName: cfg.pixName,
  pixCity: cfg.pixCity,
  note: cfg.note,
  minCents: cfg.minCents,
  webhook: API_URL ? API_URL + '/api/pay/webhook' : '',
  publicUrl: API_URL,
});
const ipFetch = async (path, body, cfg) => {
  const ctl = new AbortController(),
    t = setTimeout(() => ctl.abort(), 12000);
  try {
    const r = await fetch(API() + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(cfg.apiKey ? { 'x-api-key': cfg.apiKey } : {}) },
      body: JSON.stringify(body),
      signal: ctl.signal,
    });
    const txt = await r.text();
    let j = null;
    try {
      j = JSON.parse(txt);
    } catch {}
    return { status: r.status, json: j, text: txt.slice(0, 300) };
  } finally {
    clearTimeout(t);
  }
};
const findUrl = j => {
  if (!j || typeof j !== 'object') return '';
  for (const k of ['url', 'link', 'checkout_url', 'payment_url', 'invoice_url', 'checkoutUrl', 'paymentUrl'])
    if (typeof j[k] === 'string' && /^https:\/\//.test(j[k])) return j[k];
  for (const v of Object.values(j)) {
    if (typeof v === 'string' && /^https:\/\//.test(v)) return v;
    if (v && typeof v === 'object') {
      const x = findUrl(v);
      if (x) return x;
    }
  }
  return '';
};
const createLink = async (cfg, o) => {
  if (!cfg.handle) bad('Falta o InfiniteTag nas configurações de pagamento', 409);
  const body = { handle: cfg.handle, items: [{ quantity: 1, price: o.cents, description: o.name }], order_nsu: o.nsu };
  if (API_URL) {
    body.redirect_url = WEB_URL + '/?paid=' + o.nsu;
    body.webhook_url = API_URL + '/api/pay/webhook';
    body.webhook = { url: API_URL + '/api/pay/webhook', events: ['paid'] };
  }
  const r = await ipFetch('/links', body, cfg);
  const url = findUrl(r.json);
  if (r.status >= 300 || !url) {
    console.error('InfinitePay /links', r.status, r.text);
    bad('A InfinitePay não devolveu o link de pagamento (' + r.status + '). Confira o InfiniteTag.', 502);
  }
  return url;
};
const orderOut = o => ({
  nsu: o.nsu,
  name: o.name,
  cents: o.cents,
  coins: o.coins,
  status: o.status,
  method: o.method,
  link: o.link || '',
  created_at: o.created_at,
  paid_at: o.paid_at || null,
});
// Entrega o pedido uma única vez: só quem consegue trocar "pending" por "paid" entrega.
// Pagamento confirmado de um pedido já cancelado não some: vai para "review" e a administração decide.
const fulfill = (nsu, via, extra = {}) =>
  tx(async () => {
    const from = extra.manual ? "('pending', 'review')" : "('pending')";
    const o = await get(
      `UPDATE orders SET status = 'paid', paid_at = ?, tx_nsu = COALESCE(?, tx_nsu), slug = COALESCE(?, slug), receipt = COALESCE(?, receipt), paid_cents = COALESCE(?, paid_cents), note = ? WHERE nsu = ? AND status IN ${from} RETURNING *`,
      new Date().toISOString(),
      extra.tx || null,
      extra.slug || null,
      extra.receipt || null,
      extra.paid || null,
      via,
      nsu,
    );
    if (!o) {
      const cur = await get('SELECT * FROM orders WHERE nsu = ?', nsu);
      if (cur && cur.status === 'canceled' && extra.paid) {
        await run(
          "UPDATE orders SET status = 'review', paid_cents = ?, tx_nsu = ?, slug = ?, note = 'pago depois de cancelado' WHERE nsu = ?",
          extra.paid,
          extra.tx || null,
          extra.slug || null,
          nsu,
        );
        await alertAdmins(
          'Pagamento para revisar',
          `O pedido ${nsu.slice(0, 8).toUpperCase()} foi pago depois de cancelado. Confirme ou devolva em Compras > Pedidos.`,
        );
      }
      return cur && cur.status === 'paid' ? { ok: true, already: true, order: cur } : { ok: false, code: cur ? 409 : 404, order: cur };
    }
    const u = await get('SELECT * FROM users WHERE id = ?', o.user_id),
      cat = catalog(true);
    const plan = cat.plans.find(p => p.id === o.item_id),
      pack = cat.packs.find(p => p.id === o.item_id);
    if (!u || !(plan || pack)) bad('O item deste pedido não existe mais', 410);
    // vale o que foi comprado, mesmo que o pacote tenha mudado depois
    await grant(
      u,
      plan && { ...plan, days: o.days, name: o.name },
      pack && { ...pack, coins: o.coins, name: o.name },
      o.coupon ? await get('SELECT * FROM coupons WHERE code = ?', o.coupon) : null,
      o.cents,
      true,
    );
    return { ok: true, order: o };
  });
const cancelOrder = (o, note) =>
  tx(async () => {
    if (
      !(await run("UPDATE orders SET status = 'canceled', note = ? WHERE nsu = ? AND status IN ('pending', 'review')", note, o.nsu)).changes
    )
      bad('Só pedidos em aberto podem ser cancelados', 409);
    if (o.coupon) await freeCoupon(o.nsu);
  });
const checkPaid = async (o, tx, slug) => {
  const cfg = payCfg();
  const r = await ipFetch('/payment_check', { handle: cfg.handle, order_nsu: o.nsu, transaction_nsu: tx, slug }, cfg);
  const j = r.json || {};
  return j.success === true && j.paid === true && Number(j.amount) === o.cents
    ? { ok: true, paid: Number(j.paid_amount) || o.cents, method: j.capture_method || '' }
    : { ok: false };
};

export function mountPayments(app) {
  app.get('/api/admin/pay', auth, adminOnly, (_req, res) => res.json({ cfg: payPublic(payCfg()) }));
  app.post(
    '/api/admin/pay',
    auth,
    adminOnly,
    wrap(async (req, res) => {
      await confirmCheck(req);
      const b = req.body || {},
        cur = payCfg(),
        next = { ...cur },
        notes = [];
      if (b.mode !== undefined) {
        if (!['off', 'test', 'infinitepay', 'pix'].includes(b.mode)) bad('Modo inválido');
        if (b.mode !== cur.mode) {
          notes.push(`modo ${cur.mode} → ${b.mode}`);
          next.mode = b.mode;
        }
      }
      if (b.handle !== undefined) {
        const h = String(b.handle).trim().replace(/^\$/, '').slice(0, 40);
        if (h && !/^[A-Za-z0-9._-]{2,40}$/.test(h)) bad('InfiniteTag inválido (letras, números, ponto, - ou _; sem o $)');
        if (h !== cur.handle) {
          notes.push('InfiniteTag alterado');
          next.handle = h;
        }
      }
      if (b.apiKey !== undefined && String(b.apiKey).trim() !== '') {
        const k = String(b.apiKey).trim();
        if (!/^inchk_[A-Za-z0-9_-]{8,200}$/.test(k)) bad('A chave de API da InfinitePay começa com inchk_');
        next.apiKey = k;
        notes.push('chave de API alterada');
      }
      if (b.clearKey) {
        next.apiKey = '';
        notes.push('chave de API removida');
      }
      for (const [f, max, nm] of [
        ['pixKey', 80, 'chave Pix'],
        ['pixName', 40, 'nome do recebedor'],
        ['pixCity', 30, 'cidade'],
        ['note', 200, 'aviso de pagamento'],
      ]) {
        if (b[f] !== undefined) {
          const v = String(b[f]).trim().slice(0, max);
          if (v !== cur[f]) {
            notes.push(nm + ' alterado(a)');
            next[f] = v;
          }
        }
      }
      if (b.minCents !== undefined) {
        const v = Math.round(Number(b.minCents));
        if (!Number.isInteger(v) || v < 100 || v > 100000) bad('Valor mínimo de R$ 1,00 a R$ 1.000,00');
        if (v !== cur.minCents) {
          notes.push('valor mínimo alterado');
          next.minCents = v;
        }
      }
      if (next.mode === 'infinitepay' && !next.handle) bad('Para usar a InfinitePay, informe o InfiniteTag', 409);
      if (next.mode === 'pix' && !next.pixKey) bad('Para o Pix manual, informe a chave Pix', 409);
      if (!notes.length) return res.json({ ok: true, unchanged: true, cfg: payPublic(cur) });
      await savePay(next);
      await logAct(req, 'Pagamentos: configuração alterada', notes.join(' · '));
      res.json({ ok: true, cfg: payPublic(next) });
    }),
  );
  // Cria um link de R$ 1,00 só para ver se a conta responde (nada é cobrado se ninguém pagar).
  app.post(
    '/api/admin/pay/test',
    auth,
    adminOnly,
    wrapIO(async (req, res) => {
      const cfg = payCfg();
      if (!cfg.handle) bad('Informe e salve o InfiniteTag antes de testar', 409);
      const nsu = 'teste-' + globalThis.crypto.randomUUID();
      const body = {
        handle: cfg.handle,
        items: [{ quantity: 1, price: 100, description: 'Teste de conexão Game Platform' }],
        order_nsu: nsu,
      };
      const r = await ipFetch('/links', body, cfg);
      const url = findUrl(r.json);
      await logAct(req, 'Pagamentos: teste de conexão', r.status < 300 && url ? 'ok' : 'falhou (' + r.status + ')');
      res.json({ ok: r.status < 300 && !!url, status: r.status, url, detail: url ? '' : r.text });
    }),
  );

  app.post(
    '/api/store/checkout',
    auth,
    wrapIO(async (req, res) => {
      const id = String(req.body.id || ''),
        u = await get('SELECT * FROM users WHERE id = ?', req.user.id),
        cfg = payCfg();
      const cat = catalog(),
        plan = cat.plans.find(p => p.id === id),
        pack = cat.packs.find(p => p.id === id),
        item = plan || pack;
      if (!item) bad('Item não encontrado ou fora de venda', 404);
      const cp = await couponFor(u.id, req.body.coupon, item, plan ? 'plan' : 'pack');
      if (cfg.mode === 'off') bad('As compras com dinheiro ainda não estão abertas. Volte em breve.', 503);
      if (plan) {
        const col = plan.kind === 'premium' ? 'premium_until' : 'studio_until';
        if (u[col] === FOREVER) bad('Você já tem este plano liberado sem prazo.', 409);
      }
      const cents = priceWith(item, cp);
      if (cfg.mode === 'test') {
        const g = await tx(async () => {
          if (cp) await useCoupon(u.id, cp);
          return grant(u, plan, pack, cp, cents, false);
        }, u.id);
        return res.json({ mode: 'test', ok: true, got: g.got, ...(await state(await get('SELECT * FROM users WHERE id = ?', u.id))) });
      }
      if (cents < cfg.minCents)
        bad('Valor abaixo do mínimo para pagamento (R$ ' + (cfg.minCents / 100).toFixed(2).replace('.', ',') + ')', 400);
      const open = (
        await get(
          "SELECT COUNT(*) AS n FROM orders WHERE user_id = ? AND status = 'pending' AND created_at > now() - interval '1 hour'",
          u.id,
        )
      ).n;
      if (open >= 5) bad('Você tem pedidos em aberto demais. Conclua ou aguarde.', 429);
      const nsu = globalThis.crypto.randomUUID(),
        o = { nsu, cents, name: item.name };
      await tx(async () => {
        if (cp) await useCoupon(u.id, cp, nsu); // o cupom fica reservado para este pedido
        await run(
          'INSERT INTO orders (nsu, user_id, kind, item_id, name, cents, coins, days, coupon, method) VALUES (?,?,?,?,?,?,?,?,?,?)',
          nsu,
          u.id,
          plan ? plan.kind : 'coins',
          item.id,
          item.name,
          cents,
          pack ? pack.coins : 0,
          plan ? plan.days : 0,
          cp ? cp.code : null,
          cfg.mode,
        );
      }, u.id);
      if (cfg.mode === 'infinitepay') {
        let link;
        try {
          link = await createLink(cfg, o);
        } catch (e) {
          await cancelOrder({ nsu, coupon: cp?.code }, 'falha ao criar link');
          throw e;
        }
        await run('UPDATE orders SET link = ? WHERE nsu = ?', link, nsu);
        return res.json({ mode: 'infinitepay', order: orderOut(await get('SELECT * FROM orders WHERE nsu = ?', nsu)), url: link });
      }
      res.json({
        mode: 'pix',
        order: orderOut(await get('SELECT * FROM orders WHERE nsu = ?', nsu)),
        pix: { key: cfg.pixKey, name: cfg.pixName, city: cfg.pixCity, note: cfg.note, cents, code: nsu.slice(0, 8).toUpperCase() },
      });
    }),
  );
  app.get('/api/store/orders', auth, async (req, res) => {
    const cfg = payCfg();
    res.json({
      orders: (await all('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 30', req.user.id)).map(o => ({
        ...orderOut(o),
        ...(o.method === 'pix'
          ? {
              pix: {
                key: cfg.pixKey,
                name: cfg.pixName,
                city: cfg.pixCity,
                note: cfg.note,
                cents: o.cents,
                code: o.nsu.slice(0, 8).toUpperCase(),
              },
            }
          : {}),
      })),
    });
  });
  app.post(
    '/api/store/orders/:nsu/cancel',
    auth,
    wrap(async (req, res) => {
      const o = await get('SELECT * FROM orders WHERE nsu = ? AND user_id = ?', String(req.params.nsu), req.user.id);
      if (!o) bad('Pedido não encontrado', 404);
      if (o.status !== 'pending') bad('Só pedidos em aberto podem ser cancelados', 409);
      await cancelOrder(o, 'cancelado pelo comprador');
      res.json({ ok: true });
    }),
  );
  // O app volta do pagamento e pergunta se já caiu; se tiver os dados do retorno, confirma direto com a InfinitePay.
  app.post(
    '/api/store/orders/:nsu/verify',
    auth,
    wrapIO(async (req, res) => {
      const o = await get('SELECT * FROM orders WHERE nsu = ? AND user_id = ?', String(req.params.nsu), req.user.id);
      if (!o) bad('Pedido não encontrado', 404);
      if (o.status === 'pending' && o.method === 'infinitepay') {
        const tx = String(req.body.transaction_nsu || o.tx_nsu || ''),
          slug = String(req.body.slug || o.slug || '');
        if (tx && slug) {
          const c = await checkPaid(o, tx, slug);
          if (c.ok)
            await fulfill(o.nsu, 'verificado pelo retorno', {
              tx,
              slug,
              receipt: String(req.body.receipt_url || '').slice(0, 300),
              paid: c.paid,
            });
        }
      }
      const f = await get('SELECT * FROM orders WHERE nsu = ?', o.nsu);
      res.json({
        order: orderOut(f),
        ...(f.status === 'paid' ? await state(await get('SELECT * FROM users WHERE id = ?', req.user.id)) : {}),
      });
    }),
  );
  // Aviso automático da InfinitePay. Não há assinatura, então sempre confirmamos com payment_check antes de entregar.
  app.post(
    '/api/pay/webhook',
    wrapIO(async (req, res) => {
      const b = req.body || {},
        nsu = String(b.order_nsu || '');
      const o = nsu ? await get('SELECT * FROM orders WHERE nsu = ?', nsu) : null;
      if (!o) return res.status(200).json({ ok: true, ignored: true });
      if (o.status === 'paid') return res.json({ ok: true, already: true });
      if (o.method !== 'infinitepay') return res.json({ ok: true, ignored: true });
      const tx = String(b.transaction_nsu || ''),
        slug = String(b.invoice_slug || b.slug || '');
      let c = { ok: false };
      try {
        c = await checkPaid(o, tx, slug);
      } catch (e) {
        console.error('payment_check', e.message);
        return res.status(400).json({ ok: false });
      }
      if (!c.ok) return res.status(400).json({ ok: false });
      await fulfill(o.nsu, 'confirmado pelo aviso automático', {
        tx,
        slug,
        receipt: String(b.receipt_url || '').slice(0, 300),
        paid: c.paid,
      });
      res.json({ ok: true });
    }),
  );

  // Admin: pedidos e confirmação manual (Pix)
  app.get(
    '/api/admin/orders',
    auth,
    staffCan('finance'),
    wrap(async (req, res) => {
      const st = ['pending', 'paid', 'canceled', 'review'].includes(req.query.status) ? req.query.status : '';
      const rows = await all(
        `SELECT o.*, u.name AS buyer FROM orders o JOIN users u ON u.id = o.user_id ${st ? 'WHERE o.status = ?' : ''} ORDER BY o.created_at DESC LIMIT 100`,
        ...(st ? [st] : []),
      );
      res.json({
        orders: rows.map(o => ({
          ...orderOut(o),
          buyer: o.buyer,
          user_id: o.user_id,
          note: o.note,
          receipt: o.receipt || '',
          code: o.nsu.slice(0, 8).toUpperCase(),
        })),
        pending: (await get("SELECT COUNT(*) AS n FROM orders WHERE status IN ('pending', 'review')")).n,
      });
    }),
  );
  app.post(
    '/api/admin/orders/:nsu/confirm',
    auth,
    adminOnly,
    wrap(async (req, res) => {
      await confirmCheck(req);
      const o = await get('SELECT * FROM orders WHERE nsu = ?', String(req.params.nsu));
      if (!o) bad('Pedido não encontrado', 404);
      if (o.status === 'paid') bad('Este pedido já foi pago', 409);
      if (o.status === 'canceled') bad('Este pedido foi cancelado', 409);
      const r = await fulfill(o.nsu, 'confirmado pelo administrador ' + req.user.name, { manual: true });
      if (!r.ok) bad('Não foi possível entregar este pedido', r.code || 409);
      await logAct(req, 'Pedido confirmado manualmente', `${o.name} · ${o.cents / 100} · pedido ${o.nsu.slice(0, 8).toUpperCase()}`);
      res.json({ ok: true });
    }),
  );
  app.post(
    '/api/admin/orders/:nsu/cancel',
    auth,
    adminOnly,
    wrap(async (req, res) => {
      const o = await get('SELECT * FROM orders WHERE nsu = ?', String(req.params.nsu));
      if (!o) bad('Pedido não encontrado', 404);
      await cancelOrder(o, 'cancelado por ' + req.user.name);
      await logAct(req, 'Pedido cancelado', `${o.name} · pedido ${o.nsu.slice(0, 8).toUpperCase()}`);
      res.json({ ok: true });
    }),
  );
}
