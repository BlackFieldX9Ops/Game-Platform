/* ----- editor (administrador) ----- */
function bnImgFile(f, i) {
  var B = S.be;
  if (!B || !f) return;
  if (!/^image\//.test(f.type)) {
    toast('Escolha uma imagem (JPG, PNG, WebP ou GIF)');
    return;
  }
  var set = function (u) {
    B.slides[i].image = u;
    B.slides[i].keep = 0;
    render(true);
  };
  if ((f.type === 'image/gif' || f.type === 'image/webp') && f.size <= 500000) {
    var fr = new FileReader();
    fr.onload = function () {
      set(fr.result);
    };
    fr.readAsDataURL(f);
    return;
  }
  if (f.type === 'image/gif') {
    toast('GIF animado: até 500 KB');
    return;
  }
  var u = URL.createObjectURL(f),
    im = new Image();
  im.onload = function () {
    try {
      var W = 1200,
        H = 560,
        out = '',
        q = [0.82, 0.7, 0.58, 0.46, 0.36];
      for (var k = 0; k < q.length; k++) {
        var c = document.createElement('canvas');
        c.width = W;
        c.height = H;
        var x = c.getContext('2d'),
          sc = Math.max(W / im.naturalWidth, H / im.naturalHeight),
          w = im.naturalWidth * sc,
          h = im.naturalHeight * sc;
        x.fillStyle = '#11152a';
        x.fillRect(0, 0, W, H);
        x.drawImage(im, (W - w) / 2, (H - h) / 2, w, h);
        out = c.toDataURL('image/jpeg', q[k]);
        if (out.length <= 600000) break;
      }
      URL.revokeObjectURL(u);
      if (out.length > 680000) {
        toast('Imagem pesada demais. Escolha outra.');
        return;
      }
      set(out);
    } catch (e) {
      toast('Não foi possível usar essa imagem');
    }
  };
  im.onerror = function () {
    URL.revokeObjectURL(u);
    toast('Não foi possível abrir essa imagem');
  };
  im.src = u;
}
function bnEdLoad() {
  S.be = { busy: 1, auto: 6, slides: [], err: '' };
  render(true);
  api('GET', '/admin/banners')
    .then(function (r) {
      var B = S.be;
      B.busy = 0;
      B.auto = r.auto;
      B.slides = (r.slides || []).map(function (s) {
        return {
          id: s.id,
          title: s.title,
          text: s.text,
          on: s.on !== false,
          image: s.image || '',
          keep: s.image ? 1 : 0,
          b1: s.b1 || { act: 'none', label: '', val: '' },
          b2: s.b2 || { act: 'none', label: '', val: '' },
        };
      });
      if (!B.slides.length) {
        var d = bnDefault();
        B.slides = [
          {
            id: '',
            title: d.title,
            text: d.text,
            on: true,
            image: '',
            keep: 0,
            b1: d.b1,
            b2: d.b2.act === 'plans' ? { act: 'studio', label: 'Criar um jogo', val: '' } : d.b2,
          },
        ];
      }
      if (S.sub === 'bned') render(true);
    })
    .catch(function (e) {
      if (S.be) {
        S.be.busy = 0;
        S.be.err = e.message;
      }
      if (S.sub === 'bned') render(true);
    });
  api('GET', '/admin/games')
    .then(function (r) {
      if (S.be) {
        S.be.games = (r.games || []).map(function (g) {
          return { id: g.id, title: g.title, status: g.status };
        });
        if (S.sub === 'bned') render(true);
      }
    })
    .catch(function () {});
}
var BN_ACTS = [
  ['none', 'Sem botão'],
  ['playnow', 'Jogar agora'],
  ['studio', 'Abrir o Studio'],
  ['game', 'Abrir um jogo'],
  ['tab', 'Ir para uma aba'],
  ['url', 'Abrir um link'],
];
var BN_TABS = [
  ['home', 'Início'],
  ['store', 'Loja'],
  ['library', 'Biblioteca'],
  ['chat', 'Chat'],
  ['studio', 'Studio'],
  ['profile', 'Perfil'],
];
function bnGames() {
  var l = (S.be && S.be.games) || [];
  if (!l.length)
    l = (S.rgames || []).map(function (g) {
      return { id: g.rid, title: g.title, status: g.status };
    });
  return l.filter(function (g) {
    return g && /^\d+$/.test(String(g.id));
  });
}
function bnBtnEd(b, i, k) {
  var p = 'b' + k + '.',
    h =
      '<div class="bnb"><label class="f">Botão ' +
      k +
      '</label><select class="in" data-bn="' +
      p +
      'act" data-i="' +
      i +
      '">' +
      BN_ACTS.map(function (a) {
        return '<option value="' + a[0] + '"' + (b.act === a[0] ? ' selected' : '') + '>' + a[1] + '</option>';
      }).join('') +
      '</select>';
  if (b.act && b.act !== 'none') {
    h +=
      '<input class="in" data-bn="' +
      p +
      'label" data-i="' +
      i +
      '" maxlength="24" placeholder="Texto do botão" value="' +
      esc(b.label || '') +
      '" autocomplete="off">';
    if (b.act === 'game') {
      var gs = bnGames();
      h +=
        '<select class="in" data-bn="' +
        p +
        'val" data-i="' +
        i +
        '"><option value="">Escolha o jogo…</option>' +
        gs
          .map(function (g) {
            return (
              '<option value="' +
              esc(g.id) +
              '"' +
              (String(b.val) === String(g.id) ? ' selected' : '') +
              '>' +
              esc(g.title) +
              (g.status && g.status !== 'published' ? ' (não publicado)' : '') +
              '</option>'
            );
          })
          .join('') +
        '</select>' +
        (gs.length ? '' : '<span class="note" style="margin:0">Nenhum jogo encontrado ainda.</span>');
    }
    if (b.act === 'tab')
      h +=
        '<select class="in" data-bn="' +
        p +
        'val" data-i="' +
        i +
        '">' +
        BN_TABS.map(function (t) {
          return '<option value="' + t[0] + '"' + (b.val === t[0] ? ' selected' : '') + '>' + t[1] + '</option>';
        }).join('') +
        '</select>';
    if (b.act === 'url')
      h +=
        '<input class="in" data-bn="' +
        p +
        'val" data-i="' +
        i +
        '" maxlength="200" placeholder="https://…" inputmode="url" value="' +
        esc(b.val || '') +
        '" autocomplete="off">';
  }
  return h + '</div>';
}
function bnEditor() {
  var B = S.be || { busy: 1, slides: [] },
    h = subhead('Banner de boas-vindas');
  if (B.busy) return h + '<p class="note">Carregando…</p>';
  if (B.err)
    return (
      h +
      '<div class="panel"><b>Não foi possível carregar</b><p class="note">' +
      esc(B.err) +
      '</p><button class="btn" data-a="bnretry">Tentar de novo</button></div>'
    );
  var auto = [
    [0, 'Não girar sozinho'],
    [3, 'A cada 3 segundos'],
    [4, 'A cada 4 segundos'],
    [5, 'A cada 5 segundos'],
    [6, 'A cada 6 segundos'],
    [8, 'A cada 8 segundos'],
    [10, 'A cada 10 segundos'],
    [15, 'A cada 15 segundos'],
  ];
  h +=
    '<p class="note" style="margin-top:0">Este é o banner da tela Início. Cada slide pode ter imagem, título, texto e até 2 botões. Quem usa o app também pode arrastar para o lado.</p>' +
    '<div class="panel"><label class="f" for="bnAuto">Giro automático</label><select class="in" id="bnAuto" data-bn="auto">' +
    auto
      .map(function (a) {
        return '<option value="' + a[0] + '"' + (+B.auto === a[0] ? ' selected' : '') + '>' + a[1] + '</option>';
      })
      .join('') +
    '</select></div>';
  h += B.slides
    .map(function (s, i) {
      return (
        '<div class="panel bnc-card" style="margin-top:12px"><div class="row" style="margin:0 0 8px"><b>Slide ' +
        (i + 1) +
        (s.on ? '' : ' <span class="badge">oculto</span>') +
        '</b><span class="bnact">' +
        (i > 0 ? '<button class="ib" data-a="bnmv" data-v="' + i + '_-1" aria-label="Subir">' + ic('up') + '</button>' : '') +
        (i < B.slides.length - 1 ? '<button class="ib" data-a="bnmv" data-v="' + i + '_1" aria-label="Descer">' + ic('down') + '</button>' : '') +
        '<button class="ib" data-a="bndel" data-v="' +
        i +
        '" aria-label="Apagar slide">' +
        ic('trash') +
        '</button></span></div>' +
        '<div class="bnpv" data-pv="' +
        i +
        '">' +
        bnSlide(s, i) +
        '</div>' +
        '<label class="f">Título</label><input class="in" data-bn="title" data-i="' +
        i +
        '" maxlength="60" value="' +
        esc(s.title) +
        '" autocomplete="off">' +
        '<label class="f">Texto</label><input class="in" data-bn="text" data-i="' +
        i +
        '" maxlength="140" value="' +
        esc(s.text) +
        '" autocomplete="off">' +
        '<div class="dev" style="margin:10px 0"><button class="btn ghost sm" data-a="bnimg" data-v="' +
        i +
        '">' +
        ic('image') +
        (s.image ? 'Trocar imagem' : 'Escolher imagem') +
        '</button>' +
        (s.image ? '<button class="btn ghost sm" data-a="bnimgx" data-v="' + i + '">Remover imagem</button>' : '') +
        '</div>' +
        bnBtnEd(s.b1, i, 1) +
        bnBtnEd(s.b2, i, 2) +
        '<label class="wswl" style="margin-top:10px"><input type="checkbox" data-bn="on" data-i="' +
        i +
        '"' +
        (s.on ? ' checked' : '') +
        '> <b>Visível para todos</b></label></div>'
      );
    })
    .join('');
  h +=
    '<div class="dev" style="margin-top:14px">' +
    (B.slides.length < 8 ? '<button class="btn ghost" data-a="bnadd">+ Novo slide</button>' : '<span class="note">Máximo de 8 slides.</span>') +
    '</div>' +
    '<div class="dev" style="margin-top:10px"><button class="btn" data-a="bnsave"' +
    (B.saving ? ' disabled' : '') +
    '>' +
    (B.saving ? 'Salvando…' : 'Salvar banner') +
    '</button><button class="btn ghost" data-a="bnreset">Voltar ao padrão</button></div>' +
    '<input type="file" id="bnFile" accept="image/*" hidden>';
  return h;
}
(function () {
  var old = gpAct;
  gpAct = function (a, v, t) {
    if (a === 'sub' && v === 'bned' && bnAdm()) {
      navMark(v);
      goSub(v);
      bnEdLoad();
      return true;
    }
    if (a === 'bned' && bnAdm()) {
      S.tab = 'home';
      S.detail = null;
      goSub('bned');
      bnEdLoad();
      return true;
    }
    if (a === 'bnretry') {
      bnEdLoad();
      return true;
    }
    if (a === 'bnurl') {
      var p = String(v).split('_'),
        sl = bnList()[+p[0]],
        b = sl && sl['b' + p[1]],
        u = b && b.act === 'url' ? String(b.val || '') : '';
      if (/^https:\/\/[^\s]+$/.test(u)) openUrl(u);
      return true;
    }
    var B = S.be;
    if (a === 'bnimg' && B) {
      var f = document.getElementById('bnFile');
      if (f) {
        f.value = '';
        f.onchange = function () {
          bnImgFile(f.files && f.files[0], +v);
        };
        f.click();
      }
      return true;
    }
    if (a === 'bnimgx' && B) {
      B.slides[+v].image = '';
      B.slides[+v].keep = 0;
      render(true);
      return true;
    }
    if (a === 'bnadd' && B) {
      if (B.slides.length < 8) {
        B.slides.push({
          id: '',
          title: 'Novo slide',
          text: '',
          on: true,
          image: '',
          keep: 0,
          b1: { act: 'none', label: '', val: '' },
          b2: { act: 'none', label: '', val: '' },
        });
        render(true);
      }
      return true;
    }
    if (a === 'bndel' && B) {
      B.slides.splice(+v, 1);
      render(true);
      return true;
    }
    if (a === 'bnmv' && B) {
      var q = String(v).split('_'),
        i = +q[0],
        j = i + +q[1];
      if (j >= 0 && j < B.slides.length) {
        var x = B.slides[i];
        B.slides[i] = B.slides[j];
        B.slides[j] = x;
        render(true);
      }
      return true;
    }
    if (a === 'bnreset' && B) {
      var d = bnDefault();
      B.slides = [
        {
          id: '',
          title: d.title,
          text: d.text,
          on: true,
          image: '',
          keep: 0,
          b1: d.b1,
          b2: d.b2.act === 'plans' ? { act: 'studio', label: 'Criar um jogo', val: '' } : d.b2,
        },
      ];
      B.auto = 6;
      render(true);
      toast('Padrão carregado: toque em Salvar para aplicar');
      return true;
    }
    if (a === 'bnsave' && B && !B.saving) {
      B.saving = 1;
      render(true);
      var body = {
        auto: +B.auto || 0,
        slides: B.slides.map(function (s) {
          return {
            id: s.id || undefined,
            title: s.title,
            text: s.text,
            on: s.on,
            image: s.image ? (s.keep && /^\/api\//.test(s.image) ? 'keep' : s.image) : '',
            b1: s.b1,
            b2: s.b2,
          };
        }),
      };
      api('PUT', '/admin/banners', body).then(
        function (r) {
          S.bn = {
            auto: r.auto,
            slides: r.slides.filter(function (s) {
              return s.on !== false;
            }),
          };
          try {
            sv('gp_bn', S.bn);
          } catch (e) {}
          B.saving = 0;
          S.be = null;
          BN.i = 0;
          toast('Banner salvo');
          S.sub = null;
          render();
        },
        function (e) {
          B.saving = 0;
          render(true);
          toast(e.message);
        },
      );
      return true;
    }
    return old(a, v, t);
  };
})();
document.addEventListener('input', function (e) {
  bnField(e);
});
document.addEventListener('change', function (e) {
  bnField(e, 1);
});
function bnField(e, ch) {
  var el = e.target,
    k = el && el.getAttribute && el.getAttribute('data-bn'),
    B = S.be;
  if (!k || !B || S.sub !== 'bned') return;
  var v = el.type === 'checkbox' ? el.checked : el.value;
  if (k === 'auto') {
    B.auto = +v;
    return;
  }
  var s = B.slides[+el.getAttribute('data-i')];
  if (!s) return;
  var m = /^(b[12])\.(act|label|val)$/.exec(k);
  if (m) {
    var b = s[m[1]];
    b[m[2]] = v;
    if (m[2] === 'act') {
      b.val = '';
      if (v === 'tab') b.val = 'store';
      if (!b.label) b.label = { playnow: 'Jogar agora', studio: 'Criar um jogo', game: 'Ver jogo', tab: 'Abrir', url: 'Saiba mais' }[v] || '';
      if (ch) render(true);
      return;
    }
  } else s[k] = v;
  var pv = document.querySelector('.bnpv[data-pv="' + el.getAttribute('data-i') + '"]');
  if (pv) {
    pv.innerHTML = bnSlide(s, +el.getAttribute('data-i'));
    spark();
  }
}

/* ===== limpeza: o app instalado antes desta versão deixava uma cópia vazia e antiga da tela por baixo da verdadeira;
   ao abrir o teclado ela ficava por cima e a tela parecia preta ===== */
function dedupeDom() {
  try {
    if (document.querySelectorAll('#app').length < 2) return;
    var seen = {},
      dup = [];
    document.querySelectorAll('[id]').forEach(function (e) {
      if (seen[e.id]) dup.push(e);
      else seen[e.id] = 1;
    });
    dup.forEach(function (e) {
      if (e.parentNode) e.parentNode.removeChild(e);
    });
  } catch (e) {}
}
window.addEventListener('load', function () {
  dedupeDom();
  setTimeout(dedupeDom, 800);
  setTimeout(dedupeDom, 3000);
});
dedupeDom();

/* ===== Loja: itens criados pelo administrador (molduras, fundos, títulos, cores, balões e temas do app) ===== */
var SK_FONTS = {
  padrao: '',
  gotica: "'Palatino Linotype','Book Antiqua',Georgia,serif",
  fantasia: "fantasy,Impact,'Arial Black',sans-serif",
  cursiva: "'Segoe Script','Brush Script MT','Comic Sans MS',cursive",
  maquina: "ui-monospace,'Courier New',monospace",
  redonda: "'Trebuchet MS','Arial Rounded MT Bold',system-ui,sans-serif",
  grossa: "Impact,'Arial Black',sans-serif",
};
var SK_FONTN = {
  padrao: 'Padrão do app',
  gotica: 'Gótica (com serifa)',
  fantasia: 'Fantasia',
  cursiva: 'Cursiva',
  maquina: 'Máquina de escrever',
  redonda: 'Redonda',
  grossa: 'Grossa (cartaz)',
};
var SK_SLOTN = { frame: 'Moldura de perfil', banner: 'Fundo do perfil', title: 'Título', ncolor: 'Cor do nome', bubble: 'Balão do chat', theme: 'Tema do app' };
var SK_ID = /^c\d+$/,
  SK_HEX = /^#[0-9a-fA-F]{6}$/;
var SK = { busy: 0 };
S.skins = ld('gp_skins', {}) || {};
S.skprev = '';
function skDef(id) {
  return (id && SK_ID.test(String(id)) && S.skins && S.skins[id]) || null;
}
function skUrl(k, d) {
  return d[k] || '';
}
function skTexUrl(d, k) {
  return (d.texUrl || {})[k] || '';
}
function skHex(v) {
  return typeof v === 'string' && SK_HEX.test(v) ? v : '';
}
function skCss() {
  var o = [];
  Object.keys(S.skins || {}).forEach(function (id) {
    var d = S.skins[id];
    if (!d || !SK_ID.test(id)) return;
    var x = d.data || {},
      c = '.' + id,
      img = d.hasImg ? 'url("' + skUrl('img', d) + '")' : '',
      s = d.slot,
      g;
    if (s === 'frame') {
      g = skHex(x.glow);
      o.push(
        '.avatar' +
          c +
          ',' +
          '.pf-av' +
          c +
          ' .avatar,.sw' +
          c +
          '{position:relative' +
          (g ? ';box-shadow:0 0 0 2px ' + g + ',0 0 12px ' + g + 'aa' : '') +
          '}',
      );
      if (img)
        o.push(
          '.avatar' +
            c +
            '::after,.pf-av' +
            c +
            ' .avatar::after,.sw' +
            c +
            '::after{content:"";position:absolute;inset:-26%;background:' +
            img +
            ' center/contain no-repeat;pointer-events:none' +
            (x.anim === 'spin' ? ';animation:skspin 7s linear infinite' : x.anim === 'pulse' ? ';animation:skpulse 1.8s ease-in-out infinite' : '') +
            '}',
        );
      else if (x.anim === 'pulse' && g) o.push('.avatar' + c + ',.pf-av' + c + ' .avatar{animation:skpulse 1.8s ease-in-out infinite}');
    } else if (s === 'banner') {
      var cs = [skHex(x.c1), skHex(x.c2), skHex(x.c3)].filter(Boolean),
        gr = cs.length ? 'linear-gradient(120deg,' + (cs.length > 1 ? cs.join(',') : cs[0] + ',' + cs[0]) + ')' : '';
      o.push(
        '.pbanner' +
          c +
          ',.pf-cover' +
          c +
          ',.pf-cthumb' +
          c +
          ',.sw' +
          c +
          '{background:' +
          (img ? img + ' center/cover' : gr) +
          (!img && x.fx === 'move' ? ';background-size:240% 240%;animation:skmove 9s ease-in-out infinite alternate' : '') +
          '}',
      );
    } else if (s === 'ncolor') {
      var a = skHex(x.c1),
        b = skHex(x.c2);
      o.push(
        'b' +
          c +
          ',h1' +
          c +
          ',span' +
          c +
          ',.sw.nc' +
          c +
          '{' +
          (b
            ? 'background:linear-gradient(90deg,' + a + ',' + b + ');-webkit-background-clip:text;background-clip:text;color:transparent;display:inline-block'
            : 'color:' + a) +
          '}',
      );
    } else if (s === 'bubble') {
      var a2 = skHex(x.bg),
        b2 = skHex(x.bg2);
      o.push(
        '.sw.bb' +
          c +
          ',.bub' +
          c +
          ',.bub.me' +
          c +
          ',.bub:not(.me)' +
          c +
          '{background:' +
          (b2 ? 'linear-gradient(120deg,' + a2 + ',' + b2 + ')' : a2) +
          ';color:' +
          (skHex(x.fg) || '#fff') +
          '}',
      );
    } else if (s === 'theme') {
      var t1 = skHex(x.accent),
        t2 = skHex(x.accent2) || t1;
      o.push(
        '.sw.th' +
          c +
          '{background:' +
          (img ? 'linear-gradient(#0005,#0005),' + img + ' center/cover' : 'linear-gradient(135deg,' + t1 + ',' + t2 + ')') +
          (img ? ';outline:2px solid ' + t1 : '') +
          '}',
      );
    }
  });
  var st = document.getElementById('gpSkinCss');
  if (!st) {
    st = document.createElement('style');
    st.id = 'gpSkinCss';
    document.head.appendChild(st);
  }
  st.textContent = o.join('\n');
}
function skSet(list) {
  var m = {};
  (list || []).forEach(function (d) {
    if (d && SK_ID.test(String(d.id))) m[d.id] = d;
  });
  var was = JSON.stringify(S.skins || {});
  S.skins = m;
  if (JSON.stringify(m) !== was) {
    try {
      sv('gp_skins', m);
    } catch (e) {}
    skCss();
    skThemeApply();
  }
}
skCss();
function skLoad() {
  return api('GET', '/skins')
    .then(function (r) {
      skSet(r.skins);
      if (S.tab === 'store' || S.tab === 'profile' || S.tab === 'chat' || S.tab === 'home') if (!S.sub && !S.detail) render(true);
    })
    .catch(function () {});
}
(function () {
  var f = bnLoad;
  bnLoad = function () {
    try {
      skLoad();
    } catch (e) {}
    return f.apply(this, arguments);
  };
})();
(function () {
  var f = loadStore;
  loadStore = function () {
    if (on())
      api('GET', '/store')
        .then(function (r) {
          if (r && r.skins) skSet(r.skins);
        })
        .catch(function () {});
    return f.apply(this, arguments);
  };
})();
