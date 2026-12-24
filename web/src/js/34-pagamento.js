/* ---------- ações dos botões ---------- */
function goSub(v) {
  S.sub = v;
  S.tab = SUBTAB[v] || S.tab;
  S.detail = null;
  render();
}

/* ---------- pagamento (InfinitePay e Pix manual) ---------- */
function payOpen(u) {
  if (!/^https:\/\//.test(u || '')) {
    toast('Link de pagamento indisponível');
    return;
  }
  try {
    if (native() && window.GPNative.openUrl) {
      window.GPNative.openUrl(u);
      return;
    }
  } catch (e) {}
  try {
    var w = window.open(u, '_blank', 'noopener');
    if (w) return;
  } catch (e) {}
  location.href = u;
}
function payBR(c) {
  return 'R$ ' + (c / 100).toFixed(2).replace('.', ',');
}
function payView() {
  var P = S.pay;
  if (!P || !P.order)
    return subhead('Pagamento') + '<div class="empty">Nenhum pagamento em andamento.</div><button class="btn full" data-a="back">Voltar</button>';
  var o = P.order,
    paid = o.status === 'paid',
    canc = o.status === 'canceled',
    t = '';
  if (paid)
    t =
      '<div class="panel" style="text-align:center"><div style="font-size:34px;margin:4px 0">' +
      ic('check') +
      '</div><h2 style="margin:6px 0">Pagamento confirmado</h2><p class="note">' +
      esc(o.name) +
      ' já está na sua conta.</p><button class="btn full" data-a="paydone">Continuar</button></div>';
  else if (canc)
    t =
      '<div class="panel"><b>Pedido cancelado</b><p class="note">Nada foi cobrado. Você pode tentar de novo pela Loja.</p><button class="btn full" data-a="paydone">Voltar à Loja</button></div>';
  else if (P.mode === 'infinitepay')
    t =
      '<div class="panel"><b>' +
      esc(o.name) +
      '</b> · ' +
      payBR(o.cents) +
      '<p class="note">Pague com Pix ou cartão na página da InfinitePay. Quando o pagamento for aprovado, volte para cá: a confirmação é automática.</p><div class="stack"><button class="btn full" data-a="payopen">' +
      ic('coin') +
      'Abrir pagamento</button><button class="btn ghost full" data-a="payverify">Já paguei, verificar agora</button></div></div>';
  else {
    var x = P.pix || {};
    t =
      '<div class="panel"><b>' +
      esc(o.name) +
      '</b> · ' +
      payBR(o.cents) +
      '<p class="note" style="margin-top:8px">Faça um Pix com estes dados:</p>' +
      '<div class="payrow"><span>Chave Pix</span><b class="wr">' +
      esc(x.key || '') +
      '</b><button class="btn ghost sm" data-a="paycopy" data-v="' +
      esc(x.key || '') +
      '">Copiar</button></div>' +
      (x.name ? '<div class="payrow"><span>Recebedor</span><b>' + esc(x.name) + (x.city ? ' · ' + esc(x.city) : '') + '</b></div>' : '') +
      '<div class="payrow"><span>Valor</span><b>' +
      payBR(x.cents || o.cents) +
      '</b><button class="btn ghost sm" data-a="paycopy" data-v="' +
      ((x.cents || o.cents) / 100).toFixed(2) +
      '">Copiar</button></div>' +
      '<div class="payrow"><span>Código do pedido</span><b>' +
      esc(x.code || '') +
      '</b><button class="btn ghost sm" data-a="paycopy" data-v="' +
      esc(x.code || '') +
      '">Copiar</button></div>' +
      '<p class="note">Depois de pagar, a equipe confirma e o item chega na sua conta. Isso pode levar alguns minutos.' +
      (x.note ? ' ' + esc(x.note) : '') +
      '</p><button class="btn ghost full" data-a="payverify">Já paguei, verificar</button></div>';
  }
  if (o.status === 'pending') t += '<button class="btn ghost full" style="margin-top:8px" data-a="paycancel">Cancelar pedido</button>';
  if (o.status === 'review')
    t =
      '<div class="panel"><b>Pagamento em revisão</b><p class="note">Recebemos o pagamento depois que o pedido foi cancelado. A equipe vai entregar ou devolver.</p></div>';
  return (
    subhead('Pagamento') +
    t +
    '<p class="note">Pedido ' +
    esc(o.nsu.slice(0, 8).toUpperCase()) +
    ' · ' +
    ({ pending: 'aguardando pagamento', paid: 'pago', canceled: 'cancelado', review: 'em revisão pela equipe' }[o.status] || o.status) +
    '</p>'
  );
}
function payCheck(extra, quiet) {
  var P = S.pay;
  if (!P || !P.order || P.order.status !== 'pending') return Promise.resolve();
  return api('POST', '/store/orders/' + P.order.nsu + '/verify', extra || {})
    .then(function (r) {
      P.order = r.order;
      if (r.order.status === 'paid') {
        S.store = Object.assign({}, S.store || {}, r);
        syncMe(r);
        loadClog();
        toast('Pagamento confirmado!');
      } else if (!quiet) toast(r.order.status === 'canceled' ? 'Pedido cancelado' : 'Ainda não recebemos o pagamento');
      if (S.sub === 'pay') render(true);
    })
    .catch(function (e) {
      if (!quiet) toast(e.message);
    });
}
function payBoot() {
  try {
    var q = new URLSearchParams(location.search),
      nsu = q.get('paid') || q.get('order_nsu');
    if (!nsu || !on()) return;
    var extra = { transaction_nsu: q.get('transaction_nsu') || '', slug: q.get('slug') || '', receipt_url: q.get('receipt_url') || '' };
    history.replaceState(null, '', location.pathname);
    api('GET', '/store/orders')
      .then(function (r) {
        var o = (r.orders || []).filter(function (x) {
          return x.nsu === nsu;
        })[0];
        if (!o) return;
        S.pay = { order: o, url: o.link || '', pix: o.pix || null, mode: o.method };
        return payCheck(extra, true).then(function () {
          goSub('pay');
        });
      })
      .catch(function () {});
  } catch (e) {}
}
setInterval(function () {
  if (S.sub === 'pay' && S.pay && S.pay.order && S.pay.order.status === 'pending' && !document.hidden) payCheck({}, true);
}, 6000);
document.addEventListener('visibilitychange', function () {
  if (!document.hidden && S.pay && S.pay.order && S.pay.order.status === 'pending') payCheck({}, true);
});

