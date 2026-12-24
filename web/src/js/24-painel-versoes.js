/* ---------- painel: Versões do app e Notificações ---------- */
WSI.bell = '<path d="M6 9a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7"/><path d="M10 20a2 2 0 0 0 4 0"/>';
WS.ver = { d: null, busy: 0, f: { build: '', name: '', notes: '', fixes: '', url: '', sha: '', size: '', mand: 0, notify: 0 }, cfg: null };
WS.ntf = { ov: null, camps: [], busy: 0, f: { aud: 'all', cat: 'admin', title: '', body: '', imp: 0, at: '', ref: '', user: null, uq: '', ures: [] } };
function wsFmtN(n) {
  return Number(n || 0).toLocaleString('pt-BR');
}
function wsEvLabel(k) {
  return (
    {
      check: 'Verificação',
      download: 'Download',
      installed: 'Instalada',
      failed: 'Falha',
      ota: 'Interface remota',
      ota_fail: 'Falha na interface',
      ota_rollback: 'Voltou à interface do app',
      offline: 'Offline',
    }[k] || k
  );
}
async function wsLoadVer() {
  var d = await api('GET', '/admin/versions');
  WS.ver.d = d;
  if (!WS.ver.cfg)
    WS.ver.cfg = {
      min: d.settings.minBuild,
      ota: d.settings.uiOta,
      uimin: d.settings.uiMinNative,
      poll: d.settings.config.pollMinutes,
      max: d.settings.config.uiScaleMax,
      sh: d.settings.config.shortcuts.slice(),
    };
}
function wsVer() {
  var V = WS.ver,
    d = V.d,
    f = V.f,
    c = V.cfg;
  if (!d || !c) return '<div class="wempty">Carregando…</div>';
  var st = {};
  d.stats.forEach(function (s) {
    st[s.kind + (s.ok ? '' : '_x')] = s.n;
  });
  var rows = d.versions
    .map(function (v) {
      return (
        '<tr><td><b>' +
        v.build +
        '</b><span class="mut" style="display:block">' +
        esc(v.name) +
        ' · ' +
        esc(v.platform) +
        '</span></td><td>' +
        (v.active ? '<span class="wchip active">no ar</span>' : '<span class="wchip suspended">retirada</span>') +
        (v.mandatory ? ' <span class="wchip banned">obrigatória</span>' : '') +
        '</td><td class="mut">' +
        esc((v.notes || '').slice(0, 70)) +
        (v.size ? '<span style="display:block">' + fmtMB(v.size) + '</span>' : '') +
        '</td><td class="mut">' +
        wsDT(v.created_at) +
        '<span style="display:block">' +
        esc(v.actor || '') +
        '</span></td><td><div class="wact"><button class="btn ghost sm" data-a="w_vtg" data-v="' +
        v.id +
        '">' +
        (v.active ? 'Retirar' : 'Reativar') +
        '</button><button class="btn ghost sm" data-a="w_vmd" data-v="' +
        v.id +
        '">' +
        (v.mandatory ? 'Tornar opcional' : 'Tornar obrigatória') +
        '</button></div></td></tr>'
      );
    })
    .join('');
  var ev = d.events
    .slice(0, 40)
    .map(function (e) {
      return (
        '<tr><td class="mut">' +
        wsDT(e.created_at) +
        '</td><td>' +
        wsEvLabel(e.kind) +
        (e.ok ? '' : ' <span class="wchip banned">falhou</span>') +
        '</td><td class="mut">' +
        esc(e.platform) +
        (e.from_build ? ' · build ' + e.from_build : '') +
        (e.ui ? ' · ' + esc(e.ui) : '') +
        '</td><td class="mut">' +
        esc(e.user || '') +
        ' ' +
        esc(e.detail || '') +
        '</td></tr>'
      );
    })
    .join('');
  var shs = SH_ALL.filter(function (s) {
    return !s.ok;
  })
    .map(function (s) {
      return (
        '<label class="tg" style="padding:6px 0"><span>' +
        esc(s.l) +
        '</span><input type="checkbox" data-wv="sh:' +
        s.id +
        '"' +
        (c.sh.indexOf(s.id) >= 0 ? ' checked' : '') +
        '></label>'
      );
    })
    .join('');
  var inp = function (k, label, ph, type) {
    return (
      '<label class="f">' +
      label +
      '</label><input class="in" ' +
      (type ? 'type="' + type + '" ' : '') +
      'data-wf="ver.' +
      k +
      '" value="' +
      esc(f[k]) +
      '" placeholder="' +
      (ph || '') +
      '" autocomplete="off">'
    );
  };
  return (
    '<div class="wgrid">' +
    wsStat('Servidor', d.server) +
    wsStat('Interface', d.ui ? esc(d.ui.version) : '—') +
    wsStat('Conteúdo', esc(d.content)) +
    wsStat('Verificações (7 dias)', wsFmtN(st.check)) +
    wsStat('Instalações', wsFmtN(st.installed)) +
    wsStat('Falhas', wsFmtN((st.failed_x || 0) + (st.ota_fail_x || 0) + (st.ota_rollback_x || 0))) +
    '</div>' +
    '<div class="wtwo"><div class="wcard"><div class="wch"><h3>Publicar versão do app</h3></div><div class="wpb">' +
    '<p class="mut" style="margin:0">O link do APK precisa ficar no GitHub ou neste servidor e o SHA-256 é conferido pelo app antes de instalar. Para a versão que o GitHub acabou de gerar, use "Buscar do GitHub".</p>' +
    inp('build', 'Número da build', 'ex.: 33', 'number') +
    inp('name', 'Nome da versão', 'ex.: 1.2.33') +
    '<label class="f">O que há de novo</label><textarea class="in" rows="3" maxlength="600" data-wf="ver.notes" placeholder="Resumo para o jogador">' +
    esc(f.notes) +
    '</textarea>' +
    '<label class="f">Correções e melhorias (uma por linha)</label><textarea class="in" rows="3" data-wf="ver.fixes" placeholder="Corrige o chat&#10;Melhora a Loja">' +
    esc(f.fixes) +
    '</textarea>' +
    inp('url', 'Link do APK (https)', 'https://github.com/.../game-platform.apk') +
    inp('sha', 'SHA-256 do APK', '64 caracteres') +
    inp('size', 'Tamanho em bytes (opcional)', '', 'number') +
    '<label class="tg" style="margin-top:8px"><span>Atualização obrigatória (bloqueia o app até atualizar)</span><input type="checkbox" data-wf="ver.mand"' +
    (f.mand ? ' checked' : '') +
    '></label>' +
    '<label class="tg"><span>Avisar todos os jogadores (notificação)</span><input type="checkbox" data-wf="ver.notify"' +
    (f.notify ? ' checked' : '') +
    '></label>' +
    '<div class="wact" style="margin-top:8px"><button class="btn sm" data-a="w_vpub">Publicar</button><button class="btn ghost sm" data-a="w_vsync">Buscar do GitHub e publicar</button></div></div></div>' +
    '<div class="wcard"><div class="wch"><h3>Regras e configuração remota</h3></div><div class="wpb">' +
    '<label class="f">Build mínima (abaixo disso o app é bloqueado até atualizar)</label><input class="in" type="number" min="0" data-wv="min" value="' +
    c.min +
    '">' +
    '<label class="tg" style="margin-top:8px"><span>Interface remota (atualizar a tela sem reinstalar o APK)</span><input type="checkbox" data-wv="ota"' +
    (c.ota ? ' checked' : '') +
    '></label>' +
    '<label class="f">Interface exige APK a partir da build (0 = qualquer)</label><input class="in" type="number" min="0" data-wv="uimin" value="' +
    c.uimin +
    '">' +
    '<label class="f">Verificar atualizações a cada (minutos)</label><input class="in" type="number" min="5" max="720" data-wv="poll" value="' +
    c.poll +
    '">' +
    '<label class="f">Tamanho máximo da tela (%)</label><input class="in" type="number" min="100" max="200" data-wv="max" value="' +
    c.max +
    '">' +
    '<div class="f" style="margin-top:10px">Atalhos padrão da tela inicial</div>' +
    shs +
    '<div class="wact" style="margin-top:8px"><button class="btn sm" data-a="w_vset">Salvar regras</button></div></div></div></div>' +
    '<div class="wcard"><div class="wch"><h3>Histórico de versões</h3></div>' +
    (rows
      ? '<div class="wscroll" style="max-height:320px"><table class="wt"><thead><tr><th>Build</th><th>Estado</th><th>Notas</th><th>Publicada</th><th></th></tr></thead><tbody>' +
        rows +
        '</tbody></table></div>'
      : '<div class="wempty" style="padding:18px">Nenhuma versão publicada. O app usa a versão do GitHub enquanto isso.</div>') +
    '</div>' +
    '<div class="wcard"><div class="wch"><h3>Atividade dos aparelhos</h3></div>' +
    (ev
      ? '<div class="wscroll" style="max-height:300px"><table class="wt"><tbody>' + ev + '</tbody></table></div>'
      : '<div class="wempty" style="padding:18px">Sem eventos ainda.</div>') +
    '</div>'
  );
}
async function wsLoadNtf() {
  var r = await Promise.all([api('GET', '/admin/notif/overview'), api('GET', '/admin/notif/campaigns')]);
  WS.ntf.ov = r[0];
  WS.ntf.camps = r[1].campaigns;
}
var NTF_AUD = [
  ['all', 'Todos os jogadores'],
  ['premium', 'Premium ativos'],
  ['studio', 'Quem tem Studio'],
  ['creators', 'Criadores com jogo publicado'],
  ['staff', 'Equipe (admin e moderadores)'],
  ['user', 'Um jogador'],
];
function wsNtf() {
  var N = WS.ntf,
    o = N.ov,
    f = N.f,
    a = wsIsAdmin();
  if (!o) return '<div class="wempty">Carregando…</div>';
  var dev = { web: 0, fcm: 0 };
  o.devices.forEach(function (x) {
    if (x.active) dev[x.kind] = x.n;
  });
  var l24 = o.last24h || {};
  var auds = a ? NTF_AUD : [['user', 'Um jogador']];
  if (!a) f.aud = 'user';
  var pick =
    f.aud === 'user'
      ? '<label class="f">Jogador</label>' +
        (f.user
          ? '<div class="wnote" style="display:flex;justify-content:space-between;align-items:center;gap:8px"><span><b>' +
            esc(f.user.name) +
            '</b> · #' +
            esc(f.user.uidFmt || f.user.uid) +
            '</span><button class="btn ghost sm" data-a="w_npick" data-v="0">Trocar</button></div>'
          : '<input class="in" data-w="nu" value="' +
            esc(f.uq) +
            '" placeholder="Buscar por nome ou #número" autocomplete="off">' +
            (f.ures.length
              ? '<ul class="wl" style="margin-top:6px">' +
                f.ures
                  .map(function (u) {
                    return (
                      '<li style="cursor:pointer" data-a="w_npick" data-v="' +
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
  var cs = N.camps
    .map(function (c) {
      var d = c.delivery;
      return (
        '<tr><td class="mut">' +
        wsDT(c.scheduled_at && c.status === 'scheduled' ? c.scheduled_at : c.sent_at || c.created_at) +
        '<span style="display:block">' +
        esc(c.actor) +
        '</span></td><td><b>' +
        esc(c.title) +
        '</b>' +
        (c.important ? ' <span class="wchip suspended">importante</span>' : '') +
        '<span class="mut" style="display:block">' +
        esc(c.categoryName) +
        ' → ' +
        esc(c.audienceName) +
        '</span></td><td>' +
        (c.status === 'scheduled'
          ? '<span class="wchip suspended">agendada</span>'
          : c.status === 'cancelled'
            ? '<span class="wchip banned">cancelada</span>'
            : '<span class="wchip active">enviada</span>') +
        '</td><td class="mut">' +
        c.count +
        ' destinatário(s)<span style="display:block">' +
        d.sent +
        ' entregues · ' +
        (d.queued || 0) +
        ' na fila · ' +
        ((d.failed || 0) + (d.dead || 0)) +
        ' falhas · ' +
        d.opened +
        ' abertas</span></td><td>' +
        (c.status === 'scheduled' && a ? '<button class="btn ghost sm" data-a="w_ncancel" data-v="' + c.id + '">Cancelar</button>' : '') +
        '</td></tr>'
      );
    })
    .join('');
  var fl = o.failures
    .map(function (x) {
      return (
        '<tr><td class="mut">' +
        wsDT(x.created_at) +
        '</td><td>' +
        esc(x.user) +
        ' <span class="mut">' +
        (x.kind === 'web' ? 'navegador' : 'Android') +
        '</span></td><td class="mut">' +
        esc(x.status === 'dead' ? 'aparelho inválido' : 'sem sucesso') +
        ' · ' +
        esc(x.error) +
        '</td></tr>'
      );
    })
    .join('');
  return (
    '<div class="wgrid">' +
    wsStat('Android ativos', wsFmtN(dev.fcm), o.configured.fcm ? 'FCM configurado' : 'FCM não configurado') +
    wsStat('Navegadores ativos', wsFmtN(dev.web), 'Web Push pronto') +
    wsStat('Entregues (24 h)', wsFmtN(l24.sent)) +
    wsStat('Na fila', wsFmtN(l24.queued)) +
    wsStat('Falhas (24 h)', wsFmtN((l24.failed || 0) + (l24.dead || 0))) +
    wsStat('Abertas (24 h)', wsFmtN(o.opened24h)) +
    '</div>' +
    (o.configured.fcm
      ? ''
      : '<div class="wnote" style="margin:0 0 12px">As notificações do <b>Android</b> ainda não estão ativas: falta a conta de serviço do Firebase no servidor (variável <code>FCM_SERVICE_ACCOUNT</code>) e o arquivo <code>google-services.json</code> no build do app. Enquanto isso, o navegador já recebe normalmente.</div>') +
    '<div class="wtwo"><div class="wcard"><div class="wch"><h3>Nova notificação</h3></div><div class="wpb">' +
    '<label class="f">Para quem</label><select class="in" data-w="na">' +
    auds
      .map(function (x) {
        return '<option value="' + x[0] + '"' + (f.aud === x[0] ? ' selected' : '') + '>' + x[1] + '</option>';
      })
      .join('') +
    '</select>' +
    pick +
    '<label class="f">Categoria</label><select class="in" data-wf="ntf.cat">' +
    Object.keys(NC_FULL)
      .map(function (k) {
        return '<option value="' + k + '"' + (f.cat === k ? ' selected' : '') + '>' + NC_FULL[k] + '</option>';
      })
      .join('') +
    '</select>' +
    '<label class="f">Título</label><input class="in" maxlength="60" data-wf="ntf.title" value="' +
    esc(f.title) +
    '" placeholder="Ex.: Torneio neste sábado" autocomplete="off">' +
    '<label class="f">Mensagem</label><textarea class="in" rows="4" maxlength="300" data-wf="ntf.body" placeholder="O texto que aparece na notificação">' +
    esc(f.body) +
    '</textarea>' +
    '<label class="f">Ao tocar, abrir</label><select class="in" data-wf="ntf.ref"><option value="">Central de notificações</option><option value="update"' +
    (f.ref === 'update' ? ' selected' : '') +
    '>Tela de atualização</option><option value="settings"' +
    (f.ref === 'settings' ? ' selected' : '') +
    '>Configurações</option></select>' +
    '<label class="f">Agendar para (opcional)</label><input class="in" type="datetime-local" data-wf="ntf.at" value="' +
    esc(f.at) +
    '">' +
    '<label class="tg" style="margin-top:8px"><span>Importante (fica na central até o jogador apagar)</span><input type="checkbox" data-wf="ntf.imp"' +
    (f.imp ? ' checked' : '') +
    '></label>' +
    '<div class="wact" style="margin-top:8px"><button class="btn sm" data-a="w_nsend">' +
    (f.at ? 'Agendar' : 'Enviar agora') +
    '</button></div></div></div>' +
    '<div class="wcard"><div class="wch"><h3>Falhas recentes</h3><button class="btn ghost sm" data-a="w_nretry">Tentar de novo</button></div>' +
    (fl
      ? '<div class="wscroll" style="max-height:360px"><table class="wt"><tbody>' + fl + '</tbody></table></div>'
      : '<div class="wempty" style="padding:18px">Nenhuma falha de entrega.</div>') +
    '</div></div>' +
    '<div class="wcard"><div class="wch"><h3>Enviadas e agendadas</h3></div>' +
    (cs
      ? '<div class="wscroll" style="max-height:420px"><table class="wt"><thead><tr><th>Quando</th><th>Mensagem</th><th>Estado</th><th>Entregas</th><th></th></tr></thead><tbody>' +
        cs +
        '</tbody></table></div>'
      : '<div class="wempty" style="padding:18px">Nada enviado ainda.</div>') +
    '</div>'
  );
}
document.addEventListener('input', function (e) {
  var t = e.target;
  if (!t || !t.dataset) return;
  if (t.dataset.wf) {
    var p = t.dataset.wf.split('.'),
      o = p[0] === 'ver' ? WS.ver.f : WS.ntf.f,
      k = p[1];
    o[k] = t.type === 'checkbox' ? (t.checked ? 1 : 0) : t.value;
    if (p[0] === 'ntf' && k === 'at') {
      var b = document.querySelector('[data-a=w_nsend]');
      if (b) b.textContent = t.value ? 'Agendar' : 'Enviar agora';
    }
  }
  if (t.dataset.w === 'nu') {
    WS.ntf.f.uq = t.value;
    clearTimeout(WS.tm3);
    WS.tm3 = setTimeout(function () {
      var q = WS.ntf.f.uq.trim();
      if (!q) {
        WS.ntf.f.ures = [];
        wsRender();
        return;
      }
      api('GET', '/admin/users?limit=6&q=' + encodeURIComponent(q))
        .then(function (r) {
          WS.ntf.f.ures = r.users;
          wsRender();
        })
        .catch(function () {});
    }, 300);
  }
});
document.addEventListener('change', function (e) {
  var t = e.target;
  if (!t || !t.dataset) return;
  if (t.dataset.wf) {
    var p = t.dataset.wf.split('.'),
      o = p[0] === 'ver' ? WS.ver.f : WS.ntf.f;
    o[p[1]] = t.type === 'checkbox' ? (t.checked ? 1 : 0) : t.value;
  }
  if (t.dataset.wv && WS.ver.cfg) {
    var k = t.dataset.wv,
      c = WS.ver.cfg;
    if (k === 'ota') c.ota = t.checked;
    else if (k.indexOf('sh:') === 0) {
      var id = k.slice(3),
        i = c.sh.indexOf(id);
      if (t.checked && i < 0) c.sh.push(id);
      if (!t.checked && i >= 0) c.sh.splice(i, 1);
    } else c[k] = +t.value || 0;
  }
  if (t.dataset.w === 'na') {
    WS.ntf.f.aud = t.value;
    WS.ntf.f.user = null;
    WS.ntf.f.ures = [];
    WS.ntf.f.uq = '';
    wsRender();
  }
});
function wsAct5(a, v, t) {
  var V = WS.ver,
    N = WS.ntf;
  switch (a) {
    case 'w_vpub': {
      var f = V.f,
        body = {
          build: +f.build,
          name: f.name.trim(),
          notes: f.notes.trim(),
          fixes: f.fixes,
          url: f.url.trim(),
          sha256: f.sha.trim().toLowerCase(),
          size: +f.size || 0,
          mandatory: !!f.mand,
          notify: !!f.notify,
        };
      if (!body.build) {
        toast('Informe o número da build');
        return true;
      }
      api('POST', '/admin/versions', body)
        .then(function () {
          toast('Versão publicada');
          V.f = { build: '', name: '', notes: '', fixes: '', url: '', sha: '', size: '', mand: 0, notify: 0 };
          V.cfg = null;
          return wsLoadVer();
        })
        .catch(function (e) {
          toast(e.message);
        })
        .then(wsRender);
      return true;
    }
    case 'w_vsync': {
      var g = V.f;
      api('POST', '/admin/versions/sync', { notes: g.notes.trim(), fixes: g.fixes, mandatory: !!g.mand, notify: !!g.notify })
        .then(function (r) {
          toast('Build ' + r.build + ' publicada com o SHA-256 do GitHub');
          V.cfg = null;
          return wsLoadVer();
        })
        .catch(function (e) {
          toast(e.message);
        })
        .then(wsRender);
      return true;
    }
    case 'w_vtg':
      api('POST', '/admin/versions/' + v + '/toggle', {})
        .then(function () {
          return wsLoadVer();
        })
        .catch(function (e) {
          toast(e.message);
        })
        .then(wsRender);
      return true;
    case 'w_vmd':
      api('POST', '/admin/versions/' + v + '/mandatory', {})
        .then(function () {
          return wsLoadVer();
        })
        .catch(function (e) {
          toast(e.message);
        })
        .then(wsRender);
      return true;
    case 'w_vset': {
      var c = V.cfg;
      if (!c) return true;
      api('POST', '/admin/app-settings', {
        minBuild: c.min,
        uiOta: !!c.ota,
        uiMinNative: c.uimin,
        config: { pollMinutes: c.poll, uiScaleMax: c.max, shortcuts: c.sh },
      })
        .then(function () {
          toast('Regras salvas');
          V.cfg = null;
          return wsLoadVer();
        })
        .catch(function (e) {
          toast(e.message);
        })
        .then(wsRender);
      return true;
    }
    case 'w_npick':
      N.f.user =
        v === '0'
          ? null
          : N.f.ures.filter(function (u) {
              return String(u.id) === v;
            })[0] || null;
      N.f.uq = '';
      N.f.ures = [];
      wsRender();
      return true;
    case 'w_nsend': {
      var n = N.f;
      if (n.aud === 'user' && !n.user) {
        toast('Escolha o jogador');
        return true;
      }
      if (n.title.trim().length < 2) {
        toast('Escreva o título');
        return true;
      }
      if (n.body.trim().length < 2) {
        toast('Escreva a mensagem');
        return true;
      }
      var b = { audience: n.aud, category: n.cat, title: n.title.trim(), body: n.body.trim(), important: !!n.imp, ref: n.ref };
      if (n.aud === 'user') b.userId = n.user.id;
      if (n.at) {
        var ts = new Date(n.at);
        if (isNaN(ts)) return (toast('Data inválida'), true);
        b.scheduleAt = ts.toISOString();
      }
      var go = function (who) {
        wsAsk({
          title: b.scheduleAt ? 'Agendar notificação' : 'Enviar notificação',
          body:
            '"' +
            b.title +
            '" vai para ' +
            who +
            (b.scheduleAt ? ' em ' + wsDT(String(n.at).replace('T', ' ')) + '.' : ' agora.') +
            ' Não dá para desfazer um envio.',
          need: 0,
          ok: b.scheduleAt ? 'Agendar' : 'Enviar',
          run: function () {
            return api('POST', '/admin/notif/send', b)
              .then(function (r) {
                toast(r.scheduled ? 'Agendada' : 'Enviada para ' + r.count);
                WS.modal = null;
                N.f.title = '';
                N.f.body = '';
                N.f.imp = 0;
                N.f.at = '';
                N.f.user = null;
                return wsLoadNtf();
              })
              .catch(function (e) {
                toast(e.message);
              })
              .then(wsRender);
          },
        });
      };
      if (n.aud === 'user') go(n.user.name);
      else
        api('GET', '/admin/broadcast/count?audience=' + n.aud)
          .then(function (r) {
            go(r.count + ' pessoa(s) (' + r.name + ')');
          })
          .catch(function (e) {
            toast(e.message);
          });
      return true;
    }
    case 'w_ncancel':
      wsAsk({
        title: 'Cancelar envio agendado',
        body: 'A notificação não será enviada.',
        need: 0,
        ok: 'Cancelar envio',
        danger: 1,
        run: function () {
          return api('POST', '/admin/notif/campaigns/' + v + '/cancel', {})
            .then(function () {
              toast('Cancelada');
              WS.modal = null;
              return wsLoadNtf();
            })
            .catch(function (e) {
              toast(e.message);
            })
            .then(wsRender);
        },
      });
      return true;
    case 'w_nretry':
      api('POST', '/admin/notif/retry', {})
        .then(function (r) {
          toast(r.requeued + ' envio(s) na fila de novo');
          return wsLoadNtf();
        })
        .catch(function (e) {
          toast(e.message);
        })
        .then(wsRender);
      return true;
  }
  return wsAct6(a, v, t);
}
