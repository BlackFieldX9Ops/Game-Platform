/* ---------- painel: Mensagens, alertas, manutenção e Studio grande ---------- */
WS.msg = { aud: 'all', uq: '', ures: [], user: null, title: '', body: '', imp: 0, hist: [], busy: 0 };
WS.al = { list: [], maint: null };
WS.st = { frame: null, dev: 'phone', ran: '' };
var WS_AUD = [
  ['all', 'Todos os jogadores'],
  ['premium', 'Premium ativos'],
  ['studio', 'Quem tem Studio'],
  ['creators', 'Criadores com jogo publicado'],
  ['staff', 'Equipe (admin e moderadores)'],
  ['user', 'Um jogador'],
];
function wsAlerts() {
  var l = WS.al.list,
    nb =
      typeof Notification !== 'undefined' && Notification.permission === 'default'
        ? '<button class="btn ghost sm" data-a="w_notif">Avisar no navegador</button>'
        : '';
  if (!l.length)
    return '<div class="wcard"><div class="wch"><h3>Alertas</h3>' + nb + '</div><div class="wempty" style="padding:18px">Tudo tranquilo por aqui.</div></div>';
  return (
    '<div class="wcard"><div class="wch"><h3>Alertas (' +
    l.length +
    ')</h3>' +
    nb +
    '</div><div class="walerts">' +
    l
      .map(function (a) {
        return '<button class="wal ' + a.level + '" data-a="w_sec" data-v="' + a.go + '"><i></i><span>' + esc(a.text) + '</span><em>abrir</em></button>';
      })
      .join('') +
    '</div></div>'
  );
}
function wsMaint() {
  if (!wsIsAdmin()) return '';
  var m = WS.al.maint || { on: false, msg: '' };
  return (
    '<div class="wcard"><div class="wch"><h3>Modo manutenção ' +
    (m.on ? '<span class="wchip banned">LIGADO</span>' : '<span class="wchip active">desligado</span>') +
    '</h3></div><div class="wpb">' +
    '<p class="mut" style="margin:0">Ligado, só administradores e moderadores usam o app; os jogadores veem o aviso abaixo. O login continua aberto.</p>' +
    '<label class="f">Aviso para os jogadores</label><input class="in" id="wsMaintMsg" maxlength="140" value="' +
    esc(m.msg || '') +
    '" placeholder="Ex.: Voltamos às 10h com novidades!">' +
    '<div class="wact" style="margin-top:6px"><button class="btn sm' +
    (m.on ? '' : ' danger') +
    '" data-a="w_maint" data-v="' +
    (m.on ? 0 : 1) +
    '">' +
    (m.on ? 'Desligar manutenção' : 'Ligar manutenção') +
    '</button>' +
    (m.on ? '<button class="btn ghost sm" data-a="w_maint" data-v="1">Atualizar aviso</button>' : '') +
    '</div></div></div>'
  );
}
function wsMsg() {
  var M = WS.msg,
    a = wsIsAdmin(),
    auds = a ? WS_AUD : [['user', 'Um jogador']];
  if (!a) M.aud = 'user';
  var pick =
    M.aud === 'user'
      ? '<label class="f">Jogador</label>' +
        (M.user
          ? '<div class="wnote" style="display:flex;justify-content:space-between;align-items:center;gap:8px"><span><b>' +
            esc(M.user.name) +
            '</b> · #' +
            esc(M.user.uidFmt || M.user.uid) +
            '</span><button class="btn ghost sm" data-a="w_mpick" data-v="0">Trocar</button></div>'
          : '<input class="in" id="wsMu" data-w="mu" value="' +
            esc(M.uq) +
            '" placeholder="Buscar por nome ou #número" autocomplete="off">' +
            (M.ures.length
              ? '<ul class="wl" style="margin-top:6px">' +
                M.ures
                  .map(function (u) {
                    return (
                      '<li style="cursor:pointer" data-a="w_mpick" data-v="' +
                      u.id +
                      '"><b>' +
                      esc(u.name) +
                      '</b><span class="mut">#' +
                      esc(u.uidFmt || u.uid) +
                      '</span></li>'
                    );
                  })
                  .join('') +
                '</ul>'
              : ''))
      : '';
  var hist = a
    ? '<div class="wcard"><div class="wch"><h3>Enviadas</h3></div>' +
      (M.hist.length
        ? '<div class="wscroll" style="max-height:340px"><table class="wt"><tbody>' +
          M.hist
            .map(function (b) {
              return (
                '<tr><td class="mut">' +
                wsDT(b.created_at) +
                '</td><td><b>' +
                esc(b.title) +
                '</b>' +
                (b.important ? ' <span class="wchip suspended">importante</span>' : '') +
                '<span class="mut" style="display:block">' +
                esc(b.body) +
                '</span></td><td class="mut">' +
                esc(b.audienceName) +
                ' · ' +
                b.count +
                '<span style="display:block">' +
                esc(b.actor) +
                '</span></td></tr>'
              );
            })
            .join('') +
          '</tbody></table></div>'
        : '<div class="wempty" style="padding:18px">Nada enviado ainda.</div>') +
      '</div>'
    : '';
  return (
    '<div class="wtwo"><div class="wcard"><div class="wch"><h3>Nova mensagem</h3></div><div class="wpb">' +
    '<label class="f">Para quem</label><select class="in" data-w="ma">' +
    auds
      .map(function (o) {
        return '<option value="' + o[0] + '"' + (M.aud === o[0] ? ' selected' : '') + '>' + o[1] + '</option>';
      })
      .join('') +
    '</select>' +
    pick +
    '<label class="f">Título</label><input class="in" id="wsMt" maxlength="60" value="' +
    esc(M.title) +
    '" placeholder="Ex.: Torneio neste sábado" autocomplete="off">' +
    '<label class="f">Mensagem <span class="mut" id="wsMc">' +
    M.body.length +
    '/300</span></label><textarea class="in" id="wsMb" rows="5" maxlength="300" placeholder="O texto que aparece em Avisos">' +
    esc(M.body) +
    '</textarea>' +
    '<label class="tg" style="margin-top:6px"><span>Importante (não some depois de 24 h)</span><input type="checkbox" id="wsMi"' +
    (M.imp ? ' checked' : '') +
    '></label>' +
    '<div class="wact" style="margin-top:8px"><button class="btn sm" data-a="w_msend">Enviar</button></div></div></div>' +
    hist +
    '</div>'
  );
}
function wsMsgKeep() {
  var t = document.getElementById('wsMt'),
    b = document.getElementById('wsMb'),
    i = document.getElementById('wsMi');
  if (t) WS.msg.title = t.value;
  if (b) WS.msg.body = b.value;
  if (i) WS.msg.imp = i.checked ? 1 : 0;
}
/* ---- Studio grande: o mesmo Studio do app, com a prévia do jogo ao lado ---- */
function wsStudio() {
  if (!studioOn()) return wsSoon('Studio', 'Você precisa do plano Studio (ou ser administrador) para usar o Studio.');
  var dev = WS.st.dev;
  return (
    '<div class="wst"><div class="wst-l">' +
    studio() +
    '</div><div class="wst-r"><div class="wst-bar"><b>Prévia do jogo</b><div class="wact">' +
    '<button class="btn sm" data-a="w_srun">' +
    wi('sync') +
    (WS.st.frame ? 'Rodar de novo' : 'Rodar') +
    '</button>' +
    (WS.st.frame ? '<button class="btn ghost sm" data-a="w_sstop">Parar</button>' : '') +
    '<select class="in" data-w="sdev"><option value="phone"' +
    (dev === 'phone' ? ' selected' : '') +
    '>Celular em pé</option><option value="land"' +
    (dev === 'land' ? ' selected' : '') +
    '>Celular deitado</option><option value="pc"' +
    (dev === 'pc' ? ' selected' : '') +
    '>Tela cheia</option></select></div></div>' +
    '<div class="wprevbox ' +
    dev +
    '"><div id="wsPrevSlot" class="wprevph">Escreva ou cole o código e toque em <b>Rodar</b> (ou Ctrl + Enter dentro do editor).<br><span class="mut">A prévia usa as bibliotecas escolhidas e roda isolada, como no app.</span></div></div></div></div>'
  );
}
function wsStudioRun() {
  var s = S.studio;
  if (!s || !String(s.code || '').trim()) {
    toast('Escreva ou cole o código do jogo primeiro');
    return;
  }
  var f = document.createElement('iframe');
  f.className = 'wprev';
  f.title = 'Prévia';
  f.setAttribute('sandbox', 'allow-scripts allow-pointer-lock');
  f.srcdoc = wrap(s.code, s.libs, s.ext, null);
  WS.st.frame = f;
  wsRender();
}
/* ---- carregar ---- */
async function wsLoadOver() {
  var r = await Promise.all([
    api('GET', '/admin/overview'),
    api('GET', '/admin/alerts'),
    wsIsAdmin() ? api('GET', '/admin/maintenance') : Promise.resolve(null),
    api('GET', '/admin/charts?days=' + WS.x.chd).catch(function () {
      return null;
    }),
  ]);
  WS.x.charts = r[3];
  WS.ov = r[0];
  WS.ovErr = '';
  WS.al.list = r[1].alerts;
  WS.al.maint = r[2];
}
async function wsLoadMsg() {
  if (wsIsAdmin()) {
    var r = await api('GET', '/admin/broadcasts');
    WS.msg.hist = r.broadcasts;
  }
}
async function wsUserSearch() {
  var M = WS.msg;
  if (!M.uq.trim()) {
    M.ures = [];
    wsRender();
    return;
  }
  var r = await api('GET', '/admin/users?limit=6&q=' + encodeURIComponent(M.uq.trim()));
  M.ures = r.users;
  wsRender();
}
/* ---- ações ---- */
function wsAct3(a, v, t) {
  var M = WS.msg;
  switch (a) {
    case 'w_maint': {
      var on = v === '1',
        msg = (document.getElementById('wsMaintMsg') || {}).value || '';
      api('POST', '/admin/maintenance', { on: on, msg: msg })
        .then(function (r) {
          WS.al.maint = { on: r.on, msg: r.msg };
          toast(r.on ? 'Manutenção ligada' : 'Manutenção desligada');
          return api('GET', '/admin/alerts');
        })
        .then(function (r) {
          WS.al.list = r.alerts;
          wsRender();
        })
        .catch(function (e) {
          toast(e.message);
        });
      break;
    }
    case 'w_mpick':
      M.user =
        v === '0'
          ? null
          : M.ures.filter(function (u) {
              return String(u.id) === v;
            })[0] || null;
      M.uq = '';
      M.ures = [];
      wsRender();
      break;
    case 'w_msend': {
      wsMsgKeep();
      if (M.aud === 'user' && !M.user) {
        toast('Escolha o jogador');
        break;
      }
      if (M.title.trim().length < 2) {
        toast('Escreva o título');
        break;
      }
      if (M.body.trim().length < 2) {
        toast('Escreva a mensagem');
        break;
      }
      var body = { audience: M.aud, title: M.title.trim(), body: M.body.trim(), important: !!M.imp };
      if (M.aud === 'user') body.userId = M.user.id;
      var go = function (n) {
        wsAsk({
          title: 'Enviar mensagem',
          body: '"' + body.title + '" vai para ' + n + '. Isso não pode ser desfeito.',
          need: 0,
          ok: 'Enviar',
          run: function () {
            return api('POST', '/admin/broadcast', body)
              .then(function (r) {
                toast('Enviada para ' + r.count);
                WS.modal = null;
                M.title = '';
                M.body = '';
                M.imp = 0;
                M.user = null;
                return wsLoadMsg();
              })
              .catch(function (e) {
                toast(e.message);
              })
              .then(wsRender);
          },
        });
      };
      if (M.aud === 'user') go(M.user.name);
      else
        api('GET', '/admin/broadcast/count?audience=' + M.aud)
          .then(function (r) {
            go(r.count + ' pessoa(s) (' + r.name + ')');
          })
          .catch(function (e) {
            toast(e.message);
          });
      break;
    }
    case 'w_srun':
      wsStudioRun();
      break;
    case 'w_sstop':
      WS.st.frame = null;
      wsRender();
      break;
    default:
      return wsAct4(a, v, t);
  }
  return true;
}
document.addEventListener('keydown', function (e) {
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && e.target && e.target.id === 'sCode' && typeof wsOn === 'function' && wsOn() && WS.sec === 'studio') {
    e.preventDefault();
    keepForms();
    wsStudioRun();
  }
});
document.addEventListener('input', function (e) {
  var t = e.target;
  if (!t || !t.dataset) return;
  if (t.dataset.w === 'mu') {
    WS.msg.uq = t.value;
    clearTimeout(WS.tm2);
    WS.tm2 = setTimeout(wsUserSearch, 300);
  }
  if (t.id === 'wsMb') {
    var c = document.getElementById('wsMc');
    if (c) c.textContent = t.value.length + '/300';
  }
});
document.addEventListener('change', function (e) {
  var t = e.target;
  if (!t || !t.dataset) return;
  if (t.dataset.w === 'ma') {
    wsMsgKeep();
    WS.msg.aud = t.value;
    WS.msg.user = null;
    WS.msg.ures = [];
    WS.msg.uq = '';
    wsRender();
  }
  if (t.dataset.w === 'sdev') {
    WS.st.dev = t.value;
    wsRender();
  }
});
