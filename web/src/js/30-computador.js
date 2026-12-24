/* ---------- computador (só no navegador) e puxar para atualizar (toque) ---------- */
function dkNative() {
  try {
    var c = window.Capacitor;
    return !!(c && ((c.isNativePlatform && c.isNativePlatform()) || (c.getPlatform && c.getPlatform() !== 'web')));
  } catch (e) {
    return false;
  }
}
function dkOn() {
  try {
    return !dkNative() && window.matchMedia('(min-width:1000px) and (min-height:560px)').matches;
  } catch (e) {
    return false;
  }
}
function dkSync() {
  var h = document.documentElement;
  if (h.classList.contains('dk') !== dkOn()) h.classList.toggle('dk');
}
try {
  ['(min-width:1000px) and (min-height:560px)'].forEach(function (q) {
    var m = window.matchMedia(q),
      f = function () {
        dkSync();
      };
    if (m.addEventListener) m.addEventListener('change', f);
    else if (m.addListener) m.addListener(f);
  });
} catch (e) {}
dkSync();
/* puxar para atualizar: seta redonda que acompanha o dedo. Basta puxar uns 70 px; também há o botão "Atualizar" nos atalhos. */
var PTR = { y: 0, x: 0, on: 0, d: 0, busy: 0, el: null, TH: 44, MAX: 92, mouse: 0 };
function ptrEl() {
  if (PTR.el) return PTR.el;
  var e = document.createElement('div');
  e.id = 'ptr';
  e.setAttribute('aria-hidden', 'true');
  e.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/></svg>';
  document.body.appendChild(e);
  PTR.el = e;
  return e;
}
function ptrPaint(d, anim) {
  var e = ptrEl(),
    p = Math.min(1, d / PTR.TH);
  e.style.transition = anim ? 'transform .22s ease,opacity .22s ease' : 'none';
  e.style.opacity = d > 3 ? String(Math.min(1, d / 20)) : '0';
  e.style.transform = 'translate(-50%,' + Math.round(d - 44) + 'px)';
  var s = e.firstChild;
  s.style.transition = anim ? 'transform .22s ease' : 'none';
  s.style.transform = 'rotate(' + Math.round(p * 300) + 'deg)';
  e.classList.toggle('rdy', d >= PTR.TH);
}
async function ptrRun() {
  if (PTR.busy) return;
  PTR.busy = 1;
  var e = ptrEl();
  e.classList.add('spin');
  ptrPaint(48, true);
  var t0 = Date.now();
  try {
    if (typeof syncRun === 'function') syncRun(false);
    if (typeof refreshAll === 'function') await refreshAll();
    if (typeof on === 'function' && on() && S.tab === 'store' && typeof loadStore === 'function') loadStore();
    if (typeof curBuild === 'function' && curBuild() && typeof SY === 'undefined' && typeof checkUpdate === 'function') checkUpdate(false);
  } catch (er) {}
  var w = 700 - (Date.now() - t0);
  if (w > 0)
    await new Promise(function (r) {
      setTimeout(r, w);
    });
  e.classList.remove('spin');
  ptrPaint(0, true);
  PTR.busy = 0;
  if (typeof toast === 'function') toast(typeof on === 'function' && on() ? 'Atualizado' : 'Tudo em dia');
}
function ptrBlocked(t) {
  var h = document.documentElement,
    v = document.getElementById('view');
  if (!v || PTR.busy || h.classList.contains('ws') || v.classList.contains('cm')) return true;
  if (typeof S !== 'undefined' && S.tab === 'studio') return true;
  var pl = document.getElementById('player');
  if (pl && !pl.hidden) return true;
  if (document.getElementById('frc') || (document.getElementById('wsx') && !document.getElementById('wsx').hidden && document.getElementById('wsx').innerHTML))
    return true;
  if (!t || !t.closest) return false;
  if (t.closest('textarea,input,select,.chat,.ed-body,[data-noptr],nav.bar')) return true;
  for (var n = t; n && n !== v; n = n.parentElement) {
    if (n.scrollTop > 0 && n.scrollHeight > n.clientHeight + 2) {
      var oy = getComputedStyle(n).overflowY;
      if (oy === 'auto' || oy === 'scroll') return true;
    }
  }
  return !t.closest('#app');
}
(function () {
  var v = document.getElementById('view');
  if (!v) return;
  function atTop() {
    return v.scrollTop <= 1;
  }
  function start(x, y, t) {
    PTR.on = 0;
    PTR.d = 0;
    if (!atTop() || ptrBlocked(t)) return;
    PTR.y = y;
    PTR.x = x;
    PTR.on = 1;
  }
  function move(x, y, cancelable, ev) {
    if (!PTR.on) return;
    var dy = y - PTR.y,
      dx = x - PTR.x;
    if (PTR.on === 1) {
      if (Math.abs(dx) > Math.abs(dy) + 4 || dy < -4) {
        PTR.on = 0;
        return;
      }
      if (dy < 6) return;
      if (!atTop()) {
        PTR.on = 0;
        return;
      }
      PTR.on = 2;
    }
    PTR.d = Math.min(PTR.MAX, Math.max(0, (dy - 6) * 0.62));
    if (cancelable && ev) ev.preventDefault();
    ptrPaint(PTR.d, false);
  }
  function end() {
    if (PTR.on !== 2) {
      PTR.on = 0;
      return;
    }
    PTR.on = 0;
    if (PTR.d >= PTR.TH) ptrRun();
    else ptrPaint(0, true);
  }
  document.addEventListener(
    'touchstart',
    function (e) {
      if (e.touches.length !== 1) {
        PTR.on = 0;
        return;
      }
      start(e.touches[0].clientX, e.touches[0].clientY, e.target);
    },
    { passive: true },
  );
  document.addEventListener(
    'touchmove',
    function (e) {
      if (e.touches.length === 1) move(e.touches[0].clientX, e.touches[0].clientY, e.cancelable, e);
    },
    { passive: false },
  );
  document.addEventListener('touchend', end, { passive: true });
  document.addEventListener('touchcancel', end, { passive: true });
  /* mouse no computador: arrastar para baixo no topo também atualiza */
  document.addEventListener('mousedown', function (e) {
    if (e.button !== 0 || (e.sourceCapabilities && e.sourceCapabilities.firesTouchEvents)) return;
    PTR.mouse = 1;
    start(e.clientX, e.clientY, e.target);
  });
  document.addEventListener('mousemove', function (e) {
    if (PTR.mouse && PTR.on) move(e.clientX, e.clientY, false);
  });
  document.addEventListener('mouseup', function () {
    if (PTR.mouse) {
      PTR.mouse = 0;
      end();
    }
  });
})();
