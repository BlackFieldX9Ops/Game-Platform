/* ---------- progresso e missões (uma lista própria para cada jogo) ---------- */
P.unlock = P.unlock || P.lock;
function MIS0() {
  return { mis: ld('gp_mis', {}), tm: ld('gp_tm', {}) };
}
var MNOUN = {
  Corrida: ['corrida', 'corridas'],
  Aventura: ['aventura', 'aventuras'],
  'Quebra-cabeça': ['fase', 'fases'],
  Plataforma: ['fase', 'fases'],
  RPG: ['batalha', 'batalhas'],
  Ação: ['partida', 'partidas'],
  Estratégia: ['partida', 'partidas'],
  Terror: ['noite', 'noites'],
};
function mOwner() {
  return on() && S.user ? 'u' + S.user.id : 'local';
}
function mState() {
  var k = mOwner();
  if (!S.mis[k]) S.mis[k] = { acc: {}, done: {} };
  return S.mis[k];
}
function mxp() {
  var d = mState().done,
    t = 0;
  Object.keys(d).forEach(function (k) {
    t += d[k].xp;
  });
  return t;
}
function mPlays(g) {
  return S.pc[g.id] || 0;
}
function mSecs(g) {
  return S.tm[g.id] || 0;
}
function fmtDur(s) {
  var m = Math.round(s / 60);
  return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + ('0' + (m % 60)).slice(-2) + ' min';
}
// Missões geradas para o jogo: cada uma só existe para ele.
function missionsFor(g) {
  var cm = g.cfg && g.cfg.missions;
  if (cm && cm.length)
    return cm.map(function (m) {
      var secs = m.k === 'minutes';
      return {
        id: g.id + '|' + m.id,
        g: g.id,
        k: secs ? 'secs' : 'plays',
        goal: secs ? m.goal * 60 : m.goal,
        xp: m.xp,
        t: m.t,
        d: m.d || (secs ? 'Jogue ' + m.goal + ' minutos.' : 'Complete ' + m.goal + ' partida' + (m.goal === 1 ? '' : 's') + '.'),
        hid: m.secret ? 1 : 0,
        own: 1,
        req: function (g) {
          return mPlays(g) >= (m.req || 5);
        },
      };
    });
  var nn = MNOUN[g.cat || g.genre] || ['partida', 'partidas'],
    id = g.id,
    t = g.title;
  return [
    { id: id + '|p1', g: id, k: 'plays', goal: 1, xp: 20, t: 'Primeira ' + nn[0], d: 'Jogue ' + t + ' pela primeira vez.' },
    { id: id + '|p5', g: id, k: 'plays', goal: 5, xp: 60, t: '5 ' + nn[1] + ' em ' + t, d: 'Complete 5 ' + nn[1] + ' de ' + t + '.' },
    { id: id + '|t30', g: id, k: 'secs', goal: 1800, xp: 80, t: 'Meia hora de ' + t, d: 'Passe 30 minutos jogando ' + t + '.' },
    { id: id + '|fav', g: id, k: 'fav', goal: 1, xp: 15, t: 'Jogo favorito', d: 'Adicione ' + t + ' à lista de desejos.' },
    {
      id: id + '|h15',
      g: id,
      k: 'plays',
      goal: 15,
      xp: 150,
      hid: 1,
      req: function (g) {
        return mPlays(g) >= 10;
      },
      t: 'Veterano de ' + t,
      d: 'Você já jogou bastante: chegue a 15 ' + nn[1] + '.',
    },
    {
      id: id + '|h2h',
      g: id,
      k: 'secs',
      goal: 7200,
      xp: 200,
      hid: 1,
      req: function (g) {
        return mSecs(g) >= 3600;
      },
      t: 'Sem pressa',
      d: 'Já passou 1 hora em ' + t + '. Agora, 2 horas de jogo.',
    },
  ];
}
function mGames() {
  var seen = {},
    out = [];
  allRaw().forEach(function (g) {
    if (!g.id || seen[g.id]) return;
    if (S.lib[g.id] || S.pc[g.id] || S.wish[g.id]) {
      seen[g.id] = 1;
      out.push(g);
    }
  });
  return out.slice(0, 12);
}
function mProg(m, g) {
  var st = mState(),
    a = st.acc[m.id];
  if (m.k === 'fav') return S.wish[g.id] ? 1 : 0;
  if (!a) return 0;
  var cur = m.k === 'plays' ? mPlays(g) : mSecs(g),
    b = m.k === 'plays' ? a.p : a.s;
  return Math.max(0, Math.min(m.goal, cur - b));
}
function mAll() {
  var st = mState(),
    r = { avail: [], active: [], done: [], games: [] };
  mGames().forEach(function (g) {
    var list = missionsFor(g),
      dn = 0;
    list.forEach(function (m) {
      var d = st.done[m.id];
      if (d) {
        dn++;
        r.done.push({ m: m, g: g, d: d });
        return;
      }
      if (m.hid && !m.req(g) && !st.acc[m.id]) return; // secreta: só aparece depois de cumprir o requisito
      var p = mProg(m, g),
        row = { m: m, g: g, p: p, secret: !!m.hid };
      (st.acc[m.id] ? r.active : r.avail).push(row);
    });
    var vis = list.filter(function (m) {
      return !m.hid || st.done[m.id] || st.acc[m.id] || m.req(g);
    }).length;
    r.games.push({ g: g, done: dn, total: vis, plays: mPlays(g), secs: mSecs(g) });
  });
  r.done.sort(function (a, b) {
    return b.d.ts - a.d.ts;
  });
  return r;
}
// Conclui sozinha as missões aceitas que chegaram na meta e soma o XP.
function misClaim() {
  var st = mState(),
    got = 0,
    xp = 0;
  mGames().forEach(function (g) {
    missionsFor(g).forEach(function (m) {
      if (st.done[m.id] || !st.acc[m.id]) return;
      if (m.k === 'fav' ? !S.wish[g.id] : mProg(m, g) < m.goal) return;
      st.done[m.id] = { xp: m.xp, ts: Date.now(), title: m.t, game: g.title };
      delete st.acc[m.id];
      got++;
      xp += m.xp;
    });
  });
  if (got) {
    sv('gp_mis', S.mis);
    toast('Missão concluída: +' + xp + ' XP');
  }
}
function mCard(row, mode) {
  var m = row.m,
    g = row.g,
    pc = Math.round(((row.p || 0) / m.goal) * 100),
    isT = m.k === 'secs';
  var prog =
    mode === 'active'
      ? '<div class="mprog"><div class="bar-xp"><i style="width:' +
        pc +
        '%"></i></div><span>' +
        (isT ? fmtDur(row.p) + ' / ' + fmtDur(m.goal) : row.p + ' / ' + m.goal) +
        '</span></div>'
      : '';
  var act =
    mode === 'avail'
      ? '<button class="btn sm" data-a="macc" data-v="' + esc(m.id) + '">Aceitar</button>'
      : mode === 'active'
        ? '<button class="btn ghost sm" data-a="mdrop" data-v="' + esc(m.id) + '">Abandonar</button>'
        : '';
  return (
    '<div class="mis' +
    (mode === 'done' ? ' ok' : '') +
    '"><div class="mtop"><div class="mgame">' +
    cover(g) +
    '<span>' +
    esc(g.title) +
    '</span></div>' +
    (row.secret ? '<span class="badge">Secreta</span>' : '') +
    '</div>' +
    '<b>' +
    esc(m.t) +
    '</b><div class="note" style="margin:2px 0 0;white-space:normal">' +
    esc(m.d) +
    '</div>' +
    prog +
    '<div class="mfoot"><span class="badge ' +
    (mode === 'done' ? 'ok' : 'warn') +
    '">' +
    (mode === 'done' ? ic('check') + '+' + row.d.xp + ' XP ganhos' : '+' + m.xp + ' XP') +
    '</span>' +
    act +
    '</div></div>'
  );
}
function missions() {
  var l = level(),
    r = mAll(),
    x = xpNow(),
    left = l.max - l.cur;
  var h =
    subhead('Progresso e missões') +
    '<div class="panel xpc"><div class="row"><div><div class="note" style="margin:0">Nível</div><b class="big">' +
    l.n +
    '</b></div><div style="text-align:right"><div class="note" style="margin:0">XP total</div><b class="big">' +
    x +
    '</b></div></div>' +
    '<div class="bar-xp" style="margin-top:10px"><i style="width:' +
    (l.cur / l.max) * 100 +
    '%"></i></div><div class="note" style="margin:6px 0 0">' +
    l.cur +
    ' / ' +
    l.max +
    ' XP · faltam ' +
    left +
    ' XP para o nível ' +
    (l.n + 1) +
    '</div></div>' +
    '<div class="sec"><h2>Histórico do jogo</h2></div>';
  var hist = r.games.filter(function (x) {
    return x.plays || x.secs;
  });
  h += hist.length
    ? '<div class="list">' +
      hist
        .map(function (x) {
          return (
            '<div class="li">' +
            cover(x.g) +
            '<div class="body"><b>' +
            esc(x.g.title) +
            '</b><div class="note" style="margin:2px 0 4px">' +
            x.plays +
            ' partida' +
            (x.plays === 1 ? '' : 's') +
            ' · ' +
            fmtDur(x.secs) +
            '</div><div class="mprog"><div class="bar-xp"><i style="width:' +
            (x.total ? (x.done / x.total) * 100 : 0) +
            '%"></i></div><span>' +
            x.done +
            '/' +
            x.total +
            ' missões</span></div></div></div>'
          );
        })
        .join('') +
      '</div>'
    : '<div class="empty">Seu histórico aparece aqui depois da primeira partida.</div>';
  if (!r.games.length)
    return (
      h +
      '<div class="sec"><h2>Missões</h2></div><div class="empty">As missões são geradas para cada jogo. Jogue ou adicione um jogo à biblioteca para receber as suas.</div>'
    );
  h +=
    '<div class="sec"><h2>Em andamento</h2><span class="note" style="margin:0">' +
    r.active.length +
    '</span></div>' +
    (r.active.length
      ? '<div class="mlist">' +
        r.active
          .map(function (x) {
            return mCard(x, 'active');
          })
          .join('') +
        '</div>'
      : '<div class="empty">Aceite uma missão abaixo para acompanhar o progresso.</div>');
  h +=
    '<div class="sec"><h2>Disponíveis</h2><span class="note" style="margin:0">' +
    r.avail.length +
    '</span></div>' +
    (r.avail.length
      ? '<div class="mlist">' +
        r.avail
          .map(function (x) {
            return mCard(x, 'avail');
          })
          .join('') +
        '</div>'
      : '<div class="empty">Nenhuma missão nova por enquanto.</div>');
  h +=
    '<div class="sec"><h2>Concluídas</h2><span class="note" style="margin:0">' +
    r.done.length +
    '</span></div>' +
    (r.done.length
      ? '<div class="mlist">' +
        r.done
          .map(function (x) {
            return mCard({ m: { t: x.d.title || 'Missão', d: 'Jogo: ' + x.g.title, xp: x.d.xp, goal: 1 }, g: x.g, d: x.d }, 'done');
          })
          .join('') +
        '</div>'
      : '<div class="empty">Nenhuma missão concluída ainda.</div>');
  return h + '<p class="note" style="text-align:center">Você escolhe quais missões aceitar. Missões secretas aparecem aqui quando você cumpre o requisito.</p>';
}
function misAct(a, v) {
  if (a === 'macc') {
    var g0 = mGames().filter(function (g) {
      return String(v).split('|')[0] === g.id;
    })[0];
    if (!g0) return true;
    var st = mState();
    st.acc[v] = { ts: Date.now(), p: mPlays(g0), s: mSecs(g0) };
    sv('gp_mis', S.mis);
    misClaim();
    toast('Missão aceita');
    render(true);
    return true;
  }
  if (a === 'mdrop') {
    delete mState().acc[v];
    sv('gp_mis', S.mis);
    toast('Missão abandonada');
    render(true);
    return true;
  }
  return false;
}
