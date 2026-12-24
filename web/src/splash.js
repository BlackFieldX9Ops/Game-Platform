(function () {
  var MIN = 3200,
    t0 = 0,
    ready = 0;
  /* sempre procura o elemento na hora: a interface baixada do servidor reescreve a página e o elemento antigo some */
  function el() {
    return document.getElementById('splash');
  }
  function hide() {
    var s = el();
    if (!s) return;
    s.classList.add('out');
    setTimeout(function () {
      var x = el();
      if (x && x.parentNode) x.parentNode.removeChild(x);
    }, 700);
  }
  function t() {
    if (!t0) t0 = Date.now();
  }
  if (window.requestAnimationFrame)
    requestAnimationFrame(function () {
      requestAnimationFrame(t);
    });
  setTimeout(t, 600);
  window.addEventListener('load', function () {
    ready = 1;
  });
  document.addEventListener('DOMContentLoaded', function () {
    setTimeout(function () {
      ready = 1;
    }, 2500);
  });
  function tick() {
    if (!el()) return;
    if (!t0 || !ready) return setTimeout(tick, 100);
    var left = MIN - (Date.now() - t0);
    if (left > 0) return setTimeout(tick, left);
    hide();
  }
  document.addEventListener(
    'click',
    function (e) {
      var s = el();
      if (s && (e.target === s || s.contains(e.target))) hide();
    },
    true,
  );
  setTimeout(function () {
    ready = 1;
    if (!t0) t0 = Date.now() - MIN;
  }, 7000);
  setTimeout(hide, 8400);
  tick();
})();
