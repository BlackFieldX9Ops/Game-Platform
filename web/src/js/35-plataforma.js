/* ---------- identidade da plataforma, aviso na tela inicial, "Jogue e compartilhe" e Regras e requisitos ---------- */
S.plat = ld('gp_plat', null);
S.rulesD = ld('gp_rulesD', null);
function platLoad() {
  return api('GET', '/platform')
    .then(function (r) {
      var was = JSON.stringify((S.plat && S.plat.feat) || null),
        oldN = S.plat && S.plat.notice;
      S.plat = {
        name: r.platform.name,
        tagline: r.platform.tagline,
        supportEmail: r.platform.supportEmail,
        termsUrl: r.platform.termsUrl,
        privacyUrl: r.platform.privacyUrl,
        welcome: r.platform.welcome,
        notice: r.notice || '',
        launched: !!r.launched,
        feat: r.feat || null,
        appSig: r.appSig || '',
      };
      save('plat');
      bnLoad();
      if (was !== JSON.stringify(S.plat.feat) || oldN !== S.plat.notice || (S.tab === 'home' && !S.sub)) render(true);
    })
    .catch(function () {});
}
function featOn(k) {
  var f = S.plat && S.plat.feat;
  return f && Object.prototype.hasOwnProperty.call(f, k) ? !!f[k] : true;
}
function chatSoon() {
  return '<div class="soon">' + ic('chat') + '<h2>Chat em desenvolvimento</h2><p>Em breve será lançado.</p></div>';
}
function platTag() {
  return (S.plat && S.plat.tagline) || 'Jogue. Crie. Compartilhe.';
}
/* confere se este app foi assinado com a chave oficial (só no app instalado; aviso, não bloqueio) */
function appFake() {
  try {
    if (!native() || typeof GPNative.getSignature !== 'function') return false;
    var want = String((S.plat && S.plat.appSig) || '')
      .toUpperCase()
      .replace(/[^0-9A-F,]/g, '')
      .split(',')
      .filter(function (x) {
        return x.length === 64;
      });
    if (!want.length) return false;
    var got = String(GPNative.getSignature() || '')
      .toUpperCase()
      .replace(/[^0-9A-F]/g, '');
    return got.length === 64 && want.indexOf(got) < 0;
  } catch (e) {
    return false;
  }
}
function platNotice() {
  if (appFake())
    return (
      '<div class="warnbar notice" style="border-color:#f87171">' +
      ic('shield') +
      '<div><b>App não oficial</b>Esta cópia do app não foi assinada pela Game Platform. Para sua segurança, instale só pelo link oficial e não digite senhas aqui.</div></div>'
    );
  var n = S.plat && S.plat.notice;
  if (!n) return '';
  try {
    if (sessionStorage.getItem('gp_notice_x') === n) return '';
  } catch (e) {}
  return (
    '<div class="warnbar notice">' +
    ic('bell') +
    '<div><b>Aviso</b>' +
    esc(n) +
    '</div><button class="ib" data-a="noticex" aria-label="Fechar aviso" style="font-size:20px;line-height:1">×</button></div>'
  );
}
function shareUrl() {
  return metaC('gp-web') || location.origin + location.pathname;
}
function shareApp() {
  var u = shareUrl(),
    txt = 'Vem jogar comigo no ' + ((S.plat && S.plat.name) || 'Game Platform') + '!';
  try {
    if (navigator.share) {
      navigator.share({ title: (S.plat && S.plat.name) || 'Game Platform', text: txt, url: u }).catch(function () {});
      return;
    }
  } catch (e) {}
  try {
    navigator.clipboard.writeText(txt + ' ' + u).then(
      function () {
        toast('Link copiado. Cole no WhatsApp ou onde quiser.');
      },
      function () {
        toast(u);
      },
    );
  } catch (e) {
    toast(u);
  }
}
function homeShare() {
  if (!uiShow('share')) return '';
  var tiles = [
    ['play', 'Jogar agora', 'Escolha um jogo e entre na hora', 'playnow', ''],
    [
      studioOn() ? 'studio' : 'star',
      studioOn() ? 'Publicar um jogo' : 'Ver planos',
      studioOn() ? 'Crie no Studio e mostre para todo mundo' : 'Desbloqueie o Game Studio',
      studioOn() ? 'go' : 'plans',
      studioOn() ? 'studio' : '',
    ],
    ['users', 'Chamar amigos', 'Compartilhe o link do app', 'sharego', ''],
    ['chat', 'Comunidade', 'Grupos, feed e conversas', 'go', 'community'],
  ].filter(function (t) {
    return t[4] !== 'community' || featOn('chat');
  });
  return (
    '<div class="sec"><h2>Jogue e compartilhe</h2></div><div class="sharep">' +
    tiles
      .map(function (t) {
        return (
          '<button class="shp" data-a="' +
          t[3] +
          '"' +
          (t[4] ? ' data-v="' + t[4] + '"' : '') +
          '>' +
          ic(t[0]) +
          '<b>' +
          t[1] +
          '</b><span>' +
          t[2] +
          '</span></button>'
        );
      })
      .join('') +
    '</div>'
  );
}
function rulesLoad() {
  S.rulesErr = 0;
  return api('GET', '/rules')
    .then(function (r) {
      S.rulesD = r.rules;
      save('rulesD');
      render(true);
    })
    .catch(function () {
      S.rulesErr = 1;
      render(true);
    });
}
function devInfo() {
  var ua = navigator.userAgent || '',
    am = ua.match(/Android\s([\d.]+)/),
    cm = ua.match(/Chrome\/(\d+)/),
    mem = navigator.deviceMemory;
  var a = am ? parseFloat(am[1]) : 0,
    c = cm ? +cm[1] : 0,
    rows = [],
    bad = 0;
  if (am) {
    rows.push(['Android', am[1], a >= 7 ? 1 : 0]);
    if (a < 7) bad = 1;
  } else
    rows.push([
      'Sistema',
      /iPhone|iPad/.test(ua) ? 'iOS' : /Windows/.test(ua) ? 'Windows' : /Mac/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'Desconhecido',
      1,
    ]);
  if (c) {
    rows.push(['Navegador / WebView', 'Chrome ' + c, c >= 100 ? 1 : 0]);
    if (c < 100) bad = 1;
  }
  if (mem) {
    rows.push(['Memória (aprox.)', mem >= 8 ? '8 GB ou mais' : mem + ' GB', mem >= 2 ? 1 : 0]);
    if (mem < 2) bad = 1;
  }
  return { rows: rows, bad: bad };
}
function rulesView() {
  var R = S.rulesD,
    P = S.plat || {};
  if (!R)
    return (
      subhead('Regras e requisitos') +
      (S.rulesErr
        ? '<div class="empty">Não foi possível carregar agora.<div style="margin-top:10px"><button class="btn sm" data-a="rulesretry">Tentar de novo</button></div></div>'
        : '<div class="empty">Carregando…</div>')
    );
  var di = devInfo();
  var me =
    '<div class="panel"><div class="row"><b>Seu aparelho</b><span class="chipok ' +
    (di.bad ? 'bad' : 'ok') +
    '">' +
    (di.bad ? 'Pode ter problemas' : 'Compatível') +
    '</span></div>' +
    di.rows
      .map(function (r) {
        return (
          '<div class="payrow"><span>' +
          r[0] +
          '</span><b>' +
          esc(r[1]) +
          '</b><em style="font-style:normal;font-weight:800;color:var(--' +
          (r[2] ? 'ok' : 'warn') +
          ',#fbbf24)">' +
          (r[2] ? '✓' : '!') +
          '</em></div>'
        );
      })
      .join('') +
    '<p class="note" style="margin-top:8px">Esta leitura vem do navegador e pode não ser exata. Veja os requisitos abaixo.</p></div>';
  var devs = (R.devices || [])
    .map(function (d) {
      return (
        '<div class="panel reqc"><b>' +
        esc(d.name) +
        '</b><div class="payrow"><span>Mínimo</span><b>' +
        esc(d.req) +
        '</b></div>' +
        (d.rec ? '<div class="payrow"><span>Recomendado</span><b>' + esc(d.rec) + '</b></div>' : '') +
        (d.note ? '<p class="note" style="margin:6px 0 0">' + esc(d.note) + '</p>' : '') +
        '</div>'
      );
    })
    .join('');
  var secs = (R.sections || [])
    .map(function (x, i) {
      return (
        '<div class="panel rulec"><b>' +
        (i + 1) +
        '. ' +
        esc(x.title) +
        '</b><p class="note" style="margin:6px 0 0;white-space:pre-wrap">' +
        esc(x.body) +
        '</p></div>'
      );
    })
    .join('');
  var links =
    (P.supportEmail
      ? '<div class="payrow"><span>Suporte</span><b class="wr">' +
        esc(P.supportEmail) +
        '</b><button class="btn ghost sm" data-a="paycopy" data-v="' +
        esc(P.supportEmail) +
        '">Copiar</button></div>'
      : '') +
    (P.termsUrl
      ? '<div class="payrow"><span>Termos de uso</span><a class="wr" href="' + esc(P.termsUrl) + '" target="_blank" rel="noopener">Abrir</a></div>'
      : '') +
    (P.privacyUrl
      ? '<div class="payrow"><span>Privacidade</span><a class="wr" href="' + esc(P.privacyUrl) + '" target="_blank" rel="noopener">Abrir</a></div>'
      : '');
  return (
    subhead('Regras e requisitos') +
    '<div class="rulesg"><div><div class="sec tight"><h2>Regras de uso</h2></div>' +
    (R.intro ? '<p class="note">' + esc(R.intro) + '</p>' : '') +
    secs +
    '</div><div><div class="sec tight"><h2>Requisitos do aparelho</h2></div>' +
    me +
    devs +
    (links ? '<div class="panel">' + links + '</div>' : '') +
    (R.updated_at
      ? '<p class="note">Atualizado em ' +
        esc(String(R.updated_at).slice(8, 10) + '/' + String(R.updated_at).slice(5, 7) + '/' + String(R.updated_at).slice(0, 4)) +
        '</p>'
      : '') +
    '</div></div>'
  );
}
setTimeout(function () {
  try {
    platLoad();
  } catch (e) {}
}, 200);

