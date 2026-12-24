/* ---------- painel: Compras (preços, vendas, planos) e Jogos (estatísticas e jogadores) ---------- */
WS.buy = { tab: 'sales', com: null, sales: [], more: false, kind: '', q: '', busy: 0, iq: '' };
WS.gm = { list: [], totals: null, q: '', status: '', sort: 'plays', busy: 0, sel: null, det: null, detBusy: 0 };
function wsBRL(c) {
  return 'R$ ' + (Number(c || 0) / 100).toFixed(2).replace('.', ',');
}
function wsParseBRL(s) {
  var n = parseFloat(
    String(s)
      .replace(/[^0-9,.]/g, '')
      .replace(/\.(?=\d{3}\b)/g, '')
      .replace(',', '.'),
  );
  return isNaN(n) ? NaN : Math.round(n * 100);
}
function wsSum(l, x) {
  return '<div class="wstat"><span>' + l + '</span><b>' + wsBRL(x.cents) + '</b><i>' + x.n + ' compra(s)</i></div>';
}
function wsBuy() {
  var B = WS.buy,
    c = B.com;
  if (!wsCan('finance')) return '<div class="wempty">Você não tem permissão para ver as compras.</div>';
  if (!c) return '<div class="wempty">' + (B.busy ? 'Carregando…' : 'Não foi possível carregar.') + '</div>';
  var h =
    (B.tab === 'pay' || (WS.pay.cfg && WS.pay.cfg.mode !== 'test')
      ? ''
      : '<div class="wnote wwarn">Modo teste: as compras ativam na hora e não cobram nada. Para vender de verdade, abra a aba <b>Pagamentos</b>.</div>') +
    '<div class="wgrid">' +
    wsSum('Hoje', c.today) +
    wsSum('Últimos 7 dias', c.d7) +
    wsSum('Últimos 30 dias', c.d30) +
    wsStat('Moedas em circulação', c.coinsInCirculation) +
    wsStat('Premium ativos', c.activePlans.premium) +
    wsStat('Studio ativos', c.activePlans.studio) +
    wsStat('Estornos', c.refunds) +
    '</div>' +
    '<div class="wtabs">' +
    (wsIsAdmin()
      ? [
          ['sales', 'Vendas'],
          ['orders', 'Pedidos' + (WS.pay.pending ? ' (' + WS.pay.pending + ')' : '')],
          ['prices', 'Preços e pacotes'],
          ['plans', 'Planos VIP'],
          ['coupons', 'Cupons'],
          ['pay', 'Pagamentos'],
          ['creators', 'Criadores'],
        ]
      : [
          ['sales', 'Vendas'],
          ['creators', 'Criadores'],
        ]
    )
      .map(function (t) {
        return '<button class="wtab' + (B.tab === t[0] ? ' on' : '') + '" data-a="w_btab" data-v="' + t[0] + '">' + t[1] + '</button>';
      })
      .join('') +
    '</div>';
  if (B.tab === 'sales') return h + wsSales();
  if (B.tab === 'prices' && wsIsAdmin()) return h + wsPrices();
  if (B.tab === 'orders') return h + wsOrders();
  if (B.tab === 'pay' && wsIsAdmin()) return h + wsPay();
  if (B.tab === 'coupons' && wsIsAdmin()) return h + wsCoupons();
  if (B.tab === 'creators') return h + wsCreators();
  if (!wsIsAdmin()) return h + wsSales();
  return h + wsPlans();
}
function wsSales() {
  var B = WS.buy,
    k = B.com.kinds || [],
    names = { studio: 'Plano Studio', premium: 'Premium', coins: 'Moedas', item: 'Skin', game: 'Jogo' };
  var rows = B.sales
    .map(function (s) {
      var val =
        (s.cents ? wsBRL(s.cents) + (s.coins ? ' · ' + s.coins + ' moedas' : '') : s.coins + ' moedas') +
        (s.coupon ? ' <span class="wchip active">' + esc(s.coupon) + '</span>' : '');
      return (
        '<tr class="' +
        (s.refunded_at ? 'wdim' : '') +
        '"><td class="mut">' +
        wsDT(s.created_at) +
        '</td><td><b>' +
        esc(s.buyer) +
        '</b></td><td><span class="wchip active">' +
        esc(s.kindName) +
        '</span></td><td>' +
        esc(s.name) +
        '</td><td class="num">' +
        val +
        '</td><td>' +
        (s.refunded_at
          ? '<span class="wchip suspended">Estornada</span>'
          : wsIsAdmin()
            ? '<button class="btn ghost sm" data-a="w_refund" data-v="' + s.id + '">Estornar</button>'
            : '') +
        '</td></tr>'
      );
    })
    .join('');
  return (
    '<div class="wbar"><label class="wsearch">' +
    wi('search') +
    '<input class="in" id="wsBq" data-w="bq" value="' +
    esc(B.q) +
    '" placeholder="Buscar por comprador ou item" autocomplete="off"></label>' +
    '<select class="in" data-w="bk"><option value="">Todos os tipos</option>' +
    Object.keys(names)
      .map(function (x) {
        return '<option value="' + x + '"' + (B.kind === x ? ' selected' : '') + '>' + names[x] + '</option>';
      })
      .join('') +
    '</select><button class="btn ghost sm" data-a="w_scsv">Exportar CSV</button></div>' +
    '<div class="wcard wfill"><div class="wscroll"><table class="wt"><thead><tr><th>Quando</th><th>Comprador</th><th>Tipo</th><th>Item</th><th class="num">Valor</th><th></th></tr></thead><tbody>' +
    (rows || '<tr><td colspan="6"><div class="wempty">' + (B.busy ? 'Carregando…' : 'Nenhuma compra ainda.') + '</div></td></tr>') +
    '</tbody></table>' +
    (B.more ? '<div style="padding:12px;text-align:center"><button class="btn ghost sm" data-a="w_bmore">Carregar mais</button></div>' : '') +
    '</div></div>'
  );
}
function wsPriceRow(x, isItem) {
  var val = isItem ? x.coins : (x.price / 100).toFixed(2).replace('.', ','),
    off = x.active === false;
  return (
    '<tr class="' +
    (off ? 'wdim' : '') +
    '"><td><b>' +
    esc(x.name) +
    '</b>' +
    (x.premium ? ' <span class="wchip active">Premium</span>' : '') +
    (x.edited ? ' <span class="wchip suspended">editado</span>' : '') +
    '<span class="mut" style="display:block">padrão: ' +
    (isItem ? x.base.coins + ' moedas' : wsBRL(x.base.price)) +
    (isItem ? ' · ' + esc(x.slot) : '') +
    '</span></td>' +
    '<td class="wprice">' +
    (!isItem && x.coins !== undefined
      ? '<label class="wpin"><span>moedas</span><input class="in" id="wsC_' + x.id + '" value="' + x.coins + '" inputmode="numeric" autocomplete="off"></label>'
      : '') +
    '<label class="wpin"><span>' +
    (isItem ? 'moedas' : 'R$') +
    '</span><input class="in" id="wsP_' +
    x.id +
    '" value="' +
    val +
    '" inputmode="decimal" autocomplete="off"></label></td>' +
    '<td class="wbtns"><button class="btn sm" data-a="w_psave" data-v="' +
    x.id +
    '">Salvar</button>' +
    '<button class="btn ghost sm" data-a="w_ptog" data-v="' +
    x.id +
    ':' +
    (off ? 1 : 0) +
    '">' +
    (off ? 'Voltar à venda' : 'Tirar da venda') +
    '</button>' +
    (x.edited ? '<button class="btn ghost sm" data-a="w_preset" data-v="' + x.id + '">Restaurar</button>' : '') +
    (!isItem && /^cp/.test(x.id) ? '<button class="btn ghost sm danger" data-a="w_pkdel" data-v="' + x.id + '">Apagar</button>' : '') +
    '</td></tr>'
  );
}
function wsPrices() {
  var c = WS.buy.com.catalog,
    q = WS.buy.iq.toLowerCase();
  var it = c.items.filter(function (x) {
    return !q || x.name.toLowerCase().indexOf(q) >= 0 || x.slot.indexOf(q) >= 0;
  });
  return (
    wsPackNew() +
    '<div class="wbar"><label class="wsearch">' +
    wi('search') +
    '<input class="in" id="wsIq" data-w="iq" value="' +
    esc(WS.buy.iq) +
    '" placeholder="Filtrar skins por nome ou tipo (frame, banner, title…)" autocomplete="off"></label></div>' +
    '<div class="wcard wfill"><div class="wscroll"><table class="wt"><thead><tr><th>Pacotes de moedas</th><th>Preço</th><th></th></tr></thead><tbody>' +
    c.packs
      .map(function (x) {
        return wsPriceRow(x, false);
      })
      .join('') +
    '</tbody>' +
    '<thead><tr><th>Skins e itens</th><th>Preço</th><th></th></tr></thead><tbody>' +
    (it
      .map(function (x) {
        return wsPriceRow(x, true);
      })
      .join('') || '<tr><td colspan="3"><div class="wempty">Nenhum item.</div></td></tr>') +
    '</tbody></table></div></div>'
  );
}
function wsPlans() {
  var c = WS.buy.com.catalog;
  return (
    '<div class="wplans">' +
    c.plans
      .map(function (p) {
        var off = p.active === false;
        return (
          '<div class="wcard wplan' +
          (off ? ' wdim' : '') +
          '"><div class="wch"><h3>' +
          esc(p.name) +
          (p.edited ? ' <span class="wchip suspended">editado</span>' : '') +
          '</h3><span class="mut">' +
          p.days +
          ' dias · ' +
          (p.kind === 'studio' ? 'Studio' : 'Premium') +
          ' · padrão ' +
          wsBRL(p.base.price) +
          '</span></div><div class="wpb">' +
          '<label class="f">Nome</label><input class="in" id="wsPN_' +
          p.id +
          '" value="' +
          esc(p.name) +
          '" maxlength="40">' +
          '<label class="f">Preço (R$)</label><input class="in" id="wsP_' +
          p.id +
          '" value="' +
          (p.price / 100).toFixed(2).replace('.', ',') +
          '" inputmode="decimal">' +
          '<label class="f">Vantagens (uma por linha, até 8)</label><textarea class="in" id="wsPK_' +
          p.id +
          '" rows="6">' +
          esc((p.perks || []).join('\n')) +
          '</textarea>' +
          '<div class="wact" style="margin-top:6px"><button class="btn sm" data-a="w_plsave" data-v="' +
          p.id +
          '">Salvar plano</button><button class="btn ghost sm" data-a="w_ptog" data-v="' +
          p.id +
          ':' +
          (off ? 1 : 0) +
          '">' +
          (off ? 'Voltar à venda' : 'Tirar da venda') +
          '</button>' +
          (p.edited ? '<button class="btn ghost sm" data-a="w_preset" data-v="' + p.id + '">Restaurar</button>' : '') +
          '</div></div></div>'
        );
      })
      .join('') +
    '</div>'
  );
}
/* ---- jogos ---- */
function wsGames() {
  var G = WS.gm,
    t = G.totals;
  var rows = G.list
    .map(function (g) {
      return (
        '<tr class="wrow' +
        (G.sel === g.id ? ' on' : '') +
        '" data-a="w_gopen" data-v="' +
        g.id +
        '"><td><b>' +
        esc(g.title) +
        '</b>' +
        (g.featured ? ' <span class="wchip active">destaque</span>' : '') +
        '<span class="mut" style="display:block">' +
        esc(g.developer) +
        ' · ' +
        esc(g.category) +
        ' · ' +
        esc(g.dim) +
        '</span></td>' +
        '<td>' +
        (g.status === 'published' ? '<span class="wchip active">Publicado</span>' : '<span class="wchip suspended">Despublicado</span>') +
        '</td><td class="num">' +
        (g.price ? g.price + ' moedas' : 'Grátis') +
        '</td><td class="num">' +
        g.plays +
        '</td><td class="num">' +
        g.players +
        '</td><td class="num">' +
        g.library +
        '</td><td class="num">' +
        (g.online ? '<b style="color:var(--ok)">' + g.online + '</b>' : '0') +
        '</td><td class="num">' +
        (g.rating ? g.rating + '★' : '—') +
        '</td><td class="num">' +
        (g.reports ? '<span class="wchip banned">' + g.reports + '</span>' : '0') +
        '</td></tr>'
      );
    })
    .join('');
  return (
    (t
      ? '<div class="wgrid">' +
        wsStat('Jogos', t.games) +
        wsStat('Publicados', t.published) +
        wsStat('Partidas', t.plays) +
        wsStat('Nas bibliotecas', t.library) +
        wsStat('Jogando agora', t.playingNow) +
        '</div>'
      : '') +
    '<div class="wbar"><label class="wsearch">' +
    wi('search') +
    '<input class="in" id="wsGq" data-w="gq" value="' +
    esc(G.q) +
    '" placeholder="Buscar por jogo ou criador" autocomplete="off"></label>' +
    '<select class="in" data-w="gst"><option value="">Todos</option><option value="published"' +
    (G.status === 'published' ? ' selected' : '') +
    '>Publicados</option><option value="unpublished"' +
    (G.status === 'unpublished' ? ' selected' : '') +
    '>Despublicados</option></select>' +
    '<select class="in" data-w="gso">' +
    [
      ['plays', 'Mais jogados'],
      ['library', 'Mais na biblioteca'],
      ['players', 'Mais jogadores'],
      ['online', 'Online agora'],
      ['rating', 'Melhor nota'],
      ['reports', 'Mais denúncias'],
      ['new', 'Mais novos'],
    ]
      .map(function (o) {
        return '<option value="' + o[0] + '"' + (G.sort === o[0] ? ' selected' : '') + '>' + o[1] + '</option>';
      })
      .join('') +
    '</select></div>' +
    '<div class="wcard wfill"><div class="wscroll"><table class="wt"><thead><tr><th>Jogo</th><th>Estado</th><th class="num">Preço</th><th class="num">Partidas</th><th class="num">Jogadores</th><th class="num">Biblioteca</th><th class="num">Online</th><th class="num">Nota</th><th class="num">Denúncias</th></tr></thead><tbody>' +
    (rows || '<tr><td colspan="9"><div class="wempty">' + (G.busy ? 'Carregando…' : 'Nenhum jogo encontrado.') + '</div></td></tr>') +
    '</tbody></table></div><div class="wfoot">' +
    G.list.length +
    ' jogo(s)</div></div>'
  );
}
function wsGDrawer() {
  var G = WS.gm;
  if (G.sel === null) return '';
  var d = G.det,
    h =
      '<aside class="wdrawer"><div class="wdh"><b>Detalhes do jogo</b><button class="ib" data-a="w_gclose" aria-label="Fechar">' +
      wi('x') +
      '</button></div><div class="wdb">';
  if (!d) return h + '<div class="wempty">' + (G.detBusy ? 'Carregando…' : 'Não foi possível carregar.') + '</div></div></aside>';
  var g = d.game,
    c = d.counts,
    a = wsIsAdmin();
  h +=
    '<div><h2 style="margin:0 0 4px;font-size:17px;overflow-wrap:anywhere">' +
    esc(g.title) +
    '</h2><span class="mut">por ' +
    esc(g.developer) +
    ' · ' +
    esc(g.category) +
    ' · ' +
    esc(g.dim) +
    ' · v' +
    esc(g.version || '1.0.0') +
    '</span><div class="wtags">' +
    (g.status === 'published' ? '<span class="wchip active">Publicado</span>' : '<span class="wchip suspended">Despublicado</span>') +
    '<span class="wchip active">' +
    (g.price ? g.price + ' moedas' : 'Grátis') +
    '</span></div></div>' +
    '<div class="wmini"><div><b>' +
    g.plays +
    '</b><span>Partidas</span></div><div><b>' +
    c.players +
    '</b><span>Jogadores</span></div><div><b>' +
    c.library +
    '</b><span>Biblioteca</span></div><div><b>' +
    c.wishlist +
    '</b><span>Favoritos</span></div><div><b>' +
    (d.rating ? d.rating + '★' : '—') +
    '</b><span>' +
    c.reviews +
    ' avaliações</span></div><div><b>' +
    c.reports +
    '</b><span>Denúncias</span></div></div>';
  if (a && g.price) h += '<dl class="wkv"><dt>Compradores</dt><dd>' + c.buyers + '</dd><dt>Ganho do criador</dt><dd>' + d.earned + ' moedas</dd></dl>';
  h +=
    '<div class="wact">' +
    (g.status === 'published'
      ? '<button class="btn danger sm" data-a="w_gstatus" data-v="' + g.id + ':unpublished">Despublicar</button>'
      : '<button class="btn sm" data-a="w_gstatus" data-v="' + g.id + ':published">Republicar</button>') +
    (a && g.status === 'published'
      ? '<button class="btn ghost sm" data-a="w_gfeat" data-v="' +
        g.id +
        ':' +
        (g.featured ? 0 : 1) +
        '">' +
        (g.featured ? 'Tirar destaque' : 'Destacar') +
        '</button>'
      : '') +
    '<button class="btn ghost sm" data-a="w_uopen2" data-v="' +
    g.owner_id +
    '">Ver criador</button></div>';
  h +=
    '<h4>Jogando agora (' +
    d.playingNow.length +
    ')</h4>' +
    (d.playingNow.length
      ? '<ul class="wl">' +
        d.playingNow
          .map(function (p) {
            return '<li><b style="cursor:pointer" data-a="w_uopen2" data-v="' + p.id + '">' + esc(p.name) + '</b></li>';
          })
          .join('') +
        '</ul>'
      : '<div class="mut">Ninguém no momento.</div>');
  h +=
    '<h4>Quem jogou</h4>' +
    (d.players.length
      ? '<ul class="wl">' +
        d.players
          .map(function (p) {
            return (
              '<li><b style="cursor:pointer" data-a="w_uopen2" data-v="' +
              p.id +
              '">' +
              esc(p.name) +
              '</b><span class="mut">' +
              p.plays +
              ' partida(s) · última ' +
              rel(p.last_at) +
              '</span></li>'
            );
          })
          .join('') +
        '</ul>'
      : '<div class="mut">Ninguém ainda.</div>');
  if (d.reviews.length)
    h +=
      '<h4>Avaliações recentes</h4><ul class="wl">' +
      d.reviews
        .map(function (r) {
          return '<li><span>' + esc(r.text || '') + '</span><span class="mut">' + r.stars + '★ · ' + esc(r.author) + ' · ' + rel(r.created_at) + '</span></li>';
        })
        .join('') +
      '</ul>';
  return h + '</div></aside>';
}
/* ---- carregar ---- */
async function wsLoadBuy() {
  var B = WS.buy;
  B.busy = 1;
  wsRender();
  var r = await Promise.all([api('GET', '/admin/commerce'), wsSalesFetch(true)]);
  B.com = r[0];
  B.busy = 0;
}
async function wsSalesFetch(reset) {
  var B = WS.buy,
    q = [];
  if (B.kind) q.push('kind=' + B.kind);
  if (B.q) q.push('q=' + encodeURIComponent(B.q));
  if (!reset && B.sales.length) q.push('before=' + B.sales[B.sales.length - 1].id);
  var r = await api('GET', '/admin/sales' + (q.length ? '?' + q.join('&') : ''));
  B.sales = reset ? r.sales : B.sales.concat(r.sales);
  B.more = r.more;
}
async function wsLoadGames() {
  var G = WS.gm;
  G.busy = 1;
  wsRender();
  var q = ['sort=' + G.sort];
  if (G.q) q.push('q=' + encodeURIComponent(G.q));
  if (G.status) q.push('status=' + G.status);
  var r = await api('GET', '/admin/games/stats?' + q.join('&'));
  G.list = r.games;
  G.totals = r.totals;
  G.busy = 0;
}
async function wsOpenGame(id) {
  var G = WS.gm;
  G.sel = id;
  G.det = null;
  G.detBusy = 1;
  wsRender();
  try {
    var r = await api('GET', '/admin/games/' + id + '/players');
    if (G.sel === id) G.det = r;
  } catch (e) {
    toast(e.message);
  }
  G.detBusy = 0;
  wsRender();
}
async function wsBuyDo(path, body, ok) {
  try {
    var r = await api('POST', path, body);
    toast(ok);
    WS.modal = null;
    if (r && r.catalog && WS.buy.com) WS.buy.com.catalog = r.catalog;
    await wsLoadBuy();
  } catch (e) {
    toast(e.message);
  }
  wsRender();
}
/* ---- ações ---- */
function wsAct2(a, v, t) {
  var B = WS.buy,
    G = WS.gm;
  switch (a) {
    case 'w_btab':
      B.tab = v;
      wsRender();
      if (v === 'coupons' || v === 'creators') wsLoadBuyX(v);
      if (v === 'orders' || v === 'pay') wsLoadPay();
      break;
    case 'w_bmore':
      wsSalesFetch(false)
        .then(wsRender)
        .catch(function (e) {
          toast(e.message);
        });
      break;
    case 'w_refund': {
      var s = B.sales.filter(function (x) {
        return String(x.id) === v;
      })[0];
      if (!s) break;
      wsAsk({
        title: 'Estornar compra',
        body:
          s.buyer +
          ' · ' +
          s.name +
          '. ' +
          ({
            coins: 'As moedas do pacote saem do saldo (falha se já foram gastas).',
            studio: 'Os dias do plano são retirados.',
            premium: 'Os dias do plano são retirados.',
            item: 'As moedas voltam e a skin é retirada.',
            game: 'As moedas voltam ao comprador, o criador devolve a parte dele e o jogo sai da biblioteca.',
          }[s.kind] || ''),
        need: 1,
        ok: 'Estornar',
        danger: 1,
        run: function (r) {
          return wsBuyDo('/admin/sales/' + s.id + '/refund', { reason: r }, 'Compra estornada');
        },
      });
      break;
    }
    case 'w_psave': {
      var el = document.getElementById('wsP_' + v);
      if (!el) break;
      var isItem = /^[a-z]{2}_/.test(v);
      var val = isItem ? Number(String(el.value).trim()) : wsParseBRL(el.value);
      if (isNaN(val) || val < 0) {
        toast('Valor inválido');
        break;
      }
      var pcEl = document.getElementById('wsC_' + v),
        pbody = isItem ? { id: v, coins: val } : { id: v, price: val };
      if (pcEl) {
        var cn = Number(String(pcEl.value).replace(/\D/g, ''));
        if (!cn || cn < 1) {
          toast('Moedas do pacote inválidas');
          break;
        }
        pbody.coins = cn;
      }
      api('POST', '/admin/prices', pbody)
        .then(function (r) {
          toast(r.unchanged ? 'Nada mudou' : 'Preço salvo');
          if (B.com) B.com.catalog = r.catalog;
          wsRender();
        })
        .catch(function (e) {
          toast(e.message);
        });
      break;
    }
    case 'w_plsave': {
      var nm = document.getElementById('wsPN_' + v),
        pr = document.getElementById('wsP_' + v),
        pk = document.getElementById('wsPK_' + v);
      var cents = wsParseBRL(pr.value);
      if (isNaN(cents) || cents < 0) {
        toast('Preço inválido');
        break;
      }
      api('POST', '/admin/prices', {
        id: v,
        name: nm.value,
        price: cents,
        perks: pk.value
          .split('\n')
          .map(function (x) {
            return x.trim();
          })
          .filter(Boolean),
      })
        .then(function (r) {
          toast(r.unchanged ? 'Nada mudou' : 'Plano salvo');
          if (B.com) B.com.catalog = r.catalog;
          wsRender();
        })
        .catch(function (e) {
          toast(e.message);
        });
      break;
    }
    case 'w_ptog': {
      var p = v.split(':');
      wsBuyDo('/admin/prices', { id: p[0], active: p[1] === '1' }, p[1] === '1' ? 'De volta à venda' : 'Tirado da venda');
      break;
    }
    case 'w_preset':
      wsBuyDo('/admin/prices/reset', { id: v }, 'Restaurado ao padrão');
      break;
    case 'w_ucoins': {
      var uid = Number(v),
        nm2 = WS.users.det ? WS.users.det.name : 'usuário';
      wsAsk({
        title: 'Ajustar moedas de ' + nm2,
        body: 'Use um número negativo para tirar. O jogador é avisado e fica na auditoria.',
        fields: [{ k: 'delta', label: 'Moedas (ex.: 100 ou -50)', type: 'number', value: '' }],
        need: 1,
        ok: 'Aplicar',
        check: function (f) {
          var n = Number(f.delta);
          return Number.isInteger(n) && n !== 0 ? '' : 'Informe um número inteiro diferente de zero';
        },
        run: function (r, d, f) {
          return wsDo('/admin/users/' + uid + '/coins', { delta: Number(f.delta), reason: r }, 'Moedas ajustadas');
        },
      });
      break;
    }
    case 'w_uplan': {
      var uid2 = Number(v),
        nm3 = WS.users.det ? WS.users.det.name : 'usuário';
      wsAsk({
        title: 'Ajustar plano de ' + nm3,
        body: 'Some ou tire dias (negativo tira). Para liberar sem prazo use o Studio livre pela administração.',
        fields: [
          {
            k: 'kind',
            label: 'Plano',
            type: 'select',
            options: [
              ['premium', 'Premium'],
              ['studio', 'Studio'],
            ],
            value: 'premium',
          },
          { k: 'days', label: 'Dias (ex.: 30 ou -7)', type: 'number', value: '30' },
        ],
        need: 1,
        ok: 'Aplicar',
        check: function (f) {
          var n = Number(f.days);
          return Number.isInteger(n) && n !== 0 ? '' : 'Informe os dias (inteiro, diferente de zero)';
        },
        run: function (r, d, f) {
          return wsDo('/admin/users/' + uid2 + '/plan', { kind: f.kind, days: Number(f.days), reason: r }, 'Plano ajustado');
        },
      });
      break;
    }
    case 'w_gopen':
      wsOpenGame(Number(v));
      break;
    case 'w_gclose':
      G.sel = null;
      G.det = null;
      wsRender();
      break;
    case 'w_gstatus': {
      var q = v.split(':'),
        gid = Number(q[0]),
        st = q[1],
        gn = G.det ? G.det.game.title : 'jogo';
      wsAsk({
        title: (st === 'unpublished' ? 'Despublicar ' : 'Republicar ') + gn,
        body: st === 'unpublished' ? 'O jogo sai da Loja. O criador é avisado com o motivo.' : 'O jogo volta para a Loja.',
        need: st === 'unpublished' ? 1 : 0,
        ok: st === 'unpublished' ? 'Despublicar' : 'Republicar',
        danger: st === 'unpublished' ? 1 : 0,
        run: function (r) {
          return api('POST', '/admin/games/' + gid + '/status', { status: st, reason: r })
            .then(function () {
              toast(st === 'unpublished' ? 'Jogo despublicado' : 'Jogo republicado');
              WS.modal = null;
              return wsOpenGame(gid).then(function () {
                return wsLoadGames();
              });
            })
            .catch(function (e) {
              toast(e.message);
              wsRender();
            });
        },
      });
      break;
    }
    case 'w_gfeat': {
      var f = v.split(':');
      api('POST', '/admin/games/' + f[0] + '/feature', { featured: f[1] === '1' })
        .then(function () {
          toast(f[1] === '1' ? 'Jogo em destaque' : 'Destaque removido');
          return wsOpenGame(Number(f[0])).then(function () {
            return wsLoadGames();
          });
        })
        .catch(function (e) {
          toast(e.message);
        });
      break;
    }
    default:
      return false;
  }
  return true;
}
