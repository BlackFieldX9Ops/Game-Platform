/* ---------- notificações: celular (Android) e navegador ---------- */
var PN = { cfg: null, prefs: null, devs: [], busy: 0, st: '', msg: '' };
var NC_NAME = {
  update: 'Atualizações',
  newgame: 'Novos jogos',
  gameupd: 'Jogos',
  message: 'Mensagens',
  friend: 'Amizades',
  invite: 'Convites',
  event: 'Eventos',
  achievement: 'Conquistas',
  admin: 'Avisos',
  maintenance: 'Manutenção',
  security: 'Segurança',
  studio: 'Studio',
  pro: 'Criadores PRO',
};
var NC_FULL = {
  update: 'Atualizações da Game Platform',
  newgame: 'Novos jogos na biblioteca',
  gameupd: 'Jogos instalados ou favoritos atualizados',
  message: 'Mensagens recebidas',
  friend: 'Solicitações de amizade',
  invite: 'Convites para partidas',
  event: 'Eventos e competições',
  achievement: 'Conquistas desbloqueadas',
  admin: 'Avisos administrativos',
  maintenance: 'Manutenção do servidor',
  security: 'Segurança e acesso à conta',
  studio: 'Novidades do Game Studio',
  pro: 'Atividades de criadores PRO',
};
var NC_GROUPS = [
  ['Plataforma', ['update', 'admin', 'maintenance', 'security', 'studio', 'pro']],
  ['Jogos', ['newgame', 'gameupd', 'invite', 'achievement', 'event']],
  ['Social', ['message', 'friend']],
];
var KIND_CATC = {
  friend: 'friend',
  joinreq: 'friend',
  follow: 'friend',
  gameinvite: 'invite',
  invite: 'invite',
  mention: 'message',
  reply: 'message',
  message: 'message',
  event: 'event',
  notice: 'admin',
  admin: 'admin',
  update: 'update',
  perm: 'security',
  code: 'security',
  security: 'security',
  achievement: 'achievement',
};
function nCat(n) {
  return n.cat || KIND_CATC[n.k] || '';
}
function b64u(s) {
  var p = '='.repeat((4 - (s.length % 4)) % 4),
    b = (s + p).replace(/-/g, '+').replace(/_/g, '/'),
    r = atob(b),
    o = new Uint8Array(r.length);
  for (var i = 0; i < r.length; i++) o[i] = r.charCodeAt(i);
  return o;
}
function capPush() {
  try {
    return (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.PushNotifications) || null;
  } catch (e) {
    return null;
  }
}
function tzMin() {
  return -new Date().getTimezoneOffset();
}
function pushKind() {
  return native() ? (capPush() ? 'fcm' : 'none') : 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window ? 'web' : 'none';
}
function pushPerm() {
  if (pushKind() === 'web') return Notification.permission;
  return PN.nperm || 'unknown';
}
async function pushCfg() {
  if (!PN.cfg) PN.cfg = await api('GET', '/push/config');
  return PN.cfg;
}
async function pushWebEnable() {
  var reg = await navigator.serviceWorker.register('sw.js');
  await navigator.serviceWorker.ready;
  var perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
  if (perm !== 'granted')
    throw new Error(perm === 'denied' ? 'As notificações estão bloqueadas neste navegador. Libere nas configurações do site.' : 'Permissão não concedida');
  var cfg = await pushCfg(),
    sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(cfg.webPush) });
  await api('POST', '/push/register', { kind: 'web', subscription: sub.toJSON(), tz: tzMin() });
  sv('gp_push', 'web');
}
async function pushNativeEnable() {
  var P = capPush();
  if (!P) throw new Error('Este app ainda não inclui as notificações do Android');
  var cfg = await pushCfg();
  if (!cfg.fcm) throw new Error('O servidor ainda não está configurado para notificações do Android');
  var r = await P.checkPermissions();
  if (r.receive !== 'granted') r = await P.requestPermissions();
  PN.nperm = r.receive;
  if (r.receive !== 'granted') throw new Error('Permissão de notificações negada no Android. Libere em Configurações do aparelho.');
  if (!PN.bound) {
    PN.bound = 1;
    P.addListener('registration', function (t) {
      sv('gp_pushtok', t.value);
      api('POST', '/push/register', { kind: 'fcm', token: t.value, tz: tzMin(), platform: 'android' }).catch(function () {});
    });
    P.addListener('registrationError', function (e) {
      PN.msg = String((e && e.error) || 'erro');
      render(true);
    });
    P.addListener('pushNotificationReceived', function (n) {
      refreshNotifs(true);
    });
    P.addListener('pushNotificationActionPerformed', function (a) {
      var d = (a.notification && a.notification.data) || {};
      notifOpen(d);
    });
  }
  var ch = cfg.channels || [];
  for (var i = 0; i < ch.length; i++) {
    try {
      await P.createChannel({
        id: ch[i].id,
        name: ch[i].name,
        description: 'Game Platform',
        importance: ch[i].high ? 5 : ch[i].sound ? 4 : 2,
        visibility: 1,
        vibration: !!ch[i].vibrate,
      });
    } catch (e) {}
  }
  await P.register();
  sv('gp_push', 'fcm');
}
async function pushEnable() {
  PN.busy = 1;
  PN.msg = '';
  render(true);
  try {
    if (pushKind() === 'web') await pushWebEnable();
    else if (pushKind() === 'fcm') await pushNativeEnable();
    else throw new Error('Este aparelho ou navegador não aceita notificações externas');
    await npLoad();
    toast('Notificações ativadas neste aparelho');
  } catch (e) {
    PN.msg = e.message;
    toast(e.message);
  }
  PN.busy = 0;
  render(true);
}
async function pushDisable() {
  PN.busy = 1;
  render(true);
  try {
    if (pushKind() === 'web') {
      var reg = await navigator.serviceWorker.getRegistration();
      var sub = reg && (await reg.pushManager.getSubscription());
      if (sub) {
        await api('POST', '/push/unregister', { subscription: { endpoint: sub.endpoint } }).catch(function () {});
        await sub.unsubscribe();
      }
    } else {
      var t = ld('gp_pushtok', '');
      if (t) await api('POST', '/push/unregister', { token: t }).catch(function () {});
    }
    sv('gp_push', '');
    await npLoad();
    toast('Notificações desligadas neste aparelho');
  } catch (e) {
    toast(e.message);
  }
  PN.busy = 0;
  render(true);
}
function pushBoot() {
  if (!on()) return;
  var m = ld('gp_push', '');
  if (!m) return;
  if (m === 'web' && pushKind() === 'web' && Notification.permission === 'granted') pushWebEnable().catch(function () {});
  if (m === 'fcm' && pushKind() === 'fcm') pushNativeEnable().catch(function () {});
}
async function pushOff(tok) {
  try {
    if (!tok || !ld('gp_push', '')) return;
    var h = { 'content-type': 'application/json', authorization: 'Bearer ' + tok },
      body = null;
    if (pushKind() === 'web') {
      var reg = await navigator.serviceWorker.getRegistration();
      var sub = reg && (await reg.pushManager.getSubscription());
      if (sub) {
        body = { subscription: { endpoint: sub.endpoint } };
        sub.unsubscribe().catch(function () {});
      }
    } else {
      var t = ld('gp_pushtok', '');
      if (t) body = { token: t };
    }
    if (body) await fetch(base() + '/api/push/unregister', { method: 'POST', headers: h, body: JSON.stringify(body) });
    sv('gp_push', '');
  } catch (e) {}
}
async function npLoad() {
  if (!on()) return;
  try {
    var r = await Promise.all([api('GET', '/push/prefs'), api('GET', '/push/devices'), pushCfg()]);
    PN.prefs = r[0].prefs;
    PN.devs = r[1].devices;
  } catch (e) {
    toast(e.message);
  }
}
function npPut(body) {
  return api('PUT', '/push/prefs', body)
    .then(function (r) {
      PN.prefs = r.prefs;
    })
    .catch(function (e) {
      toast(e.message);
      return npLoad().then(function () {
        render(true);
      });
    });
}
function npStatus() {
  var k = pushKind(),
    p = pushPerm(),
    dev = PN.devs.filter(function (d) {
      return d.active && d.kind === (k === 'web' ? 'web' : 'fcm');
    }).length;
  if (k === 'none')
    return {
      t: 'Indisponível',
      d: native()
        ? 'Este app ainda não inclui as notificações do Android. Atualize o app quando houver a próxima versão.'
        : 'Este navegador não aceita notificações externas.',
      on: false,
      can: false,
    };
  if (p === 'denied')
    return {
      t: 'Bloqueadas',
      d: 'O ' + (k === 'web' ? 'navegador' : 'Android') + ' está bloqueando as notificações. Libere nas configurações e volte aqui.',
      on: false,
      can: false,
    };
  if (ld('gp_push', '') && dev) return { t: 'Ativadas neste aparelho', d: 'Você recebe avisos mesmo com o app fechado.', on: true, can: true };
  return { t: 'Desativadas neste aparelho', d: 'Ative para receber avisos com o app fechado.', on: false, can: true };
}
function npView() {
  var h = subhead('Notificações');
  if (!on()) return h + '<div class="empty">Entre na sua conta para escolher quais notificações receber.</div>';
  var P = PN.prefs,
    st = npStatus();
  if (!P) return h + '<div class="empty">Carregando…</div>';
  var tg = function (key, label, on_, extra) {
    return (
      '<label class="tg"><span>' +
      label +
      (extra || '') +
      '</span><input type="checkbox" data-np="' +
      key +
      '"' +
      (on_ ? ' checked' : '') +
      (key.indexOf('cat:security') === 0 ? ' disabled' : '') +
      '></label>'
    );
  };
  var dev =
    '<div class="panel"><div class="row" style="margin:0"><b>Neste aparelho</b><span class="badge ' +
    (st.on ? 'ok' : 'warn') +
    '">' +
    st.t +
    '</span></div><p class="note" style="margin:6px 0 0">' +
    st.d +
    (PN.msg ? ' ' + esc(PN.msg) : '') +
    '</p>' +
    '<div class="dev" style="margin-top:10px">' +
    (st.on
      ? '<button class="btn ghost sm" data-a="np_disable"' +
        (PN.busy ? ' disabled' : '') +
        '>Desativar</button><button class="btn sm" data-a="np_test">Enviar teste</button>'
      : st.can
        ? '<button class="btn sm" data-a="np_enable"' + (PN.busy ? ' disabled' : '') + '>' + (PN.busy ? 'Ativando…' : 'Ativar notificações') + '</button>'
        : '') +
    '</div></div>';
  var master =
    '<div class="panel" style="margin-top:12px;padding-top:2px;padding-bottom:2px">' +
    tg('enabled', 'Receber notificações', P.enabled) +
    tg('sound', 'Som', P.sound) +
    tg('vibrate', 'Vibração', P.vibrate) +
    '</div>';
  var cats = NC_GROUPS.map(function (g) {
    return (
      '<div class="panel" style="margin-top:12px;padding-top:2px;padding-bottom:2px"><div class="f" style="margin:10px 0 2px;font-weight:700">' +
      g[0] +
      '</div>' +
      g[1]
        .map(function (id) {
          var lk = id === 'security',
            pr = P.priority.indexOf(id) >= 0 || lk,
            on_ = lk || (P.cats[id] === undefined ? true : !!P.cats[id]);
          return (
            '<div class="npr"><label class="tg"><span>' +
            NC_FULL[id] +
            (lk ? '<small class="note" style="display:block;margin:1px 0 0">Sempre ativa, por segurança</small>' : '') +
            '</span><input type="checkbox" data-np="cat:' +
            id +
            '"' +
            (on_ ? ' checked' : '') +
            (lk ? ' disabled' : '') +
            '></label><button class="npp' +
            (pr ? ' on' : '') +
            '" data-a="np_prio" data-v="' +
            id +
            '"' +
            (lk ? ' disabled' : '') +
            ' aria-pressed="' +
            pr +
            '" aria-label="Prioridade: ' +
            NC_NAME[id] +
            '" title="Prioridade (toca mesmo no horário de silêncio)">★</button></div>'
          );
        })
        .join('') +
      '</div>'
    );
  }).join('');
  var q = P.quiet,
    quiet =
      '<div class="panel" style="margin-top:12px"><label class="tg" style="padding:0"><span>Horário de silêncio<small class="note" style="display:block;margin:1px 0 0">Sem som nem aviso nesse período, menos as prioritárias ★</small></span><input type="checkbox" data-np="quiet:on"' +
      (q.on ? ' checked' : '') +
      '></label>' +
      '<div class="row" style="margin-top:10px;gap:10px"><label class="f" style="margin:0;flex:1">De<input class="in" type="time" data-np="quiet:from" value="' +
      esc(q.from) +
      '"></label><label class="f" style="margin:0;flex:1">Até<input class="in" type="time" data-np="quiet:to" value="' +
      esc(q.to) +
      '"></label></div></div>';
  var dl =
    '<div class="panel" style="margin-top:12px"><div class="f" style="margin:0 0 6px;font-weight:700">Aparelhos desta conta</div>' +
    (PN.devs.length
      ? PN.devs
          .map(function (d) {
            return (
              '<div class="row" style="margin:0 0 6px"><span>' +
              (d.kind === 'web' ? 'Navegador' : 'Android') +
              (d.active ? '' : ' <span class="note">(desativado)</span>') +
              '<span class="note" style="display:block;margin:1px 0 0">' +
              esc((d.ua || d.platform || '').slice(0, 50)) +
              ' · ' +
              esc(String(d.created_at || '').slice(0, 10)) +
              '</span></span></div>'
            );
          })
          .join('')
      : '<p class="note" style="margin:0">Nenhum aparelho registrado.</p>') +
    '</div>';
  return (
    h +
    dev +
    master +
    cats +
    quiet +
    dl +
    '<p class="note" style="text-align:center">Os avisos também ficam na central (sino), mesmo com tudo desligado aqui.</p>'
  );
}
document.addEventListener('change', function (e) {
  var t = e.target;
  if (!t || !t.dataset || !t.dataset.np || !PN.prefs) return;
  var k = t.dataset.np,
    P = PN.prefs;
  if (k === 'enabled' || k === 'sound' || k === 'vibrate') {
    P[k] = t.checked;
    var b = {};
    b[k] = t.checked;
    npPut(b);
  } else if (k.indexOf('cat:') === 0) {
    var id = k.slice(4);
    P.cats[id] = t.checked;
    var c = {};
    c[id] = t.checked;
    npPut({ cats: c });
  } else if (k === 'quiet:on') {
    P.quiet.on = t.checked;
    npPut({ quiet: { on: t.checked } });
  } else if (k === 'quiet:from' || k === 'quiet:to') {
    var f = k.slice(6);
    if (!t.value) return;
    P.quiet[f] = t.value;
    var qq = {};
    qq[f] = t.value;
    npPut({ quiet: qq });
  }
});
/* ---- central de notificações ---- */
function mapNotif(n) {
  return {
    id: 'n' + n.id,
    t: n.title,
    d: n.body,
    a: rel(n.created_at),
    k: n.kind || 'sys',
    ref: n.ref || '',
    imp: !!n.important,
    cat: n.category || '',
    read: !!n.read,
    remote: 1,
  };
}
function nUnread(u) {
  return u.remote ? !u.read : S.seen.indexOf(u.id) < 0;
}
function unseen() {
  return updList().filter(nUnread).length;
}
function nTarget(n) {
  var r = n.ref || '',
    c = nCat(n),
    id;
  if (/^space:/.test(r)) return { a: 'spopen', v: r.slice(6), l: 'Ver' };
  if (r === 'update' || c === 'update') return { a: 'sub', v: 'update', l: 'Ver' };
  if (r === 'settings' || /Atualização disponível/.test(n.t || '')) return { a: 'sub', v: 'settings', l: 'Abrir' };
  if (/^game:/.test(r)) {
    id = on() ? 'r' + r.slice(5) : r.slice(5);
    if (find(id)) return { a: 'open', v: id, l: n.k === 'gameinvite' ? 'Jogar' : 'Abrir' };
  }
  if (/^user:/.test(r)) {
    var uid = +r.slice(5),
      f = S.rfriends.filter(function (x) {
        return x.id === uid;
      })[0];
    if (c === 'message' && f && f.status === 'accepted') return { a: 'chatopen', v: f.name, id: uid, l: 'Responder' };
    if (c === 'friend' || n.k === 'follow') return { a: 'ctab', v: 'friends', l: 'Ver' };
  }
  if (/^post:/.test(r)) return { a: 'ctab', v: 'feed', l: 'Ver' };
  if (/^ach:/.test(r) || c === 'achievement') return { a: 'sub', v: 'ach', l: 'Ver' };
  if (c === 'friend') return { a: 'ctab', v: 'friends', l: 'Ver' };
  var g = allRaw().filter(function (x) {
    return n.d && n.d.indexOf(x.title) === 0 && /^(Jogo|Seu jogo|Nova avaliação)/.test(n.t || '');
  })[0];
  return g ? { a: 'open', v: g.id, l: 'Abrir' } : null;
}
var NIC = {
  friend: 'user',
  invite: 'users',
  message: 'chat',
  event: 'cal',
  update: 'upd',
  newgame: 'pad',
  gameupd: 'pad',
  achievement: 'trophy',
  admin: 'bell',
  maintenance: 'alert',
  security: 'shield',
  studio: 'studio',
  pro: 'star',
};
function nRow(u) {
  var t = nTarget(u),
    c = nCat(u),
    un = nUnread(u);
  var go = t ? '<button class="btn sm" data-a="' + t.a + '" data-v="' + esc(t.v) + '"' + (t.id ? ' data-id="' + t.id + '"' : '') + '>' + t.l + '</button>' : '';
  return swipeWrap(
    u.id,
    '<div class="li nrow' +
      (un ? ' unr' : '') +
      '" data-nr="' +
      esc(u.id) +
      '"><div class="avatar" style="width:38px;height:38px;font-size:14px">' +
      ic(NIC[c] || 'bell') +
      (un ? '<i class="ndot"></i>' : '') +
      '</div><div class="body"><b class="wr">' +
      esc(u.t) +
      impBadge(u) +
      '</b><div class="note" style="margin:2px 0 0;white-space:normal">' +
      esc(u.d) +
      '</div>' +
      (c && NC_NAME[c] ? '<span class="ncat">' + NC_NAME[c] + '</span>' : '') +
      '</div><div class="cmeta"><span class="note">' +
      (u.ts ? relTs(u.ts) : u.a) +
      '</span>' +
      go +
      '</div></div>',
  );
}
function upd() {
  var all_ = updList(),
    f = S.ncat || '',
    un = all_.filter(nUnread).length,
    cats = {};
  all_.forEach(function (u) {
    var c = nCat(u);
    if (c) cats[c] = 1;
  });
  var l = all_.filter(function (u) {
    return f === 'unread' ? nUnread(u) : f && f !== 'all' ? nCat(u) === f : true;
  });
  var chips =
    '<div class="tabs ncf"><button data-a="ncat" data-v="all" aria-pressed="' +
    (!f || f === 'all') +
    '">Todas</button><button data-a="ncat" data-v="unread" aria-pressed="' +
    (f === 'unread') +
    '">Não lidas' +
    (un ? '<em>' + un + '</em>' : '') +
    '</button>' +
    Object.keys(cats)
      .map(function (c) {
        return '<button data-a="ncat" data-v="' + c + '" aria-pressed="' + (f === c) + '">' + (NC_NAME[c] || c) + '</button>';
      })
      .join('') +
    '</div>';
  return (
    '<div class="row" style="margin:4px 0 8px;justify-content:flex-start;gap:10px"><button class="ib" data-a="back" aria-label="Voltar">' +
    ic('back') +
    '</button><h1 style="margin:0;flex:1">Notificações</h1><button class="ib" data-a="sub" data-v="notifprefs" aria-label="Preferências de notificação">' +
    ic('sliders') +
    '</button></div>' +
    chips +
    (un ? '<div style="margin:4px 0 8px"><button class="btn ghost sm" data-a="nreadall">Marcar todas como lidas</button></div>' : '') +
    '<div class="list">' +
    (l.map(nRow).join('') || '<div class="empty">' + (f === 'unread' ? 'Nada por ler.' : 'Nenhuma notificação.') + '</div>') +
    '</div>' +
    (all_.length ? NHINT : '')
  );
}
async function refreshNotifs(announce) {
  if (!on()) return;
  try {
    var had = {};
    S.rupd.forEach(function (x) {
      had[x.id] = 1;
    });
    var r = await api('GET', '/notifications');
    S.rupd = r.notifications.map(mapNotif);
    cacheSave();
    if (announce) {
      var nw = S.rupd.filter(function (x) {
        return !had[x.id] && !x.read;
      })[0];
      if (nw) toast(nw.t + (nw.d ? ': ' + nw.d.slice(0, 50) : ''));
    }
    render(true);
  } catch (e) {}
}
function markRead(id, all) {
  if (all) {
    updList().forEach(function (u) {
      if (nUnread(u)) {
        u.remote ? (u.read = true) : S.seen.push(u.id);
      }
    });
    save('seen');
    if (on()) api('POST', '/notifications/read-all', {}).catch(function () {});
    render(true);
    return;
  }
  var u = updList().filter(function (x) {
    return x.id === id;
  })[0];
  if (!u || !nUnread(u)) return;
  if (u.remote) {
    u.read = true;
    api('POST', '/notifications/' + id.slice(1) + '/read', {}).catch(function () {});
  } else {
    S.seen.push(u.id);
    save('seen');
  }
  var b = document.querySelector('#bell .dot');
}
document.addEventListener(
  'click',
  function (e) {
    var r = e.target && e.target.closest && e.target.closest('[data-nr]');
    if (r) markRead(r.dataset.nr);
  },
  true,
);
function notifOpen(d) {
  d = d || {};
  if (d.q && d.t)
    fetch(base() + '/api/push/open', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ q: +d.q, t: String(d.t) }),
    }).catch(function () {});
  var t = nTarget({ ref: d.ref || '', cat: d.cat || '', k: '', d: '', t: '' });
  S.ncat = '';
  if (t && on()) {
    act(t.a, t.v);
  } else {
    S.sub = 'upd';
    S.tab = SUBTAB.upd || S.tab;
    S.detail = null;
    render();
  }
  refreshNotifs(false);
}
if ('serviceWorker' in navigator && !native()) {
  navigator.serviceWorker.addEventListener('message', function (e) {
    if (e.data && e.data.type === 'gp-notif') notifOpen(e.data);
  });
}
function pushUrlBoot() {
  var m = /[?&]n=(\d+)/.exec(location.search || '');
  if (!m) return;
  try {
    history.replaceState(null, '', location.pathname + location.hash);
  } catch (e) {}
  if (on()) {
    S.sub = 'upd';
    S.detail = null;
    render();
    refreshNotifs(false);
  }
}
