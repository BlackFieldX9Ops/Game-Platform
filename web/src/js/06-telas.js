/* ---------- telas ---------- */
function home() {
  if (S.q || S.hcat) {
    var q = (S.q || '').toLowerCase(),
      rs = featFirst(all()).filter(function (g) {
        return (!q || (g.title + ' ' + g.genre + ' ' + (g.cat || '')).toLowerCase().indexOf(q) > -1) && (!S.hcat || g.cat === S.hcat);
      });
    return (
      '<div class="row" style="margin:2px 0 10px"><h1 class="h1s" style="margin:0">' +
      (S.hcat && !q ? esc(S.hcat) : 'Resultados') +
      '</h1>' +
      (S.hcat ? '<button class="chip" data-a="hcatx" aria-pressed="true">' + esc(S.hcat) + ' ×</button>' : '') +
      '</div>' +
      (rs.length ? '<div class="grid">' + rs.map(card).join('') + '</div>' : '<div class="empty">Nenhum jogo encontrado para “' + esc(S.q) + '”.</div>')
    );
  }
  var rel_ = released(),
    free = rel_.filter(function (g) {
      return !gPrice(g) && !gEarly(g);
    }),
    early = rel_.filter(gEarly),
    upd = updatedGames();
  var shelf = function (id, title, list, btn) {
    return uiShow(id) && list.length
      ? '<div class="sec"><h2>' + title + '</h2>' + (btn || '') + '</div><div class="shelf">' + list.map(card).join('') + '</div>'
      : '';
  };
  var playable = rel_.filter(gOwned),
    hot = playable
      .filter(function (g) {
        return +g.dl > 0;
      })
      .sort(function (a, b) {
        return (+b.dl || 0) - (+a.dl || 0);
      })
      .slice(0, 10);
  return (
    updBanner() +
    otaBanner() +
    platNotice() +
    (uiShow('hero') ? heroBlock() : '') +
    shelf('cont', 'Continuar jogando', recentGames()) +
    homeShort() +
    (uiShow('hot') && hot.length > 2
      ? '<div class="sec"><h2>Mais jogados</h2><button data-a="sub" data-v="ranking">Ranking</button></div><div class="shelf num">' +
        hot
          .map(function (g, i) {
            return '<div class="nth"><b>' + (i + 1) + '</b>' + card(g) + '</div>';
          })
          .join('') +
        '</div>'
      : '') +
    (uiShow('cats')
      ? '<div class="sec"><h2>Categorias</h2></div><div class="cats">' +
        CATL()
          .map(function (c) {
            return '<button class="cat" data-a="cat" data-v="' + c[0] + '">' + ic(c[1]) + c[0] + '</button>';
          })
          .join('') +
        '</div>'
      : '') +
    (uiShow('rel')
      ? '<div class="sec" id="lancados"><h2>Jogos lançados</h2></div>' +
        (free.length
          ? '<div class="grid sm">' + featFirst(free).slice(0, 12).map(card).join('') + '</div>'
          : rel_.length
            ? '<div class="empty">Os jogos gratuitos aparecem aqui. Os pagos ficam na Loja.</div>'
            : '<div class="empty">Ainda não há jogos publicados.<br>Seja o primeiro: crie e publique o seu no Game Studio.' +
              (studioOn()
                ? '<div style="margin-top:12px"><button class="btn sm" data-a="go" data-v="studio">' + ic('studio') + 'Criar um jogo</button></div>'
                : '<div style="margin-top:12px"><button class="btn sm" data-a="plans">Ver planos do Studio</button></div>') +
              '</div>')
      : '') +
    (uiShow('upd') && upd.length
      ? '<div class="sec"><h2>Atualizações de jogos</h2></div><div class="list">' +
        upd
          .map(function (g) {
            return (
              '<button class="li upl" data-a="open" data-v="' +
              g.id +
              '">' +
              cover(g) +
              '<div class="body"><b>' +
              esc(g.title) +
              '</b><span class="note">Versão ' +
              esc(g.ver || '') +
              ' · ' +
              esc(rel(g.upd)) +
              '</span>' +
              (g.cfg && g.cfg.notes ? '<span class="unote">' + esc(g.cfg.notes) + '</span>' : '') +
              '</div>' +
              ic('chev', 'chv') +
              '</button>'
            );
          })
          .join('') +
        '</div>'
      : '') +
    shelf('early', 'Acesso antecipado', featFirst(early).slice(0, 8), '<button data-a="sttab" data-v="early">Na Loja</button>') +
    homeShare()
  );
}
/* Últimos jogos abertos neste aparelho, do mais recente para o mais antigo. */
function recentGames() {
  return ld('gp_recent', []).map(find).filter(Boolean).slice(0, 8);
}
function recentAdd(id) {
  if (!id) return;
  sv(
    'gp_recent',
    [id]
      .concat(
        ld('gp_recent', []).filter(function (x) {
          return x !== id;
        }),
      )
      .slice(0, 12),
  );
}
function gPrice(g) {
  return Math.round(Number(g && g.cfg && g.cfg.price)) || 0;
}
function gEarly(g) {
  return !!(g && g.cfg && g.cfg.early);
}
function gOwned(g) {
  return !gPrice(g) || !!S.lib[g.id] || (on() && S.user.role === 'admin') || (on() && g.remote && g.owner === S.user.id) || !g.remote;
}
var THEMES = {
  th_ocean: ['#22d3ee', '#0ea5e9'],
  th_forest: ['#4ade80', '#16a34a'],
  th_rose: ['#f472b6', '#db2777'],
  th_sun: ['#fbbf24', '#ea580c'],
  th_gold: ['#fcd34d', '#d97706'],
};
function applyTheme() {
  var t = on() && THEMES[S.user.theme],
    r = document.documentElement.style;
  if (t) {
    r.setProperty('--accent', t[0]);
    r.setProperty('--accent2', t[1]);
  } else {
    r.removeProperty('--accent');
    r.removeProperty('--accent2');
  }
  try {
    uiAccent(!!t);
  } catch (e) {}
}
function updatedGames() {
  var lim = Date.now() - 30 * 864e5,
    T = function (x) {
      return Date.parse(String(x).replace(' ', 'T') + 'Z');
    };
  return all()
    .filter(function (g) {
      if (!g.remote || !g.upd || !g.created) return false;
      return T(g.upd) - T(g.created) > 120000 && T(g.upd) > lim;
    })
    .sort(function (a, b) {
      return T(b.upd) - T(a.upd);
    })
    .slice(0, 4);
}
function priceBR(c) {
  return 'R$ ' + (c / 100).toFixed(2).replace('.', ',');
}
if (!P.search) P.search = '<circle cx="11" cy="11" r="7"/><path d="m21 21-4-4"/>';
function gOwnReal(g) {
  return !!S.lib[g.id] || (on() && g.remote && g.owner === S.user.id);
}
function lvlChip(g) {
  var rq = g.cfg && g.cfg.req;
  if (!rq || !rq.level) return '';
  return (
    '<span class="lvl ' +
    (rq.level === 'leve' ? 'ok' : rq.level === 'médio' ? 'mid' : 'hv') +
    '" title="Peso estimado para o celular">' +
    esc(rq.level.charAt(0).toUpperCase() + rq.level.slice(1)) +
    '</span>'
  );
}
function storeCard(g) {
  var a = avg(g.id),
    p = gPrice(g),
    own = gOwnReal(g);
  return (
    '<button class="card scard" data-a="open" data-v="' +
    g.id +
    '" aria-label="Abrir ' +
    esc(g.title) +
    '">' +
    cover(g) +
    '<div class="meta"><div class="t">' +
    esc(g.title) +
    '</div><div class="row"><span class="g">' +
    esc(g.genre) +
    '</span><span class="stars">' +
    (a ? '★ ' + a : 'Novo') +
    '</span></div>' +
    '<div class="row sprow">' +
    (own ? '<span class="ptag own">' + ic('check') + 'Seu</span>' : '<span class="ptag">' + ic('coin') + p.toLocaleString('pt-BR') + '</span>') +
    lvlChip(g) +
    '</div></div></button>'
  );
}
function storeSorted(kind) {
  var q = (S.sq || '').trim().toLowerCase(),
    so = S.ssort || 'new';
  var list = featFirst(all()).filter(function (g) {
    return (
      (kind === 'early' ? gEarly(g) && gPrice(g) : gPrice(g) && !gEarly(g)) &&
      (S.cat === 'Todos' || g.cat === S.cat) &&
      (S.dim === 'Todos' || g.dim === S.dim) &&
      (!q || (g.title + ' ' + g.genre + ' ' + (g.cat || '') + ' ' + (g.desc || '')).toLowerCase().indexOf(q) > -1)
    );
  });
  if (so === 'low')
    list = list.slice().sort(function (a, b) {
      return gPrice(a) - gPrice(b);
    });
  else if (so === 'high')
    list = list.slice().sort(function (a, b) {
      return gPrice(b) - gPrice(a);
    });
  else if (so === 'rate')
    list = list.slice().sort(function (a, b) {
      return (Number(avg(b.id)) || 0) - (Number(avg(a.id)) || 0);
    });
  return list;
}
function storeGrid(kind) {
  var list = storeSorted(kind);
  return (
    '<div class="note" style="margin:0 0 8px" aria-live="polite">' +
    list.length +
    (list.length === 1 ? ' jogo' : ' jogos') +
    '</div>' +
    (list.length
      ? '<div class="grid">' + list.map(storeCard).join('') + '</div>'
      : '<div class="empty">' +
        (S.sq || S.cat !== 'Todos' || S.dim !== 'Todos'
          ? 'Nenhum jogo com esses filtros.<div style="margin-top:10px"><button class="btn ghost sm" data-a="stclear">Limpar filtros</button></div>'
          : (kind === 'early' ? 'Nenhum jogo em acesso antecipado à venda.' : 'Nenhum jogo pago ainda.') +
            (studioOn() ? '<br>Publique um no Studio com preço em moedas.' : '')) +
        '</div>')
  );
}
function storeGames(kind) {
  var cats = ['Todos'].concat(
    CATL().map(function (c) {
      return c[0];
    }),
  );
  return (
    '<p class="note" style="margin:0 0 10px">' +
    (kind === 'early'
      ? 'Jogos ainda em desenvolvimento. Compre o acesso antecipado e jogue antes de todo mundo.'
      : 'Jogos pagos: compre uma vez com moedas e o jogo é seu para sempre.') +
    '</p>' +
    '<div class="stbar"><label class="stq">' +
    ic('search') +
    '<input id="stq" type="search" placeholder="Buscar na Loja" value="' +
    esc(S.sq || '') +
    '" autocomplete="off" enterkeyhint="search" aria-label="Buscar na Loja"></label>' +
    '<select class="in stsort" id="stSort" aria-label="Ordenar">' +
    [
      ['new', 'Novidades'],
      ['low', 'Menor preço'],
      ['high', 'Maior preço'],
      ['rate', 'Mais bem avaliados'],
    ]
      .map(function (o) {
        return '<option value="' + o[0] + '"' + ((S.ssort || 'new') === o[0] ? ' selected' : '') + '>' + o[1] + '</option>';
      })
      .join('') +
    '</select></div>' +
    '<div class="seg" style="margin-bottom:10px">' +
    ['Todos', '2D', '3D', 'Misto']
      .map(function (d) {
        return '<button data-a="dim" data-v="' + d + '" aria-pressed="' + (S.dim === d) + '">' + d + '</button>';
      })
      .join('') +
    '</div>' +
    '<div class="chips">' +
    cats
      .map(function (c) {
        return '<button class="chip" data-a="cat2" data-v="' + c + '" aria-pressed="' + (S.cat === c) + '">' + c + '</button>';
      })
      .join('') +
    '</div>' +
    '<div class="sec"><h2>' +
    (kind === 'early' ? 'Acesso antecipado' : 'Jogos pagos') +
    '</h2></div><div id="stgrid" data-kind="' +
    kind +
    '">' +
    storeGrid(kind) +
    '</div>'
  );
}
function needLogin() {
  return on()
    ? ''
    : '<div class="panel mini" style="margin-bottom:10px"><div class="row"><div><b>Entre para comprar</b><div class="note" style="margin:2px 0 0">Planos, moedas e skins ficam na sua conta.</div></div><button class="btn sm" data-a="sub" data-v="auth">Entrar</button></div></div>';
}
function testNote() {
  if (S.store && S.store.payMode === 'off')
    return '<p class="note" style="margin:0 0 10px">As compras com dinheiro ainda não estão abertas. O bônus diário já funciona.</p>';
  if (S.store && S.store.test === false) return '';
  return '<p class="note" style="margin:0 0 10px">Compras de teste: liberam na hora e <b>não cobram nada</b> por enquanto. O pagamento de verdade entra depois.</p>';
}
function planUntil(a) {
  return !a || !a.active ? '' : a.until === 'sempre' ? 'sem prazo' : a.until ? 'até ' + new Date(a.until).toLocaleDateString('pt-BR') : '';
}
function couponBox() {
  if (!on()) return '';
  return (
    '<div class="panel mini"><div class="row" style="gap:8px"><input class="in" id="cpIn" placeholder="Cupom de desconto" maxlength="20" autocomplete="off" value="' +
    esc(S.coupon || '') +
    '" style="flex:1;min-width:0;text-transform:uppercase"><button class="btn sm" data-a="cpapply">' +
    (S.coupon ? 'Trocar' : 'Aplicar') +
    '</button></div>' +
    (S.coupon ? '<div class="note" style="margin:6px 0 0">Cupom <b>' + esc(S.coupon) + '</b> será usado na próxima compra de plano ou moedas.</div>' : '') +
    '</div>'
  );
}
function storePlans() {
  var st = S.store,
    u = on() ? S.user : null,
    stu = u && (u.studio || u.role === 'admin'),
    pre = u && u.premium;
  var cur =
    (stu
      ? '<div class="panel mini plan-on"><b>' +
        ic('shield') +
        ' Studio ativo</b><div class="note" style="margin:2px 0 0">' +
        (u.role === 'admin' ? 'Administradores têm o Studio sempre liberado.' : planUntil(st && st.studio) ? 'Vale ' + planUntil(st.studio) + '.' : '') +
        '</div></div>'
      : '') +
    (pre
      ? '<div class="panel mini plan-on"><b>' +
        ic('star') +
        ' Premium ativo</b><div class="note" style="margin:2px 0 0">' +
        (planUntil(st && st.premium) ? 'Vale ' + planUntil(st.premium) + '.' : '') +
        '</div></div>'
      : '');
  var plans = st ? st.plans : [];
  function grp(kind, title, sub) {
    return (
      '<div class="sec tight"><h2>' +
      title +
      '</h2></div><p class="note" style="margin:0 0 10px">' +
      sub +
      '</p>' +
      plans
        .filter(function (p) {
          return p.kind === kind;
        })
        .map(function (p) {
          var act = kind === 'studio' ? stu : pre;
          return (
            '<div class="plan"><div class="row"><div><b>' +
            esc(p.name) +
            '</b></div><span class="price">' +
            priceBR(p.price) +
            '</span></div><ul>' +
            p.perks
              .map(function (x) {
                return '<li>' + ic('shield') + esc(x) + '</li>';
              })
              .join('') +
            '</ul><button class="btn full" data-a="buy" data-v="' +
            p.id +
            '">' +
            (act ? 'Renovar' : 'Assinar') +
            '</button></div>'
          );
        })
        .join('')
    );
  }
  return (
    needLogin() +
    cur +
    testNote() +
    couponBox() +
    (st
      ? grp('studio', 'Plano Studio', 'Onde você cria e publica jogos. Sem o plano, o Studio fica escondido.') +
        grp('premium', 'Premium', 'Bônus, itens exclusivos e mais moedas.')
      : '<div class="empty">' + (on() ? 'Carregando…' : 'Entre para ver os planos.') + '</div>')
  );
}
function dailyBox() {
  var d = S.store && S.store.daily;
  if (!on() || !d) return '';
  var w = d.waitMs - (Date.now() - (S.store._t || Date.now())),
    h = Math.ceil(Math.max(0, w) / 36e5);
  return (
    '<div class="panel mini daily"><div class="row"><div><b>Bônus diário</b><div class="note" style="margin:2px 0 0">+' +
    d.reward +
    ' moedas por dia' +
    (S.user.premium ? ' (Premium)' : '') +
    '. ' +
    (w > 0 ? 'Volte em cerca de ' + h + ' h.' : 'Disponível agora.') +
    '</div></div><button class="btn sm" data-a="daily"' +
    (w > 0 ? ' disabled' : '') +
    '>' +
    ic('coin') +
    (w > 0 ? 'Coletado' : 'Coletar') +
    '</button></div></div>'
  );
}
function storeCoins() {
  var st = S.store,
    packs = st ? st.packs : [];
  return (
    needLogin() +
    testNote() +
    couponBox() +
    '<div class="panel mini"><div class="row"><div><b>Seu saldo</b><div class="note" style="margin:2px 0 0">Moedas compram jogos, acesso antecipado e skins.</div></div><span class="idc coin">' +
    ic('coin') +
    '<b>' +
    (on() ? S.user.coins || 0 : 0) +
    '</b></span></div></div>' +
    dailyBox() +
    '<div class="sec tight"><h2>Pacotes de moedas</h2></div>' +
    (S.user && S.user.premium ? '<p class="note" style="margin:0 0 8px">Premium: +10% de moedas em todos os pacotes.</p>' : '') +
    '<div class="list">' +
    packs
      .map(function (p) {
        return (
          '<div class="li">' +
          '<div class="avatar" style="width:38px;height:38px">' +
          ic('coin') +
          '</div><div class="body"><b>' +
          esc(p.name) +
          '</b></div><button class="btn sm" data-a="buy" data-v="' +
          p.id +
          '">' +
          priceBR(p.price) +
          '</button></div>'
        );
      })
      .join('') +
    '</div>' +
    clogHtml()
  );
}
function clogHtml() {
  var l = S.clog || [];
  if (!on()) return '';
  return (
    '<div class="sec"><h2>Extrato de moedas</h2></div>' +
    (l.length
      ? '<div class="list">' +
        l
          .slice(0, 20)
          .map(function (x) {
            return (
              '<div class="li"><div class="body"><b>' +
              esc(x.note) +
              '</b><span class="note">' +
              esc(rel(x.created_at)) +
              '</span></div><span class="cl ' +
              (x.delta > 0 ? 'up' : 'dn') +
              '">' +
              (x.delta > 0 ? '+' : '') +
              x.delta +
              '</span></div>'
            );
          })
          .join('') +
        '</div>'
      : '<div class="empty">Suas compras e ganhos de moedas aparecem aqui.</div>')
  );
}
var SLOTN = {
  frame: 'Molduras de perfil',
  banner: 'Fundos do perfil',
  title: 'Títulos',
  ncolor: 'Cor do nome',
  theme: 'Temas do app',
  bubble: 'Balões do chat',
};
function skinGrp(slot, only) {
  var st = S.store;
  if (!st) return '';
  var own = st.owned || [],
    eq = st.equipped || {};
  var list = st.items.filter(function (i) {
    return i.slot === slot && (!only || own.indexOf(i.id) >= 0 || !i.coins);
  });
  if (!list.length) return '';
  return (
    '<div class="sec tight"><h2>' +
    SLOTN[slot] +
    '</h2></div><div class="skins">' +
    list
      .map(function (i) {
        var has = own.indexOf(i.id) >= 0,
          on_ = eq[slot] === i.id,
          cls = i.id.replace('_', '-'),
          lock = i.premium && !(S.user && S.user.premium) && !has;
        var sw =
          slot === 'title'
            ? '<div class="sw ti">' + esc(i.name) + '</div>'
            : slot === 'ncolor'
              ? '<div class="sw nc ' + cls + '">Nome</div>'
              : slot === 'bubble'
                ? '<div class="sw bb ' + cls + '">Olá!</div>'
                : '<div class="sw ' + (slot === 'frame' ? 'fr' : slot === 'banner' ? 'bn' : 'th') + ' ' + cls + '"></div>';
        return (
          '<div class="skin">' +
          sw +
          '<b>' +
          esc(i.name) +
          (i.premium ? ' <i class="pm">Premium</i>' : '') +
          '</b>' +
          (has || (only && !i.coins && !lock)
            ? '<button class="btn ' +
              (on_ ? 'ghost ' : '') +
              'sm" data-a="' +
              (has ? 'equip' : 'buy') +
              '" data-v="' +
              (has ? slot : i.id) +
              '"' +
              (has ? ' data-id="' + (on_ ? '' : i.id) + '"' : '') +
              '>' +
              (has ? (on_ ? 'Remover' : 'Usar') : 'Pegar grátis') +
              '</button>'
            : lock
              ? '<button class="btn ghost sm" data-a="plans">Só Premium</button>'
              : '<button class="btn sm" data-a="buy" data-v="' + i.id + '">' + (i.coins ? ic('coin') + i.coins : 'Grátis') + '</button>') +
          '</div>'
        );
      })
      .join('') +
    '</div>'
  );
}
function storeSkins() {
  var st = S.store;
  if (!st) return needLogin() + '<div class="empty">' + (on() ? 'Carregando…' : 'Entre para ver as skins.') + '</div>';
  var own = st.owned || [],
    eq = st.equipped || {};
  return (
    needLogin() +
    '<div class="panel mini"><div class="row"><div><b>Seu saldo</b></div><button class="idc coin" data-a="sttab" data-v="coins">' +
    ic('coin') +
    '<b>' +
    (S.user ? S.user.coins || 0 : 0) +
    '</b></button></div></div>' +
    ['frame', 'banner', 'title', 'ncolor', 'theme', 'bubble']
      .map(function (x) {
        return skinGrp(x, false);
      })
      .join('') +
    '<p class="note">Molduras, fundos, títulos e cores aparecem no seu perfil. Temas mudam as cores do app. Balões mudam as suas mensagens no chat.</p>'
  );
}
function store() {
  var t = S.shop || 'games',
    tabs = [
      ['games', 'Jogos'],
      ['early', 'Antecipado'],
      ['plans', 'Planos'],
      ['coins', 'Moedas'],
      ['skins', 'Skins'],
    ];
  return (
    '<div class="row stg"><h1 class="h1s" style="margin:0">Loja</h1>' +
    (on()
      ? '<button class="idc coin stbal" data-a="sttab" data-v="coins" aria-label="Seu saldo em moedas">' +
        ic('coin') +
        '<b>' +
        (S.user.coins || 0).toLocaleString('pt-BR') +
        '</b></button>'
      : '') +
    '</div>' +
    '<div class="seg five" style="margin-bottom:12px">' +
    tabs
      .map(function (x) {
        return '<button data-a="sttab" data-v="' + x[0] + '" aria-pressed="' + (t === x[0]) + '">' + x[1] + '</button>';
      })
      .join('') +
    '</div>' +
    (
      {
        games: function () {
          return storeGames('games');
        },
        early: function () {
          return storeGames('early');
        },
        plans: storePlans,
        coins: storeCoins,
        skins: storeSkins,
      }[t] ||
      function () {
        return storeGames('games');
      }
    )()
  );
}
function syncMe(r) {
  if (!on() || !r) return;
  S.user.coins = r.coins;
  S.user.studio = !!(r.studio && r.studio.active);
  S.user.premium = !!(r.premium && r.premium.active);
  var e = r.equipped || {};
  ['frame', 'banner', 'title', 'ncolor', 'theme', 'bubble'].forEach(function (k) {
    S.user[k] = e[k] || null;
  });
  if (r.equipped && r.equipped.title) {
    var it = ((S.store || {}).items || []).filter(function (x) {
      return x.id === r.equipped.title;
    })[0];
    S.user.titleName = it ? it.name : S.user.titleName;
  } else S.user.titleName = null;
  sv('gp_user', S.user);
  applyTheme();
}
function loadClog() {
  if (!on()) return;
  api('GET', '/store/log')
    .then(function (r) {
      S.clog = r.log;
      if (S.tab === 'store' && S.shop === 'coins' && !S.sub && !S.detail) render(true);
    })
    .catch(function () {});
}
function loadStore() {
  if (!on()) return;
  api('GET', '/store')
    .then(function (r) {
      r._t = Date.now();
      S.store = r;
      syncMe(r);
      loadClog();
      if (S.tab === 'store' && !S.sub && !S.detail) render(true);
    })
    .catch(function () {});
}
function buyItem(id) {
  if (!on()) {
    toast('Entre numa conta para comprar');
    S.sub = 'auth';
    render();
    return;
  }
  var money = /^(studio|premium|coins|cp)/.test(id),
    cp = money && S.coupon ? S.coupon : '';
  var done = function (r) {
    var st = S.store || {};
    S.store = Object.assign({}, st, r);
    syncMe(r);
    loadClog();
    toast(
      /^studio/.test(id)
        ? 'Studio liberado!'
        : /^premium/.test(id)
          ? 'Premium ativo!'
          : /^(coins|cp)/.test(id)
            ? 'Moedas adicionadas'
            : 'Item comprado e em uso',
    );
    render(true);
    loadStore();
  };
  if (!money) {
    api('POST', '/store/buy', { id: id })
      .then(done)
      .catch(function (e) {
        toast(e.message);
      });
    return;
  }
  api('POST', '/store/checkout', cp ? { id: id, coupon: cp } : { id: id })
    .then(function (r) {
      if (cp) S.coupon = '';
      if (r.mode === 'test') {
        done(r);
        return;
      }
      S.pay = { order: r.order, url: r.url || '', pix: r.pix || null, mode: r.mode };
      if (r.mode === 'infinitepay') payOpen(r.url);
      goSub('pay');
    })
    .catch(function (e) {
      toast(e.message);
    });
}
function buyGame(id) {
  var g = find(id);
  if (!g || !g.remote) return;
  if (!on()) {
    toast('Entre numa conta para comprar');
    S.sub = 'auth';
    render();
    return;
  }
  api('POST', '/games/' + g.rid + '/buy', {})
    .then(function (r) {
      S.store = Object.assign({}, S.store || {}, r);
      syncMe(r);
      loadClog();
      S.lib[id] = 1;
      sv('gp_lib', S.lib);
      toast('Compra confirmada. O jogo é seu!');
      render(true);
    })
    .catch(function (e) {
      toast(e.message);
      if (/insuficientes/.test(e.message)) {
        S.tab = 'store';
        S.shop = 'coins';
        S.detail = null;
        S.sub = null;
        render();
        loadStore();
      }
    });
}
function dailyGo() {
  api('POST', '/store/daily', {})
    .then(function (r) {
      r._t = Date.now();
      S.store = Object.assign({}, S.store || {}, r);
      syncMe(r);
      loadClog();
      toast('+' + r.reward + ' moedas');
      render(true);
    })
    .catch(function (e) {
      toast(e.message);
    });
}
function equipItem(slot, id) {
  if (S.sub === 'editprof' && typeof pfKeep === 'function') pfKeep();
  api('POST', '/store/equip', { slot: slot, id: id || null })
    .then(function (r) {
      S.store = Object.assign({}, S.store || {}, r);
      syncMe(r);
      render(true);
    })
    .catch(function (e) {
      toast(e.message);
    });
}
function detail(g) {
  var inLib = !!S.lib[g.id],
    wl = !!S.wish[g.id],
    a = avg(g.id),
    n = reviewsOf(g.id).length,
    tab = S.dtab,
    body = '';
  if (tab === 'rev') {
    body =
      '<div class="panel"><b>Sua avaliação</b><div class="starsel" style="margin:8px 0">' +
      [1, 2, 3, 4, 5]
        .map(function (i) {
          return '<button data-a="star" data-v="' + i + '" aria-pressed="' + (i <= S.stars) + '" aria-label="' + i + ' estrelas">' + ic('star') + '</button>';
        })
        .join('') +
      '</div><textarea class="in" id="rvText" style="min-height:70px;white-space:normal;font-family:var(--font);font-size:14px" placeholder="Conte o que achou do jogo" maxlength="300">' +
      esc(S.draft.rev) +
      '</textarea><button class="btn sm" style="margin-top:8px" data-a="revpub" data-v="' +
      g.id +
      '">Publicar avaliação</button></div>' +
      '<div class="list" style="margin-top:12px">' +
      (reviewsOf(g.id).length
        ? reviewsOf(g.id)
            .slice()
            .reverse()
            .map(function (r) {
              return (
                '<div class="li" style="align-items:flex-start"><div class="body"><div class="row"><b>' +
                esc(r.n) +
                '</b><span class="note" style="margin:0">' +
                esc(r.d) +
                '</span></div><div>' +
                starRow(r.s) +
                '</div><div style="margin-top:4px">' +
                esc(r.t) +
                '</div></div></div>'
              );
            })
            .join('')
        : '<div class="empty">Sem avaliações ainda. Seja o primeiro.</div>') +
      '</div>';
  } else if (tab === 'rank') {
    body = rankGame(g);
  } else if (tab === 'req') {
    var d3 = g.dim !== '2D';
    var cs = (g.cfg && g.cfg.controls) || ['touch'],
      cl = [];
    if (cs.indexOf('touch') >= 0 || !cs.length) cl.push('Toque na tela');
    if (cs.indexOf('gamepad') >= 0) cl.push('controle (opcional)');
    if (cs.indexOf('keyboard') >= 0) cl.push('teclado (opcional)');
    var ori = { portrait: 'Em pé (retrato)', landscape: 'Deitado (paisagem)' }[g.ori || (g.cfg && g.cfg.orientation) || ''] || 'Em pé ou deitado';
    var rq = g.cfg && g.cfg.req,
      di = devInfo(),
      me = di.rows.length
        ? '<div class="chipok ' +
          (di.bad ? 'bad' : 'ok') +
          '" style="margin:0 0 10px;display:inline-flex">' +
          (di.bad ? 'Seu aparelho pode ter problemas' : 'Seu aparelho é compatível') +
          '</div>'
        : '';
    body =
      me +
      '<dl class="panel kv"><dt>Aparelho</dt><dd>Celular ou tablet Android</dd><dt>Sistema</dt><dd>Android ' +
      (rq ? rq.android : '7.0') +
      ' ou superior</dd><dt>Gráficos</dt><dd>' +
      (rq ? rq.gfx : g.dim === '2D' ? 'Canvas 2D (qualquer celular)' : 'WebGL 2 (celular intermediário ou melhor)') +
      '</dd><dt>Memória</dt><dd>' +
      (rq ? rq.ram + ' (' + rq.ramRec + ' recomendado)' : g.dim === '2D' ? '1 GB (2 GB recomendado)' : '2 GB (4 GB recomendado)') +
      '</dd><dt>Tela</dt><dd>' +
      ori +
      '</dd><dt>Controles</dt><dd>' +
      cl.join(', ') +
      '</dd><dt>Instalação</dt><dd>Roda dentro do app Game Platform, sem instalar mais nada</dd>' +
      (rq
        ? '<dt>Tamanho do jogo</dt><dd>' +
          esc(rq.size) +
          scanParts(rq) +
          '</dd>' +
          (rq.engines && rq.engines.length ? '<dt>Feito com</dt><dd>' + esc(rq.engines.join(', ')) + '</dd>' : '') +
          '<dt>Internet</dt><dd>' +
          (rq.online ? 'Precisa de conexão' : 'Funciona sem internet') +
          '</dd><dt>Peso para o celular</dt><dd><b class="lvl ' +
          (rq.level === 'leve' ? 'ok' : rq.level === 'médio' ? 'mid' : 'hv') +
          '">' +
          esc(rq.level.charAt(0).toUpperCase() + rq.level.slice(1)) +
          '</b></dd>'
        : '') +
      '</dl>' +
      (rq ? '<p class="note">Estimativa feita pelo app lendo o arquivo do jogo quando ele foi publicado. O desempenho real depende do aparelho.</p>' : '');
  } else {
    var o = all().filter(function (x) {
      return x.id !== g.id;
    });
    body = o.length ? '<div class="grid">' + o.map(card).join('') + '</div>' : '<div class="empty">Sem outros jogos por enquanto.</div>';
  }
  var mineG = on() && g.remote && g.owner === S.user.id;
  return (
    '<div class="gd"><div class="detail-hero">' +
    cover(g) +
    '<button class="ib gdback" data-a="back" aria-label="Voltar">' +
    ic('back') +
    '</button></div><div class="gdh"><h1>' +
    esc(g.title) +
    '</h1><p class="gdby">de <b>' +
    esc(g.dev || 'Você') +
    '</b></p>' +
    '<div class="pills"><span class="badge">' +
    esc(g.genre) +
    '</span><span class="badge">' +
    dimL(g.dim) +
    '</span>' +
    (g.cfg && g.cfg.kind && g.cfg.kind !== g.genre ? '<span class="badge">' + esc(g.cfg.kind) + '</span>' : '') +
    '<span class="badge">' +
    (g.age || 'Livre') +
    '</span>' +
    (gEarly(g) ? '<span class="badge warn">Acesso antecipado</span>' : '') +
    (gPrice(g) ? '<span class="badge">' + gPrice(g) + ' moedas</span>' : '') +
    (a ? '<span class="badge">★ ' + a + ' (' + n + ')</span>' : '') +
    (g.dl && g.dl !== '0' ? '<span class="badge">' + g.dl + (g.remote ? ' partidas' : ' downloads') + '</span>' : '') +
    (g.id[0] === 'u' || mineG ? '<span class="badge ok">Publicado por você</span>' : '') +
    '</div>' +
    '<p class="gdd">' +
    esc(g.desc || '') +
    '</p>' +
    (g.cfg && g.cfg.notes ? '<div class="panel whatsnew"><b>Novidades · v' + esc(g.ver || '1.0.0') + '</b><div>' + esc(g.cfg.notes) + '</div></div>' : '') +
    (gOwned(g)
      ? '<div class="dev"><button class="btn" style="flex:2" data-a="play" data-v="' +
        g.id +
        '">' +
        ic('play') +
        'Jogar agora</button><button class="btn ghost" style="flex:1.3" data-a="add" data-v="' +
        g.id +
        '">' +
        (inLib ? ic('check') + 'Na biblioteca' : ic('plus') + 'Biblioteca') +
        '</button>'
      : '<div class="dev"><button class="btn" style="flex:3" data-a="buygame" data-v="' +
        g.id +
        '">' +
        ic('coin') +
        (gEarly(g) ? 'Comprar acesso antecipado · ' : 'Comprar · ') +
        gPrice(g) +
        ' moedas</button>') +
    '<button class="ib" style="width:46px;height:auto;' +
    (wl ? 'color:#f472b6' : '') +
    '" data-a="wish" data-v="' +
    g.id +
    '" aria-pressed="' +
    wl +
    '" aria-label="Lista de desejos">' +
    ic('heart') +
    '</button></div></div>' +
    '<div class="gdb"><div class="seg" style="margin:16px 0 12px">' +
    [['rev', 'Avaliações']]
      .concat(g.remote ? [['rank', 'Placar']] : [], [
        ['req', 'Requisitos'],
        ['sim', 'Semelhantes'],
      ])
      .map(function (t) {
        return '<button data-a="dtab" data-v="' + t[0] + '" aria-pressed="' + (tab === t[0]) + '">' + t[1] + '</button>';
      })
      .join('') +
    '</div>' +
    body +
    '<dl class="panel kv" style="margin-top:12px"><dt>Desenvolvedor</dt><dd>' +
    esc(g.dev || 'Você') +
    '</dd><dt>Plataforma</dt><dd>Android e navegador</dd><dt>Classificação</dt><dd>' +
    (g.age || 'Livre') +
    '</dd></dl>' +
    (on() && g.remote && !mineG
      ? '<div style="text-align:center;margin-top:10px"><button class="del" data-a="report" data-v="game:' + g.rid + '">Denunciar este jogo</button></div>'
      : '') +
    '</div></div>'
  );
}
function library() {
  var ids = Object.keys(S.lib).filter(function (i) {
    return S.lib[i] && find(i);
  });
  return (
    '<h1>Minha Biblioteca</h1><p class="sub">Sua coleção de jogos. Continue sua jornada.</p>' +
    (ids.length
      ? '<div class="list">' +
        ids
          .map(function (i) {
            var g = find(i);
            return (
              '<div class="li">' +
              cover(g) +
              '<div class="body"><button data-a="open" data-v="' +
              g.id +
              '" style="text-align:left;font-weight:700;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;display:block">' +
              esc(g.title) +
              '</button><div class="note" style="margin:2px 0 0">' +
              esc(g.genre) +
              ' · ' +
              g.dim +
              ' · ' +
              (g.remote ? g.dl : S.pc[g.id] || 0) +
              ' partidas</div></div><button class="btn sm" data-a="play" data-v="' +
              g.id +
              '" aria-label="Jogar ' +
              esc(g.title) +
              '">' +
              ic('play') +
              'Jogar</button></div>'
            );
          })
          .join('') +
        '</div>'
      : '<div class="empty">Sua biblioteca está vazia. Abra a Loja e adicione um jogo.</div>') +
    (function () {
      var more = featFirst(all())
        .filter(function (g) {
          return !S.lib[g.id];
        })
        .slice(0, 4);
      return more.length
        ? '<div class="sec"><h2>Descubra mais</h2><button data-a="go" data-v="store">Ver todos</button></div><div class="grid">' +
            more.map(card).join('') +
            '</div>'
        : '';
    })() +
    '<div style="margin-top:16px"><button class="btn full" data-a="go" data-v="store">Ver catálogo completo</button></div>'
  );
}
function studio() {
  var tabs =
    '<div class="seg" style="margin-bottom:14px"><button data-a="stab" data-v="pub" aria-pressed="' +
    (S.stab === 'pub') +
    '">Criar</button><button data-a="stab" data-v="jogos" aria-pressed="' +
    (S.stab === 'jogos') +
    '">Meus jogos</button><button data-a="stab" data-v="painel" aria-pressed="' +
    (S.stab === 'painel') +
    '">Painel</button></div>';
  return (
    '<h1>Game Studio</h1><p class="sub">Publique jogos 2D e 3D em HTML, CSS e JavaScript.</p>' +
    tabs +
    (S.stab === 'pub' ? publish_form() : S.stab === 'jogos' ? gamesView() : creator())
  );
}
function fmtSize(n) {
  return n >= 1e6 ? (n / 1e6).toFixed(1).replace('.', ',') + ' MB' : n >= 1e3 ? Math.round(n / 1e3) + ' KB' : n + ' B';
}
function lineCount(t) {
  var n = 1,
    i = -1;
  while ((i = t.indexOf('\n', i + 1)) > -1) n++;
  return n;
}
function gutText(n) {
  var a = [];
  for (var i = 1; i <= n; i++) a.push(i);
  return a.join('\n');
}
function nowSql() {
  return new Date().toISOString().slice(0, 19).replace('T', ' ');
}
function draftsHtml() {
  if (!S.drafts.length) return '';
  return (
    '<div class="sec"><h2>Rascunhos</h2><span class="note" style="margin:0">' +
    S.drafts.length +
    '</span></div><div class="list">' +
    S.drafts
      .map(function (d) {
        return (
          '<div class="draft"><div class="body"><b style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' +
          esc(d.title || 'Sem nome') +
          '</b><div class="note" style="margin:2px 0 0">' +
          d.dim +
          ' · ' +
          fmtSize(d.code.length) +
          ' · há ' +
          (rel(d.at) || 'pouco') +
          '</div></div><button class="btn ghost sm" data-a="draftopen" data-v="' +
          d.id +
          '">Continuar</button><button class="del" data-a="draftdel" data-v="' +
          d.id +
          '">Excluir</button></div>'
        );
      })
      .join('') +
    '</div>'
  );
}
function newStudio() {
  return {
    ori: 'auto',
    title: '',
    dim: '2D',
    kind: '',
    mode: 'file',
    code: '',
    libs: {},
    desc: '',
    cat: catNames()[0] || 'Ação',
    age: 'Livre',
    editId: null,
    editRid: null,
    cover: '',
    src: null,
    zip: '',
    draftId: null,
    sect: 'info',
    tags: [],
    tagIn: '',
    ver: '1.0.0',
    vis: 'public',
    fs: 1,
    ctl: { touch: 1, keyboard: 1 },
    save: 0,
    mon: 'free',
    price: '',
    early: 0,
    notes: '',
    ext: [],
    mis: [],
    ai: 0,
    prev: 0,
    fromAdmin: 0,
    ownerName: '',
  };
}
function studioFrom(g, code, libs) {
  var c = g.cfg || {},
    ctl = {};
  (c.controls || ['touch', 'keyboard']).forEach(function (k) {
    ctl[k] = 1;
  });
  return {
    kind: c.kind || '',
    ori: g.ori || 'auto',
    title: g.title,
    dim: g.dim,
    mode: 'code',
    code: code,
    libs: JSON.parse(JSON.stringify(libs || {})),
    desc: g.desc || '',
    cat: g.cat || 'Ação',
    age: g.age || 'Livre',
    editId: g.id,
    editRid: g.rid || null,
    cover: g.cover || '',
    src: null,
    zip: '',
    draftId: null,
    sect: 'info',
    tags: (g.tags || []).slice(),
    tagIn: '',
    ver: g.ver || '1.0.0',
    vis: g.vis || 'public',
    fs: c.fullscreen === 0 ? 0 : 1,
    ctl: ctl,
    save: c.saveProgress ? 1 : 0,
    mon: c.monetization || 'free',
    price: c.price || '',
    early: c.early ? 1 : 0,
    notes: c.notes || '',
    ext: (c.ext || []).slice(),
    mis: JSON.parse(JSON.stringify(c.missions || [])),
    ai: g.ai ? 1 : 0,
    prev: 0,
    fromAdmin: 0,
    ownerName: '',
  };
}
function settingsOf(s) {
  return {
    fullscreen: s.fs ? 1 : 0,
    controls: Object.keys(s.ctl || {}).filter(function (k) {
      return s.ctl[k];
    }),
    saveProgress: s.save ? 1 : 0,
    kind: s.kind || '',
    monetization: s.mon || 'free',
    price: s.mon === 'paid' ? Math.round(Number(s.price)) || 0 : 0,
    early: s.early ? 1 : 0,
    notes: String(s.notes || '')
      .trim()
      .slice(0, 300),
    ext: (s.ext || []).slice(),
    missions: (s.mis || []).map(function (m, i) {
      var o = {
        id: m.id || 'm' + (i + 1),
        t: String(m.t || '').trim(),
        d: String(m.d || '').trim(),
        k: m.k === 'minutes' ? 'minutes' : 'plays',
        goal: Math.round(Number(m.goal)) || 1,
        xp: Math.round(Number(m.xp)) || 20,
      };
      if (m.secret) {
        o.secret = 1;
        o.req = Math.round(Number(m.req)) || 5;
      }
      return o;
    }),
  };
}
function bumpVer(v) {
  var m = /^(\d+)\.(\d+)\.(\d+)$/.exec(v || '');
  return m ? m[1] + '.' + m[2] + '.' + (+m[3] + 1) : v;
}
function hl(src) {
  var e = src.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return (
    e.replace(
      /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|&lt;!--[\s\S]*?--&gt;)|("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\[\s\S])*`)|(&lt;\/?[a-zA-Z][\w-]*|\/?&gt;)|\b(const|let|var|function|return|if|else|for|while|new|class|this|true|false|null|undefined|async|await|import|export|switch|case|break|continue|of|in|typeof)\b|\b(\d+(?:\.\d+)?)\b/g,
      function (m, c, s, t, k) {
        return '<i class="' + (c ? 'hc' : s ? 'hs' : t ? 'ht' : k ? 'hk' : 'hn') + '">' + m + '</i>';
      },
    ) + '\n'
  );
}
function swS(label, key, val) {
  return '<label class="tg"><span>' + label + '</span><input type="checkbox" data-ss="' + key + '"' + (val ? ' checked' : '') + '></label>';
}
function segS(items, cur, act) {
  return (
    '<div class="seg">' +
    items
      .map(function (i) {
        return '<button data-a="' + act + '" data-v="' + i[0] + '" aria-pressed="' + (cur === i[0]) + '">' + i[1] + '</button>';
      })
      .join('') +
    '</div>'
  );
}
function visLabel(v) {
  return v === 'private' ? 'Privado' : v === 'unlisted' ? 'Não listado' : 'Público';
}
function previewHtml(s) {
  var g = { color: ['#6d3df0', '#22d3ee'], icon: s.dim === '2D' ? 'pad' : 'cube', cover: s.cover, dim: s.dim, id: 'prev' };
  return (
    '<div class="sc pv"><h3><i>' +
    ic('eye') +
    '</i>Pré-visualização<small>como aparece na Loja</small></h3><div class="card" style="pointer-events:none">' +
    cover(g) +
    '<div class="meta"><div class="t">' +
    esc(s.title || 'Nome do jogo') +
    '</div><div class="row"><span class="g">' +
    esc(s.cat) +
    ' · ' +
    esc(s.age) +
    '</span><span class="stars">Novo</span></div></div></div>' +
    '<p class="note" style="margin:10px 0 4px">' +
    esc(s.desc || 'Sem descrição.') +
    '</p><div class="bdg"><span class="badge">v' +
    esc(s.ver || '1.0.0') +
    '</span><span class="badge">' +
    visLabel(s.vis) +
    '</span>' +
    (s.ai ? '<span class="badge">IA</span>' : '') +
    s.tags
      .map(function (t) {
        return '<span class="badge">#' + esc(t) + '</span>';
      })
      .join('') +
    '</div></div>'
  );
}
function myGamesHtml() {
  var mine = myGames();
  return (
    '<div class="sec"><h2>Meus jogos publicados</h2><span class="note" style="margin:0">' +
    mine.length +
    '</span></div>' +
    (mine.length
      ? '<div class="list">' +
        mine
          .map(function (g) {
            var un = g.status === 'unpublished',
              a = avg(g.id),
              op = S.gst === g.id,
              cf = S.mdel === g.id;
            return (
              '<div class="mg"><div class="top">' +
              cover(g) +
              '<div class="body"><b>' +
              esc(g.title) +
              '</b><div class="note" style="margin:2px 0 6px">' +
              dimL(g.dim) +
              ' · ' +
              esc(g.cat) +
              ' · v' +
              esc(g.ver || '1.0.0') +
              '</div><div class="bdg"><span class="badge ' +
              (un ? 'warn' : 'ok') +
              '">' +
              (un ? 'Despublicado' : 'Publicado') +
              '</span><span class="badge">' +
              visLabel(g.vis) +
              '</span>' +
              (g.ai ? '<span class="badge">IA</span>' : '') +
              '</div></div></div>' +
              (op
                ? '<div class="stt"><div><b>' +
                  (g.remote ? g.dl : S.pc[g.id] || 0) +
                  '</b><span>Partidas</span></div><div><b>' +
                  (a || '—') +
                  '</b><span>Nota</span></div><div><b>' +
                  (g.remote ? g.rc : reviewsOf(g.id).length) +
                  '</b><span>Avaliações</span></div></div>'
                : '') +
              '<div class="acts2">' +
              (un && g.remote ? '' : '<button class="btn sm" data-a="play" data-v="' + g.id + '">' + ic('play') + 'Jogar</button>') +
              '<button class="btn ghost sm" data-a="edit" data-v="' +
              g.id +
              '">' +
              ic('edit') +
              'Editar</button><button class="btn ghost sm" data-a="supd" data-v="' +
              g.id +
              '">' +
              ic('reload') +
              'Atualizar</button>' +
              '<button class="btn ghost sm" data-a="upub" data-v="' +
              g.id +
              '">' +
              (un ? 'Publicar' : 'Despublicar') +
              '</button><button class="btn ghost sm" data-a="gst" data-v="' +
              g.id +
              '" aria-pressed="' +
              op +
              '">' +
              ic('chart') +
              'Estatísticas</button>' +
              (cf
                ? '<button class="btn danger sm" data-a="mdel" data-v="' +
                  g.id +
                  '">Confirmar</button><button class="btn ghost sm" data-a="mdelx">Cancelar</button>'
                : '<button class="ib sm" data-a="mdel" data-v="' + g.id + '" aria-label="Excluir ' + esc(g.title) + '">' + ic('trash') + '</button>') +
              '</div></div>'
            );
          })
          .join('') +
        '</div>'
      : '<div class="empty">Você ainda não publicou jogos.</div>')
  );
}
function publish_form() {
  var s = S.studio,
    names = catNames();
  if (names.indexOf(s.cat) < 0) s.cat = names[0];
  var big = s.code.length > 3e5,
    lines = big ? 0 : lineCount(s.code),
    sec = s.sect || 'info';
  var warn = on()
    ? ''
    : '<div class="warnbar">' +
      ic('alert') +
      '<div><b>Modo offline</b>Seus jogos ficam só neste aparelho. Entre para publicar na Loja.</div><button class="btn sm" data-a="sub" data-v="auth">Entrar</button></div>';
  var edit = s.editId
    ? '<div class="editbar">' +
      ic('edit') +
      '<span>' +
      (s.fromAdmin ? 'Editando como administrador' + (s.ownerName ? ' o jogo de ' + esc(s.ownerName) : '') + '. ' : 'Editando um jogo publicado. ') +
      'Ao salvar, a versão atual é substituída.</span></div>'
    : s.fromAdmin
      ? '<div class="editbar">' + ic('shield') + '<span>Novo jogo criado como administrador.</span></div>'
      : '';
  if (sec === 'libs') sec = 'adv';
  var misOn = featOn('missions');
  if (sec === 'mis' && !misOn) sec = 'info';
  var tabs = [
    ['info', 'Informações', 'tag'],
    ['code', 'Código', 'code'],
  ]
    .concat(misOn ? [['mis', 'Missões', 'star']] : [])
    .concat([
      ['adv', 'Avançado', 'cog'],
      ['rev', 'Revisar', 'check'],
    ]);
  var tb =
    '<div class="tabs stabs">' +
    tabs
      .map(function (t) {
        return '<button data-a="ssect" data-v="' + t[0] + '" aria-pressed="' + (sec === t[0]) + '">' + ic(t[2]) + t[1] + '</button>';
      })
      .join('') +
    '</div>';
  var body = '';
  if (sec === 'info') {
    body =
      '<div class="sgrid"><div class="sc"><h3><i>' +
      ic('image') +
      '</i>Capa do jogo<small>16:9 · JPG, PNG ou WebP</small></h3>' +
      '<label class="cvu" for="sCoverIn" id="cvDrop">' +
      (s.cover
        ? '<img src="' +
          s.cover +
          '" alt="Prévia da capa"><div class="acts"><button type="button" data-a="coverclear">' +
          ic('trash') +
          'Remover</button></div>'
        : '<div class="ph">' + ic('image') + '<b>Adicionar capa</b><span>Arraste uma imagem ou toque para escolher</span></div>') +
      '</label><input id="sCoverIn" type="file" accept="image/*" hidden>' +
      (s.cover ? '' : '<label class="btn ghost sm full" for="sCoverIn" style="margin-top:10px">' + ic('image') + 'Adicionar capa</label>') +
      '</div>' +
      '<div class="sc"><h3><i>' +
      ic('tag') +
      '</i>Informações</h3>' +
      '<label class="f" for="sTitle">Nome do jogo</label><input class="in" id="sTitle" value="' +
      esc(s.title) +
      '" placeholder="Ex.: Meu Jogo Incrível" maxlength="40">' +
      '<label class="f" for="sDesc">Descrição</label><textarea class="in" id="sDesc" maxlength="200" placeholder="Conte em uma frase como se joga">' +
      esc(s.desc) +
      '</textarea><div class="cnt" id="dcnt">' +
      s.desc.length +
      '/200</div>' +
      '<div class="two"><div><label class="f" for="sCat">Categoria</label><select class="in" id="sCat">' +
      names
        .map(function (c) {
          return '<option' + (s.cat === c ? ' selected' : '') + '>' + esc(c) + '</option>';
        })
        .join('') +
      '</select></div>' +
      '<div><label class="f" for="sAge">Classificação</label><select class="in" id="sAge">' +
      AGES.map(function (a) {
        return '<option' + (s.age === a ? ' selected' : '') + '>' + a + '</option>';
      }).join('') +
      '</select></div></div>' +
      '<div class="two"><div><label class="f" for="sKind">Tipo de projeto</label><select class="in" id="sKind">' +
      kindNames()
        .map(function (k) {
          return '<option' + ((s.kind || kindNames()[0]) === k ? ' selected' : '') + '>' + esc(k) + '</option>';
        })
        .join('') +
      '</select></div></div>' +
      '<label class="f">Dimensão</label>' +
      segS(
        [
          ['2D', '2D'],
          ['3D', '3D'],
          ['Misto', '2D e 3D'],
        ],
        s.dim,
        'sdim',
      ) +
      '<label class="f" for="sTag">Tags</label><div class="catrow"><input class="in" id="sTag" value="' +
      esc(s.tagIn || '') +
      '" placeholder="Ex.: puzzle, relaxante" maxlength="20" autocomplete="off" autocapitalize="off"><button class="btn sm" data-a="tagadd">' +
      ic('plus') +
      'Adicionar</button></div>' +
      (s.tags.length
        ? '<div class="tagl">' +
          s.tags
            .map(function (t) {
              return '<button class="chip" data-a="tagrm" data-v="' + esc(t) + '" aria-label="Remover tag ' + esc(t) + '">#' + esc(t) + ' ×</button>';
            })
            .join('') +
          '</div>'
        : '') +
      '<div style="margin-top:8px">' +
      swS('Criado com ajuda de IA', 'ai', s.ai) +
      '</div></div>' +
      '</div>' +
      '<button class="btn ghost full" data-a="spreview">' +
      ic('eye') +
      (s.prev ? 'Fechar pré-visualização' : 'Pré-visualizar capa e informações') +
      '</button>';
  } else if (sec === 'code') {
    var fileOk = s.code
      ? '<div class="fileok">' +
        ic('check') +
        '<div><b>' +
        esc(s.src && s.src.name ? s.src.name : 'Código colado') +
        '</b><small>' +
        fmtSize(s.code.length) +
        (s.zip ? ' · ' + s.zip : '') +
        '</small></div>' +
        (big ? '' : '<button class="btn ghost sm" data-a="smode" data-v="code">Ver código</button>') +
        '<button class="del" data-a="sclear">Remover</button></div>'
      : '';
    var cb;
    if (s.mode === 'file') {
      cb =
        '<label class="dz" for="sFile" id="fileDrop">' +
        ic('upload') +
        '<b>Arraste o jogo aqui ou toque para escolher</b><span>Um arquivo, ou um ZIP com o jogo inteiro: scripts, estilos, imagens, sons e modelos.</span><div class="fmt"><i>HTML</i><i>JS</i><i>TXT</i><i>ZIP</i></div></label><input id="sFile" type="file" accept=".html,.htm,.js,.txt,.zip,application/zip" hidden>' +
        fileOk;
    } else if (big) {
      cb = fileOk || '<div class="empty">Nenhum arquivo.</div>';
    } else {
      cb =
        '<div class="ed"><div class="ed-bar"><div class="dots" style="display:flex"><i></i><i></i><i></i></div><span id="edInfo">' +
        lines +
        ' linhas · ' +
        fmtSize(s.code.length) +
        '</span><button data-a="tpl">Modelo</button><button data-a="sclear">Limpar</button></div>' +
        '<div class="ed-body"><pre id="gut" aria-hidden="true">' +
        gutText(lines) +
        '</pre><div class="hlw"><pre id="hl" aria-hidden="true">' +
        (s.code.length < 8e4 ? hl(s.code) : esc(s.code)) +
        '</pre><textarea id="sCode" wrap="off" spellcheck="false" autocapitalize="off" autocomplete="off" aria-label="Código do jogo" placeholder="Cole aqui o HTML completo ou só o JavaScript do jogo">' +
        esc(s.code) +
        '</textarea></div></div></div>';
    }
    body =
      '<div class="sc"><h3><i>' +
      ic('code') +
      '</i>Origem do código</h3><div class="seg" style="margin-bottom:12px"><button data-a="smode" data-v="file" aria-pressed="' +
      (s.mode === 'file') +
      '">Enviar arquivo</button><button data-a="smode" data-v="code" aria-pressed="' +
      (s.mode === 'code') +
      '">Colar código</button><button data-a="tplmode">Modelo</button></div>' +
      cb +
      '<p class="note">Roda tudo que o navegador executa: HTML, CSS, JavaScript, WebGL, Canvas e WebAssembly. Jogos de Unity, Godot ou Emscripten entram depois de exportados para a web (envie o ZIP).</p></div>' +
      codeScanHtml(s) +
      '<button class="btn full" data-a="stest">' +
      ic('play') +
      'Testar o jogo agora</button><p class="note">Abre o jogo como o jogador vai ver, sem publicar e sem salvar progresso.</p>';
  } else if (sec === 'mis') {
    body = misForm(s);
  } else if (sec === 'rev') {
    scanRun();
    body = notesBox(s) + scanCard(s) + revHtml(s);
  } else {
    var ctl = [
      ['touch', 'Toque'],
      ['keyboard', 'Teclado'],
      ['gamepad', 'Gamepad'],
    ];
    body =
      '<div class="sc"><h3><i>' +
      ic('cog') +
      '</i>Configurações avançadas</h3>' +
      '<label class="f" for="sVer">Versão do jogo</label><input class="in" id="sVer" value="' +
      esc(s.ver || '1.0.0') +
      '" maxlength="12" placeholder="1.0.0" autocomplete="off">' +
      '<label class="f">Orientação da tela</label>' +
      segS(
        [
          ['portrait', 'Retrato'],
          ['landscape', 'Paisagem'],
          ['auto', 'Ambas'],
        ],
        s.ori || 'auto',
        'sori',
      ) +
      '<p class="note">Ao abrir o jogo, o app gira para a posição escolhida.</p>' +
      swS('Tela cheia automática', 'fs', s.fs) +
      '<label class="f">Controles</label><div class="tagl">' +
      ctl
        .map(function (c) {
          return '<button class="chip" data-a="sctl" data-v="' + c[0] + '" aria-pressed="' + !!s.ctl[c[0]] + '">' + c[1] + '</button>';
        })
        .join('') +
      '</div>' +
      swS('Salvar o progresso do jogador', 'save', s.save) +
      '<p class="note">Quando ligado, o que o jogo guarda em localStorage fica salvo neste aparelho entre as partidas.</p>' +
      '<label class="f">Monetização</label>' +
      segS(
        [
          ['free', 'Grátis'],
          ['ads', 'Anúncios'],
          ['paid', 'Pago'],
        ],
        s.mon || 'free',
        'smon',
      ) +
      (s.mon === 'paid'
        ? '<label class="f" for="sPrice">Preço em moedas</label><input class="in" id="sPrice" inputmode="numeric" maxlength="4" value="' +
          esc(String(s.price || '')) +
          '" placeholder="Ex.: 150"><p class="note">Você recebe 70% de cada venda, em moedas.</p>'
        : '') +
      '<label class="tg" style="margin-top:6px"><span>Acesso antecipado<small class="note" style="display:block;margin:0">Marca o jogo como em desenvolvimento e o mostra na seção própria.</small></span><input type="checkbox" data-early' +
      (s.early ? ' checked' : '') +
      '></label>' +
      '<label class="f">Visibilidade</label>' +
      segS(
        [
          ['public', 'Público'],
          ['unlisted', 'Não listado'],
          ['private', 'Privado'],
        ],
        s.vis || 'public',
        'svis',
      ) +
      '<p class="note">Não listado só abre por quem tem o endereço do jogo. Privado só você e a administração veem.</p></div>' +
      libsBox(s);
  }
  var nx =
    tabs[
      Math.min(
        tabs
          .map(function (t) {
            return t[0];
          })
          .indexOf(sec) + 1,
        tabs.length - 1,
      )
    ];
  return (
    warn +
    edit +
    tb +
    (s.prev && sec === 'info' ? previewHtml(s) : '') +
    body +
    (sec === 'rev' ? '' : '<button class="btn ghost full nextb" data-a="ssect" data-v="' + nx[0] + '">Próximo: ' + nx[1] + '</button>')
  );
}
function libsBox(s) {
  return (
    '<div class="sc"><h3><i>' +
    ic('cube') +
    '</i>Bibliotecas<small>opcional</small></h3><div class="lchips">' +
    LIBS.map(function (l) {
      return '<button class="lchip" data-a="lib" data-v="' + l[0] + '" aria-pressed="' + !!s.libs[l[0]] + '"><i>' + ic('check') + '</i>' + l[1] + '</button>';
    }).join('') +
    '</div><p class="note">O app carrega a biblioteca marcada. Se o seu HTML já traz a dele, deixe desmarcado.</p></div>' +
    '<div class="sc"><h3><i>' +
    ic('link') +
    '</i>Bibliotecas externas<small>URL ou arquivo</small></h3>' +
    (s.ext.length
      ? '<div class="list" style="margin-bottom:10px">' +
        s.ext
          .map(function (x, i) {
            return (
              '<div class="frow"><div class="body"><b>' +
              esc(x.n) +
              '</b><span class="note">' +
              (x.u ? esc(x.u) : 'Arquivo · ' + fmtSize((x.c || '').length)) +
              '</span></div><button class="ib sm" data-a="extrm" data-v="' +
              i +
              '" aria-label="Remover ' +
              esc(x.n) +
              '">' +
              ic('trash') +
              '</button></div>'
            );
          })
          .join('') +
        '</div>'
      : '') +
    '<label class="f" for="xUrl">Endereço (https)</label><div class="catrow"><input class="in" id="xUrl" placeholder="https://cdn.exemplo.com/lib.min.js" autocapitalize="off" autocomplete="off" inputmode="url"><button class="btn sm" data-a="extadd">' +
    ic('plus') +
    'Adicionar</button></div>' +
    '<label class="btn ghost sm full" for="xFile" style="margin-top:10px">' +
    ic('upload') +
    'Enviar arquivo .js</label><input id="xFile" type="file" accept=".js,text/javascript" hidden>' +
    '<p class="note">Só bibliotecas de quem você confia: elas rodam dentro do jogo. Até 6 itens e 300 KB de arquivos.</p></div>'
  );
}
function codeScanHtml(s) {
  if (!s.code) return '';
  var t = s.code.slice(0, 3e6),
    r = [];
  r.push(['ok', /<html|<!doctype/i.test(t) ? 'HTML completo' : 'Só JavaScript: o app monta a página']);
  var eng = [
    ['Three.js', /THREE\./],
    ['Phaser', /Phaser\./],
    ['Babylon', /BABYLON\./],
    ['PixiJS', /PIXI\./],
    ['WebGL', /getContext\(['"](webgl2?|experimental-webgl)/],
    ['Canvas 2D', /getContext\(['"]2d/],
    ['WebAssembly', /WebAssembly\./],
  ]
    .filter(function (x) {
      return x[1].test(t);
    })
    .map(function (x) {
      return x[0];
    });
  r.push(['ok', eng.length ? 'Detectado: ' + eng.join(', ') : 'Nenhum motor gráfico detectado']);
  if (/\b(alert|confirm|prompt)\s*\(/.test(t)) r.push(['warn', 'Usa alert, confirm ou prompt: podem ser bloqueados no app']);
  if (/(src|href)=["']https?:\/\//i.test(t) && !s.ext.length) r.push(['warn', 'Carrega arquivos de endereços externos: precisa de internet']);
  if (/<html|<!doctype/i.test(t) && !/name=["']viewport/i.test(t)) r.push(['warn', 'Sem meta viewport: pode ficar pequeno no celular']);
  if (!/touchstart|pointerdown|click|mousedown|keydown|gamepad/i.test(t)) r.push(['warn', 'Nenhum controle detectado (toque, clique, teclado ou gamepad)']);
  if (/localStorage/.test(t) && !s.save) r.push(['warn', 'Usa localStorage: ligue "Salvar o progresso" em Avançado']);
  if (s.code.length > 1.5e6) r.push(['warn', 'Código grande (' + fmtSize(s.code.length) + '): pode demorar para abrir']);
  return (
    '<div class="sc"><h3><i>' +
    ic('chart') +
    '</i>Análise do código<small>automática</small></h3><div class="scan">' +
    r
      .map(function (x) {
        return '<div class="ck ' + x[0] + '">' + (x[0] === 'ok' ? ic('check') : ic('alert')) + '<span>' + x[1] + '</span></div>';
      })
      .join('') +
    '</div></div>'
  );
}
function revHtml(s) {
  var big = s.code.length;
  var rows = [
    ['Nome do jogo', !!s.title.trim(), s.title.trim() || 'Falta o nome', 'info'],
    ['Descrição', s.desc.trim().length >= 10, s.desc.trim().length >= 10 ? s.desc.trim().length + ' letras' : 'Escreva uma frase de como se joga', 'info'],
    ['Capa', !!s.cover, s.cover ? 'Enviada' : 'Sem capa: o jogo usa uma cor padrão', 'info'],
    ['Código', !!s.code.trim(), s.code.trim() ? fmtSize(big) : 'Cole ou envie o código', 'code'],
    ['Versão', /^[0-9A-Za-z][0-9A-Za-z.+-]{0,11}$/.test((s.ver || '').trim()), 'v' + (s.ver || '?'), 'adv'],
    ['Novidades', !!(s.notes || '').trim(), (s.notes || '').trim() ? 'Escritas' : 'Nenhuma (opcional)', 'rev'],
  ];
  if (featOn('missions')) rows.splice(5, 0, ['Missões', s.mis.length > 0, s.mis.length ? s.mis.length + ' criada(s)' : 'Nenhuma (opcional)', 'mis']);
  if (s.mon === 'paid') rows.push(['Preço', +s.price > 0, +s.price > 0 ? s.price + ' moedas' : 'Defina o preço em moedas', 'adv']);
  var need = rows.filter(function (r) {
    return !r[1] && (r[0] === 'Nome do jogo' || r[0] === 'Código' || r[0] === 'Versão' || r[0] === 'Preço');
  }).length;
  var monL = { free: 'Grátis', ads: 'Com anúncios', paid: 'Pago · ' + (s.price || 0) + ' moedas' }[s.mon || 'free'],
    visL = visLabel(s.vis || 'public');
  return (
    '<div class="sc"><h3><i>' +
    ic('check') +
    '</i>Revisão<small>' +
    (need ? need + ' pendência(s)' : 'pronto para publicar') +
    '</small></h3><div class="scan">' +
    rows
      .map(function (r) {
        return (
          '<button class="ck rv ' +
          (r[1] ? 'ok' : 'warn') +
          '" data-a="ssect" data-v="' +
          r[3] +
          '">' +
          (r[1] ? ic('check') : ic('alert')) +
          '<span><b>' +
          r[0] +
          '</b> · ' +
          esc(r[2]) +
          '</span></button>'
        );
      })
      .join('') +
    '</div></div>' +
    '<div class="sc"><h3><i>' +
    ic('eye') +
    '</i>Resumo<small>como vai sair</small></h3><div class="sumr"><div><span>Tipo</span><b>' +
    esc(s.kind || kindNames()[0]) +
    ' · ' +
    dimL(s.dim) +
    ' · ' +
    esc(s.cat) +
    '</b></div><div><span>Classificação</span><b>' +
    esc(s.age) +
    '</b></div><div><span>Visibilidade</span><b>' +
    visL +
    '</b></div><div><span>Monetização</span><b>' +
    monL +
    (s.early ? ' · Antecipado' : '') +
    '</b></div><div><span>Orientação</span><b>' +
    { portrait: 'Retrato', landscape: 'Paisagem', auto: 'Ambas' }[s.ori || 'auto'] +
    '</b></div></div></div>' +
    '<div class="actbar flat"><button class="btn ghost" data-a="stest">' +
    ic('play') +
    'Testar</button><button class="btn ghost" data-a="draftsave">' +
    ic('save') +
    'Rascunho</button><button class="btn" data-a="spub">' +
    ic('upload') +
    (s.editId ? 'Salvar' : 'Publicar') +
    '</button></div>' +
    draftsHtml()
  );
}
function notesBox(s) {
  return (
    '<div class="sc"><h3><i>' +
    ic('edit') +
    '</i>Novidades desta versão<small>opcional</small></h3><textarea class="in" id="sNotes" maxlength="300" placeholder="Conte o que mudou: novos níveis, correções, melhorias">' +
    esc(s.notes || '') +
    '</textarea><div class="cnt" id="ncnt">' +
    (s.notes || '').length +
    '/300</div><p class="note">Aparece na página do jogo e nas Atualizações de jogos do Início.</p></div>'
  );
}
function gamesView() {
  var h = myGamesHtml();
  return myGames().length ? h : h + '<div style="margin-top:12px"><button class="btn sm" data-a="stab" data-v="pub">Criar um jogo</button></div>';
}
function creator() {
  var gs = myGames();
  if (!gs.length)
    return '<div class="empty">O painel aparece depois que você publicar o primeiro jogo.<div style="margin-top:12px"><button class="btn sm" data-a="stab" data-v="pub">Publicar um jogo</button></div></div>';
  var rows, tot;
  if (on()) {
    if (!S.rstats) return '<div class="empty">Carregando os números do servidor…</div>';
    rows = S.rstats.games.map(function (g) {
      return { t: g.title, n: g.plays, r: g.rating };
    });
    tot = S.rstats.totals.plays;
  } else {
    rows = S.mine.map(function (g) {
      return { t: g.title, n: S.pc[g.id] || 0, r: avg(g.id) };
    });
    tot = rows.reduce(function (a, r) {
      return a + r.n;
    }, 0);
  }
  var max = Math.max.apply(
    null,
    rows
      .map(function (r) {
        return r.n;
      })
      .concat([1]),
  );
  var rs = rows
      .map(function (r) {
        return r.r;
      })
      .filter(Boolean),
    ra = rs.length
      ? (
          rs.reduce(function (a, b) {
            return a + +b;
          }, 0) / rs.length
        ).toFixed(1)
      : '—';
  var ck = [
    ['Pelo menos um jogo publicado', gs.length > 0],
    [
      'Descrição preenchida',
      gs.every(function (g) {
        return g.desc && g.desc !== 'Jogo publicado no Game Studio.';
      }),
    ],
    [
      'Classificação definida',
      gs.every(function (g) {
        return !!g.age;
      }),
    ],
    ['Jogo jogado ao menos uma vez', tot > 0],
  ];
  return (
    '<div class="kpis"><div class="panel"><b>' +
    gs.length +
    '</b><span>Jogos publicados</span></div><div class="panel"><b>' +
    tot +
    '</b><span>Partidas</span></div><div class="panel"><b>' +
    ra +
    '</b><span>Avaliação média</span></div>' +
    (on() && S.rstats
      ? '<div class="panel"><b>' +
        (S.rstats.totals.sales || 0) +
        '</b><span>Vendas de jogos</span></div><div class="panel"><b>' +
        (S.rstats.totals.earned || 0) +
        '</b><span>Moedas ganhas</span></div>'
      : '') +
    '</div>' +
    (on() && S.rstats && S.rstats.totals.sales
      ? '<div class="sec"><h2>Vendas por jogo</h2></div><div class="panel">' +
        S.rstats.games
          .filter(function (g) {
            return g.sales;
          })
          .map(function (g) {
            return '<div class="row" style="padding:4px 0"><span>' + esc(g.title) + '</span><b>' + g.sales + ' · ' + g.earned + ' moedas</b></div>';
          })
          .join('') +
        '</div>'
      : '') +
    '<div class="sec"><h2>Partidas por jogo</h2></div><div class="panel">' +
    rows
      .map(function (r) {
        return (
          '<div class="hb"><span>' + esc(r.t) + '</span><div class="bar-xp"><i style="width:' + (r.n / max) * 100 + '%"></i></div><b>' + r.n + '</b></div>'
        );
      })
      .join('') +
    '</div>' +
    '<div class="sec"><h2>Checklist de publicação</h2></div><div class="panel">' +
    ck
      .map(function (c) {
        return '<div class="ck ' + (c[1] ? 'ok' : '') + '">' + (c[1] ? ic('check') : '<i></i>') + '<span>' + c[0] + '</span></div>';
      })
      .join('') +
    '</div>'
  );
}
function achList() {
  return [
    ['Primeira partida', S.plays, 1],
    ['Dez partidas', S.plays, 10],
    ['Cinquenta partidas', S.plays, 50],
    ['Colecionador (5 jogos)', libCount(), 5],
    ['Criador', myGames().length, 1],
    ['Estúdio ativo (3 jogos)', myGames().length, 3],
    ['Crítico', myReviews(), 1],
    ['Comunicativo', postCount(), 1],
    ['Sociável (5 amigos)', friendCount(), 5],
    ['Nível 5', level().n, 5],
  ];
}
function profile() {
  var l = level(),
    nm = myName(),
    isAdm = on() && S.user.role === 'admin',
    al = achList(),
    done = al.filter(function (a) {
      return a[1] >= a[2];
    }).length,
    bio = myBio();
  var icons = ['play', 'play', 'play', 'lib', 'studio', 'studio', 'chat', 'chat', 'users', 'star'];
  var leg = al
    .map(function (a, i) {
      return { ok: a[1] >= a[2], n: a[0].replace(/ \(.*\)/, ''), i: icons[i] || 'star' };
    })
    .sort(function (x, y) {
      return (y.ok ? 1 : 0) - (x.ok ? 1 : 0);
    })
    .slice(0, 6);
  var fr = on() && S.user.frame ? ' ' + S.user.frame.replace('_', '-') : '',
    bn = on() && S.user.banner ? ' ' + S.user.banner.replace('_', '-') : '';
  var cov = on() && S.user.bannerImg ? ' style="background-image:url(' + S.user.bannerImg + ')"' : '';
  var plan = on() ? (S.user.role === 'admin' ? 'Admin' : S.user.studio ? 'Ativo' : 'Ver') : 'Ver';
  var fav =
    on() && S.user.favGames && S.user.favGames.length
      ? '<div class="favs"><span>Gosto de jogar</span>' +
        S.user.favGames
          .map(function (g) {
            return '<em>' + esc(g) + '</em>';
          })
          .join('') +
        '</div>'
      : '';
  var pl = on() && S.user.platform ? { celular: 'Celular', pc: 'Computador', console: 'Console', todos: 'Em qualquer aparelho' }[S.user.platform] : '';
  return (
    '<div class="pf-cover' +
    (cov ? ' img' : bn || ' bn-default') +
    '"' +
    cov +
    '><label class="cvb" for="pfCover" aria-label="Trocar capa do perfil" title="Trocar capa">' +
    ic('edit') +
    '</label><input type="file" id="pfCover" class="vh" accept="image/*"></div>' +
    '<div class="pf-head"><div class="pf-av' +
    fr +
    '">' +
    avatarEl(myAvatar(), nm, 'xl') +
    '<label class="cam" for="pfQuick" aria-label="Trocar foto de perfil">' +
    ic('camera') +
    '</label><input type="file" id="pfQuick" class="vh" accept="image/*"><div class="lvl">NÍVEL<b>' +
    l.n +
    '</b></div></div>' +
    '<div class="pf-info"><h1' +
    (on() && S.user.ncolor ? ' class="' + S.user.ncolor.replace('_', '-') + '"' : '') +
    '>' +
    esc(nm) +
    '</h1>' +
    (on() && S.user.titleName ? '<div class="ttl">' + esc(S.user.titleName) + '</div>' : '') +
    '<div class="chips2">' +
    (on()
      ? '<span class="idc" title="Seu ID de jogador">ID <b>#' +
        esc(S.user.uid || '000') +
        '</b></span><button class="idc coin" data-a="sttab" data-v="coins" aria-label="Moedas">' +
        ic('coin') +
        '<b>' +
        (S.user.coins || 0) +
        '</b></button>'
      : '<span class="idc">Offline</span>') +
    (isAdm ? '<span class="idc adm">Admin</span>' : '') +
    (on() && S.user.premium ? '<span class="idc prem">' + ic('star') + 'Premium</span>' : '') +
    (pl ? '<span class="idc">' + esc(pl) + '</span>' : '') +
    '</div>' +
    (bio ? '<div class="st">' + esc(bio) + '</div>' : '') +
    '<div class="pf-xp"><span><b>' +
    l.cur +
    '</b>/' +
    l.max +
    ' XP</span><div class="bar-xp"><i style="width:' +
    (l.cur / l.max) * 100 +
    '%"></i></div></div></div></div>' +
    fav +
    '<div class="pstats"><div class="pstat">' +
    ic('lib') +
    '<div><b>' +
    libCount() +
    '</b><span>Biblioteca</span></div></div><div class="pstat">' +
    ic('pad') +
    '<div><b>' +
    S.plays +
    '</b><span>Partidas</span></div></div><div class="pstat">' +
    ic('studio') +
    '<div><b>' +
    myGames().length +
    '</b><span>Publicados</span></div></div></div>' +
    (on()
      ? ''
      : '<div class="panel mini" style="margin-top:10px"><div class="row"><div><b>Jogue com amigos</b><div class="note" style="margin:2px 0 0">Entre para publicar, fazer amigos e conversar.</div></div><button class="btn sm" data-a="sub" data-v="auth">Entrar</button></div></div>') +
    '<div class="sec tight"><h2>Meu legado</h2><button data-a="sub" data-v="ach">Ver todos</button></div><div class="legacy">' +
    leg
      .map(function (x) {
        return '<div class="lg' + (x.ok ? ' ok' : '') + '"><i>' + (x.ok ? ic(x.i) : ic('lock')) + '</i>' + esc(x.n) + '</div>';
      })
      .join('') +
    '</div>' +
    '<div class="tiles">' +
    mtile('edit', 'Editar perfil', 'sub', 'editprof', '') +
    (featOn('missions') ? mtile('star', 'Missões', 'sub', 'missions', mAll().done.length) : '') +
    mtile('trophy', 'Conquistas', 'sub', 'ach', done + '/' + al.length) +
    mtile('chart', 'Ranking', 'sub', 'ranking', '') +
    mtile(
      'heart',
      'Desejos',
      'sub',
      'wish',
      Object.keys(S.wish).filter(function (k) {
        return S.wish[k] && find(k);
      }).length,
    ) +
    mtile('studio', 'Meu plano', 'plans', '', plan) +
    mtile('star', 'Cores e skins', 'sttab', 'skins', '') +
    '</div>'
  );
}
function mtile(i, l, a, v, b) {
  return (
    '<button class="mtile" data-a="' +
    a +
    '"' +
    (v ? ' data-v="' + v + '"' : '') +
    '>' +
    ic(i) +
    '<span>' +
    l +
    '</span>' +
    (b !== undefined && b !== '' ? '<em>' + b + '</em>' : '') +
    '</button>'
  );
}
function pfInit() {
  return {
    name: myName(),
    bio: myBio(),
    avatar: myAvatar(),
    fav: on() && S.user.favGames ? S.user.favGames.join(', ') : '',
    plat: on() ? S.user.platform || '' : '',
  };
}
var PLATS = [
  ['', 'Não informar'],
  ['celular', 'Celular'],
  ['pc', 'Computador'],
  ['console', 'Console'],
  ['todos', 'Em qualquer aparelho'],
];
function editprof() {
  var f = S.pf || (S.pf = pfInit()),
    o = on();
  var ext = o
    ? '<div><label class="f" for="pfFav">Jogos que eu gosto de jogar <span class="mut">(até 8, separe por vírgula)</span></label><input class="in" id="pfFav" value="' +
      esc(f.fav || '') +
      '" maxlength="200" placeholder="Ex.: Minecraft, Free Fire, Xadrez" autocomplete="off"></div>' +
      '<div><label class="f" for="pfPlat">Onde eu jogo</label><select class="in" id="pfPlat">' +
      PLATS.map(function (x) {
        return '<option value="' + x[0] + '"' + (f.plat === x[0] ? ' selected' : '') + '>' + x[1] + '</option>';
      }).join('') +
      '</select></div>' +
      '<div class="pf-pic"><div class="pf-cthumb' +
      (S.user.bannerImg ? ' img' : S.user.banner ? ' ' + S.user.banner.replace('_', '-') : ' bn-default') +
      '"' +
      (S.user.bannerImg ? ' style="background-image:url(' + S.user.bannerImg + ')"' : '') +
      '></div><div class="acts"><label class="btn sm" for="pfCover">' +
      ic('edit') +
      'Trocar capa</label>' +
      (S.user.bannerImg ? '<button class="btn ghost sm" data-a="pfcvrm">' + ic('trash') + 'Remover capa</button>' : '') +
      '</div></div>'
    : '';
  var look = o
    ? '<div class="panel pf-look"><h3 style="margin:0 0 4px">Aparência do perfil</h3><p class="note" style="margin:0 0 6px">Cor do nome, fundo, moldura e título que você já tem (ou que são grátis). Para ter mais, abra a Loja.</p>' +
      (S.store
        ? ['ncolor', 'banner', 'frame', 'title']
            .map(function (x) {
              return skinGrp(x, true);
            })
            .join('')
        : '<div class="empty">Carregando…</div>') +
      '<button class="btn ghost sm" data-a="sttab" data-v="skins" style="margin-top:8px">' +
      ic('star') +
      'Ver tudo na Loja</button></div>'
    : '';
  return (
    subhead('Editar perfil') +
    '<div class="panel pf-edit"><div class="pf-pic">' +
    avatarEl(f.avatar, f.name, 'xl') +
    '<div class="acts"><label class="btn sm" for="pfIn">' +
    ic('camera') +
    'Trocar foto</label>' +
    (f.avatar ? '<button class="btn ghost sm" data-a="pfrm">' + ic('trash') + 'Remover</button>' : '') +
    '</div><input type="file" id="pfIn" class="vh" accept="image/*"></div>' +
    '<div><label class="f" for="pfName">Nome</label><input class="in" id="pfName" value="' +
    esc(f.name) +
    '" maxlength="20" autocomplete="off"></div>' +
    '<div><label class="f" for="pfBio">Sobre você</label><textarea class="in" id="pfBio" maxlength="120" placeholder="Conte algo sobre você">' +
    esc(f.bio) +
    '</textarea></div>' +
    ext +
    '<button class="btn full" data-a="pfsave">' +
    ic('check') +
    'Salvar perfil</button></div>' +
    look +
    '<p class="note">Nome com 3 a 20 letras, números, _ . ou -. A foto e a capa são reduzidas automaticamente.</p>'
  );
}
function ach() {
  return (
    subhead('Conquistas') +
    '<div class="list">' +
    achList()
      .map(function (a) {
        var p = Math.min(a[1], a[2]),
          ok = a[1] >= a[2];
        return (
          '<div class="li"><div class="avatar" style="width:40px;height:40px;font-size:16px;' +
          (ok ? '' : 'filter:grayscale(1);opacity:.5') +
          '">' +
          (ok ? ic('check') : ic('trophy')) +
          '</div><div class="body"><div class="row"><b>' +
          a[0] +
          '</b><span class="badge' +
          (ok ? ' ok' : '') +
          '">' +
          (ok ? 'Concluída' : p + '/' + a[2]) +
          '</span></div><div class="bar-xp" style="margin-top:6px"><i style="width:' +
          (p / a[2]) * 100 +
          '%"></i></div></div></div>'
        );
      })
      .join('') +
    '</div>'
  );
}
function wish() {
  var ids = Object.keys(S.wish).filter(function (k) {
    return S.wish[k] && find(k);
  });
  return (
    subhead('Lista de desejos') +
    (ids.length
      ? '<div class="grid">' +
        ids
          .map(function (i) {
            return card(find(i));
          })
          .join('') +
        '</div>'
      : '<div class="empty">Toque no coração de um jogo para guardá-lo aqui.</div>')
  );
}
var NHINT =
  '<p class="note" style="text-align:center">Deslize para a esquerda para apagar. Avisos comuns somem sozinhos depois de 24 h; os importantes ficam até você apagar.</p>';
