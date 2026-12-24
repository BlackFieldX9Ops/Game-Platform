/* ---------- painel: confirmação, gráficos, lixeira, segurança, cupons, ganhos, busca Ctrl+K e alertas ---------- */
var WS_PERMS = {
  users: 'Usuários',
  content: 'Moderação de conteúdo',
  reports: 'Denúncias',
  games: 'Jogos',
  msgs: 'Mensagem para um jogador',
  finance: 'Ver compras',
  audit: 'Ver auditoria',
};
WS.x = {
  charts: null,
  chd: 14,
  trash: [],
  coupons: [],
  creators: [],
  sessions: [],
  backups: null,
  cp: { code: '', kind: 'percent', value: '10', scope: 'all', max: '', end: '' },
  pd: {},
  seen: null,
  title: '',
  pt: 0,
};
WS.cf = null;
WS.k = { open: 0, q: '', items: [], idx: 0, tm: 0 };
function wsxEl() {
  var e = document.getElementById('wsx');
  if (!e) {
    e = document.createElement('div');
    e.id = 'wsx';
    document.body.appendChild(e);
  }
  return e;
}
function wsShort(s) {
  s = String(s || '');
  return s.slice(8, 10) + '/' + s.slice(5, 7);
}
/* ---- confirmação reforçada (código por e-mail ou senha) ---- */
function wsConfirm() {
  return new Promise(function (res) {
    if (WS.cf && WS.cf.res) WS.cf.res(false);
    var c = (WS.cf = { res: res, step: 'load', method: '', to: '', err: '' });
    wsxRender();
    api('GET', '/admin/confirm')
      .then(function (r) {
        if (r.active || !r.gate) {
          S.cTok = S.cTok || '';
          c.res(true);
          WS.cf = null;
          wsxRender();
          return;
        }
        c.method = r.method;
        if (r.method === 'password') {
          c.step = 'pass';
          wsxRender();
          return;
        }
        return api('POST', '/admin/confirm/request', {})
          .then(function (q) {
            c.step = 'code';
            c.to = q.to || '';
            wsxRender();
          })
          .catch(function (e) {
            c.step = 'code';
            c.err = e.message;
            wsxRender();
          });
      })
      .catch(function (e) {
        toast(e.message);
        if (WS.cf === c) {
          WS.cf = null;
          wsxRender();
        }
        res(false);
      });
  });
}
function wsCfBox() {
  var c = WS.cf;
  if (!c) return '';
  var body =
    c.step === 'load'
      ? '<p>Verificando…</p>'
      : '<p>' +
        (c.step === 'code'
          ? 'Enviamos um código de 6 números' +
            (c.to ? ' para <b>' + esc(c.to) + '</b>' : ' para o seu e-mail') +
            '. Digite abaixo. Depois, você fica 10 minutos sem precisar confirmar de novo.'
          : 'Digite a sua senha para continuar. Depois, você fica 10 minutos sem precisar confirmar de novo.') +
        '</p>' +
        '<input class="in" id="wsCfIn" ' +
        (c.step === 'code'
          ? 'inputmode="numeric" maxlength="6" placeholder="000000" autocomplete="one-time-code"'
          : 'type="password" placeholder="Sua senha" autocomplete="current-password"') +
        '>' +
        (c.err ? '<div class="wnote" style="color:var(--bad)">' + esc(c.err) + '</div>' : '');
  return (
    '<div class="wmodal"><div class="wbox"><h3>Confirme que é você</h3>' +
    body +
    '<div class="wbtns"><button class="btn ghost sm" data-a="w_cfno">Cancelar</button>' +
    (c.step === 'code' ? '<button class="btn ghost sm" data-a="w_cfre">Reenviar código</button>' : '') +
    (c.step === 'load' ? '' : '<button class="btn sm" data-a="w_cfok">Confirmar</button>') +
    '</div></div></div>'
  );
}
function wsxRender() {
  var e = wsxEl(),
    fid = document.activeElement && document.activeElement.id && e.contains(document.activeElement) ? document.activeElement.id : '';
  var keep = WS.k.open && document.getElementById('wsKq') ? document.getElementById('wsKq').value : null;
  e.innerHTML = wsCfBox() + wsKBox();
  if (WS.k.open) {
    var q = document.getElementById('wsKq');
    if (q && keep !== null) q.value = keep;
  }
  var f = fid && document.getElementById(fid);
  if (f) f.focus();
  else if (WS.cf && WS.cf.step !== 'load') {
    var n = document.getElementById('wsCfIn');
    if (n) n.focus();
  } else if (WS.k.open && !WS.cf) {
    var k = document.getElementById('wsKq');
    if (k) k.focus();
  }
}
async function wsDownload(path, name, again) {
  var r;
  try {
    r = await fetch(base() + '/api' + path, {
      headers: Object.assign({ authorization: 'Bearer ' + S.token }, S.cTok && S.cExp > Date.now() ? { 'x-confirm': S.cTok } : {}),
    });
  } catch (e) {
    toast('Sem conexão com o servidor');
    return;
  }
  if (r.status === 428 && !again) {
    if (await wsConfirm()) return wsDownload(path, name, 1);
    return;
  }
  if (!r.ok) {
    var j = {};
    try {
      j = await r.json();
    } catch (e) {}
    toast(j.error || 'Erro ao baixar');
    return;
  }
  var b = await r.blob(),
    u = URL.createObjectURL(b),
    a = document.createElement('a');
  a.href = u;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(function () {
    URL.revokeObjectURL(u);
  }, 4000);
  toast('Arquivo baixado');
}
/* ---- gráficos ---- */
function wsBars(title, arr, days, fmt, cls) {
  var W = 300,
    H = 76,
    n = arr.length,
    mx = Math.max.apply(null, arr.concat([1])),
    bw = W / n,
    tot = arr.reduce(function (a, b) {
      return a + b;
    }, 0),
    bars = '';
  for (var i = 0; i < n; i++) {
    var v = arr[i],
      h = v ? Math.max(3, Math.round((v / mx) * (H - 4))) : 1;
    bars +=
      '<rect x="' +
      (i * bw + bw * 0.14).toFixed(1) +
      '" y="' +
      (H - h) +
      '" width="' +
      (bw * 0.72).toFixed(1) +
      '" height="' +
      h +
      '" rx="1.5"' +
      (v ? '' : ' opacity=".35"') +
      '><title>' +
      wsShort(days[i]) +
      ': ' +
      fmt(v) +
      '</title></rect>';
  }
  return (
    '<div class="wchart ' +
    (cls || '') +
    '"><div class="wcht"><span>' +
    title +
    '</span><b>' +
    fmt(tot) +
    '</b></div><svg viewBox="0 0 ' +
    W +
    ' ' +
    H +
    '" preserveAspectRatio="none" role="img" aria-label="' +
    title +
    ': ' +
    fmt(tot) +
    ' em ' +
    n +
    ' dias">' +
    bars +
    '</svg><div class="wchx"><span>' +
    wsShort(days[0]) +
    '</span><span>' +
    wsShort(days[n - 1]) +
    '</span></div></div>'
  );
}
function wsChartsCard() {
  var c = WS.x.charts;
  if (!c) return '';
  var num = function (v) {
      return String(v);
    },
    sel = function (d) {
      return '<button class="wtab' + (WS.x.chd === d ? ' on' : '') + '" data-a="w_chd" data-v="' + d + '">' + d + ' dias</button>';
    };
  return (
    '<div class="wcard"><div class="wch"><h3>Últimos ' +
    c.days.length +
    ' dias</h3><div class="wtabs" style="border:0">' +
    sel(7) +
    sel(14) +
    sel(30) +
    '</div></div><div class="wcharts">' +
    wsBars('Novos usuários', c.users, c.days, num) +
    wsBars('Partidas', c.plays, c.days, num, 'c2') +
    wsBars('Jogos publicados', c.games, c.days, num) +
    wsBars('Denúncias', c.reports, c.days, num, 'c3') +
    (c.sales ? wsBars('Vendas', c.sales, c.days, num, 'c2') + wsBars('Receita (teste)', c.revenue, c.days, wsBRL, 'c2') : '') +
    '</div></div>'
  );
}
/* ---- lixeira ---- */
function wsTrash() {
  var l = WS.x.trash,
    k = { comment: 'Comentário', review: 'Avaliação', post: 'Publicação' };
  var rows = l
    .map(function (t) {
      return (
        '<tr><td class="mut">' +
        wsDT(t.created_at) +
        '</td><td><b>' +
        esc(t.author || '') +
        '</b><span class="wchip active" style="margin-left:6px">' +
        (k[t.kind] || t.kind) +
        '</span></td><td class="wtext">' +
        (t.stars ? '<span class="mut">' + t.stars + '★ </span>' : '') +
        esc(t.text || '') +
        '</td><td class="mut">' +
        esc(t.actor || '') +
        '<span style="display:block">' +
        esc(t.reason || '') +
        '</span></td><td><button class="btn ghost sm" data-a="w_trrest" data-v="' +
        t.id +
        '">Restaurar</button></td></tr>'
      );
    })
    .join('');
  return (
    '<div class="wnote">O que a equipe remove fica aqui por 30 dias. Restaurar devolve o item ao lugar de origem e avisa o autor.</div><div class="wcard wfill"><div class="wscroll"><table class="wt"><thead><tr><th>Removido</th><th>Autor</th><th>Texto</th><th>Por quem / motivo</th><th></th></tr></thead><tbody>' +
    (rows || '<tr><td colspan="5"><div class="wempty">' + (WS.ct.busy ? 'Carregando…' : 'A lixeira está vazia.') + '</div></td></tr>') +
    '</tbody></table></div></div>'
  );
}
/* ---- permissões por pessoa (moderadores) ---- */
function wsPermsBox(d) {
  if (!wsIsAdmin() || d.role !== 'mod') return '';
  var cur = WS.x.pd[d.id] || d.perms || [];
  return (
    '<h4>O que este moderador pode fazer</h4><div class="wperms">' +
    Object.keys(WS_PERMS)
      .map(function (k) {
        return (
          '<label class="tg"><span>' +
          WS_PERMS[k] +
          '</span><input type="checkbox" data-a="w_perm" data-v="' +
          d.id +
          ':' +
          k +
          '"' +
          (cur.indexOf(k) >= 0 ? ' checked' : '') +
          '></label>'
        );
      })
      .join('') +
    '</div>' +
    '<div class="wact"><button class="btn sm" data-a="w_permsave" data-v="' +
    d.id +
    '">Salvar permissões</button></div>' +
    (d.lastSeen ? '<div class="mut">Último acesso: ' + wsDT(d.lastSeen) + '</div>' : '')
  );
}
/* ---- segurança: sessões e backups ---- */
function wsSec() {
  var X = WS.x,
    ses = X.sessions,
    bk = X.backups;
  var sr = ses
    .map(function (s) {
      return (
        '<tr><td><b>' +
        esc(s.name) +
        '</b> <span class="wrole ' +
        s.role +
        '">' +
        esc(WS_ROLE[s.role] || s.role) +
        '</span></td><td class="mut">' +
        (s.last_seen ? wsDT(s.last_seen) + ' (' + esc(rel(s.last_seen)) + ')' : 'nunca') +
        '</td><td class="mut">' +
        esc(s.last_ip || '—') +
        '</td><td class="mut wtext">' +
        esc(s.ua || '—') +
        '</td><td><button class="btn ghost sm" data-a="w_klogout" data-v="' +
        s.id +
        '">Encerrar sessões</button></td></tr>'
      );
    })
    .join('');
  var br = bk
    ? bk.backups
        .map(function (b) {
          return (
            '<tr><td><b>' +
            esc(b.name) +
            '</b>' +
            (/manual/.test(b.name) ? ' <span class="wchip active">manual</span>' : '') +
            '</td><td class="mut">' +
            wsDT(b.at.replace('T', ' ')) +
            '</td><td class="num">' +
            (b.size / 1024 < 1024 ? Math.round(b.size / 1024) + ' KB' : (b.size / 1048576).toFixed(1) + ' MB') +
            '</td><td><button class="btn ghost sm" data-a="w_bkdl" data-v="' +
            esc(b.name) +
            '">Baixar</button></td></tr>'
          );
        })
        .join('')
    : '';
  return (
    '<div class="wcard"><div class="wch"><h3>Sessões da equipe</h3></div><div class="wscroll" style="max-height:320px"><table class="wt"><thead><tr><th>Pessoa</th><th>Último acesso</th><th>IP</th><th>Aparelho</th><th></th></tr></thead><tbody>' +
    (sr || '<tr><td colspan="5"><div class="wempty">Carregando…</div></td></tr>') +
    '</tbody></table></div>' +
    '<div class="wpb"><span class="mut">Encerrar as sessões desloga a pessoa de todos os aparelhos na hora. Pede confirmação por código.</span></div></div>' +
    '<div class="wcard"><div class="wch"><h3>Backups do banco</h3><button class="btn sm" data-a="w_bkrun">Fazer backup agora</button></div>' +
    (bk && !bk.persistent
      ? '<div class="wnote wwarn" style="margin:12px 16px 0">Atenção: o banco não está no disco permanente do servidor. Os backups podem sumir num redeploy. Baixe os importantes.</div>'
      : '') +
    '<div class="wscroll" style="max-height:360px"><table class="wt"><thead><tr><th>Arquivo</th><th>Criado</th><th class="num">Tamanho</th><th></th></tr></thead><tbody>' +
    (br || '<tr><td colspan="4"><div class="wempty">' + (bk ? 'Nenhum backup ainda.' : 'Carregando…') + '</div></td></tr>') +
    '</tbody></table></div>' +
    '<div class="wpb"><span class="mut">Um backup automático é feito a cada ~20 horas e os 14 mais recentes ficam guardados. Baixar um backup pede confirmação.</span></div></div>'
  );
}
async function wsLoadSec() {
  var r = await Promise.all([api('GET', '/admin/sessions'), api('GET', '/admin/backups')]);
  WS.x.sessions = r[0].sessions;
  WS.x.backups = r[1];
}
/* ---- cupons e ganhos dos criadores ---- */
function wsCoupons() {
  var X = WS.x,
    cp = X.cp,
    cat = (WS.buy.com && WS.buy.com.catalog) || { plans: [], packs: [] };
  var sc = [
    ['all', 'Tudo (planos e pacotes)'],
    ['plans', 'Só planos'],
    ['packs', 'Só pacotes de moedas'],
  ]
    .concat(
      cat.plans.map(function (p) {
        return [p.id, 'Plano: ' + p.name];
      }),
    )
    .concat(
      cat.packs.map(function (p) {
        return [p.id, 'Pacote: ' + p.name];
      }),
    );
  var form =
    '<div class="wcard"><div class="wch"><h3>Novo cupom</h3></div><div class="wpb"><div class="wcpf">' +
    '<div><label class="f">Código</label><input class="in" id="wsCpCode" data-cpk="code" maxlength="20" value="' +
    esc(cp.code) +
    '" placeholder="Ex.: BEMVINDO10" style="text-transform:uppercase" autocomplete="off"></div>' +
    '<div><label class="f">Tipo</label><select class="in" id="wsCpKind" data-cpk="kind"><option value="percent"' +
    (cp.kind === 'percent' ? ' selected' : '') +
    '>Desconto (%) no preço</option><option value="bonus"' +
    (cp.kind === 'bonus' ? ' selected' : '') +
    '>Bônus (%) de moedas</option></select></div>' +
    '<div><label class="f">Valor (%)</label><input class="in" id="wsCpVal" data-cpk="value" type="number" min="1" max="90" value="' +
    esc(cp.value) +
    '"></div>' +
    '<div><label class="f">Vale para</label><select class="in" id="wsCpScope" data-cpk="scope">' +
    sc
      .map(function (o) {
        return '<option value="' + esc(o[0]) + '"' + (cp.scope === o[0] ? ' selected' : '') + '>' + esc(o[1]) + '</option>';
      })
      .join('') +
    '</select></div>' +
    '<div><label class="f">Limite de usos (0 = sem limite)</label><input class="in" id="wsCpMax" data-cpk="max" type="number" min="0" value="' +
    esc(cp.max) +
    '" placeholder="0"></div>' +
    '<div><label class="f">Válido até (opcional)</label><input class="in" id="wsCpEnd" data-cpk="end" type="date" value="' +
    esc(cp.end) +
    '"></div></div>' +
    '<div class="wact" style="margin-top:8px"><button class="btn sm" data-a="w_cpnew">Criar cupom</button></div><span class="mut">Cada jogador usa o mesmo cupom uma vez. Valores de teste: nada é cobrado de verdade ainda.</span></div></div>';
  var rows = X.coupons
    .map(function (c) {
      var sName = { all: 'Tudo', plans: 'Planos', packs: 'Pacotes' }[c.scope] || c.scope;
      return (
        '<tr class="' +
        (c.active ? '' : 'wdim') +
        '"><td><b>' +
        esc(c.code) +
        '</b></td><td>' +
        (c.kind === 'percent' ? c.value + '% de desconto' : '+' + c.value + '% de moedas') +
        '</td><td>' +
        esc(sName) +
        '</td><td class="num">' +
        c.used +
        (c.max_uses ? ' / ' + c.max_uses : '') +
        '</td><td class="mut">' +
        (c.ends_at ? wsDate(c.ends_at) : 'sem prazo') +
        '</td><td><button class="btn ghost sm" data-a="w_cptog" data-v="' +
        esc(c.code) +
        '">' +
        (c.active ? 'Desativar' : 'Reativar') +
        '</button></td></tr>'
      );
    })
    .join('');
  return (
    form +
    '<div class="wcard wfill"><div class="wscroll"><table class="wt"><thead><tr><th>Código</th><th>Benefício</th><th>Vale para</th><th class="num">Usos</th><th>Prazo</th><th></th></tr></thead><tbody>' +
    (rows || '<tr><td colspan="6"><div class="wempty">Nenhum cupom ainda.</div></td></tr>') +
    '</tbody></table></div></div>'
  );
}
function wsCreators() {
  var rows = WS.x.creators
    .map(function (c) {
      return (
        '<tr class="wrow" data-a="w_uopen2" data-v="' +
        c.id +
        '"><td><b>' +
        esc(c.name) +
        '</b></td><td class="num">' +
        c.games +
        '</td><td class="num">' +
        c.sales +
        '</td><td class="num">' +
        c.buyers +
        '</td><td class="num"><b>' +
        c.earned +
        '</b> moedas</td><td class="mut">' +
        wsDT(c.last_at) +
        '</td></tr>'
      );
    })
    .join('');
  return (
    '<div class="wnote">Ganho dos criadores com jogos pagos (70% de cada venda). Estornos já saem da conta. O saque em dinheiro entra quando houver pagamento real.</div><div class="wcard wfill"><div class="wscroll"><table class="wt"><thead><tr><th>Criador</th><th class="num">Jogos</th><th class="num">Vendas</th><th class="num">Compradores</th><th class="num">Ganho</th><th>Última venda</th></tr></thead><tbody>' +
    (rows || '<tr><td colspan="6"><div class="wempty">Nenhuma venda de jogo pago ainda.</div></td></tr>') +
    '</tbody></table></div></div>'
  );
}
async function wsLoadBuyX(tab) {
  try {
    if (tab === 'coupons') WS.x.coupons = (await api('GET', '/admin/coupons')).coupons;
    if (tab === 'creators') WS.x.creators = (await api('GET', '/admin/creators')).creators;
  } catch (e) {
    toast(e.message);
  }
  wsRender();
}
/* ---- busca global (Ctrl + K) ---- */
function wsKSecs() {
  var a = wsIsAdmin();
  return [
    ['over', 'Visão geral', 1],
    ['users', 'Usuários', wsCan('users')],
    ['mod', 'Moderação', wsCan('content')],
    ['mod:trash', 'Lixeira (desfazer remoções)', wsCan('content')],
    ['rep', 'Denúncias', wsCan('reports')],
    ['audit', 'Auditoria', wsCan('audit')],
    ['buy', 'Compras', wsCan('finance')],
    ['buy:coupons', 'Cupons', a],
    ['buy:creators', 'Ganhos dos criadores', wsCan('finance')],
    ['games', 'Jogos', wsCan('games')],
    ['msg', 'Mensagens', wsCan('msgs')],
    ['sec', 'Segurança e backups', a],
    ['studio', 'Studio', studioOn()],
  ]
    .filter(function (x) {
      return x[2];
    })
    .map(function (x) {
      return { t: 'sec', label: x[1], sub: 'Ir para a seção', v: x[0] };
    });
}
function wsNorm(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
}
function wsKBox() {
  var K = WS.k;
  if (!K.open) return '';
  return (
    '<div class="wmodal wkb"><div class="wbox wkbox"><input class="in" id="wsKq" placeholder="Ir para uma seção ou buscar usuário, jogo…" autocomplete="off"><div class="wkl" id="wsKl">' +
    wsKList() +
    '</div><div class="wkh">↑ ↓ navegar · Enter abrir · Esc fechar</div></div></div>'
  );
}
function wsKList() {
  var K = WS.k;
  if (!K.items.length) return '<div class="wempty" style="padding:16px">Nada encontrado.</div>';
  var ic = { sec: 'grid', user: 'users', game: 'pad' };
  return K.items
    .map(function (it, i) {
      return (
        '<button class="wki' +
        (i === K.idx ? ' on' : '') +
        '" data-a="w_kgo" data-v="' +
        i +
        '">' +
        wi(ic[it.t]) +
        '<span><b>' +
        esc(it.label) +
        '</b><i>' +
        esc(it.sub || '') +
        '</i></span></button>'
      );
    })
    .join('');
}
function wsKBuild() {
  var K = WS.k,
    q = wsNorm(K.q.trim()),
    secs = wsKSecs();
  K.items = (
    q
      ? secs.filter(function (s) {
          return wsNorm(s.label).indexOf(q) >= 0;
        })
      : secs
  ).concat(K.found || []);
  if (K.idx >= K.items.length) K.idx = Math.max(0, K.items.length - 1);
  var l = document.getElementById('wsKl');
  if (l) l.innerHTML = wsKList();
}
function wsKOpen() {
  if (!wsOn()) return;
  WS.k = { open: 1, q: '', items: [], idx: 0, tm: 0, found: [] };
  wsKBuild();
  wsxRender();
}
function wsKClose() {
  WS.k.open = 0;
  wsxRender();
}
async function wsKSearch() {
  var K = WS.k,
    q = K.q.trim();
  K.found = [];
  if (q.length >= 2) {
    var jobs = [];
    if (wsCan('users'))
      jobs.push(
        api('GET', '/admin/users?limit=5&q=' + encodeURIComponent(q))
          .then(function (r) {
            return r.users.map(function (u) {
              return { t: 'user', label: u.name, sub: '#' + (u.uidFmt || u.uid) + ' · ' + WS_ROLE[u.role], v: u.id };
            });
          })
          .catch(function () {
            return [];
          }),
      );
    if (wsCan('games'))
      jobs.push(
        api('GET', '/admin/games/stats?sort=plays&q=' + encodeURIComponent(q))
          .then(function (r) {
            return r.games.slice(0, 5).map(function (g) {
              return { t: 'game', label: g.title, sub: 'Jogo de ' + g.developer, v: g.id };
            });
          })
          .catch(function () {
            return [];
          }),
      );
    var r = await Promise.all(jobs);
    if (WS.k !== K || K.q.trim() !== q) return;
    r.forEach(function (x) {
      K.found = K.found.concat(x);
    });
  }
  wsKBuild();
}
function wsKGo(i) {
  var it = WS.k.items[i];
  if (!it) return;
  wsKClose();
  if (it.t === 'sec') {
    var p = it.v.split(':');
    if (p[0] === 'mod' && p[1]) {
      WS.ct.kind = 'trash';
      WS.ct.user = null;
    }
    if (p[0] === 'buy' && p[1]) WS.buy.tab = p[1];
    wsAct('w_sec', p[0]);
    if (p[0] === 'buy' && p[1]) wsLoadBuyX(p[1]);
  } else if (it.t === 'user') {
    wsAct('w_uopen2', String(it.v));
  } else {
    WS.sec = 'games';
    wsOpenGame(it.v);
    if (!WS.gm.list.length) wsLoad('games');
  }
}
/* ---- alertas: aviso no navegador + selo no título ---- */
function wsNotify(list) {
  try {
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted' && list.length)
      new Notification('Game Platform · painel', {
        body: list
          .map(function (a) {
            return a.text;
          })
          .join('\n'),
      });
  } catch (e) {}
}
function wsPoll() {
  if (!wsIsStaff() || !S.token) return;
  api('GET', '/admin/alerts')
    .then(function (r) {
      var l = r.alerts || [],
        keys = l.map(function (a) {
          return a.text;
        });
      if (WS.x.seen) {
        var fresh = l.filter(function (a) {
          return WS.x.seen.indexOf(a.text) < 0 && a.level !== 'info';
        });
        if (fresh.length) wsNotify(fresh);
      }
      WS.x.seen = keys;
      WS.al.list = l;
      var n = l.filter(function (a) {
        return a.level !== 'info';
      }).length;
      if (!WS.x.title) WS.x.title = document.title.replace(/^\(\d+\)\s*/, '');
      document.title = (n ? '(' + n + ') ' : '') + WS.x.title;
      var ae = document.activeElement;
      if (WS.sec === 'over' && !(ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName))) wsRender();
    })
    .catch(function () {});
}
function wsPollStart() {
  if (!WS.x.pt) {
    WS.x.title = document.title.replace(/^\(\d+\)\s*/, '');
    WS.x.pt = setInterval(wsPoll, 60000);
  }
}
/* ---- ações ---- */
function wsAct4(a, v, t) {
  var X = WS.x;
  switch (a) {
    case 'w_cfno': {
      var c = WS.cf;
      WS.cf = null;
      if (c) c.res(false);
      wsxRender();
      break;
    }
    case 'w_cfre': {
      var c1 = WS.cf;
      if (!c1) break;
      c1.err = '';
      api('POST', '/admin/confirm/request', {})
        .then(function (q) {
          c1.to = q.to || c1.to;
          c1.err = '';
          toast('Código reenviado');
          wsxRender();
        })
        .catch(function (e) {
          c1.err = e.message;
          wsxRender();
        });
      break;
    }
    case 'w_cfok': {
      var c2 = WS.cf,
        inp = document.getElementById('wsCfIn');
      if (!c2 || !inp) break;
      var val = inp.value.trim();
      if (!val) {
        toast(c2.step === 'code' ? 'Digite o código' : 'Digite a senha');
        break;
      }
      api('POST', '/admin/confirm/verify', c2.step === 'code' ? { code: val } : { password: val })
        .then(function (r) {
          S.cTok = r.token;
          S.cExp = r.expires;
          WS.cf = null;
          c2.res(true);
          wsxRender();
        })
        .catch(function (e) {
          c2.err = e.message;
          wsxRender();
        });
      break;
    }
    case 'w_chd':
      X.chd = Number(v);
      api('GET', '/admin/charts?days=' + X.chd)
        .then(function (r) {
          X.charts = r;
          wsRender();
        })
        .catch(function (e) {
          toast(e.message);
        });
      break;
    case 'w_trrest':
      api('POST', '/admin/trash/' + v + '/restore', {})
        .then(function () {
          toast('Restaurado');
          return wsContent(true);
        })
        .then(wsRender)
        .catch(function (e) {
          toast(e.message);
          wsRender();
        });
      break;
    case 'w_perm': {
      var p = v.split(':'),
        id = Number(p[0]),
        cur = (X.pd[id] || (WS.users.det && WS.users.det.id === id ? WS.users.det.perms : []) || []).slice(),
        ix = cur.indexOf(p[1]);
      if (ix >= 0) cur.splice(ix, 1);
      else cur.push(p[1]);
      X.pd[id] = cur;
      wsRender();
      break;
    }
    case 'w_permsave': {
      var uid = Number(v),
        list = X.pd[uid] || (WS.users.det ? WS.users.det.perms : []) || [];
      api('POST', '/admin/users/' + uid + '/perms', { perms: list })
        .then(function () {
          toast('Permissões salvas');
          delete X.pd[uid];
          return wsOpenUser(uid);
        })
        .catch(function (e) {
          toast(e.message);
        });
      break;
    }
    case 'w_klogout': {
      var kid = Number(v),
        who = X.sessions.filter(function (s) {
          return s.id === kid;
        })[0];
      wsAsk({
        title: 'Encerrar sessões de ' + (who ? who.name : 'esta pessoa'),
        body: 'Ela é deslogada de todos os aparelhos agora e precisa entrar de novo com a senha.' + (kid === S.user.id ? ' Isso inclui você.' : ''),
        need: 0,
        ok: 'Encerrar',
        danger: 1,
        run: function () {
          return api('POST', '/admin/users/' + kid + '/logout', {})
            .then(function (r) {
              WS.modal = null;
              toast('Sessões encerradas');
              if (r.self) {
                logout(true);
                return;
              }
              return wsLoadSec().then(wsRender);
            })
            .catch(function (e) {
              toast(e.message);
              wsRender();
            });
        },
      });
      break;
    }
    case 'w_bkrun':
      api('POST', '/admin/backups/run', {})
        .then(function (r) {
          toast('Backup criado');
          X.backups = Object.assign({}, X.backups, { backups: r.backups });
          wsRender();
        })
        .catch(function (e) {
          toast(e.message);
        });
      break;
    case 'w_bkdl':
      wsDownload('/admin/backups/' + encodeURIComponent(v), v);
      break;
    case 'w_acsv':
      wsDownload('/admin/audit.csv', 'auditoria.csv');
      break;
    case 'w_scsv':
      wsDownload('/admin/sales.csv', 'vendas.csv');
      break;
    case 'w_cpnew': {
      var cp = X.cp,
        body = {
          code: cp.code.trim().toUpperCase(),
          kind: cp.kind,
          value: Number(cp.value),
          scope: cp.scope,
          max_uses: Number(cp.max) || 0,
          ends_at: cp.end || '',
        };
      if (body.code.length < 3) {
        toast('Escreva o código do cupom');
        break;
      }
      api('POST', '/admin/coupons', body)
        .then(function () {
          toast('Cupom criado');
          X.cp.code = '';
          return wsLoadBuyX('coupons');
        })
        .catch(function (e) {
          toast(e.message);
        });
      break;
    }
    case 'w_cptog':
      api('POST', '/admin/coupons/' + encodeURIComponent(v) + '/toggle', {})
        .then(function () {
          return wsLoadBuyX('coupons');
        })
        .catch(function (e) {
          toast(e.message);
        });
      break;
    case 'w_notif':
      try {
        Notification.requestPermission().then(function (p) {
          toast(p === 'granted' ? 'Avisos do navegador ativados' : 'Avisos não permitidos');
          wsRender();
        });
      } catch (e) {
        toast('Este navegador não suporta avisos');
      }
      break;
    case 'w_k':
      wsKOpen();
      break;
    case 'w_kgo':
      wsKGo(Number(v));
      break;
    default:
      return false;
  }
  return true;
}
document.addEventListener('input', function (e) {
  var t = e.target;
  if (!t) return;
  if (t.dataset && t.dataset.cpk) {
    WS.x.cp[t.dataset.cpk] = t.value;
    if (t.dataset.cpk === 'kind' && t.value === 'bonus' && WS.x.cp.scope === 'plans') WS.x.cp.scope = 'packs';
  }
  if (t.id === 'wsKq') {
    WS.k.q = t.value;
    WS.k.idx = 0;
    wsKBuild();
    clearTimeout(WS.k.tm);
    WS.k.tm = setTimeout(wsKSearch, 260);
  }
});
document.addEventListener('keydown', function (e) {
  var t = e.target;
  if (WS.cf && e.key === 'Enter' && t && t.id === 'wsCfIn') {
    e.preventDefault();
    wsAct4('w_cfok');
    return;
  }
  if (!wsOn()) return;
  if ((e.ctrlKey || e.metaKey) && String(e.key).toLowerCase() === 'k') {
    e.preventDefault();
    if (WS.k.open) wsKClose();
    else wsKOpen();
    return;
  }
  if (WS.k.open && t && t.id === 'wsKq') {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      WS.k.idx = Math.min(WS.k.items.length - 1, WS.k.idx + 1);
      var l = document.getElementById('wsKl');
      if (l) {
        l.innerHTML = wsKList();
        var on_ = l.querySelector('.on');
        if (on_ && on_.scrollIntoView) on_.scrollIntoView({ block: 'nearest' });
      }
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      WS.k.idx = Math.max(0, WS.k.idx - 1);
      var l2 = document.getElementById('wsKl');
      if (l2) {
        l2.innerHTML = wsKList();
        var o2 = l2.querySelector('.on');
        if (o2 && o2.scrollIntoView) o2.scrollIntoView({ block: 'nearest' });
      }
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      wsKGo(WS.k.idx);
      return;
    }
  }
  if (e.key === 'Escape') {
    if (WS.cf) {
      wsAct4('w_cfno');
      return;
    }
    if (WS.k.open) {
      wsKClose();
      return;
    }
    if (WS.modal) {
      WS.modal = null;
      wsRender();
      return;
    }
    if (WS.sec === 'users' && WS.users.sel !== null) {
      WS.users.sel = null;
      WS.users.det = null;
      wsRender();
      return;
    }
    if (WS.sec === 'games' && WS.gm.sel !== null) {
      WS.gm.sel = null;
      WS.gm.det = null;
      wsRender();
    }
  }
});
document.addEventListener('click', function (e) {
  var t = e.target;
  if (t && t.classList && t.classList.contains('wkb') && t.closest('#wsx')) wsKClose();
});
