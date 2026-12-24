/* ----- tema do app (substitui cores, letra e imagem de fundo do app inteiro) ----- */
var skUiOrig = uiApply,
  skThemeOrig = applyTheme;
var SK_KEYS = [
  '--accent',
  '--accent2',
  '--soft',
  '--soft2',
  '--glow',
  '--bg',
  '--halo',
  '--nav',
  '--surface',
  '--surface2',
  '--surface3',
  '--line',
  '--line2',
  '--fg',
  '--muted',
  '--font',
  '--skbg',
];
var SK_TEX = ['splash', 'hero', 'tile1', 'tile2', 'tile3', 'tile4', 'card', 'icon', 'corner_l', 'corner_r', 'nav'];
function skTexClear() {
  var r = document.documentElement;
  SK_TEX.forEach(function (k) {
    r.style.removeProperty('--sk-' + k);
  });
  r.removeAttribute('data-tx');
}
function skThemeApply() {
  var r = document.documentElement,
    st = r.style,
    id = S.skprev || (on() && S.user && S.user.theme) || '',
    d = skDef(id);
  if (!d || d.slot !== 'theme') {
    if (r.getAttribute('data-skth')) {
      r.removeAttribute('data-skth');
      SK.busy = 1;
      try {
        SK_KEYS.forEach(function (k) {
          st.removeProperty(k);
        });
        skTexClear();
        skUiOrig();
        skThemeOrig();
      } catch (e) {}
      SK.busy = 0;
      var f = document.getElementById('gpSkinFont');
      if (f) f.textContent = '';
    }
    return;
  }
  SK.busy = 1;
  try {
    SK_KEYS.forEach(function (k) {
      st.removeProperty(k);
    });
    skTexClear();
    skUiOrig();
    skThemeOrig();
    var x = d.data || {},
      A = skHex(x.accent) || '#8b5cf6',
      A2 = skHex(x.accent2) || A,
      bg = skHex(x.bg),
      sf = skHex(x.surface),
      fg = skHex(x.fg),
      mu = skHex(x.muted),
      ln = skHex(x.line),
      lt = !!x.light;
    st.setProperty('--accent', A);
    st.setProperty('--accent2', A2);
    st.setProperty('--soft', A + '1f');
    st.setProperty('--soft2', A + '3a');
    st.setProperty('--glow', '0 10px 24px -10px ' + A + 'aa');
    var up = lt ? '#000000' : '#ffffff';
    if (bg) {
      st.setProperty('--bg', bg);
      st.setProperty('--halo', mixHex(bg, A, lt ? 0.08 : 0.16));
      st.setProperty('--nav', lt ? sf || '#ffffff' : mixHex(bg, '#000000', 0.18));
      if (!sf) sf = mixHex(bg, up, lt ? 0.55 : 0.05);
    }
    if (sf) {
      st.setProperty('--surface', sf);
      st.setProperty('--surface2', mixHex(sf, up, lt ? 0.05 : 0.05));
      st.setProperty('--surface3', mixHex(sf, up, 0.1));
      if (!ln) ln = mixHex(sf, up, lt ? 0.12 : 0.1);
      st.setProperty('--line', ln);
      st.setProperty('--line2', mixHex(ln, up, 0.1));
    }
    if (fg) {
      st.setProperty('--fg', fg);
      if (!mu && bg) mu = mixHex(fg, bg, 0.42);
    }
    if (mu) st.setProperty('--muted', mu);
    r.classList.toggle('lt', lt);
    st.colorScheme = lt ? 'light' : 'dark';
    var fs = document.getElementById('gpSkinFont');
    if (!fs) {
      fs = document.createElement('style');
      fs.id = 'gpSkinFont';
      document.head.appendChild(fs);
    }
    var stack = SK_FONTS[x.font] || '';
    if (d.hasFont) {
      fs.textContent = '@font-face{font-family:"GPTema";src:url("' + skUrl('font', d) + '");font-display:swap}';
      st.setProperty('--font', '"GPTema"' + (stack ? ',' + stack : ',system-ui,sans-serif'));
    } else {
      fs.textContent = '';
      if (stack) st.setProperty('--font', stack);
    }
    if (d.hasImg) {
      var sh = Math.max(0, Math.min(90, +x.shade || 0)) / 100,
        ov = sh ? 'linear-gradient(rgba(0,0,0,' + sh + '),rgba(0,0,0,' + sh + ')),' : '';
      st.setProperty('--skbg', ov + 'url("' + skUrl('img', d) + '") ' + (x.fit === 'tile' ? '0 0/auto repeat' : 'center/cover no-repeat'));
    }
    var mt = document.querySelector('meta[name=theme-color]');
    if (mt && bg) mt.setAttribute('content', bg);
    var tk = Array.isArray(d.tex) ? d.tex : [];
    tk.forEach(function (k) {
      if (SK_TEX.indexOf(k) >= 0) st.setProperty('--sk-' + k, 'url("' + skTexUrl(d, k) + '")');
    });
    if (tk.length) r.setAttribute('data-tx', tk.join(' '));
    r.setAttribute('data-skth', id);
  } catch (e) {
    try {
      console.error('tema do app: ' + e.message + ' ' + String(e.stack).split('\n').slice(0, 8).join(' | '));
    } catch (q) {}
  }
  SK.busy = 0;
}
uiApply = function () {
  skUiOrig.apply(this, arguments);
  if (!SK.busy) skThemeApply();
};
applyTheme = function () {
  skThemeOrig.apply(this, arguments);
  if (!SK.busy) skThemeApply();
};
function skTry(id) {
  var d = skDef(id);
  if (!d || d.slot !== 'theme') return;
  S.skprev = id;
  skThemeApply();
  toast('Testando o tema por 10 segundos');
  clearTimeout(skTry.h);
  skTry.h = setTimeout(function () {
    S.skprev = '';
    skThemeApply();
    if (S.tab === 'store' && !S.sub) render(true);
  }, 10000);
}
try {
  skThemeApply();
} catch (e) {}

