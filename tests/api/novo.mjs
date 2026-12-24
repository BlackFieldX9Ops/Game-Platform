// O que mudou na versão 2: administrador só com e-mail confirmado, compras fechadas por padrão, cupom sem uso duplo,
// denúncia que não tira o jogo de quem comprou, XP com limite, placar, excluir conta e proteção contra gasto duplo.
import { spawn } from 'node:child_process';
import http from 'node:http';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { TestDb } from '../db.mjs';
import { codeOf } from '../live.mjs';

let pass = 0,
  fail = 0;
const ok = (n, c, x = '') => {
  c ? pass++ : fail++;
  console.log(`${c ? 'OK   ' : 'FALHA'} ${n}${c ? '' : ' ' + JSON.stringify(x)}`);
};
const wait = ms => new Promise(r => setTimeout(r, ms));
function start(port, env) {
  const file = path.join(mkdtempSync(path.join(tmpdir(), 'gpn-')), 't.db');
  const srv = spawn('node', [new URL('../dev-server.mjs', import.meta.url).pathname], {
    env: { ...process.env, PORT: port, DB_FILE: file, BACKUP_AUTO: 'off', ...env },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  const call = async (method, url, body, token, h = {}) => {
    const r = await fetch(`http://localhost:${port}/api${url}`, {
      method,
      headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}), ...h },
      body: body ? JSON.stringify(body) : undefined,
    });
    let j = {};
    try {
      j = await r.json();
    } catch {}
    return { s: r.status, j };
  };
  const reg = async (name, email) =>
    (await call('POST', '/auth/register', { name, email: email || name.toLowerCase() + '@teste.com', password: 'senha12345' })).j;
  const up = async () => {
    for (let i = 0; i < 60; i++) {
      try {
        if ((await fetch(`http://localhost:${port}/api/health`)).ok) return;
      } catch {}
      await wait(150);
    }
  };
  return { srv, call, reg, up, db: new TestDb(file) };
}
const PAY = 4811;
let amount = 0;
const pay = http
  .createServer((q, r) => {
    q.resume();
    q.on('end', () => {
      r.setHeader('content-type', 'application/json');
      r.end(
        q.url === '/links'
          ? '{"url":"https://pagar.exemplo/x"}'
          : JSON.stringify({ success: true, paid: true, amount, paid_amount: amount }),
      );
    });
  })
  .listen(PAY);

