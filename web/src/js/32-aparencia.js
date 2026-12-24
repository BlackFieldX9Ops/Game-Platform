/* ---------- aparência: tamanho da tela, de cada parte e atalhos da tela inicial ---------- */
var UI_DEF = {
  g: 100,
  lay: 100,
  menu: 100,
  panel: 100,
  btn: 100,
  txt: 100,
  tch: 0,
  hide: {},
  short: null,
  theme: 'midnight',
  acc: '',
  bgc: '',
  font: 'padrao',
  wt: 0,
  lh: 0,
  calm: 0,
  glow: 1,
  bord: 0,
};
S.ui = Object.assign({}, UI_DEF, ld('gp_ui', {}));
if (!S.ui.hide || typeof S.ui.hide !== 'object') S.ui.hide = {};
S.rcfg = (SY.m && SY.m.config) || null;
var UIZ = 1;
function uiClamp(v, a, b) {
  v = Math.round(+v);
  if (!isFinite(v)) v = 100;
  return Math.max(a, Math.min(b, v));
}
function uiMax() {
  var m = S.rcfg && S.rcfg.uiScaleMax;
  return uiClamp(m || 140, 100, 200);
}
/* temas, cores e letras */
var UI_THEMES = [
  { id: 'midnight', n: 'Noite', bg: '#100e17', s: '#1a1724', acc: '#9a78ff' },
  {
    id: 'graphite',
    n: 'Grafite',
    bg: '#0f1012',
    s: '#17181b',
    s2: '#1e2024',
    s3: '#26282d',
    l: '#2a2c32',
    l2: '#3a3d45',
    fg: '#ececf0',
    m: '#9396a0',
    acc: '#8b5cf6',
  },
  {
    id: 'amoled',
    n: 'Preto total',
    bg: '#000000',
    s: '#08080c',
    s2: '#101015',
    s3: '#17171d',
    l: '#1a1a22',
    l2: '#2a2a36',
    fg: '#f2f2f8',
    m: '#85879a',
    acc: '#8b5cf6',
  },
  {
    id: 'ocean',
    n: 'Oceano',
    bg: '#06141f',
    s: '#0b1e2d',
    s2: '#102a3d',
    s3: '#163650',
    l: '#173a54',
    l2: '#22506f',
    fg: '#e8f4fb',
    m: '#7fa3bb',
    acc: '#22d3ee',
  },
  {
    id: 'forest',
    n: 'Floresta',
    bg: '#07140e',
    s: '#0d1f16',
    s2: '#12291d',
    s3: '#193627',
    l: '#1a3a2a',
    l2: '#265240',
    fg: '#e9f7ee',
    m: '#84a995',
    acc: '#34d399',
  },
  {
    id: 'wine',
    n: 'Vinho',
    bg: '#170a10',
    s: '#221017',
    s2: '#2d1620',
    s3: '#3a1d2a',
    l: '#41222f',
    l2: '#5a3043',
    fg: '#fbebf0',
    m: '#b58a98',
    acc: '#f472b6',
  },
  {
    id: 'sunset',
    n: 'Pôr do sol',
    bg: '#1a0f0a',
    s: '#26150e',
    s2: '#321c13',
    s3: '#402519',
    l: '#4a2b1d',
    l2: '#66402c',
    fg: '#fdf0e8',
    m: '#bb9984',
    acc: '#fb923c',
  },
  {
    id: 'light',
    n: 'Claro',
    light: 1,
    bg: '#f3f4fb',
    s: '#ffffff',
    s2: '#eceefa',
    s3: '#e2e5f5',
    l: '#dfe2f2',
    l2: '#c9cde6',
    fg: '#14172b',
    m: '#5b6286',
    acc: '#7c3aed',
  },
  {
    id: 'contrast',
    n: 'Alto contraste',
    bg: '#000000',
    s: '#0b0b0b',
    s2: '#151515',
    s3: '#202020',
    l: '#6b6b6b',
    l2: '#ffffff',
    fg: '#ffffff',
    m: '#d4d4d4',
    acc: '#ffd400',
  },
];
var UI_ACCS = [
  ['#8b5cf6', 'Roxo'],
  ['#3b82f6', 'Azul'],
  ['#22d3ee', 'Ciano'],
  ['#34d399', 'Verde'],
  ['#facc15', 'Amarelo'],
  ['#fb923c', 'Laranja'],
  ['#f472b6', 'Rosa'],
  ['#f87171', 'Vermelho'],
];
var UI_FONTS = [
  { id: 'padrao', n: 'Padrão', d: 'Plus Jakarta Sans, a letra do app', f: "'Plus Jakarta Sans',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif" },
  { id: 'sistema', n: 'Do aparelho', d: 'A letra normal do seu Android', f: "system-ui,-apple-system,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif" },
  {
    id: 'pro',
    n: 'Profissional',
    d: 'Limpa e neutra, como em programas de escritório',
    f: "'Segoe UI',Roboto,'Helvetica Neue',Arial,'Liberation Sans',sans-serif",
  },
  {
    id: 'robo',
    n: 'Robótica',
    d: 'Letras de largura fixa, ar de terminal',
    f: "ui-monospace,'JetBrains Mono',SFMono-Regular,Menlo,Consolas,'Roboto Mono','Courier New',monospace",
  },
  { id: 'classica', n: 'Clássica', d: 'Com serifa, estilo livro e jornal', f: "Georgia,'Times New Roman','Noto Serif',serif" },
  { id: 'retro', n: 'Antiga', d: 'Máquina de escrever, visual dos anos 80', f: "'Courier New',Courier,'Nimbus Mono PS',monospace" },
  { id: 'redonda', n: 'Arredondada', d: 'Letras macias e amigáveis', f: "ui-rounded,'Nunito','Trebuchet MS','Segoe UI',sans-serif" },
];
function hexRgb(h) {
  h = String(h || '').replace('#', '');
  if (h.length === 3)
    h = h
      .split('')
      .map(function (c) {
        return c + c;
      })
      .join('');
  var n = parseInt(h, 16);
  if (!/^[0-9a-f]{6}$/i.test(h)) return [0, 0, 0];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgbHex(a) {
  return (
    '#' +
    a
      .map(function (v) {
        v = Math.max(0, Math.min(255, Math.round(v)));
        return (v < 16 ? '0' : '') + v.toString(16);
      })
      .join('')
  );
}
function mixHex(a, b, t) {
  var x = hexRgb(a),
    y = hexRgb(b);
  return rgbHex([x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t]);
}
function lumHex(h) {
  var c = hexRgb(h).map(function (v) {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function uiOk(c) {
  return /^#[0-9a-f]{6}$/i.test(String(c || ''));
}
function uiThemeOf(id) {
  return (
    UI_THEMES.filter(function (t) {
      return t.id === id;
    })[0] || UI_THEMES[0]
  );
}
function uiPalette(u) {
  var t = uiThemeOf(u.theme),
    P = {};
  if (uiOk(u.bgc)) {
    var b = u.bgc,
      lt = lumHex(b) > 0.4,
      w = lt ? '#000000' : '#ffffff';
    P = {
      bg: b,
      s: mixHex(b, w, lt ? 0.03 : 0.06),
      s2: mixHex(b, w, lt ? 0.07 : 0.11),
      s3: mixHex(b, w, lt ? 0.11 : 0.16),
      l: mixHex(b, w, lt ? 0.14 : 0.2),
      l2: mixHex(b, w, lt ? 0.24 : 0.3),
      fg: lt ? '#14172b' : '#eef0fb',
      light: lt,
    };
    P.m = mixHex(P.fg, b, 0.42);
  } else if (u.theme !== 'midnight') {
    P = {
      bg: t.bg,
      s: t.s,
      s2: t.s2 || mixHex(t.s, t.light ? '#000000' : '#ffffff', 0.05),
      s3: t.s3 || mixHex(t.s, t.light ? '#000000' : '#ffffff', 0.1),
      l: t.l || mixHex(t.bg, '#ffffff', 0.15),
      l2: t.l2 || mixHex(t.bg, '#ffffff', 0.25),
      fg: t.fg || '#eef0fb',
      m: t.m || '#8d94b8',
      light: t.light,
    };
  }
  var acc = uiOk(u.acc) ? u.acc : u.theme !== 'midnight' && t.acc ? t.acc : '#9a78ff';
  if (P.light) acc = mixHex(acc, '#000000', 0.22);
  P.acc = acc;
  P.acc2 = mixHex(acc, '#000000', 0.34);
  return P;
}
/* cor de destaque: a escolha do jogador vale mais; depois o tema de skin da loja; depois o destaque do tema da tela */
function uiAccent(storeTheme, P) {
  var u = S.ui,
    st = document.documentElement.style;
  P = P || uiPalette(u);
  var mine = uiOk(u.acc),
    themed = u.theme !== 'midnight' || uiOk(u.bgc);
  if (mine || (themed && !storeTheme)) {
    st.setProperty('--accent', P.acc);
    st.setProperty('--accent2', P.acc2);
  } else if (!storeTheme) {
    st.removeProperty('--accent');
    st.removeProperty('--accent2');
  }
  if (mine || themed || storeTheme) {
    var a = st.getPropertyValue('--accent').trim();
    if (uiOk(a)) {
      st.setProperty('--soft', a + '1f');
      st.setProperty('--soft2', a + '3a');
      st.setProperty('--glow', u.glow ? '0 10px 24px -10px ' + a + 'aa' : 'none');
    }
  } else {
    st.removeProperty('--soft');
    st.removeProperty('--soft2');
    if (!u.glow) st.setProperty('--glow', 'none');
    else st.removeProperty('--glow');
  }
}
function uiApply() {
  var u = S.ui,
    r = document.documentElement;
  try {
    var P = uiPalette(u),
      st = r.style,
      F =
        UI_FONTS.filter(function (f) {
          return f.id === u.font;
        })[0] || UI_FONTS[0];
    var isDef = u.theme === 'midnight' && !uiOk(u.bgc);
    ['--bg', '--surface', '--surface2', '--surface3', '--line', '--line2', '--fg', '--muted'].forEach(function (k) {
      st.removeProperty(k);
    });
    if (!isDef) {
      st.setProperty('--bg', P.bg);
      st.setProperty('--surface', P.s);
      st.setProperty('--surface2', P.s2);
      st.setProperty('--surface3', P.s3);
      st.setProperty('--line', P.l);
      st.setProperty('--line2', P.l2);
      st.setProperty('--fg', P.fg);
      st.setProperty('--muted', P.m);
    }
    if (u.bord) {
      var base = isDef ? '#2a2538' : P.l;
      st.setProperty('--line', mixHex(base, P.light ? '#000000' : '#ffffff', u.bord === 1 ? 0.22 : 0.45));
    }
    uiAccent(!!(on() && THEMES[S.user.theme]), P);
    if (u.font && u.font !== 'padrao') st.setProperty('--font', F.f);
    else st.removeProperty('--font');
    if (isDef) {
      st.removeProperty('--nav');
      st.removeProperty('--halo');
    } else {
      st.setProperty('--nav', P.light ? P.s : mixHex(P.bg, '#000000', 0.18));
      st.setProperty('--halo', mixHex(P.bg, P.acc, P.light ? 0.08 : 0.16));
    }
    st.colorScheme = P.light ? 'light' : 'dark';
    r.classList.toggle('lt', !!P.light);
    r.classList.toggle('calm', !!u.calm);
    document.body.style.fontWeight = u.wt === 1 ? '500' : u.wt === 2 ? '600' : '';
    document.body.style.lineHeight = u.lh === 1 ? '1.3' : u.lh === 2 ? '1.7' : '';
    var mt = document.querySelector('meta[name=theme-color]');
    if (mt) mt.setAttribute('content', isDef ? '#100e17' : P.bg);
  } catch (e) {}
  return uiApply0();
}
function uiApply0() {
  var u = S.ui,
    r = document.documentElement;
  UIZ = uiClamp(u.g, 80, uiMax()) / 100;
  r.style.setProperty('--zg', UIZ);
  r.style.setProperty('--zl', uiClamp(u.lay, 80, 130) / 100);
  r.style.setProperty('--zm', uiClamp(u.menu, 80, 140) / 100);
  r.style.setProperty('--zp', uiClamp(u.panel, 80, 130) / 100);
  r.style.setProperty('--zb', uiClamp(u.btn, 80, 140) / 100);
  r.style.setProperty('--ts', uiClamp(u.txt, 80, 140) / 100);
  r.classList.toggle('tch', !!u.tch);
  try {
    window.dispatchEvent(new Event('resize'));
  } catch (e) {}
}
function uiSave() {
  sv('gp_ui', S.ui);
}
function uiShow(id) {
  return !S.ui.hide[id];
}
var SH_ALL = [
  { id: 'store', l: 'Loja', i: 'store', a: 'go', v: 'store' },
  { id: 'lib', l: 'Biblioteca', i: 'lib', a: 'go', v: 'lib' },
  {
    id: 'missions',
    l: 'Missões',
    i: 'star',
    a: 'sub',
    v: 'missions',
    ok: function () {
      return featOn('missions');
    },
  },
  { id: 'ach', l: 'Conquistas', i: 'trophy', a: 'sub', v: 'ach' },
  { id: 'wish', l: 'Desejos', i: 'heart', a: 'sub', v: 'wish' },
  {
    id: 'chat',
    l: 'Chat',
    i: 'chat',
    a: 'go',
    v: 'chat',
    ok: function () {
      return featOn('chat');
    },
  },
  {
    id: 'friends',
    l: 'Amigos',
    i: 'users',
    a: 'ctab',
    v: 'friends',
    ok: function () {
      return featOn('chat');
    },
  },
  {
    id: 'notif',
    l: 'Avisos',
    i: 'bell',
    a: 'sub',
    v: 'upd',
    badge: function () {
      return unseen();
    },
  },
  {
    id: 'update',
    l: 'Atualização',
    i: 'upd',
    a: 'sub',
    v: 'update',
    badge: function () {
      return S.upv && S.upv.st === 'new' ? '!' : 0;
    },
  },
  { id: 'refresh', l: 'Atualizar', i: 'reload', a: 'refreshnow' },
  { id: 'ui', l: 'Aparência', i: 'sliders', a: 'sub', v: 'uiprefs' },
  { id: 'settings', l: 'Ajustes', i: 'settings', a: 'sub', v: 'settings' },
  { id: 'profile', l: 'Perfil', i: 'user', a: 'go', v: 'profile' },
  { id: 'plans', l: 'Planos', i: 'coin', a: 'plans' },
  {
    id: 'studio',
    l: 'Studio',
    i: 'studio',
    a: 'go',
    v: 'studio',
    ok: function () {
      return studioOn();
    },
  },
  {
    id: 'audit',
    l: 'Auditoria',
    i: 'shield',
    a: 'gp_audit',
    ok: function () {
      return on() && (wsCan('audit') || S.user.role === 'admin');
    },
  },
  {
    id: 'admin',
    l: 'Painel',
    i: 'admin',
    a: 'gp_admin',
    ok: function () {
      return wsIsStaff();
    },
  },
  {
    id: 'versions',
    l: 'Versões',
    i: 'upd',
    a: 'gp_vers',
    ok: function () {
      return wsIsAdmin();
    },
  },
  {
    id: 'sendntf',
    l: 'Enviar aviso',
    i: 'send',
    a: 'gp_ntf',
    ok: function () {
      return wsIsAdmin();
    },
  },
];
function shAvail() {
  return SH_ALL.filter(function (s) {
    return !s.ok || s.ok();
  });
}
function shIds() {
  var def = (S.rcfg && S.rcfg.shortcuts) || ['store', 'lib', 'missions', 'ach'];
  return Array.isArray(S.ui.short) ? S.ui.short : def;
}
function shList() {
  var av = shAvail(),
    by = {};
  av.forEach(function (s) {
    by[s.id] = s;
  });
  return shIds()
    .map(function (id) {
      return by[id];
    })
    .filter(Boolean);
}
function homeShort() {
  if (!uiShow('short') || !featOn('shortcuts')) return '';
  var l = shList();
  return (
    '<div class="sec"><h2>Atalhos</h2><button data-a="sub" data-v="uiprefs">Editar</button></div>' +
    (l.length
      ? '<div class="shorts">' +
        l
          .map(function (s) {
            var b = s.badge ? s.badge() : 0;
            return (
              '<button class="sct" data-a="' +
              s.a +
              '"' +
              (s.v ? ' data-v="' + s.v + '"' : '') +
              '>' +
              (b ? '<i class="nb">' + b + '</i>' : '') +
              '<span class="sci">' +
              ic(s.i) +
              '</span><span>' +
              esc(s.l) +
              '</span></button>'
            );
          })
          .join('') +
        '</div>'
      : '<div class="empty" style="padding:14px">Nenhum atalho. Toque em Editar para escolher.</div>')
  );
}
var HB = [
  ['hero', 'Destaque do topo'],
  ['cont', 'Continuar jogando'],
  ['short', 'Atalhos'],
  ['hot', 'Mais jogados'],
  ['cats', 'Categorias'],
  ['rel', 'Jogos lançados'],
  ['upd', 'Atualizações de jogos'],
  ['early', 'Acesso antecipado'],
  ['share', 'Jogue e compartilhe'],
];
function uiSlider(k, label, min, max, hint) {
  var v = k === 'g' ? uiClamp(S.ui.g, 80, uiMax()) : S.ui[k];
  if (k === 'g') max = uiMax();
  return (
    '<div class="uis"><div class="row" style="margin:0"><label for="ui_' +
    k +
    '"><b>' +
    label +
    '</b>' +
    (hint ? '<span class="note" style="display:block;margin:1px 0 0">' + hint + '</span>' : '') +
    '</label><span class="uiv" id="uiv_' +
    k +
    '">' +
    v +
    '%</span></div><input type="range" id="ui_' +
    k +
    '" data-ui="' +
    k +
    '" min="' +
    min +
    '" max="' +
    max +
    '" step="5" value="' +
    v +
    '"></div>'
  );
}
function uiView() {
  var pre = [
    [90, 'Compacto'],
    [100, 'Padrão'],
    [115, 'Confortável'],
    [130, 'Grande'],
  ].filter(function (p) {
    return p[0] <= uiMax();
  });
  var sc = shAvail(),
    sel = shIds(),
    selOk = sel.filter(function (id) {
      return sc.some(function (s) {
        return s.id === id;
      });
    });
  var rows = selOk
    .map(function (id, i) {
      var s = sc.filter(function (x) {
        return x.id === id;
      })[0];
      return (
        '<div class="shr on"><span class="sci">' +
        ic(s.i) +
        '</span><b>' +
        esc(s.l) +
        '</b><span class="shb"><button class="ib sm" data-a="shmv" data-v="' +
        id +
        ':-1" aria-label="Subir"' +
        (i ? '' : ' disabled') +
        '>↑</button><button class="ib sm" data-a="shmv" data-v="' +
        id +
        ':1" aria-label="Descer"' +
        (i < selOk.length - 1 ? '' : ' disabled') +
        '>↓</button><button class="ib sm" data-a="shtg" data-v="' +
        id +
        '" aria-label="Remover">×</button></span></div>'
      );
    })
    .join('');
  var rest = sc
    .filter(function (s) {
      return selOk.indexOf(s.id) < 0;
    })
    .map(function (s) {
      return '<button class="chip" data-a="shtg" data-v="' + s.id + '">+ ' + esc(s.l) + '</button>';
    })
    .join('');
  S.uiTab = S.uiTab || 'cores';
  var tab = S.uiTab;
  var content = '';

  if (tab === 'cores') content = uiColors();
  else if (tab === 'letras') content = uiLetters();
  else if (tab === 'tamanho')
    content =
      '' +
      '<div class="panel"><div class="f" style="margin:0 0 6px;font-weight:700">Tamanho da tela</div><div class="seg" style="margin-bottom:10px">' +
      pre
        .map(function (p) {
          return (
            '<button data-a="uipre" data-v="' +
            p[0] +
            '" aria-pressed="' +
            (uiClamp(S.ui.g, 80, uiMax()) === p[0] && S.ui.lay === 100 && S.ui.menu === 100 && S.ui.panel === 100 && S.ui.btn === 100 && S.ui.txt === 100) +
            '">' +
            p[1] +
            '</button>'
          );
        })
        .join('') +
      '</div>' +
      uiSlider('g', 'Tela inteira', 80, 140, 'Aumenta ou diminui tudo de uma vez') +
      '</div>' +
      '<div class="panel" style="margin-top:12px"><div class="f" style="margin:0 0 6px;font-weight:700">Ajuste de cada parte</div>' +
      uiSlider('lay', 'Layout e espaçamento', 80, 130, 'Tamanho dos cartões e das margens') +
      uiSlider('menu', 'Menu de baixo', 80, 140) +
      uiSlider('panel', 'Painéis', 80, 130) +
      uiSlider('btn', 'Botões', 80, 140) +
      uiSlider('txt', 'Textos', 80, 140) +
      '<label class="tg" style="margin-top:10px"><span>Áreas de toque maiores</span><input type="checkbox" data-ui="tch"' +
      (S.ui.tch ? ' checked' : '') +
      '></label>' +
      '<div class="dev" style="margin-top:10px"><button class="btn ghost sm" data-a="uireset">Restaurar o padrão</button></div></div>';
  else if (tab === 'inicio')
    content =
      '' +
      '<div class="panel" style="margin-top:12px"><div class="f" style="margin:0 0 6px;font-weight:700">Tela inicial</div>' +
      HB.filter(function (b) {
        return b[0] !== 'short' || featOn('shortcuts');
      })
        .map(function (b) {
          return '<label class="tg"><span>' + b[1] + '</span><input type="checkbox" data-uih="' + b[0] + '"' + (uiShow(b[0]) ? ' checked' : '') + '></label>';
        })
        .join('') +
      '</div>' +
      (featOn('shortcuts')
        ? '<div class="panel" style="margin-top:12px"><div class="f" style="margin:0 0 6px;font-weight:700">Atalhos</div><p class="note" style="margin:0 0 8px">Escolha o que aparece na tela inicial e a ordem.</p>' +
          (rows || '<p class="note">Nenhum atalho escolhido.</p>') +
          (rest ? '<div class="f" style="margin:12px 0 6px">Adicionar</div><div class="chips2">' + rest + '</div>' : '') +
          '<div class="dev" style="margin-top:10px"><button class="btn ghost sm" data-a="shreset">Usar atalhos padrão</button></div></div>'
        : '');
  var tabs = [
    ['cores', 'Cores'],
    ['letras', 'Letras'],
    ['tamanho', 'Tamanho'],
    ['inicio', 'Tela inicial'],
  ];
  return (
    subhead('Aparência e tamanho') +
    uiPreview() +
    '<div class="seg uitabs" style="margin:2px 0 12px">' +
    tabs
      .map(function (t) {
        return '<button data-a="uitab" data-v="' + t[0] + '" aria-pressed="' + (tab === t[0]) + '">' + t[1] + '</button>';
      })
      .join('') +
    '</div>' +
    content +
    '<div class="panel" style="margin-top:12px"><div class="row" style="margin:0"><span><b>Voltar ao padrão</b><span class="note" style="display:block;margin:2px 0 0">Cores, letras, tamanhos e tela inicial deste aparelho.</span></span><button class="btn ghost sm" data-a="uiresetall">Restaurar tudo</button></div></div>' +
    '<p class="note" style="text-align:center">Suas escolhas ficam guardadas neste aparelho.</p>'
  );
}
function uiPreview() {
  return '<div class="uiprev"><div class="upc"><i class="upa"></i><div><b>Prévia</b><span>Assim ficam textos, cartões e botões.</span></div></div><div class="dev" style="margin:10px 0 0"><button class="btn sm" type="button">Botão</button><button class="btn ghost sm" type="button">Secundário</button><span class="chip" aria-pressed="true">Seleção</span></div></div>';
}
function uiColors() {
  var u = S.ui,
    cur = uiOk(u.acc) ? u.acc.toLowerCase() : '';
  var th =
    '<div class="uithemes">' +
    UI_THEMES.map(function (t) {
      var on = !uiOk(u.bgc) && u.theme === t.id;
      return (
        '<button class="uith' +
        (on ? ' on' : '') +
        '" data-a="uitheme" data-v="' +
        t.id +
        '" aria-pressed="' +
        on +
        '"><span class="uitp" style="background:' +
        t.bg +
        ';border-color:' +
        (t.l2 || '#2f3866') +
        '"><i style="background:' +
        t.s +
        '"></i><i style="background:' +
        t.acc +
        '"></i></span><b>' +
        t.n +
        '</b></button>'
      );
    }).join('') +
    '</div>';
  var ac =
    '<div class="uiaccs">' +
    UI_ACCS.map(function (a) {
      var on = cur === a[0];
      return (
        '<button class="uia' +
        (on ? ' on' : '') +
        '" data-a="uiacc" data-v="' +
        a[0] +
        '" aria-label="' +
        a[1] +
        '" aria-pressed="' +
        on +
        '" style="background:' +
        a[0] +
        '">' +
        (on ? '✓' : '') +
        '</button>'
      );
    }).join('') +
    '<label class="uia cus' +
    (cur &&
    !UI_ACCS.some(function (a) {
      return a[0] === cur;
    })
      ? ' on'
      : '') +
    '" aria-label="Outra cor"><input type="color" data-uic="acc" value="' +
    (cur || '#8b5cf6') +
    '"><span>+</span></label></div>';
  var bg =
    '<div class="row" style="margin:8px 0 0"><span><b>Cor do fundo</b><span class="note" style="display:block;margin:2px 0 0">Pinta a tela toda. Os cartões se ajustam sozinhos.</span></span><span class="uibgp"><input type="color" data-uic="bgc" value="' +
    (uiOk(u.bgc) ? u.bgc : uiThemeOf(u.theme).bg) +
    '" aria-label="Cor do fundo">' +
    (uiOk(u.bgc) ? '<button class="btn ghost sm" data-a="uibgx">Tirar</button>' : '') +
    '</span></div>';
  return (
    '<div class="panel"><div class="f" style="margin:0 0 8px;font-weight:700">Tema da tela</div>' +
    th +
    bg +
    '</div>' +
    '<div class="panel" style="margin-top:12px"><div class="f" style="margin:0 0 8px;font-weight:700">Cor de destaque</div><p class="note" style="margin:0 0 8px">Botões, ícones ativos e selos.' +
    (cur ? '' : ' Agora usa a cor do tema.') +
    '</p>' +
    ac +
    (cur ? '<div class="dev" style="margin-top:10px"><button class="btn ghost sm" data-a="uiacc" data-v="">Usar a cor do tema</button></div>' : '') +
    '</div>' +
    '<div class="panel" style="margin-top:12px"><div class="f" style="margin:0 0 6px;font-weight:700">Efeitos</div>' +
    '<label class="tg"><span>Brilho nos botões<span class="note" style="display:block;margin:1px 0 0">Luz suave em volta dos botões principais.</span></span><input type="checkbox" data-uio="glow"' +
    (u.glow ? ' checked' : '') +
    '></label>' +
    '<label class="tg"><span>Menos animações<span class="note" style="display:block;margin:1px 0 0">Bom para aparelhos lentos e para quem enjoa com movimento.</span></span><input type="checkbox" data-uio="calm"' +
    (u.calm ? ' checked' : '') +
    '></label>' +
    '<div class="f" style="margin:10px 0 6px">Força das bordas</div><div class="seg">' +
    [
      [0, 'Padrão'],
      [1, 'Marcada'],
      [2, 'Forte'],
    ]
      .map(function (o) {
        return '<button data-a="uiopt" data-v="bord:' + o[0] + '" aria-pressed="' + ((u.bord || 0) === o[0]) + '">' + o[1] + '</button>';
      })
      .join('') +
    '</div></div>'
  );
}
function uiLetters() {
  var u = S.ui;
  var fl = UI_FONTS.map(function (f) {
    var on = (u.font || 'padrao') === f.id;
    return (
      '<button class="uifo' +
      (on ? ' on' : '') +
      '" data-a="uifont" data-v="' +
      f.id +
      '" aria-pressed="' +
      on +
      '"><b style="font-family:' +
      f.f.replace(/"/g, '&quot;') +
      '">' +
      f.n +
      ' · Aa Bb 123</b><span>' +
      f.d +
      '</span></button>'
    );
  }).join('');
  return (
    '<div class="panel"><div class="f" style="margin:0 0 8px;font-weight:700">Tipo de letra</div><div class="uifonts">' +
    fl +
    '</div></div>' +
    '<div class="panel" style="margin-top:12px"><div class="f" style="margin:0 0 6px;font-weight:700">Leitura</div>' +
    '<div class="f" style="margin:4px 0 6px">Peso das letras</div><div class="seg">' +
    [
      [0, 'Normal'],
      [1, 'Médio'],
      [2, 'Forte'],
    ]
      .map(function (o) {
        return '<button data-a="uiopt" data-v="wt:' + o[0] + '" aria-pressed="' + ((u.wt || 0) === o[0]) + '">' + o[1] + '</button>';
      })
      .join('') +
    '</div>' +
    '<div class="f" style="margin:12px 0 6px">Espaço entre as linhas</div><div class="seg">' +
    [
      [1, 'Junto'],
      [0, 'Padrão'],
      [2, 'Solto'],
    ]
      .map(function (o) {
        return '<button data-a="uiopt" data-v="lh:' + o[0] + '" aria-pressed="' + ((u.lh || 0) === o[0]) + '">' + o[1] + '</button>';
      })
      .join('') +
    '</div>' +
    uiSlider('txt', 'Tamanho dos textos', 80, 140, 'Também está em Tamanho') +
    '</div>'
  );
}
document.addEventListener('input', function (e) {
  var t = e.target;
  if (!t || !t.dataset || !t.dataset.ui || t.type !== 'range') return;
  var k = t.dataset.ui;
  S.ui[k] = uiClamp(t.value, 80, k === 'g' ? uiMax() : k === 'lay' || k === 'panel' ? 130 : 140);
  var l = document.getElementById('uiv_' + k);
  if (l) l.textContent = S.ui[k] + '%';
  uiApply();
  clearTimeout(uiSave.t);
  uiSave.t = setTimeout(uiSave, 300);
});
document.addEventListener('input', function (e) {
  var t = e.target;
  if (!t || !t.dataset || !t.dataset.uic || t.type !== 'color') return;
  S.ui[t.dataset.uic] = t.value;
  uiApply();
  clearTimeout(uiSave.t);
  uiSave.t = setTimeout(uiSave, 300);
});
document.addEventListener('change', function (e) {
  var t = e.target;
  if (!t || !t.dataset) return;
  if (t.dataset.uic && t.type === 'color') {
    S.ui[t.dataset.uic] = t.value;
    uiApply();
    uiSave();
    render(true);
    return;
  }
  if (t.dataset.uio) {
    S.ui[t.dataset.uio] = t.checked ? 1 : 0;
    uiApply();
    uiSave();
    return;
  }
  if (t.dataset.ui === 'tch') {
    S.ui.tch = t.checked ? 1 : 0;
    uiApply();
    uiSave();
  }
  if (t.dataset.uih) {
    S.ui.hide[t.dataset.uih] = t.checked ? 0 : 1;
    if (t.checked) delete S.ui.hide[t.dataset.uih];
    uiSave();
  }
});