/* ----- Loja: cartões dos itens (inclui etiqueta de temporada, datas e "Testar") ----- */
function skDate(s) {
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
  return m ? m[3] + '/' + m[2] : '';
}
function skinCard(slot, i, only) {
  var st = S.store,
    own = st.owned || [],
    eq = st.equipped || {};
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
  var tag =
    i.custom && (i.tag || i.ends_at)
      ? '<span class="skt">' + (i.tag ? esc(i.tag) : '') + (i.ends_at ? (i.tag ? ' · ' : '') + 'até ' + skDate(i.ends_at) : '') + '</span>'
      : '';
  var act =
    has || (only && !i.coins && !lock)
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
        : i.offsale
          ? '<span class="note" style="margin:0">Fora de venda</span>'
          : '<button class="btn sm" data-a="buy" data-v="' + i.id + '">' + (i.coins ? ic('coin') + i.coins : 'Grátis') + '</button>';
  var tr =
    slot === 'theme' && i.custom && skDef(i.id) ? '<button class="btn ghost sm" data-a="sktry" data-v="' + i.id + '">' + ic('eye') + 'Testar</button>' : '';
  return '<div class="skin">' + sw + '<b>' + esc(i.name) + (i.premium ? ' <i class="pm">Premium</i>' : '') + '</b>' + tag + tr + act + '</div>';
}
function skinGrp(slot, only) {
  var st = S.store;
  if (!st) return '';
  var own = st.owned || [],
    list = st.items.filter(function (i) {
      return i.slot === slot && (!only || own.indexOf(i.id) >= 0 || !i.coins);
    });
  if (!list.length) return '';
  return (
    '<div class="sec tight"><h2>' +
    SLOTN[slot] +
    '</h2></div><div class="skins">' +
    list
      .map(function (i) {
        return skinCard(slot, i, only);
      })
      .join('') +
    '</div>'
  );
}
(function () {
  var f = storeSkins;
  storeSkins = function () {
    var h = f.apply(this, arguments);
    return (
      (on() && S.user.role === 'admin'
        ? '<button class="btn ghost sm" data-a="sked" style="margin-bottom:10px">' + ic('edit') + 'Criar e editar itens da Loja</button>'
        : '') + h
    );
  };
})();
