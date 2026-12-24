/* ---------- painel: Compras → Pedidos, Pagamentos e pacotes de moedas ---------- */
WS.pay = { cfg: null, orders: [], pending: 0, flt: 'pending', test: null, busy: 0 };
var PAY_MODES = [
  ['off', 'Fechado (ninguém compra com dinheiro)'],
  ['test', 'Teste (não cobra nada, entrega na hora)'],
  ['infinitepay', 'InfinitePay (link de pagamento: Pix e cartão)'],
  ['pix', 'Pix manual (você confirma cada pagamento)'],
];
function wsPayInfo() {
  var c = WS.pay.cfg;
  if (!c) return '<div class="wempty">Carregando…</div>';
  if (c.mode === 'off')
    return '<div class="wnote wwarn">As compras com dinheiro estão fechadas. Escolha InfinitePay ou Pix manual abaixo para começar a vender.</div>';
  var live = c.mode !== 'test';
  return (
    '<div class="wnote' +
    (live ? '' : ' wwarn') +
    '">' +
    (live
      ? 'Pagamento real ligado: ' + (c.mode === 'infinitepay' ? 'InfinitePay' : 'Pix manual') + '. Quem compra só recebe depois do pagamento confirmado.'
      : 'Modo teste: as compras entregam na hora e não cobram nada. Troque o modo abaixo quando estiver pronto para vender.') +
    '</div>'
  );
}
function wsPay() {
  var P = WS.pay,
    c = P.cfg;
  if (!c) return '<div class="wempty">' + (P.busy ? 'Carregando…' : 'Não foi possível carregar.') + '</div>';
  var t = P.test
    ? '<div class="wnote' +
      (P.test.ok ? '' : ' wwarn') +
      '" style="margin-top:8px">' +
      (P.test.ok
        ? 'Conexão ok (resposta ' +
          P.test.status +
          '). Link de teste de R$ 1,00: <a href="' +
          esc(P.test.url) +
          '" target="_blank" rel="noopener">abrir</a>. Ninguém é cobrado se não pagar.'
        : 'Não deu certo (' + P.test.status + '). ' + esc(P.test.detail || 'Confira o InfiniteTag.')) +
      '</div>'
    : '';
  return (
    wsPayInfo() +
    '<div class="wtwo"><div class="wcard"><div class="wch"><h3>Como receber</h3></div><div class="wpb">' +
    '<label class="f">Modo de pagamento</label><select class="in" id="wsPayMode">' +
    PAY_MODES.map(function (m) {
      return '<option value="' + m[0] + '"' + (c.mode === m[0] ? ' selected' : '') + '>' + m[1] + '</option>';
    }).join('') +
    '</select>' +
    '<label class="f">Valor mínimo por compra (R$)</label><input class="in" id="wsPayMin" value="' +
    (c.minCents / 100).toFixed(2).replace('.', ',') +
    '" inputmode="decimal" autocomplete="off">' +
    '<label class="f">Aviso mostrado na tela de pagamento (opcional)</label><input class="in" id="wsPayNote" maxlength="200" value="' +
    esc(c.note || '') +
    '" placeholder="Ex.: As moedas chegam em até 1 minuto após o pagamento.">' +
    '<p class="mut" style="margin:10px 0 0">Endereço do aviso automático (webhook): <b>' +
    esc(c.webhook || 'defina PUBLIC_URL no servidor') +
    '</b>. Você não precisa cadastrar em lugar nenhum: o app já envia esse endereço ao criar cada link.</p></div></div>' +
    '<div class="wcard"><div class="wch"><h3>InfinitePay</h3>' +
    (c.handle ? '<span class="wchip active">configurada</span>' : '<span class="wchip suspended">falta o InfiniteTag</span>') +
    '</div><div class="wpb">' +
    '<label class="f">InfiniteTag (sem o $)</label><input class="in" id="wsPayHandle" maxlength="40" value="' +
    esc(c.handle || '') +
    '" placeholder="minhaloja" autocomplete="off">' +
    '<label class="f">Chave de API (opcional) ' +
    (c.hasKey ? '<span class="wchip active">salva</span>' : '') +
    '</label><input class="in" id="wsPayKey" type="password" placeholder="' +
    (c.hasKey ? 'Deixe vazio para manter a atual' : 'inchk_…') +
    '" autocomplete="new-password">' +
    '<div class="wact" style="margin-top:8px"><button class="btn ghost sm" data-a="w_paytest">Testar conexão</button>' +
    (c.hasKey ? '<button class="btn ghost sm danger" data-a="w_paykey">Remover chave</button>' : '') +
    '</div>' +
    t +
    '<p class="mut" style="margin:10px 0 0">A InfiniteTag aparece no app InfinitePay, no seu perfil (começa com $). A chave de API é opcional e fica só no servidor; ela nunca aparece de volta aqui.</p></div></div></div>' +
    '<div class="wcard"><div class="wch"><h3>Pix manual</h3>' +
    (c.pixKey ? '<span class="wchip active">chave salva</span>' : '<span class="wchip suspended">sem chave</span>') +
    '</div><div class="wpb"><div class="wtwo">' +
    '<div><label class="f">Chave Pix</label><input class="in" id="wsPixKey" maxlength="80" value="' +
    esc(c.pixKey || '') +
    '" placeholder="CPF, e-mail, telefone ou chave aleatória" autocomplete="off"></div>' +
    '<div><label class="f">Nome de quem recebe</label><input class="in" id="wsPixName" maxlength="40" value="' +
    esc(c.pixName || '') +
    '" autocomplete="off"></div></div>' +
    '<label class="f">Cidade (opcional)</label><input class="in" id="wsPixCity" maxlength="30" value="' +
    esc(c.pixCity || '') +
    '" autocomplete="off">' +
    '<p class="mut" style="margin:10px 0 0">No modo Pix manual, o jogador vê a chave, o valor e um código do pedido. Depois que o dinheiro cair, você confirma na aba <b>Pedidos</b> e as moedas ou o plano são entregues.</p></div></div>' +
    '<div class="wact" style="margin-top:12px"><button class="btn" data-a="w_paysave">Salvar configuração de pagamento</button></div>'
  );
}
var ORD_ST = { pending: 'Em aberto', paid: 'Pago', canceled: 'Cancelado' };
function wsOrders() {
  var P = WS.pay;
  var chips = [
    ['pending', 'Em aberto'],
    ['paid', 'Pagos'],
    ['canceled', 'Cancelados'],
    ['', 'Todos'],
  ]
    .map(function (f) {
      return (
        '<button class="wtab' +
        (P.flt === f[0] ? ' on' : '') +
        '" data-a="w_oflt" data-v="' +
        f[0] +
        '">' +
        f[1] +
        (f[0] === 'pending' && P.pending ? ' (' + P.pending + ')' : '') +
        '</button>'
      );
    })
    .join('');
  var rows = P.orders
    .map(function (o) {
      var acts =
        o.status === 'pending'
          ? '<button class="btn sm" data-a="w_oconf" data-v="' +
            o.nsu +
            '">Confirmar pagamento</button><button class="btn ghost sm" data-a="w_ocancel" data-v="' +
            o.nsu +
            '">Cancelar</button>'
          : '';
      return (
        '<tr><td class="mut">' +
        wsDT(o.created_at) +
        '</td><td><b>' +
        esc(o.buyer) +
        '</b></td><td>' +
        esc(o.name) +
        (o.coins ? '<span class="mut" style="display:block">' + wsFmtN(o.coins) + ' moedas</span>' : '') +
        '</td><td class="num">' +
        wsBRL(o.cents) +
        '</td><td class="mut">' +
        (o.method === 'infinitepay' ? 'InfinitePay' : o.method === 'pix' ? 'Pix manual' : esc(o.method)) +
        '<span style="display:block">código ' +
        esc(o.code) +
        '</span></td><td><span class="wchip ' +
        (o.status === 'paid' ? 'active' : o.status === 'pending' ? 'suspended' : 'banned') +
        '">' +
        ORD_ST[o.status] +
        '</span>' +
        (o.receipt ? '<span style="display:block"><a href="' + esc(o.receipt) + '" target="_blank" rel="noopener">comprovante</a></span>' : '') +
        '</td><td class="wbtns">' +
        acts +
        '</td></tr>'
      );
    })
    .join('');
  return (
    '<div class="wtabs" style="margin-top:0">' +
    chips +
    '</div><div class="wcard wfill"><div class="wscroll"><table class="wt"><thead><tr><th>Quando</th><th>Comprador</th><th>Item</th><th class="num">Valor</th><th>Pagamento</th><th>Situação</th><th></th></tr></thead><tbody>' +
    (rows || '<tr><td colspan="7"><div class="wempty">Nenhum pedido aqui.</div></td></tr>') +
    '</tbody></table></div></div>'
  );
}
function wsPackNew() {
  return (
    '<div class="wcard"><div class="wch"><h3>Novo pacote de moedas</h3></div><div class="wpb"><div class="wthree">' +
    '<div><label class="f">Nome</label><input class="in" id="wsNpName" maxlength="40" placeholder="Ex.: 5.000 moedas" autocomplete="off"></div>' +
    '<div><label class="f">Moedas</label><input class="in" id="wsNpCoins" inputmode="numeric" placeholder="5000" autocomplete="off"></div>' +
    '<div><label class="f">Preço (R$)</label><input class="in" id="wsNpPrice" inputmode="decimal" placeholder="14,90" autocomplete="off"></div></div>' +
    '<div class="wact" style="margin-top:8px"><button class="btn sm" data-a="w_pknew">Criar pacote</button></div></div></div>'
  );
}
async function wsLoadPay() {
  var P = WS.pay;
  P.busy = 1;
  wsRender();
  try {
    var r = await Promise.all([api('GET', '/admin/pay'), api('GET', '/admin/orders' + (P.flt ? '?status=' + P.flt : ''))]);
    P.cfg = r[0].cfg;
    P.orders = r[1].orders;
    P.pending = r[1].pending;
  } catch (e) {
    toast(e.message);
  }
  P.busy = 0;
  wsRender();
}
async function wsLoadOrders() {
  var P = WS.pay;
  try {
    var r = await api('GET', '/admin/orders' + (P.flt ? '?status=' + P.flt : ''));
    P.orders = r.orders;
    P.pending = r.pending;
  } catch (e) {
    toast(e.message);
  }
  wsRender();
}
function wsAct6(a, v, t) {
  var P = WS.pay,
    B = WS.buy,
    g = function (id) {
      var e = document.getElementById(id);
      return e ? e.value : '';
    };
  switch (a) {
    case 'w_paysave': {
      var body = {
        mode: g('wsPayMode'),
        handle: g('wsPayHandle'),
        pixKey: g('wsPixKey'),
        pixName: g('wsPixName'),
        pixCity: g('wsPixCity'),
        note: g('wsPayNote'),
      };
      var mn = wsParseBRL(g('wsPayMin'));
      if (isNaN(mn) || mn < 100) {
        toast('Valor mínimo de R$ 1,00 ou mais');
        return true;
      }
      body.minCents = mn;
      if (g('wsPayKey').trim()) body.apiKey = g('wsPayKey').trim();
      api('POST', '/admin/pay', body)
        .then(function (r) {
          toast(r.unchanged ? 'Nada mudou' : 'Configuração salva');
          P.cfg = r.cfg;
          wsRender();
        })
        .catch(function (e) {
          toast(e.message);
        });
      return true;
    }
    case 'w_paytest':
      api('POST', '/admin/pay/test', {})
        .then(function (r) {
          P.test = r;
          wsRender();
        })
        .catch(function (e) {
          toast(e.message);
        });
      return true;
    case 'w_paykey':
      wsAsk({
        title: 'Remover a chave de API',
        body: 'A InfinitePay continua funcionando só com o InfiniteTag.',
        need: 0,
        ok: 'Remover',
        danger: 1,
        run: function () {
          return api('POST', '/admin/pay', { clearKey: true })
            .then(function (r) {
              P.cfg = r.cfg;
              WS.modal = null;
              toast('Chave removida');
            })
            .catch(function (e) {
              toast(e.message);
            })
            .then(wsRender);
        },
      });
      return true;
    case 'w_oflt':
      P.flt = v;
      wsLoadOrders();
      return true;
    case 'w_oconf': {
      var o = P.orders.filter(function (x) {
        return x.nsu === v;
      })[0];
      if (!o) return true;
      wsAsk({
        title: 'Confirmar pagamento',
        body: o.buyer + ' · ' + o.name + ' · ' + wsBRL(o.cents) + '. Só confirme se o dinheiro já caiu na sua conta. As moedas ou o plano são entregues agora.',
        need: 0,
        ok: 'Confirmar e entregar',
        run: function () {
          return api('POST', '/admin/orders/' + v + '/confirm', {})
            .then(function () {
              toast('Pedido entregue');
              WS.modal = null;
              return wsLoadPay();
            })
            .catch(function (e) {
              toast(e.message);
            })
            .then(wsRender);
        },
      });
      return true;
    }
    case 'w_ocancel':
      wsAsk({
        title: 'Cancelar pedido',
        body: 'O pedido deixa de poder ser pago por aqui. Nada é entregue.',
        need: 0,
        ok: 'Cancelar pedido',
        danger: 1,
        run: function () {
          return api('POST', '/admin/orders/' + v + '/cancel', {})
            .then(function () {
              toast('Pedido cancelado');
              WS.modal = null;
              return wsLoadPay();
            })
            .catch(function (e) {
              toast(e.message);
            })
            .then(wsRender);
        },
      });
      return true;
    case 'w_pknew': {
      var nm = g('wsNpName').trim(),
        co = Number(String(g('wsNpCoins')).replace(/\D/g, '')),
        pr = wsParseBRL(g('wsNpPrice'));
      if (nm.length < 2) {
        toast('Dê um nome ao pacote');
        return true;
      }
      if (!co || co < 1) {
        toast('Informe as moedas');
        return true;
      }
      if (isNaN(pr) || pr < 0) {
        toast('Informe o preço');
        return true;
      }
      wsBuyDo('/admin/packs', { name: nm, coins: co, price: pr }, 'Pacote criado');
      return true;
    }
    case 'w_pkdel':
      wsAsk({
        title: 'Apagar pacote',
        body: 'O pacote sai da loja. Vendas já feitas continuam no extrato.',
        need: 0,
        ok: 'Apagar',
        danger: 1,
        run: function () {
          return api('DELETE', '/admin/packs/' + v)
            .then(function (r) {
              toast('Pacote apagado');
              WS.modal = null;
              if (B.com) B.com.catalog = r.catalog;
            })
            .catch(function (e) {
              toast(e.message);
            })
            .then(wsRender);
        },
      });
      return true;
  }
  return wsAct7(a, v, t);
}
