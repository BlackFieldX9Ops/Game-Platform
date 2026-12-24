/* ---------- painel: Configurações (identidade, cadastro, moderação, chat, economia, notificações, regras, lançamento) ---------- */
WSI.gear =
  '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1"/>';
WS.cfg = { tab: 'geral', data: null, plat: null, rules: null, defRules: null, reset: null, busy: 0, dirty: 0 };
var CFG_TABS = [
  ['geral', 'Geral'],
  ['signup', 'Cadastro e login'],
  ['mod', 'Moderação'],
  ['chat', 'Chat e comunidade'],
  ['economy', 'Moedas e economia'],
  ['push', 'Notificações'],
  ['studio', 'Studio: categorias e tipos'],
  ['rules', 'Regras e aparelhos'],
  ['launch', 'Lançamento e dados'],
];
var CFG_PLAT = [
  ['name', 'Nome da plataforma', 'text', 40, 'Aparece no topo do app e nas mensagens.'],
  ['tagline', 'Frase de apresentação', 'text', 80, 'Uma linha curta, ex.: Jogue. Crie. Compartilhe.'],
  ['supportEmail', 'E-mail de suporte', 'text', 120, 'Para onde os jogadores escrevem quando precisam de ajuda.'],
  ['termsUrl', 'Link dos termos de uso', 'text', 200, 'Precisa começar com https://'],
  ['privacyUrl', 'Link da política de privacidade', 'text', 200, 'Precisa começar com https://'],
  ['welcome', 'Mensagem de boas-vindas', 'area', 300, 'Mostrada para quem acabou de criar a conta.'],
];
function wsCfgField(f, v, cats) {
  var id = 'wsCf_' + f.key,
    h = f.help ? '<span class="mut wfh">' + esc(f.help) + '</span>' : '';
  if (f.type === 'bool')
    return (
      '<div class="wfield wsw"><label class="wswl"><input type="checkbox" id="' +
      id +
      '"' +
      (v ? ' checked' : '') +
      '><b>' +
      esc(f.label) +
      '</b></label>' +
      h +
      '</div>'
    );
  if (f.type === 'int')
    return (
      '<div class="wfield"><label class="f" for="' +
      id +
      '">' +
      esc(f.label) +
      '</label><input class="in" id="' +
      id +
      '" inputmode="numeric" value="' +
      esc(v) +
      '" autocomplete="off">' +
      h +
      '<span class="mut wfh">De ' +
      f.min +
      ' a ' +
      f.max +
      '</span></div>'
    );
  if (f.type === 'list')
    return (
      '<div class="wfield wide"><label class="f" for="' +
      id +
      '">' +
      esc(f.label) +
      '</label><textarea class="in" id="' +
      id +
      '" rows="5" autocomplete="off" spellcheck="false">' +
      esc((v || []).join('\n')) +
      '</textarea>' +
      h +
      '</div>'
    );
  if (f.type === 'time')
    return (
      '<div class="wfield"><label class="f" for="' +
      id +
      '">' +
      esc(f.label) +
      '</label><input class="in" type="time" id="' +
      id +
      '" value="' +
      esc(v) +
      '">' +
      h +
      '</div>'
    );
  if (f.type === 'cats') {
    var on = {};
    (v || []).forEach(function (k) {
      on[k] = 1;
    });
    return (
      '<div class="wfield wide"><label class="f">' +
      esc(f.label) +
      '</label><div class="wcats">' +
      Object.keys(cats || {})
        .map(function (k) {
          var c = cats[k];
          return (
            '<label class="wcat' +
            (c.locked ? ' lock' : '') +
            '"><input type="checkbox" id="wsCfc_' +
            k +
            '"' +
            (on[k] ? ' checked' : '') +
            (c.locked ? ' disabled' : '') +
            '><span>' +
            esc(c.name) +
            (c.locked ? ' <i>(sempre ligada)</i>' : '') +
            '</span></label>'
          );
        })
        .join('') +
      '</div>' +
      h +
      '</div>'
    );
  }
  return (
    '<div class="wfield wide"><label class="f" for="' +
    id +
    '">' +
    esc(f.label) +
    '</label><input class="in" id="' +
    id +
    '" maxlength="' +
    f.max +
    '" value="' +
    esc(v) +
    '" autocomplete="off">' +
    h +
    '</div>'
  );
}
function wsCfgGroup(gid) {
  var D = WS.cfg.data,
    g = D.groups.filter(function (x) {
      return x.id === gid;
    })[0];
  if (!g) return '';
  var fs = D.fields.filter(function (f) {
    return f.group === gid;
  });
  var bools = fs.filter(function (f) {
      return f.type === 'bool';
    }),
    rest = fs.filter(function (f) {
      return f.type !== 'bool';
    });
  return (
    '<div class="wcard"><div class="wch"><h3>' +
    esc(g.name) +
    '</h3></div><div class="wpb"><p class="mut" style="margin:0 0 10px">' +
    esc(g.desc) +
    '</p><div class="wfgrid">' +
    bools
      .concat(rest)
      .map(function (f) {
        return wsCfgField(f, D.values[f.key], D.cats);
      })
      .join('') +
    '</div></div></div>'
  );
}
function wsCfgSaveBar(label) {
  return (
    '<div class="wact" style="margin-top:12px"><button class="btn" data-a="w_cfgsave">' +
    (label || 'Salvar alterações') +
    '</button><span class="mut">Cada mudança fica registrada na Auditoria, com o valor de antes e o de depois.</span></div>'
  );
}
function wsCfgGeral() {
  var P = WS.cfg.plat;
  return (
    '<div class="wcfg2"><div class="wcard"><div class="wch"><h3>Identidade da plataforma</h3></div><div class="wpb"><div class="wfgrid">' +
    CFG_PLAT.map(function (f) {
      var id = 'wsPl_' + f[0];
      return (
        '<div class="wfield' +
        (f[2] === 'area' ? ' wide' : '') +
        '"><label class="f" for="' +
        id +
        '">' +
        f[1] +
        '</label>' +
        (f[2] === 'area'
          ? '<textarea class="in" id="' + id + '" rows="3" maxlength="' + f[3] + '">' + esc(P[f[0]] || '') + '</textarea>'
          : '<input class="in" id="' + id + '" maxlength="' + f[3] + '" value="' + esc(P[f[0]] || '') + '" autocomplete="off">') +
        '<span class="mut wfh">' +
        f[4] +
        '</span></div>'
      );
    }).join('') +
    '</div></div></div>' +
    wsCfgGroup('app') +
    '</div>' +
    wsCfgSaveBar()
  );
}
/* regras e aparelhos */
function wsRuCollect() {
  var R = WS.cfg.rules;
  if (!R) return;
  var g = function (id) {
    var e = document.getElementById(id);
    return e ? e.value : null;
  };
  var i = g('wsRu_intro');
  if (i !== null) R.intro = i;
  R.sections.forEach(function (s, k) {
    var t = g('wsRs_t_' + k),
      b = g('wsRs_b_' + k);
    if (t !== null) s.title = t;
    if (b !== null) s.body = b;
  });
  R.devices.forEach(function (d, k) {
    ['n', 'r', 'c', 'o'].forEach(function (p) {
      var v = g('wsRd_' + p + '_' + k);
      if (v !== null) d[{ n: 'name', r: 'req', c: 'rec', o: 'note' }[p]] = v;
    });
  });
}
function wsCfgRules() {
  var R = WS.cfg.rules;
  var secs = R.sections
    .map(function (s, k) {
      return (
        '<div class="wrule"><div class="wrh"><b>Regra ' +
        (k + 1) +
        '</b><span><button class="btn ghost sm" data-a="w_rsup" data-v="' +
        k +
        '"' +
        (k ? '' : ' disabled') +
        '>↑</button><button class="btn ghost sm" data-a="w_rsdn" data-v="' +
        k +
        '"' +
        (k < R.sections.length - 1 ? '' : ' disabled') +
        '>↓</button><button class="btn ghost sm danger" data-a="w_rsdel" data-v="' +
        k +
        '">Remover</button></span></div>' +
        '<input class="in" id="wsRs_t_' +
        k +
        '" maxlength="60" value="' +
        esc(s.title) +
        '" placeholder="Título" autocomplete="off"><textarea class="in" id="wsRs_b_' +
        k +
        '" rows="3" maxlength="1200" placeholder="Texto da regra">' +
        esc(s.body) +
        '</textarea></div>'
      );
    })
    .join('');
  var devs = R.devices
    .map(function (d, k) {
      return (
        '<div class="wrule"><div class="wrh"><b>Requisito ' +
        (k + 1) +
        '</b><button class="btn ghost sm danger" data-a="w_rddel" data-v="' +
        k +
        '">Remover</button></div><input class="in" id="wsRd_n_' +
        k +
        '" maxlength="40" value="' +
        esc(d.name) +
        '" placeholder="Item (ex.: Android)" autocomplete="off"><div class="wpair"><div><label class="f">Mínimo</label><input class="in" id="wsRd_r_' +
        k +
        '" maxlength="100" value="' +
        esc(d.req) +
        '" autocomplete="off"></div><div><label class="f">Recomendado</label><input class="in" id="wsRd_c_' +
        k +
        '" maxlength="100" value="' +
        esc(d.rec) +
        '" autocomplete="off"></div></div><label class="f">Observação</label><textarea class="in" id="wsRd_o_' +
        k +
        '" rows="2" maxlength="240">' +
        esc(d.note) +
        '</textarea></div>'
      );
    })
    .join('');
  return (
    '<div class="wnote">Isto é o que os jogadores veem em <b>Configurações → Regras e requisitos</b>, no celular e no computador. Salve para publicar.' +
    (R.updated_at ? ' Última edição: ' + wsDT(String(R.updated_at).replace('T', ' ')) : ' Texto padrão ainda não editado.') +
    '</div>' +
    '<div class="wcfg2"><div class="wcard"><div class="wch"><h3>Regras de uso</h3><button class="btn ghost sm" data-a="w_rsadd"' +
    (R.sections.length >= 20 ? ' disabled' : '') +
    '>+ Nova regra</button></div><div class="wpb">' +
    '<label class="f" for="wsRu_intro">Texto de abertura</label><textarea class="in" id="wsRu_intro" rows="2" maxlength="400">' +
    esc(R.intro) +
    '</textarea>' +
    secs +
    '</div></div>' +
    '<div class="wcard"><div class="wch"><h3>Requisitos do aparelho</h3><button class="btn ghost sm" data-a="w_rdadd"' +
    (R.devices.length >= 20 ? ' disabled' : '') +
    '>+ Nova linha</button></div><div class="wpb">' +
    devs +
    '' +
    '<p class="mut" style="margin:10px 0 0">Android 7.0 (API 24) é o mínimo real do aplicativo instalado. Mantenha essa informação em dia ao mudar a versão mínima.</p></div></div></div>' +
    '<div class="wact" style="margin-top:12px"><button class="btn" data-a="w_rsave">Publicar regras e requisitos</button><button class="btn ghost" data-a="w_rreset">Restaurar o texto padrão</button></div>'
  );
}
/* lançamento e formatação */
function wsCfgLaunch() {
  var Z = WS.cfg.reset;
  if (!Z) return '<div class="wempty">Carregando…</div>';
  var L = Z.launched,
    dt = L ? wsDate(String(L.at || '')) : '';
  var sc = Object.keys(Z.scopes)
    .map(function (k) {
      var s = Z.scopes[k];
      return (
        '<label class="wscope"><input type="checkbox" id="wsRz_' +
        k +
        '"' +
        (k !== 'audit' ? ' checked' : '') +
        (L ? ' disabled' : '') +
        '><span><b>' +
        esc(s.name) +
        '</b> <i class="wchip">' +
        wsFmtN(s.rows) +
        ' registro(s)</i><em>' +
        esc(s.desc) +
        '</em></span></label>'
      );
    })
    .join('');
  var reset = L
    ? '<div class="wnote wwarn">A plataforma foi lançada em <b>' +
      dt +
      '</b>' +
      (L.by ? ' por ' + esc(L.by) : '') +
      '. A formatação ficou desativada para sempre e não pode ser religada por aqui.</div>'
    : '<p class="mut" style="margin:0 0 10px">Use antes do lançamento para zerar compras e atividades de teste. Um <b>backup é feito automaticamente</b> antes de apagar. Contas, jogos, amizades e configurações não são tocados.</p><div class="wscopes">' +
      sc +
      '</div>' +
      '<div class="wpair" style="margin-top:12px"><div><label class="f" for="wsRzPass">Sua senha de administrador</label><input class="in" id="wsRzPass" type="password" autocomplete="current-password"></div><div><label class="f" for="wsRzPhr">Digite exatamente: <b>' +
      esc(Z.phrase) +
      '</b></label><input class="in" id="wsRzPhr" autocomplete="off" placeholder="' +
      esc(Z.phrase) +
      '"></div></div>' +
      '<div class="wact" style="margin-top:12px"><button class="btn danger" data-a="w_rzgo">Formatar o que está marcado</button></div>';
  var launch = L
    ? '<div class="wnote">Lançada. A partir de agora compras e atividade são de verdade.</div>'
    : '<p class="mut" style="margin:0 0 10px">Quando tudo estiver pronto, marque a plataforma como <b>lançada</b>. Isso desliga a formatação para sempre. Faça a última formatação antes.</p>' +
      '<div class="wpair"><div><label class="f" for="wsLcPass">Sua senha de administrador</label><input class="in" id="wsLcPass" type="password" autocomplete="current-password"></div><div><label class="f" for="wsLcPhr">Digite exatamente: <b>LANÇAR</b></label><input class="in" id="wsLcPhr" autocomplete="off" placeholder="LANÇAR"></div></div>' +
      '<div class="wact" style="margin-top:12px"><button class="btn danger" data-a="w_lcgo">Lançar a plataforma</button></div>';
  return (
    '<div class="wcfg2"><div class="wcard"><div class="wch"><h3>Formatar compras e atividade</h3>' +
    (L ? '<span class="wchip suspended">desativado</span>' : '<span class="wchip active">disponível</span>') +
    '</div><div class="wpb">' +
    reset +
    '</div></div>' +
    '<div class="wcard"><div class="wch"><h3>Lançamento global</h3>' +
    (L ? '<span class="wchip active">lançada</span>' : '<span class="wchip">ainda não lançada</span>') +
    '</div><div class="wpb">' +
    launch +
    '</div></div></div>'
  );
}
function wsStList(kind, list, ph, hint) {
  return (
    '<div class="wcard"><div class="wch"><h3>' +
    (kind === 'cat' ? 'Categorias dos jogos' : 'Tipos de projeto') +
    '</h3><span class="wchip">' +
    list.length +
    '</span></div><div class="wpb">' +
    '<p class="note" style="margin:0 0 10px">' +
    hint +
    '</p>' +
    '<div class="wchips">' +
    list
      .map(function (n) {
        return (
          '<span class="wcatc">' +
          esc(n) +
          '<button class="ib sm" data-a="w_strm" data-v="' +
          kind +
          ':' +
          esc(n) +
          '" aria-label="Remover ' +
          esc(n) +
          '">×</button></span>'
        );
      })
      .join('') +
    '</div>' +
    '<div class="catrow" style="margin-top:12px"><input class="in" id="wsSt_' +
    kind +
    '" placeholder="' +
    ph +
    '" maxlength="24" autocomplete="off"><button class="btn" data-a="w_stadd" data-v="' +
    kind +
    '">Adicionar</button></div></div></div>'
  );
}
function wsCfgStudio() {
  return (
    '<div class="wcfg2">' +
    wsStList(
      'cat',
      catNames(),
      'Ex.: Battle Royale',
      'Aparecem para quem cria um jogo no Studio e como filtro na Loja. Jogos que já usam uma categoria removida continuam funcionando. De 2 a 40, até 24 letras cada.',
    ) +
    wsStList('kind', kindNames(), 'Ex.: Aplicativo', 'Diz o que está sendo lançado: um jogo, um aplicativo, uma engine… De 1 a 10 tipos.') +
    '</div><div class="wact" style="margin-top:12px"><button class="btn ghost" data-a="w_stdef">Restaurar categorias e tipos padrão</button></div>' +
    '<div class="wnote">Dimensão do jogo (2D, 3D ou Misto) é fixa e aparece no Studio ao lado do tipo.</div>'
  );
}
function wsCfg() {
  var C = WS.cfg;
  var tabs =
    '<div class="wtabs wtabsw">' +
    CFG_TABS.map(function (t) {
      return '<button class="wtab' + (C.tab === t[0] ? ' on' : '') + '" data-a="w_cftab" data-v="' + t[0] + '">' + t[1] + '</button>';
    }).join('') +
    '</div>';
  if (!C.data || !C.plat || !C.rules) return tabs + '<div class="wempty">' + (C.busy ? 'Carregando…' : 'Não foi possível carregar.') + '</div>';
  var body;
  if (C.tab === 'geral') body = wsCfgGeral();
  else if (C.tab === 'studio') body = wsCfgStudio();
  else if (C.tab === 'rules') body = wsCfgRules();
  else if (C.tab === 'launch') body = wsCfgLaunch();
  else
    body =
      '<div class="wcol1">' +
      wsCfgGroup(C.tab) +
      '</div>' +
      (C.tab === 'push'
        ? '<div class="wnote">Cada pessoa ainda escolhe as próprias preferências em Configurações → Notificações. Estes são os limites e padrões da plataforma.</div>'
        : '') +
      wsCfgSaveBar();
  return tabs + '<div class="wcfgbody">' + body + '</div>';
}
async function wsLoadCfg() {
  var C = WS.cfg;
  C.busy = 1;
  wsRender();
  try {
    var r = await Promise.all([api('GET', '/admin/config'), api('GET', '/admin/platform'), api('GET', '/admin/reset'), api('GET', '/kinds')]);
    C.data = r[0];
    C.plat = r[1].platform;
    C.rules = JSON.parse(JSON.stringify(r[1].rules));
    C.defRules = r[1].defaults.rules;
    C.reset = r[2];
    S.srvKinds = r[3].kinds;
  } catch (e) {
    toast(e.message);
  }
  C.busy = 0;
  wsRender();
}
function wsCfgRead(gids) {
  var D = WS.cfg.data,
    body = {},
    bad = '';
  D.fields
    .filter(function (f) {
      return gids.indexOf(f.group) >= 0;
    })
    .forEach(function (f) {
      if (f.type === 'cats') {
        body[f.key] = Object.keys(D.cats).filter(function (k) {
          var e = document.getElementById('wsCfc_' + k);
          return e && e.checked && !D.cats[k].locked;
        });
        return;
      }
      var e = document.getElementById('wsCf_' + f.key);
      if (!e) return;
      if (f.type === 'bool') body[f.key] = e.checked;
      else if (f.type === 'int') {
        var n = Number(String(e.value).trim());
        if (e.value.trim() === '' || !Number.isInteger(n) || n < f.min || n > f.max) {
          bad = bad || f.label + ': use um número de ' + f.min + ' a ' + f.max;
        }
        body[f.key] = n;
      } else body[f.key] = e.value;
    });
  return { body: body, bad: bad };
}
/* links das outras seções para as configurações */
var CFG_LINKS = {
  sec: ['signup', 'Cadastro, senha mínima e e-mails bloqueados'],
  mod: ['mod', 'Palavras proibidas e limites de denúncia'],
  ntf: ['push', 'Categorias, limite diário e horário silencioso padrão'],
  msg: ['push', 'Limites e padrões das notificações'],
  buy: ['economy', 'Bônus diário, boas-vindas, Premium e parte do criador'],
};
function wsBody() {
  var s = WS.sec,
    b;
  if (s === 'cfg' && wsIsAdmin()) return wsCfg();
  b = wsBody0();
  if (s === 'ver' && wsIsAdmin()) b = wsVerHelp() + b;
  if (wsIsAdmin() && CFG_LINKS[s])
    b =
      '<div class="wcfglink"><span>Mais ajustes: <b>' +
      CFG_LINKS[s][1] +
      '</b></span><button class="btn ghost sm" data-a="w_cfgo" data-v="' +
      CFG_LINKS[s][0] +
      '">Abrir em Configurações</button></div>' +
      b;
  return b;
}
function wsAct7(a, v, t) {
  var C = WS.cfg,
    g = function (id) {
      var e = document.getElementById(id);
      return e ? e.value : '';
    };
  switch (a) {
    case 'w_stadd':
    case 'w_strm': {
      var kd = a === 'w_stadd' ? v : v.split(':')[0],
        cur = (kd === 'cat' ? catNames() : kindNames()).slice();
      if (a === 'w_stadd') {
        var nm = g('wsSt_' + kd).trim();
        if (nm.length < 2) {
          toast('Escreva o nome');
          return true;
        }
        if (
          cur.some(function (c) {
            return c.toLowerCase() === nm.toLowerCase();
          })
        ) {
          toast('Esse nome já existe');
          return true;
        }
        cur.push(nm);
      } else {
        var rmn = v.slice(kd.length + 1);
        if (cur.length <= (kd === 'cat' ? 2 : 1)) {
          toast(kd === 'cat' ? 'Mantenha ao menos 2 categorias' : 'Mantenha ao menos 1 tipo');
          return true;
        }
        cur = cur.filter(function (c) {
          return c !== rmn;
        });
      }
      api('PUT', kd === 'cat' ? '/admin/categories' : '/admin/kinds', kd === 'cat' ? { categories: cur } : { kinds: cur })
        .then(function (r) {
          if (kd === 'cat') S.srvCats = r.categories;
          else S.srvKinds = r.kinds;
          toast('Lista atualizada');
          wsRender();
        })
        .catch(function (e) {
          toast(e.message);
        });
      return true;
    }
    case 'w_stdef':
      wsAsk({
        title: 'Restaurar padrão',
        body: 'As categorias e os tipos de projeto voltam à lista original do app. Jogos já publicados não mudam.',
        need: 0,
        ok: 'Restaurar',
        run: function () {
          return api('POST', '/admin/studio-defaults').then(function (r) {
            S.srvCats = r.categories;
            S.srvKinds = r.kinds;
            toast('Listas restauradas');
            wsRender();
          });
        },
      });
      return true;
    case 'w_vhelp':
      WS.verHelp = WS.verHelp === 0 ? 1 : 0;
      wsRender();
      return true;
    case 'w_cfgo':
      WS.sec = 'cfg';
      C.tab = v;
      wsMsgKeep();
      wsRender();
      wsLoadCfg();
      return true;
    case 'w_cftab':
      wsRuCollect();
      C.tab = v;
      wsRender();
      return true;
    case 'w_cfgsave': {
      var gids = C.tab === 'geral' ? ['app'] : [C.tab],
        rd = wsCfgRead(gids);
      if (rd.bad) {
        toast(rd.bad);
        return true;
      }
      var jobs = [api('POST', '/admin/config', rd.body)];
      if (C.tab === 'geral') {
        var pb = {};
        CFG_PLAT.forEach(function (f) {
          pb[f[0]] = g('wsPl_' + f[0]);
        });
        jobs.push(api('POST', '/admin/platform', pb));
      }
      Promise.all(jobs)
        .then(function (r) {
          var un = r.every(function (x) {
            return x.unchanged;
          });
          C.data.values = r[0].values;
          if (r[1]) C.plat = r[1].platform;
          toast(un ? 'Nada mudou' : 'Configurações salvas');
          wsRender();
        })
        .catch(function (e) {
          toast(e.message);
        });
      return true;
    }
    case 'w_rsadd':
      wsRuCollect();
      C.rules.sections.push({ title: '', body: '' });
      wsRender();
      return true;
    case 'w_rsdel':
      wsRuCollect();
      C.rules.sections.splice(Number(v), 1);
      wsRender();
      return true;
    case 'w_rsup':
    case 'w_rsdn': {
      wsRuCollect();
      var i = Number(v),
        j = a === 'w_rsup' ? i - 1 : i + 1,
        S2 = C.rules.sections;
      if (j >= 0 && j < S2.length) {
        var tmp = S2[i];
        S2[i] = S2[j];
        S2[j] = tmp;
      }
      wsRender();
      return true;
    }
    case 'w_rdadd':
      wsRuCollect();
      C.rules.devices.push({ name: '', req: '', rec: '', note: '' });
      wsRender();
      return true;
    case 'w_rddel':
      wsRuCollect();
      C.rules.devices.splice(Number(v), 1);
      wsRender();
      return true;
    case 'w_rsave':
      wsRuCollect();
      api('POST', '/admin/rules', { intro: C.rules.intro, sections: C.rules.sections, devices: C.rules.devices })
        .then(function (r) {
          C.rules = JSON.parse(JSON.stringify(r.rules));
          toast('Regras e requisitos publicados');
          wsRender();
        })
        .catch(function (e) {
          toast(e.message);
        });
      return true;
    case 'w_rreset':
      wsAsk({
        title: 'Restaurar o texto padrão',
        body: 'As regras e os requisitos voltam ao texto original do app. O que você escreveu se perde.',
        need: 0,
        ok: 'Restaurar',
        danger: 1,
        run: function () {
          return api('POST', '/admin/rules', { reset: true })
            .then(function (r) {
              C.rules = JSON.parse(JSON.stringify(r.rules));
              WS.modal = null;
              toast('Texto padrão restaurado');
            })
            .catch(function (e) {
              toast(e.message);
            })
            .then(wsRender);
        },
      });
      return true;
    case 'w_rzgo': {
      var Z = C.reset,
        sel = Object.keys(Z.scopes).filter(function (k) {
          var e = document.getElementById('wsRz_' + k);
          return e && e.checked;
        }),
        pw = g('wsRzPass'),
        ph = g('wsRzPhr');
      if (!sel.length) {
        toast('Marque o que será apagado');
        return true;
      }
      if (!pw) {
        toast('Digite sua senha');
        return true;
      }
      if (ph.trim() !== Z.phrase) {
        toast('Digite exatamente: ' + Z.phrase);
        return true;
      }
      wsAsk({
        title: 'Formatar agora?',
        body:
          'Vai apagar: ' +
          sel
            .map(function (k) {
              return Z.scopes[k].name;
            })
            .join(', ') +
          '. É feito um backup antes. Não dá para desfazer sem restaurar esse backup.',
        need: 0,
        ok: 'Formatar',
        danger: 1,
        run: function () {
          return api('POST', '/admin/reset', { scopes: sel, password: pw, phrase: ph })
            .then(function (r) {
              WS.modal = null;
              Z.scopes = r.scopes;
              WS.loaded = {};
              toast('Formatado. Backup: ' + r.backup);
            })
            .catch(function (e) {
              WS.modal = null;
              toast(e.message);
            })
            .then(wsRender);
        },
      });
      return true;
    }
    case 'w_lcgo': {
      var lp = g('wsLcPass'),
        lh = g('wsLcPhr');
      if (!lp) {
        toast('Digite sua senha');
        return true;
      }
      if (lh.trim() !== 'LANÇAR') {
        toast('Digite exatamente: LANÇAR');
        return true;
      }
      wsAsk({
        title: 'Lançar a plataforma?',
        body: 'Isso desliga a formatação para sempre. Compras e atividades passam a ser de verdade e não poderão mais ser zeradas por aqui.',
        need: 0,
        ok: 'Lançar',
        danger: 1,
        run: function () {
          return api('POST', '/admin/launch', { password: lp, phrase: lh })
            .then(function (r) {
              WS.modal = null;
              C.reset.launched = r.launched;
              toast('Plataforma lançada');
            })
            .catch(function (e) {
              WS.modal = null;
              toast(e.message);
            })
            .then(wsRender);
        },
      });
      return true;
    }
  }
  return false;
}

