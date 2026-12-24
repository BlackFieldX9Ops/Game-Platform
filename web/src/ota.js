/* Interface remota (OTA): no app Android/Linux, usa a interface baixada do servidor quando ela é mais nova que a do APK. */
(function () {
  try {
    var n = window.GPNative;
    if (window.__GP_OTA) {
      /* interface remota carregada: se ela não ficar de pé em 8 s, volta a abrir o app para a proteção contra interface com defeito agir */
      setTimeout(function () {
        if (!window.__GP_OK) location.reload();
      }, 25000);
      return;
    }
    if (!n) return;
    var raw = localStorage.getItem('gp_ota'),
      html = localStorage.getItem('gp_ota_html');
    if (!raw || !html) return;
    var o = JSON.parse(raw),
      b = +(n.getBuild && n.getBuild()) || 0;
    function drop(bad) {
      localStorage.removeItem('gp_ota');
      localStorage.removeItem('gp_ota_html');
      localStorage.removeItem('gp_ota_try');
      if (bad) {
        localStorage.setItem('gp_ota_bad', JSON.stringify(o.v));
        localStorage.setItem('gp_ota_rb', JSON.stringify(o.v));
      }
    }
    var cur = document.querySelector('meta[name=gp-ui]');
    if (o.forBuild !== b || (cur && cur.content === o.v)) {
      drop(false);
      return;
    }
    var t = {};
    try {
      t = JSON.parse(localStorage.getItem('gp_ota_try') || '{}');
    } catch (e) {}
    if (t.v === o.v && t.n >= 2 && !t.ok) {
      drop(true);
      return;
    }
    localStorage.setItem('gp_ota_try', JSON.stringify({ v: o.v, n: (t.v === o.v ? t.n : 0) + 1, ok: t.v === o.v ? t.ok : 0 }));
    window.__GP_OTA = o.v;
    /* o restante do documento antigo (que o navegador ainda vai ler) vira texto escondido: sem isso ele reaparecia como uma segunda tela por cima da verdadeira quando o teclado abria */
    document.open();
    document.write(html + '<plaintext hidden style="display:none!important">');
    document.close();
  } catch (e) {}
})();
