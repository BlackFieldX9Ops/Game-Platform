/* ---------- ícones ---------- */
var P = {
  unlock: '<rect x="4" y="11" width="16" height="10" rx="3"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  home: '<path d="M3 11 12 3l9 8"/><path d="M5 10v10h5v-6h4v6h5V10"/>',
  store: '<path d="M3 9l1.5-5h15L21 9"/><path d="M4 9v11h16V9"/><path d="M9 20v-6h6v6"/>',
  lib: '<path d="M4 4h4v16H4zM10 4h4v16h-4z"/><path d="m16 5 4-1 3 15-4 1z" transform="translate(-2 0)"/>',
  studio:
    '<path d="M4.5 16.5c-1.5 1.3-2 5-2 5s3.7-.5 5-2c.7-.8.7-2-.1-2.8a2 2 0 0 0-2.9-.2z"/><path d="m12 15-3-3a22 22 0 0 1 2-4 12 12 0 0 1 11-6c0 3-1 8-6 11a22 22 0 0 1-4 2z"/><path d="M9 12H4s.6-3 2-4c1.6-1.1 5 0 5 0M12 15v5s3-.6 4-2c1.1-1.6 0-5 0-5"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  play: '<path d="M6 4l14 8-14 8z" fill="currentColor"/>',
  back: '<path d="m15 18-6-6 6-6"/>',
  reload: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="m5 12 5 5 9-10"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 20h16"/>',
  pad: '<path d="M6 11h4M8 9v4M15 12h.01M18 10h.01"/><path d="M17.3 5H6.7a4 4 0 0 0-3.9 3.2l-1.3 6A3 3 0 0 0 4.4 18c1 0 1.6-.5 2.1-1.2L8 15h8l1.5 1.8c.5.7 1.1 1.2 2.1 1.2a3 3 0 0 0 2.9-3.8l-1.3-6A4 4 0 0 0 17.3 5z"/>',
  cube: '<path d="m12 2 9 5v10l-9 5-9-5V7z"/><path d="m3 7 9 5 9-5M12 12v10"/>',
  sword: '<path d="m14 4 6-2-2 6-9 9-4-4z"/><path d="m5 15-2 4 2 2 4-2"/>',
  flag: '<path d="M5 21V4M5 4h12l-2 4 2 4H5"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  map: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
  chess: '<path d="M8 21h8M9 21c0-4 0-6-2-8l3-3V6h4v4l3 3c-2 2-2 4-2 8"/>',
  ghost: '<path d="M5 21V11a7 7 0 0 1 14 0v10l-3-2-2 2-2-2-2 2-2-2z"/><path d="M9.5 11h.01M14.5 11h.01"/>',
  puzzle: '<path d="M10 3a2 2 0 0 1 4 0v2h4v4h2a2 2 0 0 1 0 4h-2v6h-6v-2a2 2 0 0 0-4 0v2H4v-6h2a2 2 0 0 0 0-4H4V5h6z"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
};
function ic(n, c) {
  return (
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"' +
    (c ? ' class="' + c + '"' : '') +
    '>' +
    P[n] +
    '</svg>'
  );
}

var CATS = [
  ['Aventura', 'map'],
  ['RPG', 'sword'],
  ['Corrida', 'flag'],
  ['Ação', 'bolt'],
  ['Estratégia', 'chess'],
  ['Terror', 'ghost'],
  ['Plataforma', 'cube'],
  ['Quebra-cabeça', 'puzzle'],
  ['Battle Royale', 'bolt'],
  ['Tiro', 'bolt'],
  ['Luta', 'sword'],
  ['Esportes', 'flag'],
  ['Simulação', 'cube'],
  ['Musical', 'star'],
  ['Educativo', 'puzzle'],
  ['Engine HTML', 'code'],
  ['Engine', 'cog'],
  ['Utilitário', 'cog'],
];