function wsVerHelp() {
  var open = WS.verHelp !== 0;
  return (
    '<div class="wcard wvh"><div class="wch"><h3>Como usar esta tela</h3><button class="btn ghost sm" data-a="w_vhelp">' +
    (open ? 'Esconder' : 'Mostrar') +
    '</button></div>' +
    (open
      ? '<div class="wpb"><ol class="wol">' +
        '<li><b>Quando o GitHub termina de gerar o APK</b> (aba Actions → Gerar APK, bolinha verde), clique em <b>Buscar do GitHub e publicar</b>. O número da build, o link e o SHA-256 vêm sozinhos.</li>' +
        '<li><b>Atualização obrigatória</b> trava o app antigo até a pessoa atualizar. Use só quando a versão antiga quebra algo. Sem isso, o jogador recebe um aviso e atualiza quando quiser.</li>' +
        '<li><b>Build mínima</b> é o número abaixo do qual o app é bloqueado. Deixe 0 enquanto não precisar bloquear ninguém.</li>' +
        '<li><b>Interface remota</b> troca só a parte visual (telas, textos, cores) sem reinstalar o APK. Mudanças de permissão, ícone ou código nativo sempre precisam de APK novo, e é para isso que serve o campo "Interface exige APK a partir da build".</li>' +
        '<li><b>Verificar a cada</b> define de quantos em quantos minutos o app pergunta ao servidor se há novidade. Pouco tempo atualiza mais rápido, muito tempo gasta menos bateria e dados.</li>' +
        '<li>Os quadros <b>Histórico</b> e <b>Atividade dos aparelhos</b> mostram quem baixou, instalou ou falhou. Uma versão pode ser <b>retirada</b> se der problema.</li></ol></div>'
      : '') +
    '</div>'
  );
}
