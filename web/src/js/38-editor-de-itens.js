/* ----- editor do administrador ----- */
var SK_PRESETS = {
  halloween: {
    name: 'Halloween',
    tag: 'Halloween',
    m: [10, 1, 11, 2],
    coins: 300,
    d: { accent: '#f97316', accent2: '#7c2d12', bg: '#0b0610', surface: '#1a0f22', fg: '#fde68a', font: 'gotica', shade: 35 },
  },
  criancas: {
    name: 'Dia das Crianças',
    tag: 'Dia das Crianças',
    m: [10, 1, 10, 15],
    coins: 300,
    d: { accent: '#fb7185', accent2: '#38bdf8', bg: '#1b1147', surface: '#2a1a6b', fg: '#fff7ed', font: 'redonda', shade: 20 },
  },
  carnaval: {
    name: 'Carnaval',
    tag: 'Carnaval',
    m: [2, 1, 3, 5],
    coins: 300,
    d: { accent: '#f59e0b', accent2: '#ec4899', bg: '#14072e', surface: '#231046', fg: '#ffffff', font: 'fantasia', shade: 20 },
  },
  natal: {
    name: 'Natal',
    tag: 'Natal',
    m: [12, 1, 12, 31],
    coins: 300,
    d: { accent: '#ef4444', accent2: '#16a34a', bg: '#08150d', surface: '#10261a', fg: '#fef2f2', font: 'cursiva', shade: 25 },
  },
};
var SK_TAGS = ['Halloween', 'Dia das Crianças', 'Carnaval', 'Natal', 'Ano Novo', 'Páscoa', 'Festa Junina', 'Dia dos Namorados'];
function skAdm() {
  return on() && S.user && S.user.role === 'admin';
}
function skEdLoad() {
  if (!S.ske) S.ske = { list: [], form: null };
  S.ske.busy = 1;
  S.ske.err = '';
  render(true);
  api('GET', '/admin/store-items')
    .then(function (r) {
      var E = S.ske;
      E.busy = 0;
      E.list = r.items || [];
      E.fonts = r.fonts || [];
      if (S.sub === 'sked') render(true);
    })
    .catch(function (e) {
      if (S.ske) {
        S.ske.busy = 0;
        S.ske.err = e.message;
      }
      if (S.sub === 'sked') render(true);
    });
}
function skYear(m, d) {
  var n = new Date(),
    y = n.getFullYear(),
    end = y + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
  if (end < n.toISOString().slice(0, 10)) y++;
  return y;
}
function skBlank(slot) {
  return {
    id: 0,
    slot: slot,
    name: '',
    coins: 100,
    premium: false,
    active: true,
    tag: '',
    starts_at: '',
    ends_at: '',
    data:
      slot === 'frame'
        ? { anim: 'none' }
        : slot === 'theme'
          ? { accent: '#8b5cf6', font: 'padrao', shade: 0, fit: 'cover' }
          : slot === 'banner'
            ? { c1: '#4c1d95', c2: '#0e7490' }
            : slot === 'ncolor'
              ? { c1: '#f97316' }
              : slot === 'bubble'
                ? { bg: '#7c3aed', fg: '#ffffff' }
                : {},
    img: null,
    imgSrc: '',
    font: null,
    fontSrc: '',
    fontName: '',
    hasFont: false,
    tex: {},
  };
}
var SK_TEXN = {
  splash: ['Tela de abertura', 'Imagem que aparece inteira enquanto o app carrega (vertical, ex.: 830×1870).', 1280],
  hero: ['Banner de boas-vindas', 'Fundo do banner da Início quando o slide não tem imagem própria.', 1100],
  tile1: ['Cartão "Jogar agora"', 'Ilustração no canto direito do cartão.', 520],
  tile2: ['Cartão "Publicar um jogo"', 'Ilustração no canto direito do cartão.', 520],
  tile3: ['Cartão "Chamar amigos"', 'Ilustração no canto direito do cartão.', 520],
  tile4: ['Cartão "Comunidade"', 'Ilustração no canto direito do cartão.', 520],
  card: ['Outros cartões e listas', 'Ilustração suave no canto dos demais cartões (atualizações, listas).', 420],
  icon: ['Ícone dos títulos', 'Pequeno desenho antes de cada título de seção (ex.: abóbora).', 128],
  corner_l: ['Enfeite canto esquerdo', 'Fica no canto de baixo, à esquerda, sobre o menu (ex.: abóboras e velas).', 360],
  corner_r: ['Enfeite canto direito', 'Fica no canto de baixo, à direita, sobre o menu.', 360],
  nav: ['Barra de baixo (menu)', 'Textura atrás dos botões do menu.', 900],
};
function skAnimated(buf, type) {
  try {
    var u = new Uint8Array(buf),
      has = function (t, lim) {
        var b = [t.charCodeAt(0), t.charCodeAt(1), t.charCodeAt(2), t.charCodeAt(3)];
        for (var i = 0; i < Math.min(u.length - 4, lim); i++) if (u[i] === b[0] && u[i + 1] === b[1] && u[i + 2] === b[2] && u[i + 3] === b[3]) return true;
        return false;
      };
    if (type === 'image/gif') return true;
    if (type === 'image/png') return has('acTL', 4096);
    if (type === 'image/webp') return has('ANIM', 512);
  } catch (e) {}
  return false;
}
/* imagem parada vira WebP menor (mantém transparência); animada é enviada como está */
function skPrep(f, key, done) {
  var MAXB = 3000000;
  if (!/^image\/(png|webp|gif|jpeg)$/.test(f.type)) {
    toast('Use PNG, APNG, WebP, GIF ou JPG');
    return;
  }
  var fr = new FileReader();
  fr.onerror = function () {
    toast('Não foi possível ler a imagem');
  };
  fr.onload = function () {
    var buf = fr.result,
      anim = skAnimated(buf, f.type),
      read = function () {
        var r2 = new FileReader();
        r2.onload = function () {
          done(r2.result);
        };
        r2.readAsDataURL(f);
      };
    if (anim) {
      if (f.size > MAXB) {
        toast('Imagem animada pesada (' + (f.size / 1e6).toFixed(1) + ' MB). O máximo é 3 MB: reduza o tamanho ou os quadros.');
        return;
      }
      read();
      return;
    }
    var u = URL.createObjectURL(f),
      im = new Image(),
      maxd = (SK_TEXN[key] && SK_TEXN[key][2]) || 1280;
    im.onload = function () {
      try {
        var sc = Math.min(1, maxd / Math.max(im.naturalWidth, im.naturalHeight)),
          w = Math.max(1, Math.round(im.naturalWidth * sc)),
          h = Math.max(1, Math.round(im.naturalHeight * sc)),
          c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        c.getContext('2d').drawImage(im, 0, 0, w, h);
        URL.revokeObjectURL(u);
        var out = '',
          qs = [0.9, 0.8, 0.7, 0.6, 0.5];
        for (var i = 0; i < qs.length; i++) {
          out = c.toDataURL('image/webp', qs[i]);
          if (!/^data:image\/webp/.test(out)) out = c.toDataURL('image/png');
          if (out.length * 0.75 <= MAXB) break;
        }
        if (out.length * 0.75 > MAXB) {
          toast('Imagem pesada demais, mesmo reduzida. Escolha outra.');
          return;
        }
        done(out);
      } catch (e) {
        toast('Não foi possível usar essa imagem');
      }
    };
    im.onerror = function () {
      URL.revokeObjectURL(u);
      toast('Não foi possível abrir essa imagem');
    };
    im.src = u;
  };
  fr.readAsArrayBuffer(f.slice(0, 262144));
}
function skFromItem(it) {
  return {
    id: it.n || +String(it.id).slice(1),
    cid: it.id,
    slot: it.slot,
    name: it.name,
    coins: it.coins,
    premium: !!it.premium,
    active: it.active !== false,
    tag: it.tag || '',
    starts_at: it.starts_at || '',
    ends_at: it.ends_at || '',
    data: JSON.parse(JSON.stringify(it.data || {})),
    img: it.hasImg ? 'keep' : null,
    imgSrc: it.hasImg ? skUrl('img', it) : '',
    font: it.hasFont ? 'keep' : null,
    fontSrc: it.hasFont ? skUrl('font', it) : '',
    fontName: it.hasFont ? '(fonte enviada)' : '',
    hasFont: !!it.hasFont,
    tex: (function () {
      var o = {};
      (it.tex || []).forEach(function (k) {
        o[k] = { img: 'keep', src: skTexUrl(it, k) };
      });
      return o;
    })(),
  };
}
function skColor(label, key, F, opt) {
  var v = F.data[key] || '';
  return (
    '<div class="skc"><label class="f" style="margin:0">' +
    label +
    '</label><div class="dev" style="margin:4px 0 0"><input type="color" data-sk="d.' +
    key +
    '" value="' +
    (v || '#888888') +
    '" class="skcol' +
    (v ? '' : ' off') +
    '" aria-label="' +
    esc(label) +
    '"><span class="note" style="margin:0">' +
    (v || (opt ? 'não usar' : 'escolha')) +
    '</span>' +
    (opt && v ? '<button class="btn ghost sm" data-a="skclr" data-v="' + key + '">Limpar</button>' : '') +
    '</div></div>'
  );
}
function skPvHtml(F) {
  var x = F.data || {},
    s = F.slot,
    pv = '';
  if (s === 'theme') {
    var bg = skHex(x.bg) || '#100e17',
      sf = skHex(x.surface) || '#11152a',
      fg = skHex(x.fg) || '#eef0fb',
      A = skHex(x.accent) || '#8b5cf6',
      A2 = skHex(x.accent2) || A,
      mu = skHex(x.muted) || '#8d94b8',
      stack = SK_FONTS[x.font] || '';
    var im = F.imgSrc ? 'url("' + esc(F.imgSrc) + '") ' + (x.fit === 'tile' ? '0 0/auto repeat' : 'center/cover no-repeat') : '';
    var sh = Math.max(0, Math.min(90, +x.shade || 0)) / 100,
      ov = im && sh ? 'linear-gradient(rgba(0,0,0,' + sh + '),rgba(0,0,0,' + sh + ')),' : '';
    var ff =
      F.fontSrc && /^data:/.test(F.fontSrc) ? '"SKPV"' + (stack ? ',' + stack : '') : F.hasFont && F.fontSrc ? '"SKPV"' + (stack ? ',' + stack : '') : stack;
    pv =
      '<div class="skpvt" style="background:' +
      (im ? ov + im + ',' + bg : bg) +
      ';color:' +
      fg +
      (ff ? ';font-family:' + ff : '') +
      '"><div class="skpvc" style="background:' +
      sf +
      ';border-color:' +
      mixHex(sf, '#ffffff', 0.12) +
      '"><b>Início</b><div style="color:' +
      mu +
      '">Jogue, crie e compartilhe</div><span class="skpvb" style="background:linear-gradient(135deg,' +
      A +
      ',' +
      A2 +
      ')">Jogar agora</span></div></div>';
  } else if (s === 'frame') {
    var g = skHex(x.glow);
    pv =
      '<div class="skpvf"><div class="avatar xl" style="position:relative' +
      (g ? ';box-shadow:0 0 0 2px ' + g + ',0 0 14px ' + g + 'aa' : '') +
      '">J' +
      (F.imgSrc
        ? '<i style="position:absolute;inset:-26%;background:url(\'' +
          esc(F.imgSrc) +
          "') center/contain no-repeat;pointer-events:none" +
          (x.anim === 'spin' ? ';animation:skspin 7s linear infinite' : x.anim === 'pulse' ? ';animation:skpulse 1.8s ease-in-out infinite' : '') +
          '"></i>'
        : '') +
      '</div></div>';
  } else if (s === 'banner') {
    var cs = [skHex(x.c1), skHex(x.c2), skHex(x.c3)].filter(Boolean);
    pv =
      '<div class="skpvb2" style="background:' +
      (F.imgSrc
        ? "url('" + esc(F.imgSrc) + "') center/cover"
        : cs.length
          ? 'linear-gradient(120deg,' + (cs.length > 1 ? cs.join(',') : cs[0] + ',' + cs[0]) + ')'
          : '#1b2140') +
      '"></div>';
  } else if (s === 'title') {
    pv = '<span class="ttl">' + esc(F.name || 'Título') + '</span>';
  } else if (s === 'ncolor') {
    var a = skHex(x.c1) || '#fff',
      b = skHex(x.c2);
    pv =
      '<b style="font-size:20px;' +
      (b ? 'background:linear-gradient(90deg,' + a + ',' + b + ');-webkit-background-clip:text;background-clip:text;color:transparent' : 'color:' + a) +
      '">Seu nome</b>';
  } else if (s === 'bubble') {
    var a3 = skHex(x.bg) || '#7c3aed',
      b3 = skHex(x.bg2);
    pv =
      '<div class="bub me" style="background:' +
      (b3 ? 'linear-gradient(120deg,' + a3 + ',' + b3 + ')' : a3) +
      ';color:' +
      (skHex(x.fg) || '#fff') +
      ';display:inline-block">Olá, tudo bem?</div>';
  }
  return pv;
}
function skFontCss(F) {
  return F.fontSrc ? '@font-face{font-family:"SKPV";src:url("' + F.fontSrc + '")}' : '';
}
function skForm(F, E) {
  var h = subhead(F.id ? 'Editar item' : 'Novo item') + '<p class="note" style="margin-top:0">' + SK_SLOTN[F.slot] + '. A prévia muda enquanto você mexe.</p>';
  h += '<div class="panel"><div class="skpv" id="skPv">' + skPvHtml(F) + '</div><style id="skpvFont">' + skFontCss(F) + '</style></div>';
  h +=
    '<div class="panel" style="margin-top:12px"><label class="f" for="skName" style="margin-top:0">' +
    (F.slot === 'title' ? 'Texto do título' : 'Nome do item') +
    '</label><input class="in" id="skName" data-sk="name" maxlength="40" value="' +
    esc(F.name) +
    '" placeholder="' +
    (F.slot === 'theme' ? 'Ex.: Halloween' : F.slot === 'title' ? 'Ex.: Caçador de fantasmas' : 'Ex.: Teia de aranha') +
    '" autocomplete="off">' +
    '<div class="skrow"><div><label class="f">Preço em moedas</label><input class="in" type="number" min="0" max="100000" data-sk="coins" value="' +
    (+F.coins || 0) +
    '" inputmode="numeric"></div><div><label class="f">Etiqueta (temporada)</label><input class="in" data-sk="tag" maxlength="24" list="skTags" value="' +
    esc(F.tag) +
    '" placeholder="Ex.: Halloween" autocomplete="off"><datalist id="skTags">' +
    SK_TAGS.map(function (t) {
      return '<option value="' + esc(t) + '">';
    }).join('') +
    '</datalist></div></div>' +
    '<div class="skrow"><div><label class="f">Vende a partir de</label><input class="in" type="date" data-sk="starts_at" value="' +
    esc(F.starts_at) +
    '"></div><div><label class="f">Vende até</label><input class="in" type="date" data-sk="ends_at" value="' +
    esc(F.ends_at) +
    '"></div></div>' +
    '<p class="note" style="margin:6px 0 0">Deixe as datas vazias para vender sempre. Depois da data final quem já comprou continua com o item.</p>' +
    '<label class="tg" style="margin-top:8px"><span>À venda</span><input type="checkbox" data-sk="active"' +
    (F.active ? ' checked' : '') +
    '></label><label class="tg"><span>Só para quem tem Premium</span><input type="checkbox" data-sk="premium"' +
    (F.premium ? ' checked' : '') +
    '></label></div>';
  if (F.slot === 'theme') {
    h +=
      '<div class="panel" style="margin-top:12px"><b>Cores do app</b><p class="note" style="margin:2px 0 8px">Só a cor principal é obrigatória. As outras trocam fundo, cartões e letras do app inteiro.</p><div class="skgrid">' +
      skColor('Cor principal', 'accent', F) +
      skColor('Cor secundária', 'accent2', F, 1) +
      skColor('Fundo', 'bg', F, 1) +
      skColor('Cartões', 'surface', F, 1) +
      skColor('Texto', 'fg', F, 1) +
      skColor('Texto fraco', 'muted', F, 1) +
      '</div><label class="tg" style="margin-top:8px"><span>Tema claro (fundo claro, letra escura)</span><input type="checkbox" data-sk="d.light"' +
      (F.data.light ? ' checked' : '') +
      '></label></div>' +
      '<div class="panel" style="margin-top:12px"><b>Letras</b><label class="f" for="skFont">Estilo da letra</label><select class="in" id="skFont" data-sk="d.font">' +
      Object.keys(SK_FONTN)
        .map(function (k) {
          return '<option value="' + k + '"' + (F.data.font === k ? ' selected' : '') + '>' + SK_FONTN[k] + '</option>';
        })
        .join('') +
      '</select>' +
      '<div class="dev" style="margin:10px 0 0"><button class="btn ghost sm" data-a="skfont">' +
      ic('file') +
      (F.font ? 'Trocar fonte' : 'Enviar fonte própria') +
      '</button>' +
      (F.font ? '<button class="btn ghost sm" data-a="skfontx">Tirar fonte</button>' : '') +
      '</div><p class="note" style="margin:6px 0 0">Fonte própria: arquivo .woff2, .woff, .ttf ou .otf de até 400 KB. ' +
      (F.fontName ? esc(F.fontName) : '') +
      '</p></div>' +
      '<div class="panel" style="margin-top:12px"><b>Imagem de fundo (pode ser animada)</b><div class="dev" style="margin:8px 0 0"><button class="btn ghost sm" data-a="skimg">' +
      ic('image') +
      (F.img ? 'Trocar imagem' : 'Escolher imagem') +
      '</button>' +
      (F.img ? '<button class="btn ghost sm" data-a="skimgx">Tirar</button>' : '') +
      '</div><p class="note" style="margin:6px 0 0">WebP animado, PNG animado (APNG), GIF ou JPG, até 3 MB.</p>' +
      '<div class="skrow"><div><label class="f">Escurecer a imagem</label><input type="range" min="0" max="90" step="5" data-sk="d.shade" value="' +
      (+F.data.shade || 0) +
      '"></div><div><label class="f">Ajuste</label><select class="in" data-sk="d.fit"><option value="cover"' +
      (F.data.fit !== 'tile' ? ' selected' : '') +
      '>Cobrir a tela</option><option value="tile"' +
      (F.data.fit === 'tile' ? ' selected' : '') +
      '>Repetir (textura)</option></select></div></div></div>';
    h += skTexPanel(F);
  } else if (F.slot === 'frame') {
    h +=
      '<div class="panel" style="margin-top:12px"><b>Imagem da moldura</b><div class="dev" style="margin:8px 0 0"><button class="btn ghost sm" data-a="skimg">' +
      ic('image') +
      (F.img ? 'Trocar imagem' : 'Escolher imagem') +
      '</button>' +
      (F.img ? '<button class="btn ghost sm" data-a="skimgx">Tirar</button>' : '') +
      '</div><p class="note" style="margin:6px 0 0">PNG animado (APNG), WebP animado ou GIF com fundo transparente, até 3 MB. A imagem fica em volta da foto de perfil.</p>' +
      '<div class="skgrid">' +
      skColor('Cor do brilho', 'glow', F, 1) +
      '</div><label class="f">Movimento</label><select class="in" data-sk="d.anim">' +
      [
        ['none', 'Parado'],
        ['pulse', 'Pulsando'],
        ['spin', 'Girando'],
      ]
        .map(function (a) {
          return '<option value="' + a[0] + '"' + (F.data.anim === a[0] ? ' selected' : '') + '>' + a[1] + '</option>';
        })
        .join('') +
      '</select></div>';
  } else if (F.slot === 'banner') {
    h +=
      '<div class="panel" style="margin-top:12px"><b>Fundo do perfil</b><div class="dev" style="margin:8px 0 0"><button class="btn ghost sm" data-a="skimg">' +
      ic('image') +
      (F.img ? 'Trocar imagem' : 'Escolher imagem') +
      '</button>' +
      (F.img ? '<button class="btn ghost sm" data-a="skimgx">Tirar</button>' : '') +
      '</div><p class="note" style="margin:6px 0 0">Imagem (WebP animado, APNG, GIF ou JPG, até 3 MB) ou, sem imagem, um degradê de até 3 cores.</p>' +
      '<div class="skgrid">' +
      skColor('Cor 1', 'c1', F) +
      skColor('Cor 2', 'c2', F, 1) +
      skColor('Cor 3', 'c3', F, 1) +
      '</div><label class="f">Movimento do degradê</label><select class="in" data-sk="d.fx"><option value="none"' +
      (F.data.fx !== 'move' ? ' selected' : '') +
      '>Parado</option><option value="move"' +
      (F.data.fx === 'move' ? ' selected' : '') +
      '>Ondulando</option></select></div>';
  } else if (F.slot === 'ncolor') {
    h +=
      '<div class="panel" style="margin-top:12px"><b>Cores do nome</b><div class="skgrid">' +
      skColor('Cor 1', 'c1', F) +
      skColor('Cor 2 (degradê)', 'c2', F, 1) +
      '</div></div>';
  } else if (F.slot === 'bubble') {
    h +=
      '<div class="panel" style="margin-top:12px"><b>Balão do chat</b><div class="skgrid">' +
      skColor('Cor do balão', 'bg', F) +
      skColor('Cor 2 (degradê)', 'bg2', F, 1) +
      skColor('Cor do texto', 'fg', F, 1) +
      '</div></div>';
  }
  h +=
    '<div class="dev" style="margin-top:12px"><button class="btn" data-a="sksave"' +
    (E.saving ? ' disabled' : '') +
    '>' +
    (E.saving ? 'Salvando…' : 'Salvar item') +
    '</button><button class="btn ghost" data-a="skx">Cancelar</button></div>' +
    '<input type="file" id="skFile" accept="image/png,image/webp,image/gif,image/jpeg" hidden><input type="file" id="skFontFile" accept=".woff2,.woff,.ttf,.otf,font/woff2,font/woff,font/ttf,font/otf" hidden>';
  return h;
}
function skTexPanel(F) {
  var h =
    '<div class="panel" style="margin-top:12px"><b>Texturas do tema</b><p class="note" style="margin:2px 0 8px">Cada textura é uma imagem em um lugar do app. Todas são opcionais e podem ser animadas (WebP animado, PNG animado ou GIF, até 3 MB cada). Imagens paradas são reduzidas sozinhas.</p>';
  h += Object.keys(SK_TEXN)
    .map(function (k) {
      var t = F.tex[k],
        n = SK_TEXN[k];
      return (
        '<div class="sktx"><div class="skth" style="' +
        (t && t.src ? "background-image:url('" + esc(t.src) + "')" : '') +
        '"></div><div class="sktb"><b>' +
        n[0] +
        '</b><span class="note" style="margin:0">' +
        n[1] +
        '</span><div class="dev" style="margin:6px 0 0"><button class="btn ghost sm" data-a="sktx" data-v="' +
        k +
        '">' +
        ic('image') +
        (t && t.src ? 'Trocar' : 'Escolher') +
        '</button>' +
        (t && t.src ? '<button class="btn ghost sm" data-a="sktxx" data-v="' + k + '">Tirar</button>' : '') +
        '</div></div></div>'
      );
    })
    .join('');
  return h + '</div>';
}
function skStatus(i) {
  return !i.active ? '<span class="badge">Desligado</span>' : !i.onSale ? '<span class="badge">Fora das datas</span>' : '<span class="badge ok">À venda</span>';
}
function skEditor() {
  var E = S.ske || { busy: 1, list: [], form: null };
  if (!skAdm()) return subhead('Criar itens da Loja') + '<div class="empty">Só o administrador.</div>';
  if (E.form) return skForm(E.form, E);
  var h = subhead('Criar itens da Loja');
  if (E.busy && !E.list.length) return h + '<p class="note">Carregando…</p>';
  if (E.err)
    return (
      h +
      '<div class="panel"><b>Não foi possível carregar</b><p class="note">' +
      esc(E.err) +
      '</p><button class="btn" data-a="skretry">Tentar de novo</button></div>'
    );
  h +=
    '<p class="note" style="margin-top:0">Crie molduras, fundos, títulos, cores de nome, balões e temas que mudam o app inteiro (Halloween, Dia das Crianças, Carnaval, Natal…). Os itens aparecem na Loja, aba Skins.</p>' +
    '<div class="panel"><label class="f" for="skNewSlot" style="margin-top:0">O que você quer criar?</label><select class="in" id="skNewSlot">' +
    Object.keys(SK_SLOTN)
      .map(function (k) {
        return '<option value="' + k + '"' + (k === 'theme' ? ' selected' : '') + '>' + SK_SLOTN[k] + '</option>';
      })
      .join('') +
    '</select><button class="btn" style="margin-top:10px" data-a="sknew">' +
    ic('plus') +
    'Criar</button>' +
    '<div class="sec tight" style="margin-top:12px"><h2>Temas prontos para começar</h2></div><div class="dev" style="flex-wrap:wrap;gap:6px">' +
    Object.keys(SK_PRESETS)
      .map(function (k) {
        return '<button class="btn ghost sm" data-a="skpreset" data-v="' + k + '">' + esc(SK_PRESETS[k].name) + '</button>';
      })
      .join('') +
    '</div></div>';
  h += '<div class="sec"><h2>Itens criados (' + E.list.length + ')</h2></div>';
  h += E.list.length
    ? '<div class="list">' +
      E.list
        .map(function (i) {
          var cf = E.confirm === i.id;
          return (
            '<div class="li skli"><div class="body"><b>' +
            esc(i.name) +
            '</b><span class="note">' +
            SK_SLOTN[i.slot] +
            ' · ' +
            (i.coins ? i.coins + ' moedas' : 'Grátis') +
            (i.tag ? ' · ' + esc(i.tag) : '') +
            (i.owners ? ' · ' + i.owners + ' com o item' : '') +
            '</span><span>' +
            skStatus(i) +
            '</span></div>' +
            '<div class="skbtn"><button class="btn ghost sm" data-a="skedit" data-v="' +
            i.id +
            '">Editar</button>' +
            '<button class="btn ghost sm" data-a="skon" data-v="' +
            i.id +
            '">' +
            (i.active ? 'Desligar' : 'Ligar') +
            '</button>' +
            (cf
              ? '<button class="btn danger sm" data-a="skdelok" data-v="' + i.id + '">Apagar mesmo</button>'
              : '<button class="del" data-a="skdel" data-v="' + i.id + '" aria-label="Apagar ' + esc(i.name) + '">' + ic('trash') + '</button>') +
            '</div></div>'
          );
        })
        .join('') +
      '</div>'
    : '<div class="empty">Nenhum item criado ainda. Escolha o tipo acima ou comece por um tema pronto.</div>';
  return h;
}
function skPvRefresh() {
  var F = S.ske && S.ske.form;
  if (!F) return;
  var pv = document.getElementById('skPv'),
    fs = document.getElementById('skpvFont');
  if (fs) fs.textContent = skFontCss(F);
  if (pv) pv.innerHTML = skPvHtml(F);
}
function skFile(kind, f) {
  var F = S.ske && S.ske.form;
  if (!F || !f) return;
  var fr = new FileReader();
  if (kind === 'img') {
    if (!/^image\/(png|webp|gif|jpeg)$/.test(f.type)) {
      toast('Use PNG, APNG, WebP, GIF ou JPG');
      return;
    }
    if (f.size > 1000000) {
      toast('Imagem pesada (' + Math.round(f.size / 1000) + ' KB). O máximo é 1 MB: reduza o tamanho ou os quadros da animação.');
      return;
    }
    fr.onload = function () {
      F.img = fr.result;
      F.imgSrc = fr.result;
      render(true);
    };
  } else {
    if (!/\.(woff2|woff|ttf|otf)$/i.test(f.name || '')) {
      toast('Use um arquivo .woff2, .woff, .ttf ou .otf');
      return;
    }
    if (f.size > 400000) {
      toast('Fonte pesada (' + Math.round(f.size / 1000) + ' KB). O máximo é 400 KB.');
      return;
    }
    fr.onload = function () {
      var m = /^data:[^;]*;base64,(.*)$/.exec(fr.result);
      if (!m) return;
      var t = /\.woff2$/i.test(f.name) ? 'font/woff2' : /\.woff$/i.test(f.name) ? 'font/woff' : /\.otf$/i.test(f.name) ? 'font/otf' : 'font/ttf';
      F.font = 'data:' + t + ';base64,' + m[1];
      F.fontSrc = F.font;
      F.fontName = f.name;
      F.hasFont = true;
      render(true);
    };
  }
  fr.readAsDataURL(f);
}
function skBody(F) {
  var o = {
    name: F.name,
    coins: Math.max(0, parseInt(F.coins, 10) || 0),
    premium: !!F.premium,
    active: !!F.active,
    tag: F.tag || '',
    starts_at: F.starts_at || '',
    ends_at: F.ends_at || '',
    data: F.data,
    img: F.img === null ? null : F.img,
  };
  if (!F.id) o.slot = F.slot;
  if (F.slot === 'theme') {
    o.font = F.font === null ? null : F.font;
    o.tex = {};
    Object.keys(F.tex || {}).forEach(function (k) {
      var t = F.tex[k];
      o.tex[k] = t && t.img ? t.img : null;
    });
  }
  return o;
}
document.addEventListener('input', function (e) {
  skField(e);
});
document.addEventListener('change', function (e) {
  skField(e, 1);
});
function skField(e, ch) {
  var el = e.target,
    k = el && el.getAttribute && el.getAttribute('data-sk'),
    E = S.ske,
    F = E && E.form;
  if (!k || !F || S.sub !== 'sked') return;
  var v = el.type === 'checkbox' ? el.checked : el.value;
  if (k.indexOf('d.') === 0) {
    var key = k.slice(2);
    if (el.type === 'range') v = +v;
    F.data[key] = v;
    if (el.type === 'color') {
      el.classList.remove('off');
      var n = el.parentNode.querySelector('.note');
      if (n) n.textContent = v;
    }
    if (ch && (key === 'font' || key === 'light')) render(true);
  } else F[k] = v;
  skPvRefresh();
}
(function () {
  var old = gpAct;
  gpAct = function (a, v, t) {
    if (a === 'sub' && v === 'sked' && skAdm()) {
      navMark(v);
      goSub(v);
      skEdLoad();
      return true;
    }
    if (a === 'sked' && skAdm()) {
      S.detail = null;
      goSub('sked');
      skEdLoad();
      return true;
    }
    if (a === 'sktry') {
      skTry(v);
      return true;
    }
    var E = S.ske;
    if (a === 'skretry') {
      skEdLoad();
      return true;
    }
    if (a === 'sknew' && E) {
      var sl = (document.getElementById('skNewSlot') || {}).value || 'theme';
      E.form = skBlank(sl);
      render(true);
      return true;
    }
    if (a === 'skpreset' && E) {
      var p = SK_PRESETS[v];
      if (!p) return true;
      var F = skBlank('theme'),
        y = skYear(p.m);
      F.name = p.name;
      F.tag = p.tag;
      F.coins = p.coins;
      F.data = Object.assign({}, F.data, p.d);
      F.starts_at = y + '-' + ('0' + p.m[0]).slice(-2) + '-' + ('0' + p.m[1]).slice(-2);
      F.ends_at = (p.m[2] < p.m[0] ? y + 1 : y) + '-' + ('0' + p.m[2]).slice(-2) + '-' + ('0' + p.m[3]).slice(-2);
      E.form = F;
      render(true);
      return true;
    }
    if (a === 'skedit' && E) {
      var it = E.list.filter(function (x) {
        return x.id === v;
      })[0];
      if (it) {
        E.form = skFromItem(it);
        render(true);
      }
      return true;
    }
    if (a === 'skx' && E) {
      E.form = null;
      render(true);
      return true;
    }
    if (a === 'skimg' && E && E.form) {
      var f = document.getElementById('skFile');
      if (f) {
        f.value = '';
        f.onchange = function () {
          var fl = f.files && f.files[0];
          if (fl)
            skPrep(fl, 'splash', function (url) {
              E.form.img = url;
              E.form.imgSrc = url;
              render(true);
            });
        };
        f.click();
      }
      return true;
    }
    if (a === 'sktx' && E && E.form) {
      var tf = document.getElementById('skFile');
      if (tf) {
        tf.value = '';
        tf.onchange = function () {
          var fl = tf.files && tf.files[0];
          if (fl)
            skPrep(fl, v, function (url) {
              E.form.tex[v] = { img: url, src: url };
              render(true);
            });
        };
        tf.click();
      }
      return true;
    }
    if (a === 'sktxx' && E && E.form) {
      E.form.tex[v] = { img: null, src: '' };
      render(true);
      return true;
    }
    if (a === 'skimgx' && E && E.form) {
      E.form.img = null;
      E.form.imgSrc = '';
      render(true);
      return true;
    }
    if (a === 'skfont' && E && E.form) {
      var g = document.getElementById('skFontFile');
      if (g) {
        g.value = '';
        g.onchange = function () {
          skFile('font', g.files && g.files[0]);
        };
        g.click();
      }
      return true;
    }
    if (a === 'skfontx' && E && E.form) {
      E.form.font = null;
      E.form.fontSrc = '';
      E.form.fontName = '';
      E.form.hasFont = false;
      render(true);
      return true;
    }
    if (a === 'skclr' && E && E.form) {
      delete E.form.data[v];
      render(true);
      return true;
    }
    if (a === 'skon' && E) {
      var it2 = E.list.filter(function (x) {
        return x.id === v;
      })[0];
      if (it2)
        api('PUT', '/admin/store-items/' + String(v).slice(1), { active: !it2.active })
          .then(function (r) {
            Object.assign(it2, r.item);
            render(true);
            loadStore();
            skLoad();
          })
          .catch(function (e) {
            toast(e.message);
          });
      return true;
    }
    if (a === 'skdel' && E) {
      E.confirm = v;
      render(true);
      return true;
    }
    if (a === 'skdelok' && E) {
      api('DELETE', '/admin/store-items/' + String(v).slice(1))
        .then(function (r) {
          E.confirm = null;
          E.list = E.list.filter(function (x) {
            return x.id !== v;
          });
          toast('Item apagado' + (r.owners ? ' (estava com ' + r.owners + ')' : ''));
          render(true);
          loadStore();
          skLoad();
        })
        .catch(function (e) {
          E.confirm = null;
          render(true);
          toast(e.message);
        });
      return true;
    }
    if (a === 'sksave' && E && E.form && !E.saving) {
      var F2 = E.form;
      if (!F2.name || F2.name.trim().length < 2) {
        toast('Dê um nome ao item');
        return true;
      }
      E.saving = 1;
      render(true);
      api(F2.id ? 'PUT' : 'POST', '/admin/store-items' + (F2.id ? '/' + F2.id : ''), skBody(F2)).then(
        function (r) {
          E.saving = 0;
          var i = E.list
            .map(function (x) {
              return x.id;
            })
            .indexOf(r.item.id);
          if (i >= 0) E.list[i] = r.item;
          else E.list.unshift(r.item);
          E.form = null;
          toast('Item salvo');
          render(true);
          loadStore();
          skLoad();
        },
        function (e) {
          E.saving = 0;
          render(true);
          toast(e.message);
        },
      );
      return true;
    }
    return old(a, v, t);
  };
})();