/* ---------- estado ---------- */
/* ---------- limpeza única dos dados de demonstração das versões antigas ---------- */
(function () {
  try {
    if (localStorage.getItem('gp_clean') === '2') return;
    ['gp_friends', 'gp_mod', 'gp_users', 'gp_upd', 'gp_chats', 'gp_seen', 'gp_updnote', 'gp_xp', 'gp_plays', 'gp_logs', 'gp_feat', 'gp_mon'].forEach(
      function (k) {
        localStorage.removeItem(k);
      },
    );
    ['gp_lib', 'gp_wish', 'gp_rev', 'gp_pc'].forEach(function (k) {
      var v = ld(k, null);
      if (!v) return;
      Object.keys(v).forEach(function (i) {
        if (/^d\d+$/.test(i)) delete v[i];
      });
      localStorage.setItem(k, JSON.stringify(v));
    });
    var ps = ld('gp_posts', null);
    if (ps && ps.length) {
      ps.forEach(function (p) {
        if (/^d\d+$/.test(p.g || '')) p.g = '';
      });
      localStorage.setItem('gp_posts', JSON.stringify(ps));
    }
    localStorage.setItem('gp_clean', '2');
  } catch (e) {}
})();
function ld(k, d) {
  try {
    var v = localStorage.getItem(k);
    return v ? JSON.parse(v) : d;
  } catch (e) {
    return d;
  }
}
function sv(k, v) {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch (e) {}
  if (typeof SYNCK !== 'undefined' && SYNCK[k]) syncSoon();
}
function rmk(k) {
  try {
    localStorage.removeItem(k);
  } catch (e) {}
}
Object.assign(P, {
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10 21a2 2 0 0 0 4 0"/>',
  heart: '<path d="M12 21s-8-5-8-11a4.5 4.5 0 0 1 8-3 4.5 4.5 0 0 1 8 3c0 6-8 11-8 11z"/>',
  chat: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>',
  trophy: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2 20a7 7 0 0 1 14 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 4 6"/>',
  sliders:
    '<path d="M4 6h9M19 6h1M4 12h3M13 12h7M4 18h11M21 18h-1"/><circle cx="16" cy="6" r="2.2"/><circle cx="10" cy="12" r="2.2"/><circle cx="18" cy="18" r="2.2"/>',
  cog: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
  shield: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
  send: '<path d="m22 2-11 11M22 2l-7 20-4-9-9-4z"/>',
  edit: '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  coin: '<circle cx="12" cy="12" r="9"/><path d="M12 7v10M9.5 9.5C9.5 8 14.5 8 14.5 10s-5 2-5 4 5 2 5 .5"/>',
  chev: '<path d="m9 6 6 6-6 6"/>',
  more: '<circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="1.8"/><path d="m21 16-5-5-9 9"/>',
  tag: '<path d="M20.5 13.5 13.5 20.5a2 2 0 0 1-2.8 0L3 12.8V4h8.8l8.7 8.7a2 2 0 0 1 0 .8z"/><circle cx="7.5" cy="8.5" r="1.2"/>',
  code: '<path d="m8 8-4 4 4 4M16 8l4 4-4 4M14 5l-4 14"/>',
  save: '<path d="M5 3h11l4 4v14H5z"/><path d="M8 3v6h7V3M8 21v-7h8v7"/>',
  alert: '<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17.5v.01"/>',
  edit: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  grid: '<rect x="3" y="3" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="2"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2"/>',
  shield: '<path d="M12 3 4 6v6c0 5 3.4 8 8 9 4.6-1 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
});
var AGES = ['Livre', '10+', '12+', '14+', '16+', '18+'];
var SUBTAB = {
  missions: 'profile',
  editprof: 'profile',
  community: 'chat',
  space: 'chat',
  cform: 'chat',
  chat: 'chat',
  ach: 'profile',
  wish: 'profile',
  ranking: 'profile',
  account: 'profile',
  auth: 'profile',
};
var PAL = [
  ['#7c3aed', '#06b6d4'],
  ['#db2777', '#f59e0b'],
  ['#059669', '#3b82f6'],
  ['#dc2626', '#7c3aed'],
  ['#0ea5e9', '#6d28d9'],
  ['#1e3a8a', '#7c3aed'],
];
var LIBS = [
  ['three', 'Three.js', 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js'],
  ['phaser', 'Phaser', 'https://cdnjs.cloudflare.com/ajax/libs/phaser/3.80.1/phaser.min.js'],
  ['p5', 'p5.js', 'https://cdnjs.cloudflare.com/ajax/libs/p5.js/1.9.0/p5.min.js'],
  ['pixi', 'PixiJS', 'https://cdnjs.cloudflare.com/ajax/libs/pixi.js/7.4.2/pixi.min.js'],
];
var TEMPLATE =
  '<!doctype html>\n<meta name="viewport" content="width=device-width,initial-scale=1">\n<style>html,body{margin:0;height:100%;background:#0b0e1f;overflow:hidden}canvas{width:100%;height:100%;display:block}</style>\n<canvas id="c"></canvas>\n<script>\nconst c=document.getElementById("c"),x=c.getContext("2d");\nfunction rs(){c.width=innerWidth;c.height=innerHeight}rs();addEventListener("resize",rs);\nlet t=0;\nfunction loop(){\n  t++;\n  x.fillStyle="#0b0e1f";x.fillRect(0,0,c.width,c.height);\n  x.fillStyle="#a78bfa";\n  x.beginPath();x.arc(c.width/2+Math.cos(t/30)*80,c.height/2+Math.sin(t/20)*80,24,0,7);x.fill();\n  requestAnimationFrame(loop);\n}\nloop();\n<\/script>';
function today() {
  var d = new Date();
  return ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2) + '/' + d.getFullYear();
}
function rel(s) {
  var t = Date.parse(String(s).replace(' ', 'T') + 'Z');
  if (isNaN(t)) return '';
  var m = Math.max(0, Math.round((Date.now() - t) / 60000));
  return m < 1 ? 'agora' : m < 60 ? m + ' min' : m < 1440 ? Math.round(m / 60) + ' h' : Math.round(m / 1440) + ' d';
}
function metaServer() {
  var m = document.querySelector('meta[name=gp-server]');
  return m && m.content ? m.content.trim() : '';
}
function init0() {
  return {
    tab: 'home',
    sub: null,
    stab: 'pub',
    dtab: 'rev',
    stars: 5,
    detail: null,
    chat: null,
    chatId: null,
    q: '',
    cat: 'Todos',
    dim: 'Todos',
    confirmReset: false,
    authTab: 'login',
    srvOk: false,
    draft: { rev: '', post: '', pg: '' },
    server: srvInit(),
    token: ld('gp_token', ''),
    user: ld('gp_user', null),
    rgames: [],
    rposts: [],
    rfriends: [],
    rupd: [],
    rvc: {},
    rmsgs: {},
    rstats: null,
    radmin: null,
    lib: ld('gp_lib', {}),
    mine: ld('gp_mine', []),
    xp: ld('gp_xp', 0),
    plays: ld('gp_plays', 0),
    pc: ld('gp_pc', {}),
    wish: ld('gp_wish', {}),
    rev: ld('gp_rev', {}),
    posts: ld('gp_posts', []),
    likes: ld('gp_likes', {}),
    friends: ld('gp_friends', []),
    chats: ld('gp_chats', {}),
    cfg: Object.assign({ sound: 1, notif: 1, saver: 0, admin: 0, fs: 1, ori: 'auto', autoupd: 1 }, ld('gp_cfg', {}), { admin: 0 }),
    admOk: false,
    admForm: null,
    mod: ld('gp_mod', []),
    users: ld('gp_users', []),
    mon: ld('gp_mon', { ads: 0, iap: 0, pass: 0 }),
    name: ld('gp_name', 'Jogador'),
    avatar: ld('gp_avatar', ''),
    bio: ld('gp_bio', ''),
    pf: null,
    gdel: null,
    ud: null,
    mdel: null,
    gst: null,
    saves: ld('gp_saves', {}),
    agf: { creator: 'all', status: 'all', q: '', owner: 0, ownerName: '' },
    upd: ld('gp_upd', []),
    seen: ld('gp_seen', []),
    studio: null,
    feat: ld('gp_feat', {}),
    cats: ld('gp_cats', null),
    logs: ld('gp_logs', []),
    drafts: ld('gp_drafts', []),
    srvCats: null,
    atab: 'resumo',
  };
}
function init() {
  var o = init0(),
    x = SOC0(),
    y = MIS0();
  for (var k in x) o[k] = x[k];
  for (var k2 in y) o[k2] = y[k2];
  return o;
}
var S = init();
function save(k) {
  sv('gp_' + k, S[k]);
}
var $ = function (s) {
  return document.querySelector(s);
};
var view = $('#view');
function esc(s) {
  return String(s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
function toast(m) {
  var t = $('#toast');
  t.textContent = m;
  t.hidden = false;
  clearTimeout(toast.h);
  toast.h = setTimeout(function () {
    t.hidden = true;
  }, 2600);
}

/* ---------- tela cheia e orientação ---------- */
function native() {
  return typeof window.GPNative !== 'undefined';
}
