/* ---------- player ---------- */
var cur = null;
var ORI_SHIM =
  '<script>(function(){try{var o=screen.orientation;if(o){o.lock=function(m){parent.postMessage({gp:"orient",m:String(m)},"*");return Promise.resolve()};o.unlock=function(){parent.postMessage({gp:"orient",m:"any"},"*")}}}catch(e){}})()<\/script>';
function saveShim(data) {
  return (
    '<script>(function(){try{var d=' +
    JSON.stringify(data || {}).replace(/</g, '\\u003c') +
    ',t=0;function push(){clearTimeout(t);t=setTimeout(function(){try{parent.postMessage({gp:"save",data:d},"*")}catch(e){}},400)}var s={getItem:function(k){return k in d?String(d[k]):null},setItem:function(k,v){d[k]=String(v);push()},removeItem:function(k){delete d[k];push()},clear:function(){d={};push()},key:function(i){return Object.keys(d)[i]||null},get length(){return Object.keys(d).length}};Object.defineProperty(window,"localStorage",{configurable:true,get:function(){return s}})}catch(e){}})()<\/script>'
  );
}
function extTags(ext) {
  return (ext || [])
    .map(function (x) {
      return x.u
        ? '<script src="' + String(x.u).replace(/"/g, '&quot;') + '"><\/script>'
        : '<script>' + String(x.c || '').replace(/<\/script/gi, '<\\/script') + '<\/script>';
    })
    .join('');
}
function wrap(code, libs, ext, save) {
  var tags =
    ORI_SHIM +
    (typeof GP_SHIM === 'string' ? GP_SHIM : '') +
    (save ? saveShim(save) : '') +
    LIBS.filter(function (l) {
      return libs && libs[l[0]];
    })
      .map(function (l) {
        return '<script src="' + l[2] + '"><\/script>';
      })
      .join('') +
    extTags(ext);
  var isDoc = /<\s*(html|!doctype|canvas|body|script)/i.test(code);
  if (!isDoc)
    return (
      '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;height:100%;background:#0b0e1f;overflow:hidden}</style>' +
      tags +
      '<script>' +
      code +
      '<\/script>'
    );
  if (/<head[^>]*>/i.test(code))
    return code.replace(/<head[^>]*>/i, function (m) {
      return m + tags;
    });
  if (/<!doctype[^>]*>/i.test(code))
    return code.replace(/<!doctype[^>]*>/i, function (m) {
      return m + tags;
    });
  return tags + code;
}
function gameDoc(g) {
  var c = g.cfg || {};
  return wrap(g.code, g.libs, g.ext || c.ext, kvLoad(g));
}
function oriDetect(code) {
  var m =
    /orientation["']?\s*[:=]\s*["']?(landscape|portrait)|\block\(\s*["']?(landscape|portrait)|screen-orientation["']?\s+content=["'](landscape|portrait)|data-orientation=["'](landscape|portrait)/i.exec(
      String(code || '').slice(0, 400000),
    );
  return m ? (m[1] || m[2] || m[3] || m[4]).toLowerCase() : '';
}
(function () {
  var vv = window.visualViewport,
    de = document.documentElement,
    base = 0,
    t;
  function fit() {
    var h = vv ? vv.height : innerHeight,
      top = vv ? vv.offsetTop : 0;
    base = Math.max(base, innerHeight, h);
    var kb = base - h > 120 && h >= 180;
    var z = typeof UIZ === 'number' && UIZ > 0 ? UIZ : 1;
    de.style.setProperty('--vvh', Math.round((kb ? h : Math.max(h, innerHeight)) / z) + 'px');
    de.style.setProperty('--vvt', Math.round(kb ? top : 0) + 'px');
    de.classList.toggle('kb', kb);
    if (kb) {
      var c = document.querySelector('.chatpg .chat');
      if (c) c.scrollTop = c.scrollHeight;
    }
    [document.scrollingElement, document.body].forEach(function (e) {
      if (e && e.scrollTop) e.scrollTop = 0;
    });
  }
  function soon() {
    fit();
    clearTimeout(t);
    t = setTimeout(fit, 250);
  }
  if (vv) {
    vv.addEventListener('resize', soon);
    vv.addEventListener('scroll', fit);
  }
  addEventListener('resize', soon);
  addEventListener('orientationchange', function () {
    base = 0;
    soon();
  });
  document.addEventListener('focusin', soon);
  document.addEventListener('focusout', function () {
    setTimeout(fit, 150);
    setTimeout(fit, 500);
  });
  window.GPFit = fit;
  fit();
})();
window.GPT = {
  oriDetect: oriDetect,
  forceStudio: function () {
    S.forceStudio = 1;
    render();
  },
};
function oriFor(g) {
  var o = S.cfg.ori;
  if (o === 'portrait' || o === 'landscape') return o;
  if (g.ori === 'portrait' || g.ori === 'landscape') return g.ori;
  return oriDetect(g.code) || 'auto';
}
function setOri(m) {
  if (native()) {
    try {
      window.GPNative.setOrientation(m);
    } catch (e) {}
    return;
  }
  try {
    var so = screen.orientation;
    if (!so) return;
    if (m === 'auto') {
      if (so.unlock) so.unlock();
    } else if (so.lock) so.lock(m).catch(function () {});
  } catch (e) {}
}
function openGame(g) {
  cur = g;
  gLock = false;
  gT0 = Date.now();
  updLock();
  try {
    history.pushState({ gp: 1 }, '');
  } catch (e) {}
  gHist = true;
  $('#pTitle').textContent = g.title;
  $('#player').hidden = false;
  if (!g.cfg || g.cfg.fullscreen !== 0) gameFs();
  setOri(oriFor(g));
  showBar(true);
  $('#frame').srcdoc = gameDoc(g);
  recentAdd(g.key || g.id);
  if (g.id) {
    S.pc[g.id] = (S.pc[g.id] || 0) + 1;
    sv('gp_pc', S.pc);
    S.plays++;
    sv('gp_plays', S.plays);
    if (!on()) {
      S.xp += 25;
      sv('gp_xp', S.xp);
    }
  }
}
var gLock = false,
  gT0 = 0,
  gHist = false,
  gSkip = false;
function lockNative() {
  try {
    window.GPNative && window.GPNative.setBackLock && window.GPNative.setBackLock(gLock);
  } catch (e) {}
}
function updLock() {
  var b = $('#pLock');
  b.innerHTML = ic(gLock ? 'lock' : 'unlock');
  b.setAttribute('aria-pressed', gLock);
  b.setAttribute('aria-label', gLock ? 'Destravar a tela' : 'Travar a tela');
  b.classList.toggle('on', gLock);
  lockNative();
}
function exitGame() {
  if (gLock) {
    toast('Tela travada. Toque no cadeado para destravar e sair.');
    showBar(true);
    return;
  }
  if (gHist) {
    gHist = false;
    gSkip = true;
    try {
      history.back();
    } catch (e) {
      gSkip = false;
    }
  }
  closeGame();
}
window.addEventListener('popstate', function () {
  if (gSkip) {
    gSkip = false;
    return;
  }
  if (!cur) return;
  if (gLock) {
    try {
      history.pushState({ gp: 1 }, '');
    } catch (e) {}
    toast('Tela travada. Toque no cadeado para destravar e sair.');
    showBar(true);
    return;
  }
  gHist = false;
  closeGame();
});
function closeGame() {
  if (S.playingRid && S.token) {
    var pr = S.playingRid;
    S.playingRid = null;
    try {
      fetch((S.server || '').replace(/\/+$/, '') + '/api/games/' + pr + '/leave', {
        method: 'POST',
        headers: { authorization: 'Bearer ' + S.token, 'content-type': 'application/json' },
        body: '{}',
      }).catch(function () {});
    } catch (e) {}
  }
  if (cur && cur.id && gT0) {
    S.tm[cur.id] = (S.tm[cur.id] || 0) + Math.max(0, Math.round((Date.now() - gT0) / 1000));
    sv('gp_tm', S.tm);
  }
  gT0 = 0;
  gLock = false;
  lockNative();
  $('#player').hidden = true;
  $('#player').classList.remove('bar');
  $('#frame').srcdoc = '';
  cur = null;
  applyNative();
  if (typeof misClaim === 'function') misClaim();
  render(true);
}
window.addEventListener('message', function (e) {
  var d = e.data;
  if (d && d.gp === 'save' && cur) {
    var f0 = $('#frame');
    if (f0.contentWindow && e.source !== f0.contentWindow) return;
    if (JSON.stringify(d.data || {}).length > 2e6) return;
    kvSave(cur, d.data);
    return;
  }
  if (!d || d.gp !== 'orient' || !cur) return;
  var f = $('#frame');
  if (f.contentWindow && e.source !== f.contentWindow) return;
  if (S.cfg.ori === 'portrait' || S.cfg.ori === 'landscape') return;
  var m = String(d.m || '').toLowerCase();
  setOri(/landscape/.test(m) ? 'landscape' : /portrait/.test(m) ? 'portrait' : 'auto');
});
var barT = 0;
function showBar(on) {
  var p = $('#player');
  p.classList.toggle('bar', on);
  clearTimeout(barT);
  if (on)
    barT = setTimeout(function () {
      p.classList.remove('bar');
    }, 3000);
}
function gameFs() {
  if (native()) {
    try {
      window.GPNative.setFullscreen(true);
    } catch (e) {}
    return;
  }
  try {
    if (document.documentElement.requestFullscreen && !document.fullscreenElement)
      document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(function () {});
  } catch (e) {}
}
$('#pHandle').innerHTML = ic('more');
$('#pHandle').onclick = function () {
  showBar(!$('#player').classList.contains('bar'));
};
$('#pClose').innerHTML = ic('back') + '<span>Sair</span>';
$('#pReload').innerHTML = ic('reload');
$('#pClose').onclick = exitGame;
$('#pLock').onclick = function () {
  gLock = !gLock;
  updLock();
  showBar(true);
  toast(gLock ? 'Tela travada: o botão voltar não sai do jogo' : 'Tela destravada');
};
$('#pReload').onclick = function () {
  if (cur) {
    $('#frame').srcdoc = gameDoc(cur);
    showBar(false);
  }
};
