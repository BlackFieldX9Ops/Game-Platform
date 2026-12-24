/* ---------- dados ---------- */
function listed(g) {
  return (!g.status || g.status === 'published') && (!g.vis || g.vis === 'public');
}
function allRaw() {
  return on() ? S.rgames : S.rgames.concat(S.mine);
}
function all() {
  return allRaw().filter(listed);
}
function myGames() {
  return on()
    ? S.rgames.filter(function (g) {
        return g.owner === S.user.id;
      })
    : S.mine;
}
function find(id) {
  return allRaw().filter(function (g) {
    return g.id === id;
  })[0];
}
function updList() {
  pruneUpd();
  return on()
    ? S.upd
        .filter(function (u) {
          return u.k === 'update';
        })
        .concat(S.rupd)
    : S.upd;
}
function reviewsOf(id) {
  var g = find(id);
  if (g && g.remote) return S.rvc[id] || [];
  return S.rev[id] || [];
}
function avg(id) {
  var g = find(id);
  if (g && g.remote) return g.rating ? Number(g.rating).toFixed(1) : null;
  var r = reviewsOf(id);
  if (!r.length) return null;
  return (
    r.reduce(function (a, b) {
      return a + b.s;
    }, 0) / r.length
  ).toFixed(1);
}
var SOCK = { invite: 1, joinreq: 1, follow: 1, mention: 1, reply: 1, friend: 1, gameinvite: 1, event: 1 };
function isSoc(n) {
  return !!SOCK[n.k];
}
var IMPK = { update: 1, perm: 1, code: 1, purchase: 1, premium: 1 };
function isImp(n) {
  return !!(n.imp || IMPK[n.k]);
}
function relTs(t) {
  var m = Math.max(0, Math.round((Date.now() - t) / 60000));
  return m < 1 ? 'agora' : m < 60 ? m + ' min' : m < 1440 ? Math.round(m / 60) + ' h' : Math.round(m / 1440) + ' d';
}
// Avisos comuns somem sozinhos depois de 24 h; os importantes ficam até o jogador apagar.
function pruneUpd() {
  var n = Date.now(),
    ch = false;
  S.upd = S.upd.filter(function (u) {
    if (!u.ts) {
      u.ts = n;
      ch = true;
    }
    return isImp(u) || n - u.ts < 864e5;
  });
  if (ch) save('upd');
}
function pushUpd(t, d, ref, kind) {
  S.upd.unshift({ id: 'n' + Date.now(), t: t, d: d, a: 'agora', ts: Date.now(), k: kind || (ref ? 'game' : 'sys'), ref: ref || '' });
  save('upd');
}
function libCount() {
  return Object.keys(S.lib).filter(function (i) {
    return S.lib[i] && find(i);
  }).length;
}
function myReviews() {
  return Object.keys(S.rev).reduce(function (a, k) {
    return a + S.rev[k].length;
  }, 0);
}
function friendCount() {
  return on()
    ? S.rfriends.filter(function (f) {
        return f.status === 'accepted';
      }).length
    : S.friends.length;
}
function postCount() {
  return on()
    ? S.rposts.filter(function (p) {
        return p.author === S.user.name;
      }).length
    : S.posts.length;
}
function friendsVM(rm) {
  if (on())
    return S.rfriends.map(function (f) {
      var pend = f.status === 'pending';
      return {
        n: f.name,
        id: f.id,
        avatar: f.avatar,
        st: pend ? 'pending' : f.online ? 'online' : 'offline',
        pending: pend,
        incoming: f.incoming,
        g: pend ? (f.incoming ? 'Quer ser seu amigo' : 'Pedido enviado') : f.online ? 'Online agora' : 'Offline',
        rm: rm ? ['rmfriendr', f.id, pend ? (f.incoming ? 'Recusar' : 'Cancelar') : 'Remover'] : null,
      };
    });
  return S.friends.map(function (f) {
    return { n: f.n, st: f.st, g: f.g, rm: rm ? ['rmfriend', f.n, 'Remover'] : null };
  });
}

