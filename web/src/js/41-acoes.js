/* ---------- eventos ---------- */
/* ---------- chat e comunidade: ações ---------- */
function socKeep() {
  var g = function (i) {
    return document.getElementById(i);
  };
  if (g('chatIn')) S.chd = g('chatIn').value;
  if (S.cform && g('cfName')) {
    var f = S.cform;
    f.name = g('cfName').value;
    f.desc = g('cfDesc').value;
    f.rules = g('cfRules').value;
    f.mem = g('cfMem').value;
    if (g('cfCat')) f.cat = g('cfCat').value;
  }
}
function setCformCover(f) {
  shrinkImg(
    f,
    640,
    360,
    [
      [1, 0.8],
      [0.7, 0.7],
      [0.5, 0.6],
    ],
    150000,
    function (o) {
      socKeep();
      S.cform.cover = o;
      render(true);
    },
  );
}
function spaceList() {
  return (S.rposts || []).concat(S.spc ? S.spc.posts : []);
}
function findPost(id) {
  var l = spaceList();
  for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i];
}
function hubTab(tab) {
  S.sub = 'community';
  S.tab = 'chat';
  S.detail = null;
  S.ctab = tab;
  render();
}
async function reloadPosts() {
  if (S.sub === 'space' && S.spc) {
    try {
      S.spc.posts = (await api('GET', '/posts?space=' + S.spc.space.id)).posts;
    } catch (e) {}
    render(true);
  } else await loadFeed();
}
async function sendMsg() {
  var i = document.getElementById('chatIn'),
    t = i ? i.value.trim() : '';
  if (!on()) {
    if (!t || !S.room) return;
    (S.chats[S.room.name] = S.chats[S.room.name] || []).push({ me: 1, t: t });
    save('chats');
    S.chd = '';
    render(true);
    view.scrollTop = view.scrollHeight;
    return;
  }
  var inSp = S.sub === 'space' && S.spc,
    r = inSp ? { type: 'space', id: S.spc.space.id } : S.room;
  if (!r || (!t && !S.pimg && !S.pgame)) return;
  var body = { text: t };
  if (S.pimg) body.image = S.pimg;
  if (S.pgame && S.pgame[0] === 'r') body.gameId = +S.pgame.slice(1);
  try {
    if (inSp) {
      var a = await api('POST', '/spaces/' + r.id + '/messages', body);
      (S.spc.msgs = S.spc.msgs || []).push(a.message);
    } else if (r.type === 'direct') {
      body.to = r.id;
      var b = await api('POST', '/messages', body);
      (S.rooms['direct:' + r.id] = S.rooms['direct:' + r.id] || []).push(b.message);
    } else {
      var c = await api('POST', '/spaces/' + r.id + '/messages', body);
      (S.rooms[r.type + ':' + r.id] = S.rooms[r.type + ':' + r.id] || []).push(c.message);
    }
  } catch (e) {
    toast(e.message);
    return;
  }
  S.pimg = '';
  S.pgame = '';
  S.gpick = false;
  S.chd = '';
  render(true);
  var n = document.getElementById('chatIn');
  if (n) n.focus();
  view.scrollTop = view.scrollHeight;
  loadConvs();
}
var SOCA = {
  miadd: 1,
  midel: 1,
  nrm: 1,
  sub: 1,
  ctab: 1,
  back: 1,
  cfilter: 1,
  follow: 1,
  post: 1,
  like: 1,
  delpost: 1,
  cmt: 1,
  cmsend: 1,
  delcm: 1,
  spsearch: 1,
  spopen: 1,
  sptab: 1,
  spjoin: 1,
  spdecline: 1,
  spleave: 1,
  spdel: 1,
  spdelno: 1,
  spinv: 1,
  spinvgo: 1,
  spappr: 1,
  spkick: 1,
  evadd: 1,
  evdel: 1,
  cnew: 1,
  cacc: 1,
  csave: 1,
  convopen: 1,
  chatopen: 1,
  invgame: 1,
  pickgame: 1,
  setgame: 1,
  rmimg: 1,
  rmgame: 1,
  addfriend: 1,
};
function socHandles(a, v) {
  if (!SOCA[a]) return false;
  if (a === 'sub') return v === 'friends' || v === 'community';
  if (a === 'back') return !S.detail && (S.sub === 'chat' || S.sub === 'space' || S.sub === 'cform');
  if (a === 'post' || a === 'addfriend') return on();
  if (a === 'like' || a === 'delpost') return on() && String(v)[0] === 'r';
  return true;
}
async function socAct(a, v, t) {
  var g = function (i) {
    var e = document.getElementById(i);
    return e ? e.value.trim() : '';
  };
  switch (a) {
    case 'sub':
      if (v === 'friends' || v === 'community') {
        S.ctab = v === 'friends' ? 'friends' : 'feed';
        S.sub = 'community';
        S.tab = 'chat';
        S.detail = null;
        render();
        socLoad();
        return true;
      }
      return false;
    case 'miadd':
      S.studio.mis = S.studio.mis || [];
      if (S.studio.mis.length < 8) S.studio.mis.push({ id: 'm' + Date.now().toString(36).slice(-6), t: '', d: '', k: 'plays', goal: 3, xp: 30 });
      render(true);
      return true;
    case 'midel':
      S.studio.mis.splice(+v, 1);
      render(true);
      return true;
    case 'nrm':
      var lo = S.upd.filter(function (x) {
        return x.id === v;
      })[0];
      if (lo) {
        S.upd = S.upd.filter(function (x) {
          return x.id !== v;
        });
        save('upd');
      } else if (on()) {
        await api('DELETE', '/notifications/' + v.slice(1));
        S.rupd = S.rupd.filter(function (x) {
          return x.id !== v;
        });
      }
      render(true);
      return true;
    case 'ctab':
      S.sub = 'community';
      S.tab = 'chat';
      S.detail = null;
      S.ctab = v;
      S.sq = '';
      render();
      socLoad();
      return true;
    case 'back':
      if (S.detail) return false;
      if (S.sub === 'chat') {
        hubTab('msgs');
        socLoad();
        return true;
      }
      if (S.sub === 'space' || S.sub === 'cform') {
        var k = S.sub === 'cform' ? S.cform.kind : S.spc ? S.spc.space.kind : 'group';
        S.spInv = false;
        S.spdelc = false;
        hubTab(k === 'group' ? 'groups' : 'comms');
        socLoad();
        return true;
      }
      return false;
    case 'cfilter':
      S.cf = v;
      render(true);
      await loadFeed();
      return true;
    case 'follow':
      if (!on()) return true;
      var fr = await api('POST', '/users/' + v + '/follow');
      spaceList().forEach(function (p) {
        if (String(p.author_id) === v) p.following = fr.following;
      });
      render(true);
      return true;
    case 'post':
      if (!on()) return false;
      if (!S.draft.post.trim()) {
        toast('Escreva algo para publicar');
        return true;
      }
      var pb = { text: S.draft.post.trim() };
      if (S.draft.pg && S.draft.pg[0] === 'r') pb.gameId = +S.draft.pg.slice(1);
      if (v) pb.spaceId = +v;
      await api('POST', '/posts', pb);
      S.draft.post = '';
      S.draft.pg = '';
      toast('Publicado');
      await reloadPosts();
      return true;
    case 'like':
      if (!on() || v[0] !== 'r') return false;
      var p = findPost(+v.slice(1)),
        lr = await api('POST', '/posts/' + v.slice(1) + '/like');
      if (p) {
        p.liked = lr.liked;
        p.likes += lr.liked ? 1 : -1;
      }
      render(true);
      return true;
    case 'delpost':
      if (!on() || v[0] !== 'r') return false;
      await api('DELETE', '/posts/' + v.slice(1));
      S.rposts = S.rposts.filter(function (x) {
        return 'r' + x.id !== v;
      });
      if (S.spc)
        S.spc.posts = S.spc.posts.filter(function (x) {
          return 'r' + x.id !== v;
        });
      render(true);
      return true;
    case 'cmt':
      S.ocm = S.ocm === +v ? null : +v;
      render(true);
      if (S.ocm) loadComments(+v);
      return true;
    case 'cmsend':
      var ct = g('cmIn');
      if (!ct) {
        return true;
      }
      await api('POST', '/posts/' + v + '/comments', { text: ct });
      var pc = findPost(+v);
      if (pc) pc.comments++;
      await loadComments(+v);
      return true;
    case 'delcm':
      var q = v.split(':');
      await api('DELETE', '/comments/' + q[0]);
      var pd = findPost(+q[1]);
      if (pd && pd.comments > 0) pd.comments--;
      await loadComments(+q[1]);
      return true;
    case 'spsearch':
      S.sq = g('spq');
      await loadSpaces(S.ctab === 'groups' ? 'group' : 'community');
      return true;
    case 'spopen':
      S.sub = 'space';
      S.tab = 'home';
      S.detail = null;
      S.spc = null;
      S.sptab = 'feed';
      S.spInv = false;
      S.spdelc = false;
      S.ocm = null;
      render();
      await loadSpace(+v);
      return true;
    case 'sptab':
      S.sptab = v;
      S.ocm = null;
      render(true);
      if (v === 'chat') view.scrollTop = view.scrollHeight;
      return true;
    case 'spjoin':
      var jr = await api('POST', '/spaces/' + S.spc.space.id + '/join');
      toast(jr.status === 'active' ? 'Você entrou' : 'Pedido enviado');
      await loadSpace(S.spc.space.id);
      return true;
    case 'spdecline':
      await api('POST', '/spaces/' + S.spc.space.id + '/decline');
      await loadSpace(S.spc.space.id).catch(function () {});
      return true;
    case 'spleave':
      await api('POST', '/spaces/' + S.spc.space.id + '/leave');
      toast('Você saiu');
      S.spc = null;
      hubTab(S.ctab === 'comms' ? 'comms' : 'groups');
      socLoad();
      return true;
    case 'spdel':
      if (!S.spdelc) {
        S.spdelc = true;
        render(true);
        return true;
      }
      var dk = S.spc.space.kind;
      await api('DELETE', '/spaces/' + S.spc.space.id);
      toast('Excluído');
      S.spc = null;
      S.spdelc = false;
      hubTab(dk === 'group' ? 'groups' : 'comms');
      socLoad();
      return true;
    case 'spdelno':
      S.spdelc = false;
      render(true);
      return true;
    case 'spinv':
      S.spInv = !S.spInv;
      render(true);
      return true;
    case 'spinvgo':
      var iv = g('invIn');
      if (!iv) {
        toast('Digite o nome ou #ID');
        return true;
      }
      await api('POST', '/spaces/' + S.spc.space.id + '/invite', { name: iv });
      toast('Convite enviado');
      S.spInv = false;
      await loadSpace(S.spc.space.id);
      return true;
    case 'spappr':
      await api('POST', '/spaces/' + S.spc.space.id + '/members/' + v + '/approve');
      toast('Aceito');
      await loadSpace(S.spc.space.id);
      return true;
    case 'spkick':
      await api('DELETE', '/spaces/' + S.spc.space.id + '/members/' + v);
      await loadSpace(S.spc.space.id);
      return true;
    case 'evadd':
      var et = g('evT'),
        ew = g('evW');
      if (!et || !ew) {
        toast('Informe o título e a data');
        return true;
      }
      await api('POST', '/spaces/' + S.spc.space.id + '/events', { title: et, description: g('evD'), startsAt: ew });
      toast('Evento criado');
      await loadSpace(S.spc.space.id);
      return true;
    case 'evdel':
      await api('DELETE', '/spaces/' + S.spc.space.id + '/events/' + v);
      await loadSpace(S.spc.space.id);
      return true;
    case 'cnew':
      if (!on()) {
        S.sub = 'auth';
        S.tab = 'profile';
        render();
        return true;
      }
      S.cform = { kind: v, name: '', desc: '', cat: '', access: v === 'group' ? 'public' : 'open', rules: '', mem: '', cover: '' };
      S.sub = 'cform';
      S.tab = 'home';
      render();
      return true;
    case 'cacc':
      S.cform.access = v;
      render(true);
      return true;
    case 'csave':
      var f = S.cform;
      if (f.name.trim().length < 3) {
        toast('Dê um nome com pelo menos 3 letras');
        return true;
      }
      var body = {
        kind: f.kind,
        name: f.name.trim(),
        description: f.desc,
        rules: f.rules,
        access: f.access,
        category: f.cat,
        members: f.mem
          .split(',')
          .map(function (x) {
            return x.trim();
          })
          .filter(Boolean),
      };
      if (f.cover) body.cover = f.cover;
      var cr = await api('POST', '/spaces', body);
      toast(f.kind === 'group' ? 'Grupo criado' : 'Comunidade criada');
      S.cform = null;
      S.ctab = f.kind === 'group' ? 'groups' : 'comms';
      S.sub = 'space';
      S.spc = null;
      S.sptab = 'feed';
      render();
      await loadSpace(cr.id);
      return true;
    case 'convopen':
      var cp = v.split(':'),
        cv = S.rconv.filter(function (c) {
          return c.type === cp[0] && String(c.id) === cp[1];
        })[0];
      openRoom(cp[0], +cp[1], cv ? cv.name : 'Conversa');
      return true;
    case 'chatopen':
      if (on() && t.dataset.id) {
        openRoom('direct', +t.dataset.id, v);
        return true;
      }
      S.room = { type: 'direct', id: 0, name: v };
      S.sub = 'chat';
      S.tab = 'home';
      S.detail = null;
      render();
      return true;
    case 'invgame':
      var nm =
        (
          S.rfriends.filter(function (x) {
            return String(x.id) === v;
          })[0] || {}
        ).name ||
        (S.room && S.room.name) ||
        'Amigo';
      if (!all().length) {
        toast('Ainda não há jogos publicados para convidar');
        return true;
      }
      if (!(S.sub === 'chat' && S.room && String(S.room.id) === v)) openRoom('direct', +v, nm);
      S.gpick = 'invite';
      render(true);
      return true;
    case 'pickgame':
      S.gpick = S.gpick ? false : true;
      render(true);
      return true;
    case 'setgame':
      if (S.gpick === 'invite') {
        await api('POST', '/friends/' + S.room.id + '/invite-game', { gameId: +v.slice(1) });
        S.gpick = false;
        toast('Convite enviado');
        openRoom('direct', S.room.id, S.room.name);
        return true;
      }
      S.pgame = v;
      S.gpick = false;
      render(true);
      return true;
    case 'rmimg':
      S.pimg = '';
      render(true);
      return true;
    case 'rmgame':
      S.pgame = '';
      render(true);
      return true;
    case 'addfriend':
      if (!on()) return false;
      var fn = g('fName');
      if (!fn) {
        toast('Digite o nome ou o #ID do jogador');
        return true;
      }
      await api('POST', '/friends/request', { name: fn });
      S.rfriends = (await api('GET', '/friends')).friends;
      toast('Pedido enviado');
      render(true);
      return true;
  }
  return false;
}
function socLoad() {
  if (!on()) return;
  var t = S.ctab;
  if (S.sub !== 'community') return;
  if (t === 'feed') loadFeed();
  else if (t === 'groups') loadSpaces('group');
  else if (t === 'comms') loadSpaces('community');
  else if (t === 'msgs') loadConvs();
  else if (t === 'friends') refreshFriends();
  else if (t === 'notif')
    api('GET', '/notifications')
      .then(function (r) {
        S.rupd = r.notifications.map(mapNotif);
        var ch = false;
        socNotifs().forEach(function (x) {
          if (S.seen.indexOf(x.id) < 0) {
            S.seen.push(x.id);
            ch = true;
          }
        });
        if (ch) save('seen');
        render(true);
      })
      .catch(function () {});
}
document.addEventListener('change', function (e) {
  var t = e.target;
  if (t.dataset && t.dataset.mi && /:secret$/.test(t.dataset.mi)) {
    misKeep();
    render(true);
  }
  if (t.id === 'cfIn' && t.files[0]) {
    setCformCover(t.files[0]);
    t.value = '';
  }
  if (t.id === 'chImg' && t.files[0]) {
    var f = t.files[0];
    t.value = '';
    socKeep();
    shrinkImg(
      f,
      900,
      900,
      [
        [1, 0.75],
        [0.7, 0.65],
        [0.5, 0.55],
      ],
      250000,
      function (o) {
        S.pimg = o;
        render(true);
      },
    );
  }
});
document.addEventListener('keydown', function (e) {
  if (e.key !== 'Enter') return;
  if (e.target.id === 'fName') {
    e.preventDefault();
    act('addfriend');
  }
  if (e.target.id === 'spq') {
    e.preventDefault();
    act('spsearch');
  }
  if (e.target.id === 'invIn') {
    e.preventDefault();
    act('spinvgo');
  }
  if (e.target.id === 'cmIn') {
    e.preventDefault();
    var b = document.querySelector('[data-a=cmsend]');
    if (b) act('cmsend', b.dataset.v, b);
  }
});