/* ===== Botão do jogo: bolinha arrastável + menu compacto (não cobre os botões do jogo) ===== */
(function () {
  var KEY = 'gp_hpos',
    M = 6,
    hn = $('#pHandle'),
    pl = $('#player'),
    pb = pl && pl.querySelector('.pb');
  if (!hn || !pb) return;
  var pos = { s: 'l', y: 0.5 },
    moved = 0,
    drag = null;
  try {
    var q = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (q && (q.s === 'l' || q.s === 'r') && isFinite(q.y)) pos = { s: q.s, y: Math.min(1, Math.max(0, +q.y)) };
  } catch (e) {}
  function inset(n) {
    try {
      return parseFloat(getComputedStyle(document.documentElement).getPropertyValue(n)) || 0;
    } catch (e) {
      return 0;
    }
  }
  function box() {
    var w = pl.clientWidth || window.innerWidth,
      h = pl.clientHeight || window.innerHeight,
      sz = hn.offsetWidth || 38;
    return { w: w, h: h, sz: sz, l: M + inset('--sal'), r: w - sz - M - inset('--sar'), t: M + inset('--sat'), b: h - sz - M - inset('--sab') };
  }
  function place() {
    var b = box();
    var x = pos.s === 'l' ? b.l : b.r,
      y = b.t + (b.b - b.t) * pos.y;
    hn.style.left = x + 'px';
    hn.style.top = Math.max(b.t, Math.min(b.b, y)) + 'px';
  }
  function placeMenu() {
    place();
    var b = box(),
      x = parseFloat(hn.style.left) || 0,
      y = parseFloat(hn.style.top) || 0,
      mw = pb.offsetWidth || 160,
      mh = pb.offsetHeight || 48;
    var left = pos.s === 'l' ? x + b.sz + 8 : x - mw - 8;
    left = Math.max(4, Math.min(b.w - mw - 4, left));
    var top = Math.max(4, Math.min(b.h - mh - 4, y + b.sz / 2 - mh / 2));
    pb.style.left = left + 'px';
    pb.style.top = top + 'px';
  }
  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(pos));
    } catch (e) {}
  }
  showBar = function (on) {
    pl.classList.toggle('bar', on);
    clearTimeout(barT);
    if (on) {
      placeMenu();
      barT = setTimeout(function () {
        pl.classList.remove('bar');
      }, 4500);
      try {
        if (!localStorage.getItem('gp_hhint')) {
          localStorage.setItem('gp_hhint', '1');
          toast('Dica: arraste a bolinha para mudar de lugar');
        }
      } catch (e) {}
    }
  };
  /* o código original do botão roda depois deste bloco: assume o clique no fim da fila */
  setTimeout(function () {
    hn.onclick = function () {
      if (moved) {
        moved = 0;
        return;
      }
      showBar(!pl.classList.contains('bar'));
    };
  }, 0);
  hn.addEventListener('pointerdown', function (e) {
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, l: parseFloat(hn.style.left) || 0, t: parseFloat(hn.style.top) || 0, on: 0 };
    pl.classList.add('dragging');
    try {
      hn.setPointerCapture(e.pointerId);
    } catch (x) {}
  });
  hn.addEventListener('pointermove', function (e) {
    if (!drag || e.pointerId !== drag.id) return;
    var dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (!drag.on) {
      if (Math.abs(dx) + Math.abs(dy) < 8) return;
      drag.on = 1;
      pl.classList.remove('bar');
      hn.classList.add('drag');
    }
    var b = box();
    hn.style.left = Math.max(b.l, Math.min(b.r, drag.l + dx)) + 'px';
    hn.style.top = Math.max(b.t, Math.min(b.b, drag.t + dy)) + 'px';
    e.preventDefault();
  });
  function end(e) {
    if (!drag || e.pointerId !== drag.id) return;
    var was = drag.on;
    drag = null;
    pl.classList.remove('dragging');
    hn.classList.remove('drag');
    if (was) {
      moved = 1;
      setTimeout(function () {
        moved = 0;
      }, 350);
      var b = box(),
        x = parseFloat(hn.style.left) || 0,
        y = parseFloat(hn.style.top) || 0;
      pos = { s: x + b.sz / 2 < b.w / 2 ? 'l' : 'r', y: b.b > b.t ? Math.min(1, Math.max(0, (y - b.t) / (b.b - b.t))) : 0.5 };
      save();
      place();
    }
  }
  hn.addEventListener('pointerup', end);
  hn.addEventListener('pointercancel', end);
  hn.addEventListener('dblclick', function () {
    pos = { s: 'l', y: 0.5 };
    save();
    place();
  });
  window.addEventListener('resize', function () {
    place();
    if (pl.classList.contains('bar')) placeMenu();
  });
  try {
    new MutationObserver(place).observe(pl, { attributes: true, attributeFilter: ['hidden'] });
  } catch (e) {}
  place();
})();