const P = start(4801, {
  GP_ENV: 'producao',
  ADMIN_EMAIL: 'dono@teste.com',
  INFINITEPAY_API: `http://localhost:${PAY}`,
  STUDIO_GATE: 'off',
  CONFIRM_GATE: 'off',
});
try {
  await P.up();
  // ---------- como na versão publicada ----------
  const dono = await P.reg('Invasor', 'dono@teste.com');
  ok('cadastrar com o e-mail do dono não vira administrador', dono.user.role === 'user', dono);
  const ana = await P.reg('Ana'),
    bia = await P.reg('Bia');
  ok(
    'compras com dinheiro começam fechadas',
    (await P.call('POST', '/store/checkout', { id: 'coins100' }, ana.token)).s === 503 &&
      (await P.call('POST', '/store/buy', { id: 'coins3000' }, ana.token)).s === 503,
  );
  ok(
    'variáveis de teste não abrem o Studio na versão publicada',
    (await P.call('POST', '/games', { title: 'Livre', category: 'Ação', dim: '2D', code: 'x' }, ana.token)).s === 403,
  );
  ok('chat e missões começam desligados na versão publicada', (await P.call('GET', '/platform')).j.feat.chat === false);
  P.db.prepare('SELECT gp.make_admin(?) AS m').get('ana@teste.com');
  const me = (await P.call('GET', '/me', null, ana.token)).j.user;
  ok('make_admin pelo painel do Supabase promove e dá o ID 000', me.role === 'admin' && me.uid === '000', me);
  ok(
    'ação pesada pede confirmação mesmo com CONFIRM_GATE=off',
    (await P.call('POST', '/admin/pay', { mode: 'infinitepay', handle: 'loja' }, ana.token)).s === 428,
  );
  const conf = { 'x-confirm': (await P.call('POST', '/admin/confirm/verify', { password: 'senha12345' }, ana.token)).j.token };
  ok('sem e-mail configurado a confirmação é pela senha', !!conf['x-confirm']);
  ok(
    'administrador liga a InfinitePay',
    (await P.call('POST', '/admin/pay', { mode: 'infinitepay', handle: 'loja' }, ana.token, conf)).s === 200,
  );

  // ---------- cupom ----------
  await P.call('POST', '/admin/coupons', { code: 'UMAVEZ', kind: 'percent', value: 50, scope: 'packs', max_uses: 1 }, ana.token);
  const o1 = await P.call('POST', '/store/checkout', { id: 'coins100', coupon: 'UMAVEZ' }, bia.token),
    o2 = await P.call('POST', '/store/checkout', { id: 'coins100', coupon: 'UMAVEZ' }, bia.token);
  ok('cupom de um uso só entra em um pedido', o1.s === 200 && o2.s >= 400, o2);
  const n1 = o1.j.order.nsu;
  ok(
    'cancelar o pedido devolve o cupom',
    (await P.call('POST', `/store/orders/${n1}/cancel`, {}, bia.token)).s === 200 &&
      P.db.prepare('SELECT used FROM coupons').get().used === 0,
  );
  amount = o1.j.order.cents;
  await P.call('POST', '/pay/webhook', { order_nsu: n1, transaction_nsu: 't1', invoice_slug: 's' });
  ok(
    'pagamento de pedido cancelado vai para revisão, sem sumir',
    P.db.prepare('SELECT status FROM orders WHERE nsu = ?').get(n1).status === 'review' &&
      (await P.call('GET', '/store', null, bia.token)).j.coins === 0,
  );
  ok(
    'administrador confirma o pedido em revisão',
    (await P.call('POST', `/admin/orders/${n1}/confirm`, {}, ana.token, conf)).s === 200 &&
      (await P.call('GET', '/store', null, bia.token)).j.coins === 100,
  );
  const o3 = (await P.call('POST', '/store/checkout', { id: 'coins500' }, bia.token)).j.order;
  amount = o3.cents;
  await Promise.all(
    Array.from({ length: 6 }, (_, i) => P.call('POST', '/pay/webhook', { order_nsu: o3.nsu, transaction_nsu: 'x' + i, invoice_slug: 's' })),
  );
  ok('avisos repetidos ao mesmo tempo entregam uma vez só', (await P.call('GET', '/store', null, bia.token)).j.coins === 600);

  // ---------- jogo pago, denúncia e XP ----------
  const g = (
    await P.call(
      'POST',
      '/games',
      { title: 'Pago', category: 'Ação', dim: '2D', code: '<b>oi</b>', settings: { monetization: 'paid', price: 400 } },
      ana.token,
    )
  ).j.id;
  const buys = await Promise.all(Array.from({ length: 5 }, () => P.call('POST', `/games/${g}/buy`, {}, bia.token)));
  ok(
    'cliques repetidos em comprar cobram uma vez só',
    buys.filter(b => b.s === 200).length === 1 && (await P.call('GET', '/store', null, bia.token)).j.coins === 200,
    buys.map(b => b.s),
  );
  const plays = await Promise.all(Array.from({ length: 12 }, () => P.call('POST', `/games/${g}/play`, {}, bia.token)));
  const mb = (await P.call('GET', '/me', null, bia.token)).j.user;
  ok('abrir o jogo várias vezes seguidas dá XP uma vez só', plays.every(p => p.s === 200) && mb.xp === 25, mb.xp);
  ok('o jogo vem por um endereço temporário', (await codeOf(plays[0].j)) === '<b>oi</b>');
  ok(
    'bônus diário não sai em dobro',
    (await Promise.all([1, 2, 3].map(() => P.call('POST', '/store/daily', {}, bia.token)))).filter(r => r.s === 200).length === 1,
  );

  // ---------- placar ----------
  ok(
    'placar: guarda o recorde',
    (await P.call('POST', `/games/${g}/score`, { score: 120 }, bia.token)).j.record === true &&
      (await P.call('POST', `/games/${g}/score`, { score: 80 }, bia.token)).j.best === 120,
  );
  ok('placar: sem abrir o jogo não vale', (await P.call('POST', `/games/${g}/score`, { score: 999 }, ana.token)).s === 409);
  ok('placar: pontuação inválida é recusada', (await P.call('POST', `/games/${g}/score`, { score: 'muito' }, bia.token)).s === 400);
  const rk = (await P.call('GET', `/games/${g}/ranking`, null, bia.token)).j;
  ok('placar: ranking do jogo e minha posição', rk.top[0].name === 'Bia' && rk.top[0].score === 120 && rk.mine.rank === 1, rk);
  const gr = (await P.call('GET', '/ranking', null, bia.token)).j;
  ok('ranking geral por XP', gr.top[0].name === 'Bia' && gr.top[0].level === 1 && gr.mine.rank === 1 && !('email' in gr.top[0]), gr);

  await P.call('POST', '/reports', { targetType: 'game', targetId: g, reason: 'teste' }, dono.token);
  const rep = (await P.call('GET', '/admin/reports', null, ana.token)).j.reports[0];
  await P.call('POST', `/admin/reports/${rep.id}/resolve`, { action: 'remove' }, ana.token);
  ok(
    'aplicar denúncia tira da Loja, mas quem comprou continua jogando',
    (await P.call('GET', '/games')).j.games.length === 0 &&
      (await P.call('POST', `/games/${g}/play`, {}, bia.token)).s === 200 &&
      (await P.call('GET', '/library', null, bia.token)).j.games.length === 1,
  );

  // ---------- conta ----------
  const ex = (await P.call('GET', '/me/export', null, bia.token)).j;
  ok('exportar meus dados não traz a senha', ex.user.email === 'bia@teste.com' && !JSON.stringify(ex).includes('$2a$'));
  ok(
    'excluir conta exige senha e a palavra EXCLUIR',
    (await P.call('DELETE', '/me', { password: 'errada', phrase: 'EXCLUIR' }, bia.token)).s === 401 &&
      (await P.call('DELETE', '/me', { password: 'senha12345' }, bia.token)).s === 400,
  );
  ok(
    'excluir conta apaga e libera o e-mail',
    (await P.call('DELETE', '/me', { password: 'senha12345', phrase: 'EXCLUIR' }, bia.token)).s === 200 &&
      (await P.call('GET', '/me', null, bia.token)).s === 401 &&
      !!(await P.reg('Bia')).token,
  );
  ok(
    'tarefa agendada exige a senha do banco',
    (await P.call('POST', '/cron', {})).s === 404 &&
      (await P.call('POST', '/cron', {}, null, { 'x-cron': P.db.prepare("SELECT value FROM secrets WHERE key = 'cron'").get().value }))
        .s === 200,
  );
  ok(
    'dados malformados não derrubam o servidor',
    (await P.call('GET', '/games/abc')).s === 400 &&
      (await P.call('GET', '/games/99999999999')).s === 400 &&
      (await P.call('GET', '/%E0%A4%A')).s === 404 &&
      (await P.call('GET', '/games?limit=-5&offset=x')).s === 200,
  );
} catch (e) {
  console.log('ERRO', e);
  fail++;
}
P.srv.kill();
pay.close();
console.log(`\n${pass} ok, ${fail} falhas`);
setTimeout(() => process.exit(fail ? 1 : 0), 500);