/* deslizar para a esquerda apaga o aviso */
(function () {
  var st = null;
  document.addEventListener(
    'pointerdown',
    function (e) {
      var r = e.target.closest && e.target.closest('.swp');
      if (!r || (e.button && e.button > 0)) return;
      st = { r: r, c: r.firstChild, x: e.clientX, y: e.clientY, dx: 0, on: false, id: e.pointerId };
    },
    { passive: true },
  );
  document.addEventListener(
    'pointermove',
    function (e) {
      if (!st || e.pointerId !== st.id) return;
      var dx = e.clientX - st.x,
        dy = e.clientY - st.y;
      if (!st.on) {
        if (dx < -10 && Math.abs(dx) > Math.abs(dy) * 1.5) {
          st.on = true;
          st.c.style.transition = 'none';
        } else return;
      }
      st.dx = Math.min(0, dx);
      st.c.style.transform = 'translateX(' + st.dx + 'px)';
      st.r.classList.add('pull');
    },
    { passive: true },
  );
  function end(e) {
    if (!st || e.pointerId !== st.id) return;
    var s = st;
    st = null;
    if (!s.on) return;
    window.__swiped = Date.now();
    s.c.style.transition = 'transform .18s ease,opacity .18s';
    if (s.dx < -Math.min(110, (s.r.clientWidth || 360) * 0.3)) {
      s.c.style.transform = 'translateX(-110%)';
      s.c.style.opacity = '0';
      setTimeout(function () {
        act('nrm', s.r.dataset.nid).catch(function (er) {
          toast(er && er.message ? er.message : 'Não consegui apagar');
          render(true);
        });
      }, 170);
    } else {
      s.c.style.transform = '';
      s.r.classList.remove('pull');
    }
  }
  document.addEventListener('pointerup', end);
  document.addEventListener('pointercancel', end);
  document.addEventListener(
    'click',
    function (e) {
      if (window.__swiped && Date.now() - window.__swiped < 400) {
        e.stopImmediatePropagation();
        e.preventDefault();
      }
    },
    true,
  );
})();