/* ===== Pastas dos jogos (GamePlatform/<nome do jogo>) + ponte "GP" para os jogos ===== */
if (!P.folder) P.folder = '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>';
if (!P.file) P.file = '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>';
if (!P.trash) P.trash = '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M6 6l1 14h10l1-14"/>';
function fsz(n) {
  n = +n || 0;
  return n >= 1048576 ? (n / 1048576).toFixed(1).replace('.', ',') + ' MB' : n >= 1024 ? Math.round(n / 1024) + ' KB' : n + ' B';
}
var GP_SHIM =
  '<script>(' +
  function () {
    if (window.GP) return;
    var P = {},
      n = 0;
    addEventListener('message', function (e) {
      var m = e.data;
      if (!m || m.gp !== 'rpc.r') return;
      var p = P[m.id];
      if (!p) return;
      delete P[m.id];
      clearTimeout(p.t);
      if (m.ok) p.ok(m.v);
      else p.no(new Error(m.err || 'erro'));
    });
    function call(op, a, ms) {
      return new Promise(function (ok, no) {
        var id = ++n,
          p = (P[id] = { ok: ok, no: no });
        p.t = setTimeout(function () {
          if (P[id]) {
            delete P[id];
            no(new Error('tempo esgotado'));
          }
        }, ms || 30000);
        try {
          parent.postMessage({ gp: 'rpc', id: id, op: op, a: a }, '*');
        } catch (e) {
          delete P[id];
          clearTimeout(p.t);
          no(e);
        }
      });
    }
    function b64(buf) {
      var u = new Uint8Array(buf),
        s = '',
        i,
        c = 32768;
      for (i = 0; i < u.length; i += c) s += String.fromCharCode.apply(null, u.subarray(i, i + c));
      return btoa(s);
    }
    function unb64(s) {
      var b = atob(s),
        u = new Uint8Array(b.length),
        i;
      for (i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
      return u.buffer;
    }
    function enc(d) {
      if (typeof d === 'string') return Promise.resolve({ t: d });
      if (typeof Blob !== 'undefined' && d instanceof Blob)
        return d.arrayBuffer().then(function (b) {
          return { b: b64(b) };
        });
      if (d instanceof ArrayBuffer) return Promise.resolve({ b: b64(d) });
      if (d && d.buffer instanceof ArrayBuffer) return Promise.resolve({ b: b64(d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength)) });
      return Promise.resolve({ t: JSON.stringify(d) });
    }
    window.GP = {
      version: 2,
      files: {
        write: function (path, data) {
          return enc(data).then(function (x) {
            return call('fw', { p: path, t: x.t, b: x.b });
          });
        },
        read: function (path, as) {
          var bin = as === 'arraybuffer' || as === 'blob' || as === 'base64';
          return call('fr', { p: path, b: bin }).then(function (v) {
            if (v == null) return null;
            if (as === 'json') return JSON.parse(v);
            if (as === 'base64') return v;
            if (as === 'arraybuffer') return unb64(v);
            if (as === 'blob') return new Blob([unb64(v)]);
            return v;
          });
        },
        list: function (dir) {
          return call('fl', { p: dir || '' });
        },
        remove: function (path) {
          return call('fd', { p: path });
        },
        download: function (url, path) {
          return call('fdl', { u: url, p: path }, 600000);
        },
      },
      info: function () {
        return call('info', {});
      },
      /* envia a pontuação para o placar do jogo; devolve {best, record, rank} */
      score: function (n) {
        return call('score', { n: Number(n) });
      },
      ranking: function () {
        return call('rank', {});
      },
    };
  }.toString() +
  ')()<\/script>';