/* ---------- componentes ---------- */
function scanParts(r) {
  var f = r.files || {},
    p = [];
  if (f.img) p.push('imagens ' + fmtSize(f.img));
  if (f.audio) p.push('sons ' + fmtSize(f.audio));
  if (f.other) p.push('outros ' + fmtSize(f.other));
  return p.length ? ' <span class="note" style="margin:0">· ' + p.join(', ') + '</span>' : '';
}
function scanKey(s) {
  return (
    (s.code || '').length +
    '|' +
    Object.keys(s.libs || {})
      .filter(function (k) {
        return s.libs[k];
      })
      .join(',') +
    '|' +
    (s.ext || []).length
  );
}
function scanRun(force) {
  var s = S.studio;
  if (!s || !on() || !s.code || !s.code.trim()) return;
  var k = scanKey(s);
  if (!force && s.scanK === k && (s.scan || s.scanBusy)) return;
  s.scanBusy = 1;
  s.scanK = k;
  s.scanErr = '';
  api('POST', '/games/analyze', {
    code: s.code,
    libs: Object.keys(s.libs || {}).filter(function (x) {
      return s.libs[x];
    }),
    ext: (s.ext || []).map(function (x) {
      return { n: x.n, u: x.u, c: x.c };
    }),
  })
    .then(function (r) {
      s.scan = r.req;
      s.scanBusy = 0;
      if (S.studio === s && s.sect === 'rev') render(true);
    })
    .catch(function (e) {
      s.scanBusy = 0;
      s.scanErr = e.message;
      if (S.studio === s && s.sect === 'rev') render(true);
    });
}
function scanCard(s) {
  if (!on()) return '';
  if (!s.code || !s.code.trim()) return '';
  var r = s.scan,
    h = '<div class="sc"><h3><i>' + ic('chart') + '</i>Análise do arquivo<small>automática</small></h3>';
  if (s.scanBusy && !r) return h + '<p class="note">Lendo o arquivo do jogo…</p></div>';
  if (!r)
    return h + '<p class="note">' + esc(s.scanErr || 'Ainda não analisado.') + '</p><button class="btn ghost sm" data-a="sscan">Analisar agora</button></div>';
  return (
    h +
    '<div class="sumr"><div><span>Tamanho</span><b>' +
    esc(r.size) +
    '</b></div><div><span>Memória</span><b>' +
    esc(r.ram) +
    '</b></div><div><span>Recomendado</span><b>' +
    esc(r.ramRec) +
    '</b></div><div><span>Gráficos</span><b>' +
    esc(r.gfx) +
    '</b></div><div><span>Android</span><b>' +
    esc(r.android) +
    '+</b></div><div><span>Internet</span><b>' +
    (r.online ? 'Precisa' : 'Não precisa') +
    '</b></div></div>' +
    (r.engines && r.engines.length ? '<p class="note">Detectado: ' + esc(r.engines.join(', ')) + '</p>' : '') +
    '<p class="note">Esses requisitos aparecem sozinhos na página do jogo. São uma estimativa feita só lendo o arquivo (o jogo não é executado).' +
    (s.scanBusy ? ' Atualizando…' : '') +
    '</p><button class="btn ghost sm" data-a="sscan">Analisar de novo</button></div>'
  );
}
function dimL(d) {
  return d === 'Misto' ? '2D e 3D' : d || '2D';
}
function kindNames() {
  var k = on() && S.srvKinds && S.srvKinds.length ? S.srvKinds : ['Jogo', 'Aplicativo'];
  return k;
}
function catNames() {
  return S.srvCats
    ? S.srvCats
    : S.cats ||
        CATS.map(function (c) {
          return c[0];
        });
}
function catIcon(n) {
  for (var i = 0; i < CATS.length; i++) if (CATS[i][0] === n) return CATS[i][1];
  return 'pad';
}
function CATL() {
  return catNames().map(function (n) {
    return [n, catIcon(n)];
  });
}
function isFeat(g) {
  return g.remote ? !!g.featured : !!S.feat[g.id];
}
function featFirst(a) {
  return a.filter(isFeat).concat(
    a.filter(function (g) {
      return !isFeat(g);
    }),
  );
}
function cover(g, cls) {
  return (
    '<div class="cover ' +
    (cls || '') +
    '" style="background:linear-gradient(135deg,' +
    g.color[0] +
    ',' +
    g.color[1] +
    ')">' +
    (g.cover ? '<img src="' + g.cover + '" alt="" loading="lazy">' : ic(g.icon || 'pad')) +
    (isFeat(g) ? '<span class="tag star">' + ic('star') + 'Destaque</span>' : '') +
    (gEarly(g) ? '<span class="tag early">Antecipado</span>' : '') +
    '<span class="tag">' +
    g.dim +
    '</span></div>'
  );
}
function card(g) {
  var a = avg(g.id);
  return (
    '<button class="card" data-a="open" data-v="' +
    g.id +
    '" aria-label="Abrir ' +
    esc(g.title) +
    '">' +
    cover(g) +
    '<div class="meta"><div class="t">' +
    esc(g.title) +
    (g.status === 'removed' ? ' <span class="badge warn">Removido da Loja</span>' : '') +
    '</div><div class="row"><span class="g">' +
    esc(g.genre) +
    '</span>' +
    (gPrice(g) && !gOwned(g) ? '<span class="ptag">' + ic('coin') + gPrice(g) + '</span>' : '<span class="stars">' + (a ? '★ ' + a : 'Novo') + '</span>') +
    '</div></div></button>'
  );
}
function subhead(t) {
  return (
    '<div class="row" style="margin:4px 0 12px;justify-content:flex-start;gap:10px"><button class="ib" data-a="back" aria-label="Voltar">' +
    ic('back') +
    '</button><h1 style="margin:0">' +
    t +
    '</h1></div>'
  );
}
function mrow(i, l, a, v, b) {
  return (
    '<button class="mrow" data-a="' +
    a +
    '"' +
    (v ? ' data-v="' + v + '"' : '') +
    '>' +
    ic(i) +
    '<span>' +
    l +
    '</span>' +
    (b !== undefined && b !== '' ? '<em>' + b + '</em>' : '') +
    ic('chev', 'chv') +
    '</button>'
  );
}
function starRow(n) {
  var s = '';
  for (var i = 1; i <= 5; i++)
    s +=
      '<svg viewBox="0 0 24 24" width="13" height="13" fill="' +
      (i <= n ? '#fbbf24' : 'none') +
      '" stroke="#fbbf24" stroke-width="2" stroke-linejoin="round" style="display:inline-block;vertical-align:-1px">' +
      P.star +
      '</svg>';
  return s;
}
function sw(label, key) {
  return '<label class="tg"><span>' + label + '</span><input type="checkbox" data-cfg="' + key + '"' + (S.cfg[key] ? ' checked' : '') + '></label>';
}
function swipeWrap(id, html) {
  return '<div class="swp" data-nid="' + esc(id) + '"><div class="swc">' + html + '</div></div>';
}
function impBadge(u) {
  return isImp(u) ? ' <span class="badge warn">Importante</span>' : '';
}
