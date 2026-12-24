/* ---------- conta e servidor ---------- */
function on() {
  return !!(S.token && S.user);
}
function myName() {
  return on() ? S.user.name : S.name;
}
function myAvatar() {
  return on() ? S.user.avatar || '' : S.avatar;
}
function myBio() {
  return on() ? S.user.bio || '' : S.bio;
}
function avatarEl(url, nm, cls, fr) {
  return (
    '<div class="avatar' +
    (cls ? ' ' + cls : '') +
    (fr ? ' ' + String(fr).replace('_', '-') : '') +
    '">' +
    (url ? '<img src="' + url + '" alt="">' : esc(((nm || 'J')[0] || 'J').toUpperCase())) +
    '</div>'
  );
}
function released() {
  var r = S.rgames
    .slice()
    .sort(function (a, b) {
      return b.rid - a.rid;
    })
    .concat(on() ? [] : S.mine.slice().reverse())
    .filter(listed);
  return r;
}
function xpNow() {
  return (on() ? S.user.xp : S.xp) + mxp();
}
function level() {
  var x = xpNow();
  return { n: Math.floor(x / 500) + 1, cur: x % 500, max: 500 };
}
function base() {
  return (S.server || '').replace(/\/+$/, '');
}
async function api(method, url, body, again) {
  var r;
  try {
    r = await fetch(base() + '/api' + url, {
      method: method,
      headers: Object.assign(
        { 'content-type': 'application/json' },
        S.token ? { authorization: 'Bearer ' + S.token } : {},
        S.cTok && S.cExp > Date.now() ? { 'x-confirm': S.cTok } : {},
      ),
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (e) {
    throw new Error('Sem conexão com o servidor');
  }
  var j = {};
  try {
    j = await r.json();
  } catch (e) {}
  if (r.status === 503 && /manuten/i.test(j.error || '')) S.maint = { on: true, msg: String(j.error).replace(/^Em manutenção:\s*/, '') };
  if (r.status === 428 && !again && typeof wsConfirm === 'function') {
    if (await wsConfirm()) return api(method, url, body, 1);
    throw new Error('Confirmação cancelada');
  }
  if (!r.ok) {
    if (r.status === 401 && S.token) {
      logout(true);
      throw new Error('Sua sessão expirou. Entre de novo.');
    }
    throw new Error(j.error || 'Erro do servidor (' + r.status + ')');
  }
  return j;
}
async function probe() {
  try {
    var c = new AbortController(),
      t = setTimeout(function () {
        c.abort();
      }, 3500);
    var r = await fetch(base() + '/api/health', { signal: c.signal });
    clearTimeout(t);
    var j = await r.json();
    S.srvOk = !!(j && j.ok);
    S.maint = j && j.maintenance && j.maintenance.on ? j.maintenance : null;
  } catch (e) {
    S.srvOk = false;
  }
  return S.srvOk;
}
function mapGame(g) {
  var st = g.settings || {};
  return {
    ai: !!g.ai,
    tags: g.tags || [],
    ver: g.version || '1.0.0',
    vis: g.visibility || 'public',
    status: g.status || 'published',
    cfg: st,
    created: g.created_at || '',
    upd: g.updated_at || '',
    rc: g.review_count || 0,
    ori: g.orientation || 'auto',
    cover: g.cover || '',
    featured: !!g.featured,
    id: 'r' + g.id,
    rid: g.id,
    remote: 1,
    title: g.title,
    genre: g.category,
    cat: g.category,
    dim: g.dim,
    age: g.age,
    desc: g.description,
    rating: g.rating,
    dl: String(g.plays),
    color: PAL[g.id % PAL.length],
    icon: g.dim === '3D' ? 'cube' : 'pad',
    dev: g.developer,
    owner: g.owner_id,
  };
}
function libsMap(a) {
  var o = {};
  (a || []).forEach(function (k) {
    o[k] = true;
  });
  return o;
}
/* Sem conta também dá para ver a Loja e os jogos lançados; para jogar, é só entrar. */
async function guestLoad() {
  if (on()) return;
  try {
    var r = await Promise.all([api('GET', '/games?limit=60'), api('GET', '/categories')]);
    if (on()) return;
    S.rgames = r[0].games.map(mapGame);
    S.srvCats = r[1].categories;
    render(true);
  } catch (e) {}
}
async function refreshAll() {
  if (!on()) return guestLoad();
  syncPull();
  try {
    var r = await Promise.all([
      api('GET', '/games?limit=60'),
      api('GET', '/my/games'),
      api('GET', '/library'),
      api('GET', '/wishlist'),
      api('GET', '/posts?filter=' + S.cf),
      api('GET', '/friends'),
      api('GET', '/notifications'),
      api('GET', '/me'),
      api('GET', '/categories'),
    ]);
    var seen = {},
      list = [];
    r[0].games.concat(r[1].games, r[2].games).forEach(function (g) {
      if (!seen[g.id]) {
        seen[g.id] = 1;
        list.push(mapGame(g));
      }
    });
    S.rgames = list;
    // Jogo apagado pela administração: some do histórico e do progresso salvo (menos para quem comprou, que ainda o recebe do servidor).
    var have = {};
    list.forEach(function (g) {
      have[g.id] = 1;
    });
    [S.pc, S.saves].forEach(function (o) {
      Object.keys(o).forEach(function (k) {
        if (k[0] === 'r' && !have[k]) delete o[k];
      });
    });
    sv('gp_pc', S.pc);
    sv('gp_saves', S.saves);
    [S.lib, S.wish].forEach(function (o) {
      Object.keys(o).forEach(function (k) {
        if (k[0] === 'r') delete o[k];
      });
    });
    r[2].games.forEach(function (g) {
      S.lib['r' + g.id] = 1;
    });
    r[3].games.forEach(function (g) {
      S.wish['r' + g.id] = 1;
    });
    S.rposts = r[4].posts;
    S.rfriends = r[5].friends;
    S.rupd = r[6].notifications.map(mapNotif);
    S.user = r[7].user;
    S.srvCats = r[8].categories;
    api('GET', '/kinds')
      .then(function (k) {
        S.srvKinds = k.kinds;
      })
      .catch(function () {});
    loadConvs();
    sv('gp_user', S.user);
    save('lib');
    save('wish');
    cacheSave();
  } catch (e) {
    toast(e.message);
  }
  render(true);
}
async function refreshFriends() {
  if (!on()) return;
  try {
    S.rfriends = (await api('GET', '/friends')).friends;
    if ((S.sub === 'community' && S.ctab === 'friends') || (!S.sub && !S.detail && S.tab === 'home')) render(true);
    loadConvs();
  } catch (e) {}
}
async function loadReviews(id) {
  var g = find(id);
  if (!g || !g.remote) return;
  try {
    S.rvc[id] = (await api('GET', '/games/' + g.rid + '/reviews')).reviews.map(function (r) {
      return { n: r.author, s: r.stars, t: r.text, d: rel(r.created_at) };
    });
    if (S.detail === id) render(true);
  } catch (e) {
    toast(e.message);
  }
}
async function loadStats() {
  try {
    S.rstats = await api('GET', '/creator/stats');
    render(true);
  } catch (e) {
    toast(e.message);
  }
}
/* Tempo real pelo Supabase Realtime: o servidor diz em quais canais entrar (um deles é secreto, só deste jogador). */
var ws = null,
  wsTimer = null,
  wsBeat = null,
  wsTry = 0;
function closeWs() {
  clearTimeout(wsTimer);
  clearInterval(wsBeat);
  if (ws) {
    ws.onclose = null;
    try {
      ws.close();
    } catch (e) {}
    ws = null;
  }
}
async function connectWs() {
  if (!on()) return;
  closeWs();
  var c;
  try {
    c = await api('GET', '/realtime');
  } catch (e) {
    wsAgain();
    return;
  }
  if (!on() || ws) return;
  var s;
  try {
    s = ws = new WebSocket(c.url + '?apikey=' + encodeURIComponent(c.key) + '&vsn=1.0.0');
  } catch (e) {
    return;
  }
  var ref = 0,
    send = function (topic, event, payload) {
      if (s.readyState === 1) s.send(JSON.stringify({ topic: topic, event: event, payload: payload || {}, ref: String(++ref) }));
    };
  s.onopen = function () {
    wsTry = 0;
    c.topics.forEach(function (t) {
      send('realtime:' + t, 'phx_join', { config: { broadcast: { self: false, ack: false }, presence: { key: '' }, postgres_changes: [], private: false } });
    });
    clearInterval(wsBeat);
    wsBeat = setInterval(function () {
      send('phoenix', 'heartbeat');
    }, 25000);
  };
  s.onmessage = function (ev) {
    var m;
    try {
      m = JSON.parse(ev.data);
    } catch (e) {
      return;
    }
    if (m.event === 'broadcast' && m.payload) onLive(m.payload.payload || {});
  };
  s.onclose = function () {
    clearInterval(wsBeat);
    if (ws === s) ws = null;
    wsAgain();
  };
}
function wsAgain() {
  if (!on()) return;
  clearTimeout(wsTimer);
  wsTimer = setTimeout(connectWs, Math.min(60000, 1500 * Math.pow(2, wsTry++)));
}
function onLive(m) {
  if (m.type === 'message') onIncoming(m.message);
  else if (m.type === 'room') onRoom(m);
  else if (m.type === 'notif') {
    refreshNotifs(true);
    clearTimeout(onLive.f);
    onLive.f = setTimeout(refreshFriends, 300);
  } else if (m.type === 'games') {
    clearTimeout(onLive.h);
    onLive.h = setTimeout(refreshAll, 600 + Math.random() * 2500);
  }
}
/* Sinal de vida: enquanto o app está na tela, a pessoa aparece online. */
function beat(live) {
  if (!on()) return;
  try {
    fetch(base() + '/api/presence', {
      method: 'POST',
      keepalive: true,
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + S.token },
      body: JSON.stringify({ on: live }),
    }).catch(function () {});
  } catch (e) {}
}
document.addEventListener('visibilitychange', function () {
  beat(!document.hidden);
});
/* O arquivo do jogo vem de um endereço temporário do armazenamento, sem passar pelo servidor. */
async function gameCode(r) {
  if (typeof r.code === 'string') return r.code;
  var f;
  try {
    f = await fetch(r.codeUrl);
  } catch (e) {
    throw new Error('Não consegui baixar o jogo. Confira a internet.');
  }
  if (!f.ok) throw new Error('O arquivo do jogo não está disponível agora.');
  return f.text();
}
function onIncoming(m) {
  (S.rooms['direct:' + m.from_id] = S.rooms['direct:' + m.from_id] || []).push(m);
  if (S.sub === 'chat' && S.room && S.room.type === 'direct' && S.room.id === m.from_id) {
    render(true);
    view.scrollTop = view.scrollHeight;
    api('GET', '/messages/' + m.from_id).catch(function () {});
  } else toast('Mensagem de ' + m.from_name + ': ' + (m.text || (m.image ? 'Foto' : 'Jogo')).slice(0, 40));
  loadConvs();
}
function onRoom(e) {
  var m = e.message,
    k = e.space.kind + ':' + e.space.id;
  if (S.rooms[k]) S.rooms[k].push(m);
  if (S.sub === 'space' && S.spc && S.spc.space.id === e.space.id) {
    if (S.spc.msgs) S.spc.msgs.push(m);
    render(true);
    view.scrollTop = view.scrollHeight;
    api('GET', '/spaces/' + e.space.id + '/messages').catch(function () {});
  } else if (S.sub === 'chat' && S.room && S.room.type === e.space.kind && S.room.id === e.space.id) {
    render(true);
    view.scrollTop = view.scrollHeight;
    api('GET', '/spaces/' + e.space.id + '/messages').catch(function () {});
  } else toast(m.author + ' em ' + e.space.name + ': ' + (m.text || (m.image ? 'Foto' : 'Jogo')).slice(0, 40));
  loadConvs();
}
function logout(silent) {
  pushOff(S.token);
  closeWs();
  S.cTok = '';
  S.token = '';
  S.user = null;
  S.rgames = [];
  S.rposts = [];
  S.rfriends = [];
  S.rupd = [];
  S.rvc = {};
  S.rmsgs = {};
  S.rstats = null;
  S.radmin = null;
  S.rconv = [];
  S.cun = 0;
  S.rooms = {};
  S.spc = null;
  S.room = null;
  S.rsp = { group: [], community: [] };
  [S.lib, S.wish].forEach(function (o) {
    Object.keys(o).forEach(function (k) {
      if (k[0] === 'r') delete o[k];
    });
  });
  rmk('gp_token');
  rmk('gp_user');
  rmk('gp_syncts');
  S.vf = null;
  S.fg = null;
  if (S.sub === 'chat' || S.sub === 'admin' || S.sub === 'space' || S.sub === 'cform') {
    S.sub = null;
  }
  if (!silent) toast('Você saiu da conta');
  render();
  guestLoad();
}
async function enter(res) {
  S.token = res.token;
  S.user = res.user;
  sv('gp_token', S.token);
  sv('gp_user', S.user);
  S.sub = null;
  S.tab = 'profile';
  S.detail = null;
  render();
  connectWs();
  await refreshAll();
  pushBoot();
}