var FS = {
  nat: function () {
    return native() && typeof GPNative.gameWrite === 'function';
  },
  ok: function (p) {
    p = String(p == null ? '' : p);
    if (!p) return true;
    if (p.length > 200 || p.charAt(0) === '/' || !/^[\p{L}\p{N} _.()\/-]+$/u.test(p)) return false;
    return p.split('/').every(function (x) {
      return x && x !== '.' && x !== '..';
    });
  },
  idb: null,
  db: function () {
    return (
      FS.idb ||
      (FS.idb = new Promise(function (ok, no) {
        try {
          var r = indexedDB.open('gp_files', 1);
          r.onupgradeneeded = function () {
            r.result.createObjectStore('f', { keyPath: 'k' });
          };
          r.onsuccess = function () {
            ok(r.result);
          };
          r.onerror = function () {
            no(r.error);
          };
        } catch (e) {
          no(e);
        }
      }))
    );
  },
  all: function () {
    return FS.db().then(function (d) {
      return new Promise(function (ok, no) {
        var q = d.transaction('f', 'readonly').objectStore('f').getAll();
        q.onsuccess = function () {
          ok(q.result || []);
        };
        q.onerror = function () {
          no(q.error);
        };
      });
    });
  },
  put: function (rec) {
    return FS.db().then(function (d) {
      return new Promise(function (ok, no) {
        var t = d.transaction('f', 'readwrite');
        t.objectStore('f').put(rec);
        t.oncomplete = function () {
          ok();
        };
        t.onerror = function () {
          no(t.error);
        };
      });
    });
  },
  get: function (k) {
    return FS.db().then(function (d) {
      return new Promise(function (ok, no) {
        var q = d.transaction('f', 'readonly').objectStore('f').get(k);
        q.onsuccess = function () {
          ok(q.result);
        };
        q.onerror = function () {
          no(q.error);
        };
      });
    });
  },
  del: function (keys) {
    return FS.db().then(function (d) {
      return new Promise(function (ok, no) {
        var t = d.transaction('f', 'readwrite'),
          s = t.objectStore('f');
        keys.forEach(function (k) {
          s.delete(k);
        });
        t.oncomplete = function () {
          ok();
        };
        t.onerror = function () {
          no(t.error);
        };
      });
    });
  },
  write: function (f, p, t, b) {
    if (!FS.ok(p) || !p) return Promise.reject(new Error('caminho inválido'));
    var size = b ? Math.floor((b.length * 3) / 4) : (t || '').length;
    if (size > 50 * 1048576) return Promise.reject(new Error('arquivo grande demais (máximo 50 MB)'));
    if (FS.nat()) {
      var r = GPNative.gameWrite(f, p, b || t || '', !!b);
      return r === 'ok' ? Promise.resolve(true) : Promise.reject(new Error(String(r).replace(/^err:/, '')));
    }
    return FS.put({ k: f + '/' + p, f: f, p: p, s: size, t: Date.now(), d: b ? { b: b } : { t: t || '' } }).then(function () {
      return true;
    });
  },
  read: function (f, p, bin) {
    if (!FS.ok(p) || !p) return Promise.reject(new Error('caminho inválido'));
    if (FS.nat()) return Promise.resolve(GPNative.gameRead(f, p, !!bin));
    return FS.get(f + '/' + p).then(function (r) {
      if (!r) return null;
      var d = r.d || {};
      if (bin) return d.b != null ? d.b : btoa(unescape(encodeURIComponent(d.t || '')));
      return d.t != null ? d.t : decodeURIComponent(escape(atob(d.b || '')));
    });
  },
  list: function (f, dir) {
    if (!FS.ok(dir)) return Promise.reject(new Error('caminho inválido'));
    if (FS.nat()) {
      try {
        return Promise.resolve(JSON.parse(GPNative.gameList(f, dir || '')));
      } catch (e) {
        return Promise.resolve([]);
      }
    }
    var pre = f + '/' + (dir ? dir + '/' : '');
    return FS.all().then(function (a) {
      var seen = {},
        out = [];
      a.forEach(function (r) {
        if (r.k.indexOf(pre) !== 0) return;
        var rest = r.k.slice(pre.length),
          i = rest.indexOf('/');
        if (i < 0) out.push({ n: rest, d: false, s: r.s || 0, t: r.t || 0 });
        else {
          var n = rest.slice(0, i);
          if (!seen[n]) {
            seen[n] = { n: n, d: true, s: 0, t: 0 };
            out.push(seen[n]);
          }
          seen[n].s += r.s || 0;
          seen[n].t = Math.max(seen[n].t, r.t || 0);
        }
      });
      return out;
    });
  },
  remove: function (f, p) {
    if (!FS.ok(p)) return Promise.reject(new Error('caminho inválido'));
    if (FS.nat()) return Promise.resolve(!!GPNative.gameRemove(f, p || ''));
    var pre = f + '/' + (p || '');
    return FS.all()
      .then(function (a) {
        var ks = a
          .filter(function (r) {
            return r.k === pre || r.k.indexOf(pre + '/') === 0 || !p;
          })
          .map(function (r) {
            return r.k;
          });
        return FS.del(ks);
      })
      .then(function () {
        return true;
      });
  },
  dl: {},
  download: function (f, p, url) {
    if (!/^https:\/\//i.test(String(url || ''))) return Promise.reject(new Error('só links https'));
    if (!FS.ok(p) || !p) return Promise.reject(new Error('caminho inválido'));
    if (FS.nat() && typeof GPNative.gameDownload === 'function') {
      return new Promise(function (ok, no) {
        var id = 'd' + Date.now() + Math.random().toString(36).slice(2, 6);
        FS.dl[id] = { ok: ok, no: no };
        GPNative.gameDownload(f, p, url, id);
      });
    }
    return fetch(url)
      .then(function (r) {
        if (!r.ok) throw new Error('servidor respondeu ' + r.status);
        return r.arrayBuffer();
      })
      .then(function (buf) {
        if (buf.byteLength > 50 * 1048576) throw new Error('arquivo grande demais (máximo 50 MB)');
        var u = new Uint8Array(buf),
          s = '',
          i;
        for (i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768));
        return FS.write(f, p, null, btoa(s)).then(function () {
          return buf.byteLength;
        });
      });
  },
  index: function () {
    if (FS.nat()) {
      try {
        return Promise.resolve(JSON.parse(GPNative.gamesIndex()));
      } catch (e) {
        return Promise.resolve([]);
      }
    }
    return FS.all().then(function (a) {
      var m = {};
      a.forEach(function (r) {
        var x = m[r.f] || (m[r.f] = { n: r.f, s: 0, c: 0, t: 0 });
        x.s += r.s || 0;
        x.c++;
        x.t = Math.max(x.t, r.t || 0);
      });
      var fm = S.gfold || {};
      Object.keys(fm).forEach(function (k) {
        var d = S.saves && S.saves[k];
        if (d && Object.keys(d).length) {
          var n = fm[k],
            x = m[n] || (m[n] = { n: n, s: 0, c: 0, t: 0 });
          x.s += JSON.stringify(d).length;
          x.c++;
        }
      });
      return Object.keys(m).map(function (k) {
        return m[k];
      });
    });
  },
};
window.GPFile = function (id, ok, msg) {
  var p = FS.dl[id];
  if (!p) return;
  delete FS.dl[id];
  if (ok) p.ok(+msg || 0);
  else p.no(new Error(msg || 'falha no download'));
};
function gFolder(g) {
  var k = String(g.key || g.id || g.title || 't');
  S.gfold = S.gfold || ld('gp_gfold', {});
  if (S.gfold[k]) return S.gfold[k];
  var base =
    String(g.title || 'Jogo')
      .replace(/[^\p{L}\p{N} _.()-]/gu, '')
      .trim()
      .replace(/^\.+/, '')
      .slice(0, 60)
      .trim() || 'Jogo';
  var used = Object.keys(S.gfold).map(function (x) {
      return S.gfold[x].toLowerCase();
    }),
    n = base,
    i = 2;
  while (used.indexOf(n.toLowerCase()) >= 0) {
    n = base + ' ' + i++;
  }
  S.gfold[k] = n;
  sv('gp_gfold', S.gfold);
  return n;
}
function metaWrite(g) {
  try {
    var c = g.cfg || {};
    GPNative.gameWrite(
      gFolder(g),
      'jogo.json',
      JSON.stringify(
        {
          id: String(g.key || g.id || ''),
          titulo: g.title || '',
          versao: g.version || (c && c.version) || '',
          configuracoes: c,
          aberto_em: new Date().toISOString(),
        },
        null,
        1,
      ),
      false,
    );
  } catch (e) {}
}
function kvLoad(g) {
  var k = g.key || g.id || 't';
  S.saves = S.saves || {};
  if (FS.nat()) {
    var f = gFolder(g);
    metaWrite(g);
    var r = null;
    try {
      r = GPNative.gameRead(f, 'dados.json', false);
    } catch (e) {}
    if (r) {
      try {
        var o = JSON.parse(r);
        if (o && typeof o === 'object') return o;
      } catch (e) {}
    }
    var old = S.saves[k];
    if (old && Object.keys(old).length) {
      try {
        GPNative.gameWrite(f, 'dados.json', JSON.stringify(old), false);
      } catch (e) {}
      return old;
    }
    return {};
  }
  return S.saves[k] || {};
}
function kvSave(g, data) {
  var k = g.key || g.id || 't';
  if (FS.nat()) {
    try {
      if (GPNative.gameWrite(gFolder(g), 'dados.json', JSON.stringify(data || {}), false) === 'ok') return;
    } catch (e) {}
  }
  S.saves = S.saves || {};
  S.saves[k] = data;
  sv('gp_saves', S.saves);
}
function gpRpc(g, op, a) {
  var f = gFolder(g);
  switch (op) {
    case 'fw':
      return FS.write(f, a.p, a.t, a.b);
    case 'fr':
      return FS.read(f, a.p, !!a.b);
    case 'fl':
      return FS.list(f, a.p || '');
    case 'fd':
      if (!a.p) return Promise.reject(new Error('informe o arquivo'));
      return FS.remove(f, a.p);
    case 'fdl':
      return FS.download(f, a.p, a.u);
    case 'score':
      return rankSend(g, a.n);
    case 'rank':
      return g.rid ? api('GET', '/games/' + g.rid + '/ranking') : Promise.reject(new Error('jogo não publicado'));
    case 'info':
      return FS.list(f, '').then(function (l) {
        return {
          pasta: f,
          app: FS.nat(),
          arquivos: l.length,
          usado: l.reduce(function (t, x) {
            return t + (x.s || 0);
          }, 0),
        };
      });
  }
  return Promise.reject(new Error('operação desconhecida'));
}
window.addEventListener('message', function (e) {
  var d = e.data;
  if (!d || d.gp !== 'rpc' || !cur) return;
  var fr = $('#frame');
  if (!fr || !fr.contentWindow || e.source !== fr.contentWindow) return;
  var g = cur,
    src = e.source;
  function reply(ok, v, err) {
    try {
      src.postMessage({ gp: 'rpc.r', id: d.id, ok: ok, v: v, err: err }, '*');
    } catch (x) {}
  }
  Promise.resolve()
    .then(function () {
      return gpRpc(g, String(d.op || ''), d.a && typeof d.a === 'object' ? d.a : {});
    })
    .then(
      function (v) {
        reply(true, v === undefined ? null : v);
      },
      function (er) {
        reply(false, null, String((er && er.message) || er || 'erro'));
      },
    );
});
/* tela "Pastas dos jogos" */
function filesLoad() {
  S.fl = { busy: 1, list: [], open: '', files: [], conf: '' };
  render(true);
  FS.index().then(
    function (l) {
      S.fl.list = l.sort(function (a, b) {
        return (b.t || 0) - (a.t || 0);
      });
      S.fl.busy = 0;
      if (S.sub === 'files') render(true);
    },
    function () {
      S.fl.busy = 0;
      if (S.sub === 'files') render(true);
    },
  );
}
function filesView() {
  var l = S.fl || { busy: 1, list: [] },
    h = subhead('Pastas dos jogos'),
    nat = FS.nat(),
    tot = l.list.reduce(function (t, x) {
      return t + (x.s || 0);
    }, 0);
  var root =
    '<div class="panel"><div class="row" style="margin:0 0 4px"><b>' +
    ic('folder', 'fic') +
    ' GamePlatform</b><span class="badge">' +
    l.list.length +
    ' ' +
    (l.list.length === 1 ? 'jogo' : 'jogos') +
    ' · ' +
    fsz(tot) +
    '</span></div>' +
    '<p class="note" style="margin:4px 0 0">' +
    (nat
      ? 'Cada jogo tem a própria pasta no celular, com os dados salvos dele e o que ele baixou. Local: <span style="word-break:break-all">' +
        esc(
          (function () {
            try {
              return GPNative.gamesPath();
            } catch (e) {
              return '';
            }
          })(),
        ) +
        '</span>'
      : 'No navegador os dados ficam guardados no próprio navegador. No app instalado cada jogo ganha uma pasta no celular.') +
    '</p></div>';
  var body;
  if (l.busy) body = '<p class="note" style="margin-top:14px">Carregando…</p>';
  else if (!l.list.length)
    body =
      '<div class="panel" style="margin-top:14px"><b>Nenhuma pasta ainda</b><p class="note" style="margin:4px 0 0">Abra um jogo: a pasta dele é criada na hora.</p></div>';
  else
    body =
      '<div class="stack" style="margin-top:14px">' +
      l.list
        .map(function (x) {
          var op = l.open === x.n;
          return (
            '<div class="panel mini" style="padding:10px 12px"><button class="mrow" data-a="fopen" data-v="' +
            esc(x.n) +
            '" style="width:100%">' +
            ic('folder') +
            '<span>' +
            esc(x.n) +
            '</span><em>' +
            fsz(x.s) +
            '</em>' +
            ic('chev', 'chv') +
            '</button>' +
            (op
              ? '<div style="margin-top:8px">' +
                (l.files.length
                  ? l.files
                      .map(function (y) {
                        return (
                          '<div class="row" style="margin:4px 0"><span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' +
                          ic(y.d ? 'folder' : 'file', 'fic') +
                          ' ' +
                          esc(y.n) +
                          '</span><span class="note" style="margin:0;white-space:nowrap">' +
                          fsz(y.s) +
                          '</span></div>'
                        );
                      })
                      .join('')
                  : '<p class="note" style="margin:4px 0">Pasta vazia.</p>') +
                '<div class="dev" style="margin-top:10px"><button class="btn ghost sm" data-a="fclear" data-v="' +
                esc(x.n) +
                '">' +
                ic('trash') +
                (l.conf === x.n ? 'Toque de novo para apagar tudo' : 'Limpar dados do jogo') +
                '</button></div></div>'
              : '') +
            '</div>'
          );
        })
        .join('') +
      '</div>';
  return (
    h +
    root +
    body +
    '<p class="note" style="margin-top:14px">Os jogos só enxergam a própria pasta. Limpar apaga o progresso salvo e os arquivos baixados por ele; o jogo continua instalado.</p>'
  );
}
(function () {
  var old = gpAct;
  gpAct = function (a, v, t) {
    if (a === 'sub' && v === 'files') {
      navMark(v);
      goSub(v);
      filesLoad();
      return true;
    }
    if (a === 'fopen') {
      var l = S.fl || (S.fl = { list: [] });
      if (l.open === v) {
        l.open = '';
        l.files = [];
        render(true);
        return true;
      }
      l.open = v;
      l.files = [];
      l.conf = '';
      render(true);
      if (FS.nat()) {
        try {
          l.files = JSON.parse(GPNative.gameList(v, ''));
        } catch (e) {}
        render(true);
      } else {
        FS.list(v, '').then(function (f) {
          l.files = f;
          render(true);
        });
      }
      return true;
    }
    if (a === 'fclear') {
      var l2 = S.fl || {};
      if (l2.conf !== v) {
        l2.conf = v;
        render(true);
        setTimeout(function () {
          if (S.fl && S.fl.conf === v) {
            S.fl.conf = '';
            if (S.sub === 'files') render(true);
          }
        }, 4000);
        return true;
      }
      l2.conf = '';
      var done = function () {
        toast('Dados do jogo apagados');
        var k = Object.keys(S.gfold || {}).filter(function (x) {
          return S.gfold[x] === v;
        })[0];
        if (k && S.saves && S.saves[k]) {
          delete S.saves[k];
          sv('gp_saves', S.saves);
        }
        l2.open = '';
        l2.files = [];
        filesLoad();
      };
      FS.remove(v, '').then(done, function () {
        toast('Não foi possível apagar');
      });
      return true;
    }
    return old(a, v, t);
  };
})();