/* pilha de telas: ao voltar de uma subtela de Configurações, volta para as Configurações (e não para a Início) */
function navMark(v) {
  if (!S.sub) {
    S.nav = [];
    return;
  }
  if (v === S.sub) return;
  S.nav = S.nav || [];
  var i = S.nav.lastIndexOf(v);
  if (i >= 0) {
    S.nav = S.nav.slice(0, i);
    return;
  }
  if (S.nav[S.nav.length - 1] !== S.sub) S.nav.push(S.sub);
}
function gpAct(a, v, t) {
  switch (a) {
    case 'sub':
      navMark(v);
      if (v === 'update') {
        goSub(v);
        syncRun(false);
        return true;
      }
      if (v === 'uiprefs') {
        goSub(v);
        return true;
      }
      if (v === 'notifprefs') {
        goSub(v);
        npLoad().then(function () {
          render(true);
        });
        return true;
      }
      if (v === 'upd') {
        S.ncat = '';
        return false;
      }
      if (v === 'rules') {
        goSub(v);
        rulesLoad();
        return true;
      }
      return false;
    case 'uireload':
      location.reload();
      return true;
    case 'otareload': {
      var pl1 = document.getElementById('player');
      if (pl1 && !pl1.hidden) {
        toast('Feche o jogo antes de reiniciar');
        return true;
      }
      location.reload();
      return true;
    }
    case 'uitab':
      S.uiTab = v;
      render(true);
      return true;
    case 'uitheme':
      S.ui.theme = v;
      S.ui.bgc = '';
      uiApply();
      uiSave();
      render(true);
      return true;
    case 'uiacc':
      S.ui.acc = v;
      uiApply();
      uiSave();
      render(true);
      return true;
    case 'uifont':
      S.ui.font = v;
      uiApply();
      uiSave();
      render(true);
      return true;
    case 'uibgx':
      S.ui.bgc = '';
      uiApply();
      uiSave();
      render(true);
      return true;
    case 'uiopt': {
      var kv = String(v).split(':');
      S.ui[kv[0]] = Number(kv[1]) || 0;
      uiApply();
      uiSave();
      render(true);
      return true;
    }
    case 'uiresetall':
      S.ui = Object.assign({}, UI_DEF, { hide: {}, short: null });
      uiApply();
      uiSave();
      render(true);
      toast('Tudo voltou ao padrão');
      return true;
    case 'sharego':
      shareApp();
      return true;
    case 'rulesretry':
      rulesLoad();
      render(true);
      return true;
    case 'srvretry':
      probe().then(function (ok) {
        toast(ok ? 'Conectado' : 'Ainda sem conexão');
        render(true);
      });
      return true;
    case 'dlmanual':
      if (S.upv && S.upv.url) {
        openUrl(S.upv.url);
        syncEvent('download', 1, 'baixou pelo navegador', S.upv.build);
      }
      return true;
    case 'noticex':
      try {
        sessionStorage.setItem('gp_notice_x', (S.plat && S.plat.notice) || '');
      } catch (e) {}
      render(true);
      return true;
    case 'payopen':
      payOpen(S.pay && S.pay.url);
      return true;
    case 'paycancel':
      api('POST', '/store/orders/' + S.pay.order.nsu + '/cancel', {})
        .then(function () {
          S.pay.order.status = 'canceled';
          toast('Pedido cancelado');
          render(true);
        })
        .catch(function (e) {
          toast(e.message);
        });
      return true;
    case 'payverify':
      payCheck({}, false);
      return true;
    case 'paycopy':
      try {
        navigator.clipboard.writeText(v).then(
          function () {
            toast('Copiado');
          },
          function () {
            toast('Segure o texto para copiar');
          },
        );
      } catch (e) {
        toast('Segure o texto para copiar');
      }
      return true;
    case 'paydone':
      S.pay = null;
      S.sub = null;
      S.tab = 'store';
      S.detail = null;
      render();
      loadStore();
      return true;
    case 'uilater':
      SY.uiNew = '';
      webUiBanner();
      return true;
    case 'uipre':
      S.ui.g = uiClamp(v, 80, uiMax());
      ['lay', 'menu', 'panel', 'btn', 'txt'].forEach(function (k) {
        S.ui[k] = 100;
      });
      uiApply();
      uiSave();
      render(true);
      return true;
    case 'uireset':
      S.ui.g = 100;
      ['lay', 'menu', 'panel', 'btn', 'txt'].forEach(function (k) {
        S.ui[k] = 100;
      });
      S.ui.tch = 0;
      uiApply();
      uiSave();
      render(true);
      toast('Tamanhos restaurados');
      return true;
    case 'shtg': {
      var cur = shIds().slice(),
        i = cur.indexOf(v);
      if (i >= 0) cur.splice(i, 1);
      else cur.push(v);
      S.ui.short = cur;
      uiSave();
      render(true);
      return true;
    }
    case 'shmv': {
      var p = String(v).split(':'),
        c2 = shIds().slice(),
        j = c2.indexOf(p[0]),
        d = +p[1];
      if (j < 0 || j + d < 0 || j + d >= c2.length) return true;
      c2.splice(j + d, 0, c2.splice(j, 1)[0]);
      S.ui.short = c2;
      uiSave();
      render(true);
      return true;
    }
    case 'shreset':
      S.ui.short = null;
      uiSave();
      render(true);
      toast('Atalhos padrão');
      return true;
    case 'refreshnow':
      ptrRun();
      return true;
    case 'gp_audit':
      if (wsIsStaff()) {
        wsEnter('audit');
      } else if (wsIsAdmin()) {
        S.atab = 'logs';
        goSub('admin');
        loadAdmin();
      } else toast('A auditoria abre no painel de gestão');
      return true;
    case 'gp_admin':
      if (wsIsStaff()) {
        wsEnter('over');
      } else if (wsIsAdmin()) {
        goSub('admin');
        loadAdmin();
      } else toast('O painel é só para a equipe');
      return true;
    case 'gp_vers':
    case 'gp_ntf':
      if (wsIsAdmin()) {
        wsEnter(a === 'gp_vers' ? 'ver' : 'ntf');
      } else if (a === 'gp_vers') goSub('update');
      else toast('Só administradores enviam avisos');
      return true;
    case 'ncat':
      S.ncat = v;
      render(true);
      return true;
    case 'nreadall':
      markRead(null, true);
      return true;
    case 'np_enable':
      pushEnable();
      return true;
    case 'np_disable':
      pushDisable();
      return true;
    case 'np_test':
      api('POST', '/push/test', {})
        .then(function (r) {
          toast(r.devices ? 'Teste enviado. Deve chegar em instantes.' : 'Nenhum aparelho ativo');
          refreshNotifs(false);
        })
        .catch(function (e) {
          toast(e.message);
        });
      return true;
    case 'np_prio': {
      var P = PN.prefs;
      if (!P) return true;
      var i2 = P.priority.indexOf(v);
      if (i2 >= 0) P.priority.splice(i2, 1);
      else P.priority.push(v);
      npPut({ priority: P.priority }).then(function () {
        render(true);
      });
      render(true);
      return true;
    }
  }
  return wsAct5(a, v, t);
}

uiApply();