function keepForms() {
  var g = function (i) {
      return document.getElementById(i);
    },
    s = S.studio;
  if (g('sTitle')) s.title = g('sTitle').value;
  if (g('sCode')) s.code = g('sCode').value;
  if (g('sDesc')) s.desc = g('sDesc').value;
  misKeep();
  if (g('sVer')) s.ver = g('sVer').value;
  if (g('sTag')) s.tagIn = g('sTag').value;
  if (g('sPrice')) s.price = g('sPrice').value;
  if (g('sNotes')) s.notes = g('sNotes').value;
  if (g('sCat')) s.cat = g('sCat').value;
  if (g('sKind')) s.kind = g('sKind').value;
  if (g('sAge')) s.age = g('sAge').value;
  socKeep();
  if (g('rvText')) S.draft.rev = g('rvText').value;
  if (g('postText')) S.draft.post = g('postText').value;
  if (g('postGame')) S.draft.pg = g('postGame').value;
}
async function publish() {
  keepForms();
  var s = S.studio;
  var did = s.draftId;
  if (!s.title.trim()) {
    toast('Dê um nome ao jogo');
    S.studio.sect = 'info';
    render(true);
    return;
  }
  if (!s.code.trim()) {
    toast('Cole ou envie o código do jogo');
    S.studio.sect = 'code';
    render(true);
    return;
  }
  if (!/^[0-9A-Za-z][0-9A-Za-z.+-]{0,11}$/.test((s.ver || '').trim())) {
    toast('Versão inválida. Ex.: 1.0.0');
    S.studio.sect = 'adv';
    render(true);
    return;
  }
  var libs = JSON.parse(JSON.stringify(s.libs)),
    cfg = settingsOf(s),
    ver = s.ver.trim();
  if (!on() && s.code.length > 2.5e6) {
    toast('Jogo grande demais para guardar só no aparelho (limite 2,5 MB). Entre numa conta para publicar.');
    return;
  }
  var back = s.fromAdmin;
  if (on()) {
    var body = {
      title: s.title.trim(),
      description: s.desc,
      category: s.cat,
      age: s.age,
      dim: s.dim,
      libs: Object.keys(libs).filter(function (k) {
        return libs[k];
      }),
      code: s.code,
      orientation: s.ori || 'auto',
      tags: s.tags,
      version: ver,
      visibility: s.vis || 'public',
      ai: !!s.ai,
      settings: cfg,
    };
    if (s.cover || s.editId) body.cover = s.cover || null;
    try {
      if (s.editId) {
        var g1 = find(s.editId),
          rid = s.editRid || (g1 && g1.rid);
        await api('PUT', '/games/' + rid, body);
        toast('Jogo atualizado');
      } else {
        await api('POST', '/games', body);
        toast('Publicado' + (body.visibility === 'public' ? ' na Loja' : ''));
      }
    } catch (er) {
      toast(er.message);
      return;
    }
    if (did) {
      S.drafts = S.drafts.filter(function (d) {
        return d.id !== did;
      });
      save('drafts');
    }
    S.studio = newStudio();
    if (!back) S.stab = 'jogos';
    await refreshAll();
    if (back) {
      S.tab = 'profile';
      S.sub = 'admin';
      S.atab = 'jogos';
      await loadAdmin();
    }
    return;
  }
  var fields = {
    title: s.title.trim(),
    dim: s.dim,
    cat: s.cat,
    genre: s.cat,
    age: s.age,
    code: s.code,
    cover: s.cover,
    ori: s.ori || 'auto',
    libs: libs,
    icon: s.dim === '2D' ? 'pad' : 'cube',
    tags: s.tags.slice(),
    ver: ver,
    vis: s.vis || 'public',
    cfg: cfg,
    ai: !!s.ai,
  };
  if (s.editId) {
    var g0 = S.mine.filter(function (g) {
      return g.id === s.editId;
    })[0];
    if (g0) {
      Object.assign(g0, fields);
      g0.desc = s.desc || g0.desc;
    }
    save('mine');
    toast('Jogo atualizado');
  } else {
    var g = Object.assign(
      {
        id: 'u' + Date.now(),
        dl: '0',
        color: PAL[S.mine.length % 4],
        dev: S.name,
        desc: s.desc || 'Jogo publicado no Game Studio.',
        status: 'published',
        created: nowSql(),
      },
      fields,
    );
    S.mine.unshift(g);
    S.lib[g.id] = 1;
    save('mine');
    save('lib');
    pushUpd('Jogo publicado', g.title + ' foi publicado.', 'game:' + g.id);
    toast('Publicado e adicionado à sua biblioteca');
  }
  if (did) {
    S.drafts = S.drafts.filter(function (d) {
      return d.id !== did;
    });
    save('drafts');
  }
  S.studio = newStudio();
  if (!back) S.stab = 'jogos';
  if (back) {
    S.tab = 'profile';
    S.sub = 'admin';
    S.atab = 'jogos';
  }
  render();
}
async function importZip(f) {
  if (f.size > 15e6) {
    toast('ZIP maior que 15 MB');
    return;
  }
  if (!window.JSZip || !window.GPBundle) {
    toast('Leitor de ZIP indisponível');
    return;
  }
  keepForms();
  toast('Lendo o ZIP...');
  try {
    var r = await GPBundle.bundle(await JSZip.loadAsync(f));
    if (r.html.length > 18e6) throw new Error('Jogo grande demais (limite de uns 18 MB)');
    S.studio.code = r.html;
    S.studio.zip = r.files + ' arquivos';
    S.studio.src = { name: f.name, size: f.size };
    S.studio.mode = 'file';
    if (!S.studio.title) S.studio.title = (r.title || f.name.replace(/\.[^.]+$/, '')).slice(0, 40);
    render(true);
    toast(r.warnings.length ? r.warnings[0] : 'ZIP carregado: ' + r.files + ' arquivos');
  } catch (e) {
    toast(e.message || 'Não consegui ler o ZIP');
  }
}
function importFile(f) {
  if (/\.zip$/i.test(f.name)) {
    importZip(f);
    return;
  }
  if (!/\.(html?|js|txt)$/i.test(f.name) && f.type && !/text|javascript/.test(f.type)) {
    toast('Use um arquivo .html, .js ou .zip');
    return;
  }
  if (f.size > 4e6) {
    toast('Arquivo maior que 4 MB. Para jogos grandes, envie um ZIP.');
    return;
  }
  var r = new FileReader();
  r.onload = function () {
    keepForms();
    S.studio.code = String(r.result);
    S.studio.zip = '';
    S.studio.src = { name: f.name, size: f.size };
    S.studio.mode = 'file';
    if (!S.studio.title) S.studio.title = f.name.replace(/\.[^.]+$/, '').slice(0, 40);
    render(true);
    toast('Arquivo carregado');
  };
  r.readAsText(f);
}
function pfKeep() {
  var n = document.getElementById('pfName'),
    b = document.getElementById('pfBio'),
    fv = document.getElementById('pfFav'),
    pt = document.getElementById('pfPlat');
  if (!S.pf) S.pf = pfInit();
  if (n) S.pf.name = n.value;
  if (b) S.pf.bio = b.value;
  if (fv) S.pf.fav = fv.value;
  if (pt) S.pf.plat = pt.value;
}
function setProfCover(f) {
  if (!on()) {
    toast('Entre numa conta para ter capa no perfil');
    return;
  }
  if (!/^image\//.test(f.type)) {
    toast('Escolha uma imagem (JPG, PNG ou WebP)');
    return;
  }
  var u = URL.createObjectURL(f),
    im = new Image();
  im.onload = function () {
    try {
      var W = 960,
        H = 320,
        out = '',
        q = [0.82, 0.68, 0.55, 0.42];
      for (var k = 0; k < q.length; k++) {
        var c = document.createElement('canvas');
        c.width = W;
        c.height = H;
        var x = c.getContext('2d');
        var sc = Math.max(W / im.naturalWidth, H / im.naturalHeight),
          w = im.naturalWidth * sc,
          h = im.naturalHeight * sc;
        x.fillStyle = '#11152a';
        x.fillRect(0, 0, W, H);
        x.drawImage(im, (W - w) / 2, (H - h) / 2, w, h);
        out = c.toDataURL('image/jpeg', q[k]);
        if (out.length <= 200000) break;
      }
      URL.revokeObjectURL(u);
      if (out.length > 220000) {
        toast('Imagem muito pesada. Escolha outra.');
        return;
      }
      if (S.sub === 'editprof') pfKeep();
      api('PATCH', '/me', { bannerImg: out })
        .then(function (pr) {
          S.user = Object.assign({}, S.user, pr.user);
          save('user');
          toast('Capa atualizada');
          render(true);
        })
        .catch(function (e) {
          toast(e.message);
        });
    } catch (e) {
      toast('Não consegui usar essa imagem');
    }
  };
  im.onerror = function () {
    URL.revokeObjectURL(u);
    toast('Não consegui abrir essa imagem');
  };
  im.src = u;
}
function playNow() {
  var best = null,
    n = 0,
    rel_ = released().filter(function (g) {
      return gOwned(g);
    });
  rel_.forEach(function (g) {
    var c = +(S.pc || {})[g.id] || 0;
    if (c > n) {
      n = c;
      best = g;
    }
  });
  if (!best)
    best =
      rel_.filter(function (g) {
        return !gEarly(g);
      })[0] || rel_[0];
  if (!best) {
    toast('Ainda não há jogos para jogar');
    var l = document.getElementById('lancados');
    if (l) l.scrollIntoView({ behavior: 'smooth' });
    return;
  }
  act('play', best.id, null);
}
function setAvatar(f, quick) {
  if (!/^image\//.test(f.type)) {
    toast('Escolha uma imagem (JPG, PNG ou WebP)');
    return;
  }
  var u = URL.createObjectURL(f),
    im = new Image();
  im.onload = function () {
    try {
      var out = '',
        q = [0.85, 0.7, 0.55];
      for (var k = 0; k < q.length; k++) {
        var c = document.createElement('canvas');
        c.width = c.height = 256;
        var x = c.getContext('2d');
        var sc = Math.max(256 / im.naturalWidth, 256 / im.naturalHeight),
          w = im.naturalWidth * sc,
          h = im.naturalHeight * sc;
        x.fillStyle = '#11152a';
        x.fillRect(0, 0, 256, 256);
        x.drawImage(im, (256 - w) / 2, (256 - h) / 2, w, h);
        out = c.toDataURL('image/jpeg', q[k]);
        if (out.length <= 60000) break;
      }
      if (quick) {
        if (on()) {
          api('PATCH', '/me', { avatar: out })
            .then(function (pr) {
              S.user = Object.assign({}, S.user, pr.user);
              save('user');
              toast('Foto atualizada');
              render(true);
            })
            .catch(function (e) {
              toast(e.message);
            });
        } else {
          S.avatar = out;
          save('avatar');
          toast('Foto atualizada');
          render(true);
        }
      } else {
        pfKeep();
        S.pf.avatar = out;
        render(true);
      }
    } catch (er) {
      toast('Não foi possível usar essa imagem');
    }
    URL.revokeObjectURL(u);
  };
  im.onerror = function () {
    URL.revokeObjectURL(u);
    toast('Não foi possível abrir essa imagem');
  };
  im.src = u;
}
function setCover(f) {
  if (!/^image\//.test(f.type)) {
    toast('Escolha uma imagem (JPG, PNG ou WebP)');
    return;
  }
  var u = URL.createObjectURL(f),
    im = new Image();
  im.onload = function () {
    try {
      var out = '',
        q = [
          [640, 360, 0.82],
          [480, 270, 0.72],
          [400, 225, 0.6],
        ];
      for (var k = 0; k < q.length; k++) {
        var c = document.createElement('canvas');
        c.width = q[k][0];
        c.height = q[k][1];
        var x = c.getContext('2d');
        var sc = Math.max(c.width / im.naturalWidth, c.height / im.naturalHeight),
          w = im.naturalWidth * sc,
          h = im.naturalHeight * sc;
        x.fillStyle = '#11152a';
        x.fillRect(0, 0, c.width, c.height);
        x.drawImage(im, (c.width - w) / 2, (c.height - h) / 2, w, h);
        out = c.toDataURL('image/jpeg', q[k][2]);
        if (out.length <= 150000) break;
      }
      if (out.length > 190000) throw new Error('grande');
      keepForms();
      S.studio.cover = out;
      render(true);
      toast('Capa adicionada');
    } catch (er) {
      toast('Não consegui usar essa imagem');
    }
    URL.revokeObjectURL(u);
  };
  im.onerror = function () {
    URL.revokeObjectURL(u);
    toast('Não consegui abrir essa imagem');
  };
  im.src = u;
}
async function authGo() {
  var g = function (i) {
      var e = document.getElementById(i);
      return e ? e.value.trim() : '';
    },
    reg = S.authTab === 'reg';
  var body = { email: g('aMail'), password: (document.getElementById('aPass') || {}).value || '' };
  if (reg) body.name = g('aName');
  if (!body.email || !body.password || (reg && !body.name)) {
    toast('Preencha todos os campos');
    return;
  }
  try {
    await probe();
    var r = await api('POST', reg ? '/auth/register' : '/auth/login', body);
    await enter(r);
    toast(reg ? 'Conta criada. Bem-vindo!' : 'Você entrou');
  } catch (e) {
    toast(e.message);
  }
}
async function act(a, v, t) {
  var g;
  if (wsAct(a, v, t)) return;
  if (gpAct(a, v, t)) return;
  if (contaAct(a, v, t)) return;
  if (misAct(a, v, t)) return;
  if (socHandles(a, v)) {
    await socAct(a, v, t);
    return;
  }
  if (!on() && { gfeat: 1, gnotif: 1, catadd: 1, catrm: 1, gdel: 1, modok: 1, modrm: 1, usertg: 1, admedit: 1, admpub: 1, admadd: 1 }[a]) {
    toast('Entre com a conta de administrador');
    return;
  }
  switch (a) {
    case 'go':
      if (v === 'chat') {
        S.tab = 'chat';
        S.sub = 'community';
        S.detail = null;
        if (!S.chubSeen) {
          S.ctab = 'msgs';
          S.chubSeen = 1;
        }
        render();
        socLoad();
        break;
      }
      S.tab = v;
      S.sub = null;
      S.detail = null;
      render();
      if (v === 'store') loadStore();
      break;
    case 'stclear':
      S.sq = '';
      S.cat = 'Todos';
      S.dim = 'Todos';
      render(true);
      break;
    case 'sttab':
      S.tab = 'store';
      S.sub = null;
      S.detail = null;
      S.shop = v;
      render();
      if (v !== 'games') loadStore();
      break;
    case 'plans':
      S.tab = 'store';
      S.sub = null;
      S.detail = null;
      S.shop = 'plans';
      render();
      loadStore();
      break;
    case 'buy':
      buyItem(v);
      break;
    case 'cpapply': {
      var ci = document.getElementById('cpIn'),
        cv = ci ? ci.value.trim().toUpperCase() : '';
      S.coupon = cv;
      toast(cv ? 'Cupom guardado. Vale na próxima compra.' : 'Cupom removido');
      render(true);
      break;
    }
    case 'buygame':
      buyGame(v);
      break;
    case 'daily':
      dailyGo();
      break;
    case 'cat2':
      S.cat = v;
      render(true);
      break;
    case 'playnow':
      playNow();
      break;
    case 'equip':
      equipItem(v, t.dataset.id || '');
      break;
    case 'pfcvrm':
      pfKeep();
      api('PATCH', '/me', { bannerImg: null })
        .then(function (pr) {
          S.user = Object.assign({}, S.user, pr.user);
          save('user');
          toast('Capa removida');
          render(true);
        })
        .catch(function (e) {
          toast(e.message);
        });
      break;
    case 'ustudio': {
      var us = v.split(':');
      api('POST', '/admin/users/' + us[0] + '/studio', { on: us[1] === '1' })
        .then(function () {
          toast(us[1] === '1' ? 'Studio liberado' : 'Studio removido');
          return loadAdmin();
        })
        .catch(function (e) {
          toast(e.message);
        });
      break;
    }
    case 'sub':
      navMark(v);
      if (v === 'editprof') S.pf = pfInit();
      S.sub = v;
      S.tab = SUBTAB[v] || S.tab;
      S.detail = null;
      if (v === 'settings') S.confirmReset = false;
      render();
      if (v === 'editprof' && on() && !S.store) loadStore();
      if (v === 'admin' && on() && S.user.role === 'admin') loadAdmin();
      if (v === 'friends' && on()) refreshFriends();
      if (v === 'community' && on())
        api('GET', '/posts')
          .then(function (r) {
            S.rposts = r.posts;
            if (S.sub === 'community') render(true);
          })
          .catch(function () {});
      if (v === 'upd' && on()) refreshAll();
      if (v === 'auth')
        probe().then(function () {
          if (S.sub === 'auth') render(true);
        });
      break;
    case 'open':
      S.detail = v;
      S.dtab = 'rev';
      S.draft.rev = '';
      render();
      loadReviews(v);
      break;
    case 'back':
      if (S.detail) S.detail = null;
      else if (S.sub === 'chat') S.sub = 'friends';
      else if (S.nav && S.nav.length) {
        S.sub = S.nav.pop();
        S.tab = SUBTAB[S.sub] || S.tab;
      } else S.sub = null;
      render(true);
      break;
    case 'play':
      g = find(v);
      if (!g) break;
      if (g.remote && !on()) {
        toast('Entre ou crie uma conta grátis para jogar');
        S.sub = 'auth';
        S.authTab = 'reg';
        render();
        return;
      }
      if (g.remote) {
        try {
          var r = await api('POST', '/games/' + g.rid + '/play');
          S.playingRid = g.rid;
          S.user.xp = r.xp;
          sv('gp_user', S.user);
          openGame({ key: v, rid: g.rid, title: r.title, code: await gameCode(r), libs: libsMap(r.libs), ext: r.ext, cfg: r.settings, ori: g.ori });
        } catch (e) {
          toast(e.message);
        }
      } else openGame(g);
      break;
    case 'add':
    case 'wish':
      var map = a === 'add' ? S.lib : S.wish,
        key = a === 'add' ? 'lib' : 'wish',
        gm = find(v),
        had = !!map[v];
      if (gm && gm.remote) {
        try {
          await api(had ? 'DELETE' : 'PUT', '/' + (a === 'add' ? 'library' : 'wishlist') + '/' + gm.rid);
        } catch (e) {
          toast(e.message);
          return;
        }
      }
      map[v] = had ? 0 : 1;
      save(key);
      toast(
        a === 'add'
          ? map[v]
            ? 'Adicionado à biblioteca'
            : 'Removido da biblioteca'
          : map[v]
            ? 'Guardado na lista de desejos'
            : 'Removido da lista de desejos',
      );
      render(true);
      break;
    case 'cat':
      S.hcat = v;
      S.tab = 'home';
      S.sub = null;
      S.detail = null;
      render();
      break;
    case 'hcatx':
      S.hcat = '';
      render();
      break;
    case 'dim':
      S.dim = v;
      render(true);
      break;
    case 'dtab':
      S.dtab = v;
      render(true);
      break;
    case 'star':
      S.stars = +v;
      render(true);
      break;
    case 'revpub':
      if (!S.draft.rev.trim()) {
        toast('Escreva um comentário');
        return;
      }
      g = find(v);
      if (g && g.remote) {
        try {
          await api('POST', '/games/' + g.rid + '/reviews', { stars: S.stars, text: S.draft.rev.trim() });
          (S.rev._r = S.rev._r || []).push({});
          save('rev');
          S.draft.rev = '';
          toast('Avaliação publicada');
          await loadReviews(v);
          var gs = await api('GET', '/games/' + g.rid);
          g.rating = gs.game.rating;
          render(true);
        } catch (e) {
          toast(e.message);
        }
      } else {
        (S.rev[v] = S.rev[v] || []).push({ n: myName(), s: S.stars, t: S.draft.rev.trim(), d: today() });
        save('rev');
        S.draft.rev = '';
        toast('Avaliação publicada');
        render(true);
      }
      break;
    case 'report':
      var p = v.split(':');
      try {
        await api('POST', '/reports', { targetType: p[0], targetId: +p[1], reason: 'Conteúdo impróprio' });
        toast('Denúncia enviada. Obrigado.');
      } catch (e) {
        toast(e.message);
      }
      break;
    case 'stab':
      S.stab = v;
      render();
      if (v === 'painel' && on()) loadStats();
      break;
    case 'sdim':
      S.studio.dim = v;
      render(true);
      break;
    case 'smode':
      S.studio.mode = v;
      render(true);
      break;
    case 'pfrm':
      pfKeep();
      S.pf.avatar = '';
      render(true);
      break;
    case 'pfsave':
      pfKeep();
      var pn = (S.pf.name || '').trim(),
        pb = (S.pf.bio || '').trim().slice(0, 120);
      if (pn.length < 3 || pn.length > 20) {
        toast('O nome precisa ter de 3 a 20 caracteres');
        return;
      }
      if (!/^[\p{L}\p{N}_.-]+$/u.test(pn)) {
        toast('O nome só pode ter letras, números, _ . e -');
        return;
      }
      if (on()) {
        try {
          var pr = await api('PATCH', '/me', {
            name: pn,
            bio: pb,
            avatar: S.pf.avatar || null,
            favGames: String(S.pf.fav || '')
              .split(/[,;\n]/)
              .map(function (x) {
                return x.trim();
              })
              .filter(Boolean)
              .slice(0, 8),
            platform: S.pf.plat || '',
          });
          S.user = pr.user;
          save('user');
        } catch (er) {
          toast(er.message);
          return;
        }
      } else {
        S.name = pn;
        S.bio = pb;
        S.avatar = S.pf.avatar || '';
        save('name');
        save('bio');
        save('avatar');
      }
      S.pf = null;
      S.sub = null;
      toast('Perfil salvo');
      render();
      break;
    case 'gdel':
      if (S.gdel !== v) {
        S.gdel = v;
        render(true);
        break;
      }
      S.gdel = null;
      if (on()) {
        try {
          await api('DELETE', '/games/' + v);
        } catch (er) {
          toast(er.message);
          return;
        }
        toast('Jogo excluído');
        await refreshAll();
        await loadAdmin();
        break;
      }
      g = find(v);
      S.mine = S.mine.filter(function (x) {
        return x.id !== v;
      });
      delete S.lib[v];
      save('mine');
      save('lib');
      logLocal('Jogo excluído', g ? g.title : v);
      toast('Jogo excluído');
      render(true);
      break;
    case 'gdelx':
      S.gdel = null;
      render(true);
      break;
    case 'chkupd':
      checkUpdate(true);
      break;
    case 'doupd':
      if (S.ud && S.ud.st === 'err') S.ud = null;
      startInstall(false);
      break;
    case 'allowinst':
      if (canAuto() && window.GPNative.openInstallSettings) window.GPNative.openInstallSettings();
      break;
    case 'sclear':
      S.studio.code = '';
      S.studio.zip = '';
      S.studio.src = null;
      render(true);
      break;
    case 'sscan':
      scanRun(true);
      render(true);
      break;
    case 'ssect':
      S.studio.sect = v;
      render();
      view.scrollTop = 0;
      break;
    case 'spreview':
      S.studio.prev = S.studio.prev ? 0 : 1;
      render(true);
      if (S.studio.prev) view.scrollTop = 0;
      break;
    case 'tagadd':
      var ti = document.getElementById('sTag'),
        tv = ti ? ti.value : S.studio.tagIn || '';
      tv.split(/[,;\n]/)
        .map(function (x) {
          return x.trim().toLowerCase().replace(/^#/, '').slice(0, 20);
        })
        .filter(Boolean)
        .forEach(function (x) {
          if (S.studio.tags.indexOf(x) < 0 && S.studio.tags.length < 8) S.studio.tags.push(x);
        });
      S.studio.tagIn = '';
      render(true);
      break;
    case 'tagrm':
      S.studio.tags = S.studio.tags.filter(function (x) {
        return x !== v;
      });
      render(true);
      break;
    case 'sctl':
      S.studio.ctl[v] = S.studio.ctl[v] ? 0 : 1;
      render(true);
      break;
    case 'smon':
      S.studio.mon = v;
      render(true);
      break;
    case 'svis':
      S.studio.vis = v;
      render(true);
      break;
    case 'tplmode':
      S.studio.code = TEMPLATE;
      S.studio.zip = '';
      S.studio.src = null;
      S.studio.mode = 'code';
      if (!S.studio.title) S.studio.title = 'Meu jogo';
      render(true);
      toast('Modelo carregado');
      break;
    case 'extadd':
      var xu = document.getElementById('xUrl'),
        xv = xu ? xu.value.trim() : '';
      if (!/^https:\/\/[^\s"'<>]{4,300}$/.test(xv)) {
        toast('Use um endereço https completo');
        return;
      }
      if (S.studio.ext.length >= 6) {
        toast('Limite de 6 bibliotecas externas');
        return;
      }
      S.studio.ext.push({ n: (xv.split('/').pop() || xv).split('?')[0].slice(0, 40) || 'biblioteca', u: xv });
      render(true);
      break;
    case 'extrm':
      S.studio.ext.splice(+v, 1);
      render(true);
      break;
    case 'agc':
      S.agf.creator = v;
      if (on()) await loadAdmin();
      else render(true);
      break;
    case 'ags':
      S.agf.status = v;
      if (on()) await loadAdmin();
      else render(true);
      break;
    case 'agsearch':
      var aq = document.getElementById('agq');
      S.agf.q = aq ? aq.value.trim() : '';
      if (on()) await loadAdmin();
      else render(true);
      break;
    case 'ugames':
      var ug = v.split(':');
      S.agf.owner = +ug[0];
      S.agf.ownerName = ug.slice(1).join(':');
      S.agf.creator = 'all';
      S.agf.status = 'all';
      S.agf.q = '';
      S.atab = 'jogos';
      await loadAdmin();
      break;
    case 'ugx':
      S.agf.owner = 0;
      S.agf.ownerName = '';
      await loadAdmin();
      break;
    case 'admadd':
      S.studio = newStudio();
      S.studio.fromAdmin = 1;
      S.stab = 'pub';
      S.tab = 'studio';
      S.sub = null;
      render();
      view.scrollTop = 0;
      toast('Novo jogo como administrador');
      break;
    case 'admedit':
      var ae = v.split(':'),
        aid = ae[0],
        asect = ae[1] || 'info';
      if (on()) {
        try {
          var asrc = await api('GET', '/games/' + aid + '/source'),
            agm = mapGame(asrc.game);
          S.studio = studioFrom(agm, await gameCode(asrc), libsMap(asrc.libs));
          S.studio.editId = agm.id;
          S.studio.editRid = agm.rid;
          S.studio.ownerName = asrc.game.developer;
        } catch (er) {
          toast(er.message);
          return;
        }
      } else {
        var lg = S.mine.filter(function (x) {
          return x.id === aid;
        })[0];
        if (!lg) break;
        S.studio = studioFrom(lg, lg.code, lg.libs);
      }
      S.studio.sect = asect;
      S.studio.mode = 'code';
      S.studio.fromAdmin = 1;
      S.stab = 'pub';
      S.tab = 'studio';
      S.sub = null;
      render();
      view.scrollTop = 0;
      toast('Editando ' + S.studio.title);
      break;
    case 'admpub':
      var ap = v.split(':');
      if (on()) {
        try {
          await api('POST', '/games/' + ap[0] + '/status', { status: ap[1] });
        } catch (er) {
          toast(er.message);
          return;
        }
        toast(ap[1] === 'published' ? 'Jogo publicado' : 'Jogo despublicado');
        await refreshAll();
        await loadAdmin();
        break;
      }
      var lg2 = S.mine.filter(function (x) {
        return x.id === ap[0];
      })[0];
      if (lg2) {
        lg2.status = ap[1];
        save('mine');
        logLocal(ap[1] === 'published' ? 'Jogo publicado' : 'Jogo despublicado', lg2.title);
      }
      toast(ap[1] === 'published' ? 'Jogo publicado' : 'Jogo despublicado');
      render(true);
      break;
    case 'sori':
      S.studio.ori = v;
      render(true);
      break;
    case 'lib':
      S.studio.libs[v] = !S.studio.libs[v];
      render(true);
      break;
    case 'coverclear':
      S.studio.cover = '';
      render(true);
      break;
    case 'draftsave':
      if (!S.studio.title.trim() && !S.studio.code.trim()) {
        toast('Nada para guardar ainda');
        return;
      }
      if (S.studio.code.length > 2.5e6) {
        toast('Código grande demais para rascunho (limite 2,5 MB)');
        return;
      }
      var dr = S.studio,
        did2 = dr.draftId || 'd' + Date.now(),
        rec = Object.assign(JSON.parse(JSON.stringify(dr)), { id: did2, at: nowSql(), prev: 0, editId: null, editRid: null, fromAdmin: 0 });
      S.drafts = S.drafts.filter(function (d) {
        return d.id !== did2;
      });
      S.drafts.unshift(rec);
      S.drafts = S.drafts.slice(0, 10);
      dr.draftId = did2;
      try {
        localStorage.setItem('gp_drafts', JSON.stringify(S.drafts));
      } catch (er) {
        toast('Sem espaço no aparelho para o rascunho');
        return;
      }
      toast('Rascunho guardado');
      render(true);
      break;
    case 'draftopen':
      var d0 = S.drafts.filter(function (d) {
        return d.id === v;
      })[0];
      if (!d0) break;
      S.studio = Object.assign(newStudio(), d0, {
        mode: d0.code.length > 3e5 ? 'file' : d0.mode || 'code',
        draftId: d0.id,
        editId: null,
        editRid: null,
        fromAdmin: 0,
        prev: 0,
      });
      delete S.studio.id;
      delete S.studio.at;
      render();
      view.scrollTop = 0;
      toast('Rascunho aberto');
      break;
    case 'draftdel':
      S.drafts = S.drafts.filter(function (d) {
        return d.id !== v;
      });
      save('drafts');
      render(true);
      break;
    case 'atab':
      S.atab = v;
      render();
      if (on() && S.user.role === 'admin') loadAdmin();
      break;
    case 'gfeat':
      var fp = v.split(':'),
        fk = fp[0],
        fv = fp[1] === '1';
      if (on()) {
        try {
          await api('POST', '/admin/games/' + fk + '/feature', { featured: fv });
          toast(fv ? 'Jogo destacado' : 'Destaque removido');
          await loadAdmin();
          refreshAll();
        } catch (er) {
          toast(er.message);
        }
      } else {
        if (
          fv &&
          Object.keys(S.feat).filter(function (x) {
            return S.feat[x];
          }).length >= 8
        ) {
          toast('No máximo 8 jogos em destaque');
          return;
        }
        if (fv) S.feat[fk] = 1;
        else delete S.feat[fk];
        save('feat');
        var fg = find(fk);
        logLocal(fv ? 'Jogo destacado' : 'Destaque removido', fg ? fg.title : fk);
        toast(fv ? 'Jogo destacado' : 'Destaque removido');
        render(true);
      }
      break;
    case 'catadd':
    case 'catrm':
      var cur = catNames().slice(),
        inp = document.getElementById('newCat'),
        nm = inp ? inp.value.trim() : '';
      if (a === 'catadd') {
        if (nm.length < 2) {
          toast('Escreva o nome da categoria');
          return;
        }
        if (
          cur.some(function (c) {
            return c.toLowerCase() === nm.toLowerCase();
          })
        ) {
          toast('Essa categoria já existe');
          return;
        }
        cur.push(nm);
      } else {
        if (cur.length <= 2) {
          toast('Mantenha ao menos 2 categorias');
          return;
        }
        cur = cur.filter(function (c) {
          return c !== v;
        });
      }
      if (on()) {
        try {
          var cr = await api('PUT', '/admin/categories', { categories: cur });
          S.srvCats = cr.categories;
          toast('Categorias atualizadas');
          await loadAdmin();
        } catch (er) {
          toast(er.message);
        }
      } else {
        S.cats = cur;
        save('cats');
        logLocal('Categorias alteradas', cur.join(', '));
        toast('Categorias atualizadas');
        render(true);
      }
      break;
    case 'tpl':
      S.studio.code = TEMPLATE;
      render(true);
      break;
    case 'stest':
      if (!S.studio.code.trim()) {
        toast('Cole ou envie o código primeiro');
        return;
      }
      openGame({
        key: 'teste',
        title: S.studio.title || 'Teste',
        code: S.studio.code,
        libs: S.studio.libs,
        ext: S.studio.ext,
        cfg: Object.assign(settingsOf(S.studio), { saveProgress: 0 }),
        ori: S.studio.ori,
      });
      break;
    case 'spub':
      await publish();
      break;
    case 'edit':
    case 'supd':
      g = myGames().filter(function (x) {
        return x.id === v;
      })[0];
      if (!g) break;
      var code = g.code,
        libs = g.libs || {};
      if (g.remote) {
        try {
          var src = await api('GET', '/games/' + g.rid + '/source');
          code = await gameCode(src);
          libs = libsMap(src.libs);
        } catch (er) {
          toast(er.message);
          return;
        }
      }
      if (!String(code || '').trim()) {
        toast('O código deste jogo veio vazio do servidor. Não salve por cima; me avise qual jogo é.');
      }
      S.studio = studioFrom(g, code, libs);
      S.stab = 'pub';
      if (a === 'supd') {
        S.studio.notes = '';
        S.studio.sect = 'code';
        S.studio.mode = 'code';
        S.studio.ver = bumpVer(S.studio.ver);
        toast('Atualizando ' + g.title + ' · versão ' + S.studio.ver);
      } else toast('Editando ' + g.title);
      render();
      view.scrollTop = 0;
      break;
    case 'upub':
      g = myGames().filter(function (x) {
        return x.id === v;
      })[0];
      if (!g) break;
      var nst = g.status === 'unpublished' ? 'published' : 'unpublished';
      if (g.remote) {
        try {
          await api('POST', '/games/' + g.rid + '/status', { status: nst });
        } catch (er) {
          toast(er.message);
          return;
        }
        toast(nst === 'published' ? 'Jogo publicado de novo' : 'Jogo despublicado');
        await refreshAll();
        break;
      }
      g.status = nst;
      save('mine');
      toast(nst === 'published' ? 'Jogo publicado de novo' : 'Jogo despublicado');
      render(true);
      break;
    case 'gst':
      S.gst = S.gst === v ? null : v;
      render(true);
      break;
    case 'mdelx':
      S.mdel = null;
      render(true);
      break;
    case 'mdel':
      if (S.mdel !== v) {
        S.mdel = v;
        render(true);
        break;
      }
      S.mdel = null;
    case 'del':
      if (S.studio && S.studio.editId === v) S.studio = newStudio();
      g = find(v);
      if (g && g.remote) {
        try {
          await api('DELETE', '/games/' + g.rid);
        } catch (e) {
          toast(e.message);
          return;
        }
        toast('Jogo removido');
        await refreshAll();
        break;
      }
      S.mine = S.mine.filter(function (x) {
        return x.id !== v;
      });
      delete S.lib[v];
      save('mine');
      save('lib');
      toast('Jogo removido');
      render(true);
      break;
    case 'post':
      if (!S.draft.post.trim()) {
        toast('Escreva algo para publicar');
        return;
      }
      if (on()) {
        try {
          await api('POST', '/posts', { text: S.draft.post.trim(), gameId: S.draft.pg && S.draft.pg[0] === 'r' ? +S.draft.pg.slice(1) : undefined });
          S.rposts = (await api('GET', '/posts')).posts;
        } catch (e) {
          toast(e.message);
          return;
        }
      } else {
        S.posts.unshift({ id: 'p' + Date.now(), t: S.draft.post.trim(), g: S.draft.pg || '' });
        save('posts');
      }
      S.draft.post = '';
      toast('Publicado na comunidade');
      render(true);
      break;
    case 'like':
      if (on() && v[0] === 'r') {
        var pp = S.rposts.filter(function (x) {
          return 'r' + x.id === v;
        })[0];
        try {
          var lr = await api('POST', '/posts/' + v.slice(1) + '/like');
          if (pp) {
            pp.liked = lr.liked;
            pp.likes += lr.liked ? 1 : -1;
          }
        } catch (e) {
          toast(e.message);
          return;
        }
      } else {
        S.likes[v] = S.likes[v] ? 0 : 1;
        save('likes');
      }
      render(true);
      break;
    case 'delpost':
      if (on() && v[0] === 'r') {
        try {
          await api('DELETE', '/posts/' + v.slice(1));
          S.rposts = S.rposts.filter(function (x) {
            return 'r' + x.id !== v;
          });
        } catch (e) {
          toast(e.message);
          return;
        }
      } else {
        S.posts = S.posts.filter(function (x) {
          return x.id !== v;
        });
        save('posts');
      }
      render(true);
      break;
    case 'addfriend':
      var fi = document.getElementById('fName'),
        n = fi && fi.value.trim();
      if (!n) {
        toast('Digite o nome do jogador');
        return;
      }
      if (on()) {
        try {
          await api('POST', '/friends/request', { name: n });
          S.rfriends = (await api('GET', '/friends')).friends;
          toast('Pedido enviado');
        } catch (e) {
          toast(e.message);
          return;
        }
      } else {
        if (
          S.friends.some(function (f) {
            return f.n.toLowerCase() === n.toLowerCase();
          })
        ) {
          toast('Esse amigo já está na lista');
          return;
        }
        S.friends.push({ n: n, st: 'offline', g: 'Adicionado agora' });
        save('friends');
        toast('Amigo adicionado');
      }
      render(true);
      break;
    case 'accept':
      try {
        await api('POST', '/friends/' + v + '/accept');
        S.rfriends = (await api('GET', '/friends')).friends;
        toast('Amizade aceita');
        render(true);
      } catch (e) {
        toast(e.message);
      }
      break;
    case 'rmfriendr':
      try {
        await api('DELETE', '/friends/' + v);
        S.rfriends = (await api('GET', '/friends')).friends;
        render(true);
      } catch (e) {
        toast(e.message);
      }
      break;
    case 'rmfriend':
      S.friends = S.friends.filter(function (f) {
        return f.n !== v;
      });
      save('friends');
      render(true);
      break;
    case 'chatopen':
      S.chat = v;
      S.chatId = t.dataset.id ? +t.dataset.id : null;
      S.sub = 'chat';
      S.tab = 'profile';
      S.detail = null;
      render();
      break;
    case 'send':
      await sendMsg();
      break;
    case 'modok':
    case 'modrm':
      var mm = S.mod.filter(function (m) {
        return String(m.id) === v;
      })[0];
      logLocal(a === 'modok' ? 'Denúncia mantida' : 'Conteúdo removido', mm ? mm.t : '');
      S.mod = S.mod.filter(function (m) {
        return String(m.id) !== v;
      });
      save('mod');
      toast(a === 'modok' ? 'Denúncia arquivada' : 'Conteúdo removido');
      render(true);
      break;
    case 'usertg':
      var u = S.users[+v];
      u.st = u.st === 'Suspenso' ? 'Ativo' : 'Suspenso';
      logLocal(u.st === 'Suspenso' ? 'Usuário suspenso' : 'Usuário reativado', u.n);
      save('users');
      render(true);
      break;
    case 'repres':
      var q = v.split(':');
      try {
        await api('POST', '/admin/reports/' + q[0] + '/resolve', { action: q[1] });
        toast(q[1] === 'remove' ? 'Conteúdo removido' : 'Denúncia arquivada');
        await loadAdmin();
        refreshAll();
      } catch (e) {
        toast(e.message);
      }
      break;
    case 'usertgr':
      var w = v.split(':');
      try {
        await api('POST', '/admin/users/' + w[0] + '/status', { status: w[1] });
        toast(w[1] === 'active' ? 'Usuário reativado' : 'Usuário suspenso');
        await loadAdmin();
      } catch (e) {
        toast(e.message);
      }
      break;
    case 'gnotif':
      var gm2 = document.getElementById('gMsg'),
        m = gm2 && gm2.value.trim();
      if (!m) {
        toast('Escreva a mensagem');
        return;
      }
      if (on()) {
        try {
          await api('POST', '/admin/broadcast', { audience: 'all', title: 'Aviso da plataforma', body: m });
        } catch (e) {
          toast(e.message);
          return;
        }
      } else {
        pushUpd('Aviso da plataforma', m);
        logLocal('Notificação global', m);
      }
      if (on()) loadAdmin();
      toast('Notificação enviada');
      render(true);
      break;
    case 'authtab':
      S.authTab = v;
      render(true);
      break;
    case 'authgo':
      await authGo();
      break;
    case 'logout':
      logout();
      break;
    case 'ggo':
      googleGo();
      break;
    case 'fsend': {
      var fe = ((document.getElementById('fMail') || {}).value || '').trim();
      if (!fe) {
        toast('Informe o e-mail');
        break;
      }
      probe()
        .then(function () {
          return api('POST', '/auth/forgot', { email: fe });
        })
        .then(function () {
          S.fg = { step: 1, email: fe };
          render(true);
        })
        .catch(function (e) {
          toast(e.message);
        });
      break;
    }
    case 'fback':
      S.fg = { step: 0, email: (S.fg || {}).email || '' };
      render(true);
      break;
    case 'freset': {
      var fc = ((document.getElementById('fCode') || {}).value || '').trim(),
        fp = (document.getElementById('fPass') || {}).value || '';
      if (!fc || !fp) {
        toast('Preencha o código e a nova senha');
        break;
      }
      api('POST', '/auth/reset', { email: (S.fg || {}).email, code: fc, password: fp })
        .then(function (r) {
          S.fg = null;
          return enter(r);
        })
        .then(function () {
          toast('Senha trocada. Você entrou.');
        })
        .catch(function (e) {
          toast(e.message);
        });
      break;
    }
    case 'vsend':
      api('POST', '/auth/verify/send', {})
        .then(function (r) {
          if (r.already) {
            S.user.emailVerified = true;
            sv('gp_user', S.user);
          } else {
            S.vf = { sent: 1 };
            toast('Código enviado para o seu e-mail');
          }
          render(true);
        })
        .catch(function (e) {
          toast(e.message);
        });
      break;
    case 'vgo': {
      var vc = ((document.getElementById('vCode') || {}).value || '').trim();
      if (!vc) {
        toast('Digite o código');
        break;
      }
      api('POST', '/auth/verify', { code: vc })
        .then(function () {
          S.user.emailVerified = true;
          S.vf = null;
          sv('gp_user', S.user);
          toast('E-mail confirmado');
          render(true);
        })
        .catch(function (e) {
          toast(e.message);
        });
      break;
    }
    case 'srvsave':
      if (!isLocal()) break;
      var su = document.getElementById('srvUrl');
      S.server = su ? su.value.trim() : S.server;
      if (S.server && !/^https?:\/\//i.test(S.server)) S.server = 'https://' + S.server;
      sv('gp_server', S.server);
      toast('Testando conexão…');
      var okc = await probe();
      toast(okc ? 'Servidor conectado' : 'Não foi possível conectar. Confira o endereço.');
      render(true);
      if (okc && on()) {
        connectWs();
        refreshAll();
      }
      break;
    case 'ori':
      S.cfg.ori = v;
      save('cfg');
      applyNative();
      render(true);
      break;
    case 'reset':
      S.confirmReset = true;
      render(true);
      break;
    case 'resetno':
      S.confirmReset = false;
      render(true);
      break;
    case 'resetyes':
      closeWs();
      try {
        Object.keys(localStorage).forEach(function (k) {
          if (k.indexOf('gp_') === 0) localStorage.removeItem(k);
        });
      } catch (er) {}
      S = init();
      toast('Dados apagados');
      render();
      applyNative();
      probe();
      break;
  }
}
document.addEventListener('click', function (e) {
  var t = e.target.closest('[data-a]');
  if (!t) return;
  keepForms();
  act(t.dataset.a, t.dataset.v, t).catch(function (er) {
    toast(er && er.message ? er.message : 'Algo deu errado');
  });
});
document.addEventListener('change', function (e) {
  var t = e.target;
  if (t.id === 'sFile' && t.files[0]) {
    importFile(t.files[0]);
    t.value = '';
  }
  if (t.id === 'sCoverIn' && t.files[0]) {
    setCover(t.files[0]);
    t.value = '';
  }
  if (t.id === 'pfIn' && t.files[0]) {
    setAvatar(t.files[0]);
    t.value = '';
  }
  if (t.id === 'pfQuick' && t.files[0]) {
    setAvatar(t.files[0], true);
    t.value = '';
  }
  if (t.id === 'stSort') {
    S.ssort = t.value;
    render(true);
    return;
  }
  if (t.id === 'pfCover' && t.files[0]) {
    setProfCover(t.files[0]);
    t.value = '';
  }
  if (t.dataset && t.dataset.early !== undefined) {
    S.studio.early = t.checked ? 1 : 0;
  }
  if (t.dataset.lib) {
    S.studio.libs[t.dataset.lib] = t.checked;
  }
  if (t.dataset.ss) {
    S.studio[t.dataset.ss] = t.checked ? 1 : 0;
  }
  if (t.id === 'xFile' && t.files[0]) {
    var xf = t.files[0];
    t.value = '';
    if (xf.size > 150000) {
      toast('Arquivo grande demais (máximo 150 KB)');
      return;
    }
    var xr = new FileReader();
    xr.onload = function () {
      S.studio.ext.push({ n: xf.name.slice(0, 40), c: String(xr.result) });
      render(true);
    };
    xr.readAsText(xf);
  }
  if (t.dataset.mon) {
    S.mon[t.dataset.mon] = t.checked ? 1 : 0;
    save('mon');
    render(true);
  }
  if (t.dataset.cfg) {
    S.cfg[t.dataset.cfg] = t.checked ? 1 : 0;
    save('cfg');
    if (t.dataset.cfg === 'fs') applyNative();
  }
  if (t.id === 'sName') {
    S.name = t.value.trim() || 'Jogador';
    save('name');
  }
});
document.addEventListener('keydown', function (e) {
  if (e.key !== 'Enter') return;
  if (e.target.id === 'chatIn') {
    e.preventDefault();
    sendMsg();
  }
  if (e.target.id === 'aPass') {
    e.preventDefault();
    authGo();
  }
  if (e.target.id === 'sTag') {
    e.preventDefault();
    act('tagadd');
  }
  if (e.target.id === 'xUrl') {
    e.preventDefault();
    act('extadd');
  }
  if (e.target.id === 'agq') {
    e.preventDefault();
    act('agsearch');
  }
});
/* arrastar e soltar (capa e arquivos do jogo) */
['dragenter', 'dragover'].forEach(function (n) {
  document.addEventListener(n, function (ev) {
    var z = ev.target.closest && ev.target.closest('.cvu,.dz');
    if (!z) return;
    ev.preventDefault();
    z.classList.add('over');
  });
});
document.addEventListener('dragleave', function (ev) {
  var z = ev.target.closest && ev.target.closest('.cvu,.dz');
  if (z && !z.contains(ev.relatedTarget)) z.classList.remove('over');
});
document.addEventListener('drop', function (ev) {
  var z = ev.target.closest && ev.target.closest('.cvu,.dz');
  if (!z) return;
  ev.preventDefault();
  z.classList.remove('over');
  var f = ev.dataTransfer && ev.dataTransfer.files[0];
  if (!f) return;
  if (z.classList.contains('cvu')) document.getElementById('cfIn') ? setCformCover(f) : setCover(f);
  else importFile(f);
});
/* editor: números de linha e Tab */
document.addEventListener('input', function (ev) {
  if (ev.target.id === 'stq') {
    S.sq = ev.target.value;
    var g = document.getElementById('stgrid');
    if (g) g.innerHTML = storeGrid(g.dataset.kind || 'games');
    return;
  }
  if (ev.target.id === 'sCode') edSync();
  if (ev.target.id === 'sDesc') {
    var c = document.getElementById('dcnt');
    if (c) c.textContent = ev.target.value.length + '/200';
  }
  if (ev.target.id === 'sNotes') {
    var cn = document.getElementById('ncnt');
    if (cn) cn.textContent = ev.target.value.length + '/300';
  }
});
document.addEventListener(
  'scroll',
  function (ev) {
    if (ev.target && ev.target.id === 'sCode') {
      var g = document.getElementById('gut'),
        hh = document.getElementById('hl');
      if (g) g.scrollTop = ev.target.scrollTop;
      if (hh) {
        hh.scrollTop = ev.target.scrollTop;
        hh.scrollLeft = ev.target.scrollLeft;
      }
    }
  },
  true,
);
document.addEventListener('keydown', function (ev) {
  if (ev.target.id === 'sCode' && ev.key === 'Tab') {
    ev.preventDefault();
    var t = ev.target,
      s = t.selectionStart;
    t.value = t.value.slice(0, s) + '  ' + t.value.slice(t.selectionEnd);
    t.selectionStart = t.selectionEnd = s + 2;
    edSync();
  }
});
function searchOpen(o) {
  var h = document.querySelector('header.top'),
    b = $('#sbox'),
    q = $('#q');
  h.classList.toggle('srch', o);
  if (o) {
    q.focus();
  } else {
    q.value = '';
    if (S.q) {
      S.q = '';
      render(true);
    }
  }
}
$('#sbtn').addEventListener('click', function () {
  searchOpen(true);
});
$('#q').addEventListener('blur', function () {
  if (!$('#q').value) searchOpen(false);
});
$('#q').addEventListener('keydown', function (e) {
  if (e.key === 'Escape') searchOpen(false);
});
$('#q').addEventListener('input', function (e) {
  S.q = e.target.value.trim();
  S.tab = 'home';
  S.sub = null;
  S.detail = null;
  render(true);
});
render();
try {
  window.__GP_OK = 1;
  if (window.__GP_OTA) localStorage.setItem('gp_ota_try', JSON.stringify({ v: window.__GP_OTA, n: 0, ok: 1 }));
} catch (e) {}
applyNative();
setTimeout(applyNative, 1200);
var fsTry = 0;
document.addEventListener(
  'pointerdown',
  function () {
    if (
      native() ||
      !S.cfg.fs ||
      fsTry > 2 ||
      document.fullscreenElement ||
      !document.documentElement.requestFullscreen ||
      !matchMedia('(pointer:coarse)').matches
    )
      return;
    fsTry++;
    document.documentElement
      .requestFullscreen({ navigationUI: 'hide' })
      .then(function () {
        applyNative();
      })
      .catch(function () {});
  },
  { passive: true },
);
setInterval(function () {
  if (on() && !document.hidden) refreshFriends();
}, 120000);
(async function start() {
  if (S.token && S.user && cacheLoad()) render(true);
  await probe();
  authBoot();
  if (S.token && S.user) {
    if (S.srvOk) {
      connectWs();
      await refreshAll();
      pushBoot();
    } else {
      SY.fails = 1;
      SY.offline = !navigator.onLine;
      toast('Sem conexão com o servidor. Você está vendo os dados salvos.');
    }
  }
  if (!on()) guestLoad();
  pushUrlBoot();
  setTimeout(payBoot, 1200);
  syncBoot();
  setInterval(maybeAuto, 30000);
})();
