/* ---------- contas: Google, recuperar senha, verificar e-mail, progresso entre aparelhos ---------- */
var SYNCK = { gp_mis: 1, gp_tm: 1, gp_pc: 1, gp_saves: 1, gp_xp: 1, gp_plays: 1 };
var syncT = 0;
window.gpSyncNow = function () {
  return syncPush();
};
function syncSoon() {
  if (!S || !S.token) return;
  clearTimeout(syncT);
  syncT = setTimeout(syncPush, 4000);
}
function progLocal() {
  var o = {};
  Object.keys(SYNCK).forEach(function (k) {
    var v = localStorage.getItem(k);
    if (v !== null) o[k] = v;
  });
  return o;
}
function progScore(o) {
  var n = 0;
  try {
    n += (+JSON.parse(o.gp_xp || '0') || 0) + (+JSON.parse(o.gp_plays || '0') || 0);
  } catch (e) {}
  try {
    n += Object.keys(JSON.parse(o.gp_pc || '{}')).length;
  } catch (e) {}
  return n;
}
async function syncPush() {
  if (!on()) return;
  try {
    var r = await api('PUT', '/me/progress', { data: progLocal() });
    if (r && r.updated_at) sv('gp_syncts', r.updated_at);
  } catch (e) {}
}
async function syncPull() {
  if (!on()) return;
  try {
    var r = await api('GET', '/me/progress'),
      ts = ld('gp_syncts', '');
    if (!r.data) {
      await syncPush();
      return;
    }
    var loc = progLocal(),
      useServer = ts ? r.updated_at > ts : progScore(r.data) >= progScore(loc);
    if (useServer) {
      var diff = Object.keys(r.data).some(function (k) {
        return SYNCK[k] && localStorage.getItem(k) !== r.data[k];
      });
      sv('gp_syncts', r.updated_at);
      if (diff) {
        Object.keys(r.data).forEach(function (k) {
          if (SYNCK[k])
            try {
              localStorage.setItem(k, r.data[k]);
            } catch (e) {}
        });
        toast('Progresso trazido da sua conta');
        setTimeout(function () {
          location.reload();
        }, 600);
      }
    } else await syncPush();
  } catch (e) {}
}
async function loadAuthCfg() {
  S.acfg = S.acfg || { google: false, mail: false };
  try {
    var c = await api('GET', '/auth/config');
    S.acfg = c;
    if (S.sub === 'auth' || S.sub === 'settings') render(true);
  } catch (e) {}
}
function googleGo() {
  var u = base() + '/api/auth/google/start' + (native() ? '?app=1' : '');
  if (native() && window.GPNative.openUrl) {
    openUrl(u);
  } else {
    location.href = u;
  }
}
async function authCode(code) {
  try {
    await probe();
    var r = await api('POST', '/auth/exchange', { code: code });
    await enter(r);
    toast('Você entrou com o Google');
  } catch (e) {
    toast(e.message);
  }
}
window.GPAuth = function (c) {
  if (c) authCode(String(c));
};
var AUTH_ERR = {
  link: 'O link de login venceu. Tente de novo.',
  recusado: 'O Google não confirmou o login.',
  google: 'O Google está indisponível agora. Tente em instantes.',
  email: 'Use uma conta Google com e-mail verificado.',
  conta: 'Conta suspensa. Fale com a administração.',
  fechado: 'Os cadastros estão fechados no momento.',
};
function authBoot() {
  var m = /[#&]gpcode=([a-f0-9]+)/.exec(location.hash || ''),
    er = /[#&]gperro=([a-z]+)/.exec(location.hash || '');
  if (er) {
    try {
      history.replaceState(null, '', location.pathname + location.search);
    } catch (e) {}
    toast(AUTH_ERR[er[1]] || 'Não foi possível entrar com o Google');
  }
  if (m) {
    try {
      history.replaceState(null, '', location.pathname + location.search);
    } catch (e) {}
    authCode(m[1]);
    return;
  }
  if (native() && window.GPNative.takeAuth) {
    try {
      var c = window.GPNative.takeAuth();
      if (c) authCode(c);
    } catch (e) {}
  }
}
function forgotView() {
  var f = S.fg || { step: 0, email: '' };
  return (
    subhead('Recuperar senha') +
    (f.step === 0
      ? '<p class="note" style="margin-top:0">Informe o e-mail da conta. Enviaremos um código de 6 dígitos.</p><label class="f" for="fMail">E-mail</label><input class="in" id="fMail" type="email" autocomplete="email" autocapitalize="off" value="' +
        esc(f.email) +
        '"><button class="btn full" style="margin-top:16px" data-a="fsend">Enviar código</button>'
      : '<p class="note" style="margin-top:0">Se existir uma conta com <b>' +
        esc(f.email) +
        '</b>, o código chegou por e-mail. Ele vale 15 minutos.</p><label class="f" for="fCode">Código</label><input class="in" id="fCode" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="000000"><label class="f" for="fPass">Nova senha</label><input class="in" id="fPass" type="password" autocomplete="new-password" placeholder="Mínimo de 8 caracteres"><button class="btn full" style="margin-top:16px" data-a="freset">Trocar senha e entrar</button><button class="btn ghost full" style="margin-top:8px" data-a="fback">Usar outro e-mail</button>') +
    '<button class="btn ghost full" style="margin-top:8px" data-a="authtab" data-v="login">Voltar para entrar</button>'
  );
}
function verifyPanel() {
  if (!on() || S.user.emailVerified !== false) return '';
  var v = S.vf || {};
  return (
    '<div class="panel" style="margin-top:14px"><b>Confirme seu e-mail</b><div class="note">' +
    (v.sent
      ? 'Digite o código de 6 dígitos enviado para ' + esc(S.user.email || 'o seu e-mail') + '.'
      : 'Sua conta ainda não tem o e-mail confirmado. Ele é usado para recuperar a senha.') +
    '</div>' +
    (v.sent
      ? '<input class="in" id="vCode" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="000000" style="margin-top:8px"><div class="dev" style="margin-top:10px"><button class="btn ghost sm" data-a="vsend">Reenviar</button><button class="btn sm" data-a="vgo">Confirmar</button></div>'
      : '<button class="btn sm" style="margin-top:8px" data-a="vsend">Enviar código</button>') +
    '</div>'
  );
}
function authView() {
  if (S.authTab === 'forgot') return forgotView();
  if (S.acfg === undefined) loadAuthCfg();
  var reg = S.authTab === 'reg';
  return (
    subhead(reg ? 'Criar conta' : 'Entrar') +
    (S.srvOk
      ? ''
      : isApp()
        ? '<div class="panel" style="margin-bottom:12px"><b>Sem conexão</b><div class="note">Não consegui falar com o servidor. Confira a internet e tente de novo.</div><button class="btn sm" style="margin-top:8px" data-a="srvretry">Tentar de novo</button></div>'
        : '<div class="panel" style="margin-bottom:12px"><b>Servidor não encontrado</b><div class="note">Informe o endereço do servidor nas configurações para entrar.</div><button class="btn sm" style="margin-top:8px" data-a="sub" data-v="settings">Abrir configurações</button></div>') +
    '<div class="seg"><button data-a="authtab" data-v="login" aria-pressed="' +
    !reg +
    '">Entrar</button><button data-a="authtab" data-v="reg" aria-pressed="' +
    reg +
    '">Criar conta</button></div>' +
    (reg
      ? '<label class="f" for="aName">Nome de jogador</label><input class="in" id="aName" maxlength="20" autocomplete="username" autocapitalize="off" placeholder="Letras, números, _ . e -">'
      : '') +
    '<label class="f" for="aMail">E-mail</label><input class="in" id="aMail" type="email" autocomplete="email" autocapitalize="off">' +
    '<label class="f" for="aPass">Senha</label><input class="in" id="aPass" type="password" autocomplete="' +
    (reg ? 'new-password' : 'current-password') +
    '" placeholder="Mínimo de 8 caracteres">' +
    '<button class="btn full" style="margin-top:16px" data-a="authgo">' +
    (reg ? 'Criar conta' : 'Entrar') +
    '</button>' +
    (reg ? '' : '<button class="btn ghost full" style="margin-top:8px" data-a="authtab" data-v="forgot">Esqueci minha senha</button>') +
    (S.acfg && S.acfg.google
      ? '<div class="note" style="text-align:center;margin:14px 0 6px">ou</div><button class="btn ghost full" data-a="ggo">Continuar com o Google</button>'
      : '') +
    '<p class="note">Os jogos e listas salvos neste aparelho continuam aqui, no modo offline.</p>'
  );
}
function settings() {
  return (
    subhead('Configurações') +
    '<div class="panel" style="margin-top:4px"><div class="f" style="margin-top:0;font-weight:700">Conta e servidor</div>' +
    srvBox() +
    (on()
      ? '<div class="row" style="margin-top:14px"><span>Conectado como <b>' +
        esc(S.user.name) +
        '</b></span><button class="btn ghost sm" data-a="logout">Sair</button></div>'
      : '<button class="btn sm" style="margin-top:14px" data-a="sub" data-v="auth">Entrar ou criar conta</button>') +
    '</div>' +
    verifyPanel() +
    '<div class="panel" style="margin-top:14px;padding-top:2px"><div class="f" style="margin-top:8px;font-weight:700">Tela</div>' +
    sw('Tela cheia automática', 'fs') +
    '<div class="f" style="margin-bottom:6px">Orientação nos jogos</div><div class="seg">' +
    [
      ['auto', 'O jogo decide'],
      ['portrait', 'Sempre em pé'],
      ['landscape', 'Sempre deitado'],
    ]
      .map(function (o) {
        return '<button data-a="ori" data-v="' + o[0] + '" aria-pressed="' + (S.cfg.ori === o[0]) + '">' + o[1] + '</button>';
      })
      .join('') +
    '</div><p class="note">Fora dos jogos o app fica sempre em pé. Ao abrir um jogo, ele gira sozinho para a posição que o jogo pede (retrato ou paisagem). ' +
    (native() ? 'Recursos do Android ativos.' : 'Neste navegador a rotação depende do aparelho.') +
    '</p></div>' +
    (wsIsStaff()
      ? '<div class="panel" style="margin-top:14px"><div class="row"><span><b>Painel de gestão</b><span class="note" style="display:block;margin:2px 0 0">Usuários, moderação, compras, configurações e mais. Funciona no celular e no computador.</span></span><button class="btn ghost sm" data-a="w_enter">Abrir painel</button></div></div>'
      : '') +
    '<div class="panel" style="margin-top:14px;padding-top:2px;padding-bottom:2px">' +
    sw('Som nos jogos', 'sound') +
    sw('Notificações', 'notif') +
    sw('Economia de dados', 'saver') +
    '</div>' +
    '<div class="stack" style="margin-top:14px">' +
    mrow('sliders', 'Aparência e tamanho', 'sub', 'uiprefs') +
    mrow('bell', 'Notificações', 'sub', 'notifprefs') +
    mrow('shield', 'Regras e requisitos', 'sub', 'rules') +
    mrow('folder', 'Pastas dos jogos', 'sub', 'files') +
    (bnAdm() ? mrow('image', 'Banner de boas-vindas', 'sub', 'bned') : '') +
    (bnAdm() ? mrow('star', 'Criar itens da Loja', 'sub', 'sked') : '') +
    (on() ? mrow('user', 'Minha conta e meus dados', 'sub', 'account') : '') +
    mrow('upd', 'Atualização do app', 'sub', 'update', S.upv && S.upv.st === 'new' ? 'Nova' : '') +
    '</div>' +
    updBanner() +
    updPanel() +
    '<dl class="panel kv" style="margin-top:12px"><dt>Idioma</dt><dd>Português (Brasil)</dd><dt>Versão</dt><dd>2.0' +
    (curBuild() ? ' (build ' + curBuild() + ')' : '') +
    '</dd></dl>' +
    '<div class="sec"><h2>Dados deste aparelho</h2></div>' +
    (S.confirmReset
      ? '<div class="panel"><b>Apagar tudo?</b><div class="note">Biblioteca, jogos publicados offline, avaliações, posts e mensagens deste aparelho serão removidos, e você sai da conta. Nada é apagado no servidor.</div><div class="dev" style="margin-top:10px"><button class="btn ghost sm" data-a="resetno">Cancelar</button><button class="btn sm" style="background:var(--bad);border-color:var(--bad)" data-a="resetyes">Apagar tudo</button></div></div>'
      : '<button class="btn ghost full" data-a="reset">Apagar dados do aparelho</button>')
  );
}
function logLocal(a, d) {
  S.logs.unshift({ a: a, d: d || '', t: nowSql(), who: myName() });
  S.logs = S.logs.slice(0, 60);
  save('logs');
}
function agQuery() {
  var f = S.agf,
    q = [];
  if (f.creator !== 'all') q.push('creator=' + f.creator);
  if (f.status !== 'all') q.push('status=' + f.status);
  if (f.q) q.push('q=' + encodeURIComponent(f.q));
  if (f.owner) q.push('owner=' + f.owner);
  return q.length ? '?' + q.join('&') : '';
}
async function loadAdmin() {
  var turn = (loadAdmin.n = (loadAdmin.n || 0) + 1); // resposta atrasada de um filtro antigo não substitui a nova
  try {
    var r = await Promise.all([
      api('GET', '/admin/overview'),
      api('GET', '/admin/reports'),
      api('GET', '/admin/users'),
      api('GET', '/admin/games' + agQuery()),
      api('GET', '/admin/logs'),
    ]);
    if (turn !== loadAdmin.n) return;
    S.radmin = { ov: r[0], reports: r[1].reports, users: r[2].users, games: r[3].games, logs: r[4].logs };
    render(true);
  } catch (e) {
    toast(e.message);
  }
}
function admVM() {
  if (on()) {
    var a = S.radmin;
    return {
      demo: 0,
      ov: a.ov,
      reports: a.reports.map(function (m) {
        return {
          t: { game: 'Jogo', post: 'Post', user: 'Jogador' }[m.target_type] + ' · ' + (m.target_title || '#' + m.target_id),
          m: m.reason,
          by: m.reporter,
          a: 'há ' + (rel(m.created_at) || 'pouco'),
          ok: 'repres',
          okv: m.id + ':dismiss',
          rm: 'repres',
          rmv: m.id + ':remove',
        };
      }),
      users: a.users.map(function (u) {
        var sus = u.status !== 'active';
        return {
          id: u.id,
          uid: u.uid,
          stu: !!u.studio_until,
          n: u.name,
          e: u.email,
          adm: u.role === 'admin',
          sus: sus,
          me: u.id === S.user.id,
          games: u.games,
          a: 'usertgr',
          v: u.id + ':' + (sus ? 'active' : 'suspended'),
        };
      }),
      games: a.games.map(function (g) {
        return {
          k: String(g.id),
          t: g.title,
          c: g.category,
          d: g.developer,
          p: g.plays,
          f: g.featured,
          ai: g.ai,
          st: g.status,
          vis: g.visibility,
          date: g.created_at,
          ver: g.version,
          rep: g.reports,
          mine: g.mine,
          cover: g.cover || '',
          dim: g.dim,
        };
      }),
      logs: a.logs.map(function (l) {
        return { a: l.action, d: l.detail, who: l.actor, t: 'há ' + (rel(l.created_at) || 'pouco') };
      }),
    };
  }
  var f = S.agf,
    q = (f.q || '').toLowerCase();
  return {
    demo: 1,
    ov: { users: 1, games: allRaw().length, openReports: S.mod.length, plays: S.plays },
    reports: S.mod.map(function (m) {
      return { t: m.t, m: m.m, by: 'Moderação', a: 'há ' + m.a, ok: 'modok', okv: String(m.id), rm: 'modrm', rmv: String(m.id) };
    }),
    users: [],
    games: S.mine
      .filter(function (g) {
        return (
          (f.creator === 'all' || f.creator === 'me' || (f.creator === 'ai' && g.ai)) &&
          !(f.creator === 'ai' && !g.ai) &&
          f.creator !== 'others' &&
          (f.status === 'all' || (g.status || 'published') === f.status) &&
          (!q || g.title.toLowerCase().indexOf(q) > -1)
        );
      })
      .map(function (g) {
        return {
          k: g.id,
          t: g.title,
          c: g.cat,
          d: S.name,
          p: S.pc[g.id] || 0,
          f: !!S.feat[g.id],
          ai: !!g.ai,
          st: g.status || 'published',
          vis: g.vis || 'public',
          date: g.created || '',
          ver: g.ver || '1.0.0',
          rep: 0,
          mine: 1,
          cover: g.cover || '',
          dim: g.dim,
        };
      }),
    logs: S.logs.map(function (l) {
      return { a: l.a, d: l.d, who: l.who, t: 'há ' + (rel(l.t) || 'pouco') };
    }),
  };
}
function agRow(g) {
  var un = g.st === 'unpublished',
    cf = S.gdel === g.k;
  return (
    '<div class="agame"><div class="top"><div class="th">' +
    (g.cover ? '<img src="' + esc(g.cover) + '" alt="" loading="lazy">' : ic(g.dim === '2D' ? 'pad' : 'cube')) +
    '</div><div class="body"><b>' +
    esc(g.t) +
    '</b>' +
    '<div class="note">' +
    (g.mine ? 'Você' : esc(g.d || '')) +
    (g.ai ? ' <span class="badge">IA</span>' : '') +
    ' · ' +
    esc(g.c) +
    (g.date ? ' · ' + esc(String(g.date).slice(0, 10).split('-').reverse().join('/')) : '') +
    '</div>' +
    '<div class="bdg"><span class="badge ' +
    (un ? 'warn' : 'ok') +
    '">' +
    (un ? 'Despublicado' : 'Publicado') +
    '</span>' +
    (g.vis && g.vis !== 'public' ? '<span class="badge">' + visLabel(g.vis) + '</span>' : '') +
    '<span class="badge">v' +
    esc(g.ver || '1.0.0') +
    '</span>' +
    (g.rep ? '<span class="badge bad">' + g.rep + ' denúncia' + (g.rep > 1 ? 's' : '') + '</span>' : '') +
    '</div></div>' +
    '<button class="star-btn" data-a="gfeat" data-v="' +
    esc(g.k) +
    ':' +
    (g.f ? 0 : 1) +
    '" aria-pressed="' +
    !!g.f +
    '" aria-label="' +
    (g.f ? 'Tirar dos destaques' : 'Destacar') +
    ' ' +
    esc(g.t) +
    '"' +
    (un ? ' disabled' : '') +
    '>' +
    ic('star') +
    '</button></div>' +
    '<div class="acts2"><button class="btn sm" data-a="admedit" data-v="' +
    esc(g.k) +
    ':info">' +
    ic('edit') +
    'Editar</button><button class="btn ghost sm" data-a="admedit" data-v="' +
    esc(g.k) +
    ':code">' +
    ic('code') +
    'Modificar</button>' +
    '<button class="btn ghost sm" data-a="admpub" data-v="' +
    esc(g.k) +
    ':' +
    (un ? 'published' : 'unpublished') +
    '">' +
    (un ? 'Publicar' : 'Despublicar') +
    '</button>' +
    (cf
      ? '<button class="btn danger sm" data-a="gdel" data-v="' + esc(g.k) + '">Confirmar</button><button class="btn ghost sm" data-a="gdelx">Cancelar</button>'
      : '<button class="btn dgl sm" data-a="gdel" data-v="' + esc(g.k) + '" aria-label="Excluir ' + esc(g.t) + '">' + ic('trash') + 'Excluir</button>') +
    '</div></div>'
  );
}
function admin() {
  var head = subhead('Administração');
  if (on()) {
    if (S.user.role !== 'admin') return head + '<div class="empty">Esta área é restrita a administradores.</div>';
    if (!S.radmin) return head + '<div class="empty">Carregando…</div>';
  } else return head + '<div class="empty">Entre com a conta de administrador para abrir este painel.</div>';
  var v = admVM(),
    tab = S.atab || 'resumo',
    n = v.reports.length;
  var tabs = [
    ['resumo', 'Resumo', 'grid'],
    ['jogos', 'Jogos', 'pad'],
    ['mod', 'Moderação', 'shield'],
    ['users', 'Usuários', 'users'],
    ['aviso', 'Aviso', 'bell'],
    ['cats', 'Categorias', 'tag'],
    ['logs', 'Logs', 'clock'],
  ];
  var h =
    head +
    '' +
    '<div class="tabs">' +
    tabs
      .map(function (t) {
        return (
          '<button data-a="atab" data-v="' +
          t[0] +
          '" aria-pressed="' +
          (tab === t[0]) +
          '">' +
          ic(t[2]) +
          t[1] +
          (t[0] === 'mod' && n ? '<em>' + n + '</em>' : '') +
          '</button>'
        );
      })
      .join('') +
    '</div>';
  var notif =
    '<div class="panel"><input class="in" id="gMsg" placeholder="Mensagem para todos os usuários" maxlength="120"><button class="btn full" style="margin-top:10px" data-a="gnotif">' +
    ic('bell') +
    'Enviar para todos</button></div>';
  if (tab === 'resumo') {
    h +=
      '<div class="kpis">' +
      '<div class="kpi"><i>' +
      ic('users') +
      '</i><b>' +
      v.ov.users.toLocaleString('pt-BR') +
      '</b><span>Total de usuários</span></div>' +
      '<div class="kpi"><i>' +
      ic('pad') +
      '</i><b>' +
      v.ov.games.toLocaleString('pt-BR') +
      '</b><span>Jogos ativos</span></div>' +
      '<div class="kpi' +
      (v.ov.openReports ? ' alert' : '') +
      '"><i>' +
      ic('flag') +
      '</i><b>' +
      v.ov.openReports +
      '</b><span>Denúncias pendentes</span></div>' +
      '<div class="kpi"><i>' +
      ic('play') +
      '</i><b>' +
      Number(v.ov.plays).toLocaleString('pt-BR') +
      '</b><span>Partidas</span></div></div>' +
      '<div class="sec"><h2>Controle total</h2></div><div class="caps">' +
      [
        ['pad', 'Gerenciar jogos', 'jogos'],
        ['shield', 'Moderar conteúdo', 'mod'],
        ['users', 'Usuários', 'users'],
        ['bell', 'Enviar aviso', 'aviso'],
        ['tag', 'Categorias', 'cats'],
        ['clock', 'Ver logs', 'logs'],
      ]
        .map(function (c) {
          return '<button class="cap" data-a="atab" data-v="' + c[2] + '">' + ic(c[0]) + c[1] + '</button>';
        })
        .join('') +
      '</div>' +
      '<div class="sec"><h2>Notificação global</h2></div>' +
      notif;
  } else if (tab === 'jogos') {
    var f = S.agf,
      gl = v.games,
      nf = gl.filter(function (g) {
        return g.f;
      }).length;
    h +=
      '<div class="sec" style="margin-top:4px"><h2>Jogos e aplicativos</h2><span class="note" style="margin:0">' +
      gl.length +
      ' · ' +
      nf +
      '/8 em destaque</span></div>' +
      '<button class="btn full" data-a="admadd">' +
      ic('plus') +
      'Adicionar jogo</button>' +
      '<div class="f" style="margin-top:14px">Criador</div>' +
      segS(
        [
          ['all', 'Todos'],
          ['me', 'Eu'],
          ['others', 'Outros'],
          ['ai', 'IA'],
        ],
        f.creator,
        'agc',
      ) +
      '<div class="f">Status</div>' +
      segS(
        [
          ['all', 'Todos'],
          ['published', 'Publicados'],
          ['unpublished', 'Despublicados'],
        ],
        f.status,
        'ags',
      ) +
      '<div class="catrow" style="margin-top:10px"><input class="in" id="agq" value="' +
      esc(f.q || '') +
      '" placeholder="Buscar por nome" maxlength="40"><button class="btn ghost" data-a="agsearch">Buscar</button></div>' +
      (f.owner
        ? '<div style="margin-top:10px"><button class="chip" data-a="ugx" aria-pressed="true">Criador: ' +
          esc(f.ownerName || '#' + f.owner) +
          ' ×</button></div>'
        : '') +
      '<p class="note" style="margin:10px 0">Você pode editar, modificar, despublicar e excluir qualquer jogo, de qualquer criador. Jogos destacados aparecem primeiro na Loja e na Início.</p>' +
      (gl.length ? '<div class="list">' + gl.map(agRow).join('') + '</div>' : '<div class="empty">Nenhum jogo encontrado com esses filtros.</div>');
  } else if (tab === 'aviso') {
    h += '<div class="sec" style="margin-top:4px"><h2>Notificação global</h2></div>' + notif;
  } else if (tab === 'mod') {
    h +=
      '<div class="sec" style="margin-top:4px"><h2>Fila de moderação</h2><span class="note" style="margin:0">' +
      n +
      ' pendente' +
      (n === 1 ? '' : 's') +
      '</span></div>' +
      (n
        ? '<div class="list">' +
          v.reports
            .map(function (m) {
              return (
                '<div class="rep"><div class="top"><b>' +
                esc(m.t) +
                '</b><span class="note" style="margin:0">' +
                esc(m.a) +
                '</span></div><div class="note" style="margin:-4px 0 0">Motivo: ' +
                esc(m.m) +
                ' · por ' +
                esc(m.by) +
                '</div><div class="dev"><button class="btn ghost sm" data-a="' +
                m.ok +
                '" data-v="' +
                m.okv +
                '">Manter</button><button class="btn danger sm" data-a="' +
                m.rm +
                '" data-v="' +
                m.rmv +
                '">' +
                ic('trash') +
                'Remover conteúdo</button></div></div>'
              );
            })
            .join('') +
          '</div>'
        : '<div class="empty">Fila vazia. Nada para moderar agora.</div>');
  } else if (tab === 'users') {
    h +=
      '<div class="sec" style="margin-top:4px"><h2>Usuários</h2><span class="note" style="margin:0">' +
      v.users.length +
      '</span></div>' +
      (v.users.length
        ? '<div class="list">' +
          v.users
            .map(function (u) {
              return (
                '<div class="urow"><div class="avatar">' +
                esc((u.n[0] || '?').toUpperCase()) +
                '</div><div class="body"><b>' +
                esc(u.n) +
                (u.adm ? ' <span class="badge">admin</span>' : '') +
                '</b><span class="note">ID #' +
                String(u.uid == null ? '' : u.uid).padStart(3, '0') +
                ' · ' +
                esc(u.e) +
                ' · ' +
                u.games +
                ' jogo' +
                (u.games === 1 ? '' : 's') +
                (u.stu ? ' · Studio' : '') +
                '</span></div><span class="badge' +
                (u.sus ? ' bad' : ' ok') +
                '">' +
                (u.sus ? 'Suspenso' : 'Ativo') +
                '</span></div>' +
                '<div class="acts2 uacts"><button class="btn ghost sm" data-a="ugames" data-v="' +
                u.id +
                ':' +
                esc(u.n) +
                '">' +
                ic('pad') +
                'Ver jogos</button>' +
                (u.adm
                  ? ''
                  : '<button class="btn ghost sm" data-a="ustudio" data-v="' +
                    u.id +
                    ':' +
                    (u.stu ? 0 : 1) +
                    '">' +
                    (u.stu ? 'Tirar Studio' : 'Liberar Studio') +
                    '</button>') +
                (u.me || u.adm
                  ? ''
                  : '<button class="btn ghost sm" data-a="' + u.a + '" data-v="' + u.v + '">' + (u.sus ? 'Reativar' : 'Suspender') + '</button>') +
                '</div>'
              );
            })
            .join('') +
          '</div>'
        : '<div class="empty">Nenhum usuário cadastrado ainda.<br>Os usuários aparecem aqui quando o servidor estiver configurado.</div>');
  } else if (tab === 'cats') {
    var cl = catNames();
    h +=
      '<div class="sec" style="margin-top:4px"><h2>Categorias</h2><span class="note" style="margin:0">' +
      cl.length +
      '</span></div><div class="list">' +
      cl
        .map(function (c) {
          return (
            '<div class="frow"><div class="body"><b>' +
            esc(c) +
            '</b></div><button class="ib sm" data-a="catrm" data-v="' +
            esc(c) +
            '" aria-label="Remover categoria ' +
            esc(c) +
            '">' +
            ic('trash') +
            '</button></div>'
          );
        })
        .join('') +
      '</div>' +
      '<div class="catrow" style="margin-top:10px"><input class="in" id="newCat" placeholder="Nova categoria" maxlength="24"><button class="btn" data-a="catadd">' +
      ic('plus') +
      'Adicionar</button></div><p class="note">Jogos que já usam uma categoria removida continuam na Loja em “Todos”.</p>';
  } else {
    h +=
      '<div class="sec" style="margin-top:4px"><h2>Logs de atividade</h2><span class="note" style="margin:0">últimos ' +
      v.logs.length +
      '</span></div>' +
      (v.logs.length
        ? '<div class="logs">' +
          v.logs
            .map(function (l) {
              return (
                '<div class="logi"><div><b>' +
                esc(l.a) +
                '</b><div class="note">' +
                esc(l.d || '') +
                (l.who ? ' · ' + esc(l.who) : '') +
                '</div></div><time>' +
                esc(l.t) +
                '</time></div>'
              );
            })
            .join('') +
          '</div>'
        : '<div class="empty">Nenhuma atividade registrada ainda.</div>');
  }
  return h;
}
function studioOn() {
  if (S.forceStudio) return true;
  return on() ? !!(S.user.studio || S.user.role === 'admin') : false;
}
function navItems() {
  var a = [
    ['home', 'Início', 'home'],
    ['store', 'Loja', 'store'],
    ['lib', 'Biblioteca', 'lib'],
    ['chat', 'Chat', 'chat'],
  ];
  if (studioOn()) a.push(['studio', 'Studio', 'studio']);
  a.push(['profile', 'Perfil', 'user']);
  return a;
}
function chatBadge() {
  return on() && featOn('chat') ? (S.cun || 0) + (typeof socUnseen === 'function' ? socUnseen() : 0) : 0;
}
function ws0() {
  return false;
}
function render(keep) {
  if (typeof dkSync === 'function') dkSync();
  if (!S.studio) S.studio = newStudio();
  if (typeof wsOn === 'function' && wsOn()) {
    wsShow();
    return;
  }
  if (typeof wsOff === 'function') wsOff();
  if (S.tab === 'studio' && !studioOn()) S.tab = 'home';
  var NV = navItems();
  $('#nav').style.gridTemplateColumns = 'repeat(' + NV.length + ',1fr)';
  $('#nav').innerHTML = NV.map(function (n) {
    var b = n[0] === 'chat' ? chatBadge() : 0;
    return (
      '<button data-a="go" data-v="' +
      n[0] +
      '"' +
      (S.tab === n[0] ? ' aria-current="page"' : '') +
      '>' +
      ic(n[2]) +
      (b ? '<i class="nb">' + (b > 9 ? '9+' : b) + '</i>' : '') +
      '<span>' +
      n[1] +
      '</span></button>'
    );
  }).join('');
  var isA = on() && S.user.role === 'admin',
    ab = $('#admb');
  ab.hidden = !isA;
  ab.innerHTML = ic('shield');
  $('#cfgb').innerHTML = ic('sliders');
  applyTheme();
  var u = unseen();
  $('#bell').innerHTML = ic('bell') + (u ? '<i class="dot">' + u + '</i>' : '');
  var y = view.scrollTop,
    html;
  if (S.detail) {
    var g = find(S.detail);
    html = g ? detail(g) : home();
  } else if (S.sub && !featOn('chat') && SUBTAB[S.sub] === 'chat') html = chatSoon();
  else if (S.sub === 'missions' && !featOn('missions'))
    html = subhead('Missões') + '<div class="soon">' + ic('star') + '<h2>Missões em breve</h2><p>Este recurso está desativado por enquanto.</p></div>';
  else if (S.sub) {
    html = {
      missions: missions,
      community: community,
      space: spaceView,
      cform: cformView,
      chat: chat,
      ach: ach,
      wish: wish,
      settings: settings,
      admin: admin,
      upd: upd,
      auth: authView,
      pay: payView,
      editprof: editprof,
      update: updView,
      uiprefs: uiView,
      notifprefs: npView,
      ranking: rankView,
      account: accountView,
      rules: rulesView,
      files: filesView,
      bned: bnEditor,
      sked: skEditor,
    }[S.sub]();
  } else if (S.tab === 'chat' && !featOn('chat')) html = chatSoon();
  else html = { home: home, store: store, lib: library, studio: studio, profile: profile, chat: community }[S.tab]();
  view.innerHTML =
    (S.maint && !ws0() ? '<div class="warnbar">' + ic('alert') + '<div><b>Em manutenção</b>' + esc(S.maint.msg || 'Voltamos já.') + '</div></div>' : '') +
    offBar() +
    html;
  view.classList.toggle('cm', !!view.querySelector('.chatpg'));
  if (S.sub === 'upd' && !on()) {
    var ch = false;
    updList().forEach(function (x) {
      if (S.seen.indexOf(x.id) < 0) {
        S.seen.push(x.id);
        ch = true;
      }
    });
    if (ch) {
      save('seen');
    }
  }
  view.scrollTop = keep ? y : 0;
  if (S.tab === 'home' && !S.sub && !S.detail) spark();
  if (document.getElementById('sCode')) edSync();
  forceRender();
  var tb = view.querySelector('.tabs'),
    ta = tb && tb.querySelector('[aria-pressed=true]');
  if (ta) tb.scrollLeft = ta.offsetLeft - (tb.clientWidth - ta.offsetWidth) / 2;
}
function edSync() {
  var t = document.getElementById('sCode');
  if (!t) return;
  var n = lineCount(t.value),
    g = document.getElementById('gut'),
    i = document.getElementById('edInfo');
  if (g && g.dataset.n != n) {
    g.textContent = gutText(n);
    g.dataset.n = n;
  }
  if (i) i.textContent = n + (n === 1 ? ' linha · ' : ' linhas · ') + fmtSize(t.value.length);
  var hh = document.getElementById('hl');
  if (hh) {
    hh.innerHTML = t.value.length < 8e4 ? hl(t.value) : esc(t.value) + '\n';
    hh.scrollTop = t.scrollTop;
    hh.scrollLeft = t.scrollLeft;
  }
  if (g) g.scrollTop = t.scrollTop;
}
function spark() {
  var c = $('#hc');
  if (!c) return;
  var x = c.getContext('2d'),
    w = (c.width = c.clientWidth),
    h = (c.height = c.clientHeight),
    pts = [];
  for (var i = 0; i < 46; i++) pts.push([Math.random() * w, Math.random() * h, Math.random() * 1.8 + 0.4]);
  x.fillStyle = '#fff';
  pts.forEach(function (p) {
    x.globalAlpha = 0.35 + p[2] / 3;
    x.beginPath();
    x.arc(p[0], p[1], p[2], 0, 7);
    x.fill();
  });
}

/* ----- missões do criador (aba do Studio) ----- */
function misForm(s) {
  var l = s.mis || [];
  return (
    '<div class="sc"><h3><i>' +
    ic('star') +
    '</i>Missões do jogo<small>' +
    l.length +
    '/8</small></h3><p class="note" style="margin-top:0">Missões exclusivas deste jogo. Quem joga escolhe aceitar e ganha o XP ao cumprir a meta. Sem nenhuma missão sua, o app gera missões padrão.</p>' +
    (l.length
      ? l
          .map(function (m, i) {
            return (
              '<div class="mform"><div class="row" style="gap:8px"><input class="in" data-mi="' +
              i +
              ':t" maxlength="40" placeholder="Nome da missão" value="' +
              esc(m.t || '') +
              '"><button class="ib sm" data-a="midel" data-v="' +
              i +
              '" aria-label="Remover missão">' +
              ic('trash') +
              '</button></div>' +
              '<input class="in" data-mi="' +
              i +
              ':d" maxlength="120" placeholder="Descrição (opcional)" value="' +
              esc(m.d || '') +
              '" style="margin-top:8px">' +
              '<div class="mgrid"><label>Tipo<select class="in" data-mi="' +
              i +
              ':k"><option value="plays"' +
              (m.k !== 'minutes' ? ' selected' : '') +
              '>Partidas</option><option value="minutes"' +
              (m.k === 'minutes' ? ' selected' : '') +
              '>Minutos jogados</option></select></label>' +
              '<label>Meta<input class="in" type="number" min="1" max="9999" inputmode="numeric" data-mi="' +
              i +
              ':goal" value="' +
              esc(m.goal || '') +
              '"></label>' +
              '<label>XP<input class="in" type="number" min="5" max="500" inputmode="numeric" data-mi="' +
              i +
              ':xp" value="' +
              esc(m.xp || '') +
              '"></label></div>' +
              '<label class="tg" style="margin-top:8px"><span>Missão secreta</span><input type="checkbox" data-mi="' +
              i +
              ':secret"' +
              (m.secret ? ' checked' : '') +
              '></label>' +
              (m.secret
                ? '<label class="f" style="margin-top:6px">Aparece depois de quantas partidas?</label><input class="in" type="number" min="1" max="999" inputmode="numeric" data-mi="' +
                  i +
                  ':req" value="' +
                  esc(m.req || 5) +
                  '">'
                : '') +
              '</div>'
            );
          })
          .join('')
      : '<div class="empty" style="margin:10px 0">Nenhuma missão sua ainda.</div>') +
    (l.length < 8 ? '<button class="btn ghost full" data-a="miadd" style="margin-top:10px">' + ic('plus') + 'Adicionar missão</button>' : '') +
    '</div>'
  );
}
function misKeep() {
  var s = S.studio;
  if (!s || !s.mis) return;
  document.querySelectorAll('[data-mi]').forEach(function (e) {
    var p = e.dataset.mi.split(':'),
      m = s.mis[+p[0]];
    if (!m) return;
    if (p[1] === 'secret') m.secret = e.checked ? 1 : 0;
    else if (p[1] === 'goal' || p[1] === 'xp' || p[1] === 'req') m[p[1]] = e.value === '' ? '' : Number(e.value);
    else m[p[1]] = e.value;
  });
}