/* ===== Banner de boas-vindas: carrossel na Início + editor do administrador ===== */
if (!P.pen) P.pen = '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>';
if (!P.image) P.image = '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/>';
if (!P.up) P.up = '<path d="m6 15 6-6 6 6"/>';
if (!P.down) P.down = '<path d="m6 9 6 6 6-6"/>';
S.bn = ld('gp_bn', null);
var BN = { i: 0, t: null, x: 0, y: 0, dx: 0, on: 0, drag: 0, n: 0, tw: 0 };
function bnAdm() {
  return on() && S.user && S.user.role === 'admin';
}
function bnDefault() {
  return {
    id: 'def',
    title: platTag(),
    text: 'Jogos feitos por quem joga. Entre, jogue e publique o seu.',
    image: '',
    on: true,
    b1: { act: 'playnow', label: 'Jogar agora', val: '' },
    b2: studioOn() ? { act: 'studio', label: 'Criar um jogo', val: '' } : { act: 'plans', label: 'Ver planos', val: '' },
  };
}
function bnList() {
  var l = S.bn && S.bn.slides;
  return l && l.length ? l : [bnDefault()];
}
function bnImg(u) {
  return u ? (/^(data:|https?:)/.test(u) ? u : base() + u) : '';
}
function bnButton(b, i, k, cls) {
  if (!b || !b.act || b.act === 'none' || !b.label) return '';
  var lab = esc(b.label),
    c = 'btn' + (cls ? ' ' + cls : '');
  switch (b.act) {
    case 'playnow':
      return '<button class="' + c + '" data-a="playnow">' + ic('play') + lab + '</button>';
    case 'studio':
      return '<button class="' + c + '" data-a="go" data-v="studio">' + lab + '</button>';
    case 'plans':
      return '<button class="' + c + '" data-a="plans">' + lab + '</button>';
    case 'game':
      return '<button class="' + c + '" data-a="open" data-v="r' + esc(b.val) + '">' + lab + '</button>';
    case 'tab':
      return '<button class="' + c + '" data-a="go" data-v="' + esc(b.val) + '">' + lab + '</button>';
    case 'url':
      return '<button class="' + c + '" data-a="bnurl" data-v="' + i + '_' + k + '">' + lab + '</button>';
  }
  return '';
}
function bnSlide(s, i, still) {
  var img = bnImg(s.image),
    bt = bnButton(s.b1, i, 1, '') + bnButton(s.b2, i, 2, 'ghost');
  return (
    '<div class="hero' +
    (img ? ' img' : '') +
    '">' +
    (img ? '<img class="bnimg" src="' + esc(img) + '" alt="" draggable="false"><i class="bnov"></i>' : '<canvas class="bnc"></canvas>') +
    (s.title ? '<h1>' + esc(s.title) + '</h1>' : '') +
    (s.text ? '<p>' + esc(s.text) + '</p>' : '') +
    (bt ? '<div class="dev">' + bt + '</div>' : '') +
    '</div>'
  );
}
/* Sem banner configurado, o topo mostra um jogo de verdade: o destaque da equipe ou o mais jogado. */
function heroGame() {
  if (S.bn && S.bn.slides && S.bn.slides.length) return null;
  var l = released().filter(function (g) {
    return g.cover && g.status !== 'removed';
  });
  if (!l.length) return null;
  return (
    l.filter(isFeat)[0] ||
    l.slice().sort(function (a, b) {
      return (+b.dl || 0) - (+a.dl || 0);
    })[0]
  );
}
function heroFeature(g) {
  var a = avg(g.id),
    p = !gOwned(g);
  return (
    '<section class="hero feat" aria-label="Jogo em destaque"><img class="bnimg" src="' +
    esc(g.cover) +
    '" alt="" draggable="false"><i class="bnov"></i><h1>' +
    esc(g.title) +
    '</h1><p>' +
    esc(g.genre) +
    ' · ' +
    esc(g.dev || '') +
    (a ? ' · <span class="stars">★ ' + a + '</span>' : '') +
    '</p>' +
    '<div class="dev">' +
    (p
      ? '<button class="btn" data-a="open" data-v="' + g.id + '">' + ic('coin') + gPrice(g) + ' moedas</button>'
      : '<button class="btn" data-a="play" data-v="' + g.id + '">' + ic('play') + 'Jogar</button>') +
    '<button class="btn ghost" data-a="open" data-v="' +
    g.id +
    '">Ver jogo</button></div>' +
    (bnAdm() ? '<button class="ib bned" data-a="bned" aria-label="Editar banner">' + ic('pen') + '</button>' : '') +
    '</section>'
  );
}
function heroBlock() {
  var fg = heroGame();
  if (fg) return heroFeature(fg);
  var l = bnList();
  return (
    '<div class="bn" id="bn" data-n="' +
    l.length +
    '"><div class="bnt">' +
    l
      .map(function (s, i) {
        return bnSlide(s, i);
      })
      .join('') +
    '</div>' +
    (l.length > 1
      ? '<div class="bnd">' +
        l
          .map(function (s, i) {
            return '<i' + (i === BN.i ? ' class="on"' : '') + '></i>';
          })
          .join('') +
        '</div>'
      : '') +
    (bnAdm() ? '<button class="ib bned" data-a="bned" aria-label="Editar banner">' + ic('pen') + '</button>' : '') +
    '</div>'
  );
}
function bnGo(i, anim) {
  var el = document.getElementById('bn');
  if (!el) return;
  var tr = el.querySelector('.bnt'),
    n = tr.children.length;
  BN.i = Math.max(0, Math.min(n - 1, i));
  tr.style.transition = anim ? 'transform .4s cubic-bezier(.2,.8,.2,1)' : 'none';
  tr.style.transform = 'translate3d(' + -BN.i * 100 + '%,0,0)';
  var d = el.querySelectorAll('.bnd i');
  for (var k = 0; k < d.length; k++) d[k].classList.toggle('on', k === BN.i);
}
function bnTimer() {
  clearInterval(BN.t);
  var el = document.getElementById('bn'),
    a = S.bn ? +S.bn.auto : 6;
  if (!el || el.children[0].children.length < 2 || !(a > 0)) return;
  BN.t = setInterval(function () {
    var e = document.getElementById('bn');
    if (!e) {
      clearInterval(BN.t);
      return;
    }
    if (document.hidden || BN.drag || BN.on) return;
    bnGo((BN.i + 1) % e.children[0].children.length, true);
  }, a * 1000);
}
function bnInit() {
  var el = document.getElementById('bn');
  clearInterval(BN.t);
  if (!el) return;
  var tr = el.querySelector('.bnt'),
    n = tr.children.length;
  BN.n = n;
  if (BN.i >= n) BN.i = 0;
  bnGo(BN.i, false);
  if (n < 2) return;
  var w = function () {
    return el.clientWidth || 1;
  };
  el.addEventListener('pointerdown', function (e) {
    if (e.target.closest && e.target.closest('.bned')) return;
    BN.on = 1;
    BN.drag = 0;
    BN.x = e.clientX;
    BN.y = e.clientY;
    BN.dx = 0;
    BN.t0 = Date.now();
  });
  el.addEventListener('pointermove', function (e) {
    if (!BN.on) return;
    var dx = e.clientX - BN.x,
      dy = e.clientY - BN.y;
    if (!BN.drag) {
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy) * 1.2) {
        if (Math.abs(dy) > 14) BN.on = 0;
        return;
      }
      BN.drag = 1;
      try {
        el.setPointerCapture(e.pointerId);
      } catch (x) {}
      tr.style.transition = 'none';
    }
    var edge = (BN.i === 0 && dx > 0) || (BN.i === n - 1 && dx < 0) ? 0.35 : 1;
    BN.dx = dx * edge;
    tr.style.transform = 'translate3d(calc(' + -BN.i * 100 + '% + ' + BN.dx + 'px),0,0)';
  });
  function end() {
    if (!BN.on) return;
    BN.on = 0;
    if (BN.drag) {
      var fast = Math.abs(BN.dx) / Math.max(1, Date.now() - BN.t0) > 0.45,
        go = Math.abs(BN.dx) > w() * 0.18 || (fast && Math.abs(BN.dx) > 24);
      var to = BN.i;
      if (go) to = BN.dx < 0 ? (BN.i + 1) % n : (BN.i - 1 + n) % n;
      if (go && ((BN.i === n - 1 && BN.dx < 0) || (BN.i === 0 && BN.dx > 0))) to = BN.dx < 0 ? 0 : n - 1;
      bnGo(to, true);
      BN.skip = Date.now();
      bnTimer();
    }
    BN.drag = 0;
  }
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  el.addEventListener(
    'click',
    function (e) {
      if (BN.skip && Date.now() - BN.skip < 350) {
        e.stopPropagation();
        e.preventDefault();
      }
    },
    true,
  );
  el.querySelector('.bnd') &&
    el.querySelector('.bnd').addEventListener('click', function (e) {
      var k = [].indexOf.call(this.children, e.target);
      if (k >= 0) {
        bnGo(k, true);
        bnTimer();
      }
    });
  bnTimer();
}
(function () {
  var old = spark;
  spark = function () {
    var cs = document.querySelectorAll('#hc,.bnc');
    for (var q = 0; q < cs.length; q++) {
      var c = cs[q],
        x = c.getContext('2d'),
        w = (c.width = c.clientWidth || 300),
        h = (c.height = c.clientHeight || 168),
        pts = [];
      for (var i = 0; i < 46; i++) pts.push([Math.random() * w, Math.random() * h, Math.random() * 1.8 + 0.4]);
      x.fillStyle = '#fff';
      pts.forEach(function (p) {
        x.globalAlpha = 0.35 + p[2] / 3;
        x.beginPath();
        x.arc(p[0], p[1], p[2], 0, 7);
        x.fill();
      });
    }
    bnInit();
  };
})();
function bnLoad() {
  return api('GET', '/banners')
    .then(function (r) {
      var was = JSON.stringify(S.bn || null);
      S.bn = { auto: r.auto, slides: r.slides || [] };
      if (JSON.stringify(S.bn) !== was) {
        try {
          sv('gp_bn', S.bn);
        } catch (e) {}
        if (S.tab === 'home' && !S.sub && !S.detail) render(true);
      }
    })
    .catch(function () {});
}
