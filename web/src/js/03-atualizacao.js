/* ---------- atualização do app ---------- */
function metaC(n) {
  var m = document.querySelector('meta[name=' + n + ']');
  return m && m.content ? m.content.trim() : '';
}
function repo() {
  return metaC('gp-repo') || 'BlackFieldX9Ops/Game-Platform';
}
function curBuild() {
  if (native() && window.GPNative.getBuild) {
    try {
      return +window.GPNative.getBuild() || 0;
    } catch (e) {}
  }
  return +metaC('gp-build') || 0;
}
function openUrl(u) {
  if (native() && window.GPNative.openUrl) {
    try {
      window.GPNative.openUrl(u);
      return;
    } catch (e) {}
  }
  window.open(u, '_blank');
}
function canAuto() {
  return native() && !!window.GPNative.installApk;
}
function updBanner() {
  var u = S.upv || {};
  if (u.st !== 'new') return '';
  var d = S.ud || {},
    t,
    x = '';
  if (d.st === 'dl')
    t =
      '<b>Baixando a atualização</b><div class="note" style="margin:2px 0 6px">Build ' +
      u.build +
      ' · <span data-updpct>' +
      (d.pct || 0) +
      '%</span></div><div class="bar-xp updbar"><i style="width:' +
      (d.pct || 0) +
      '%"></i></div>';
  else if (d.st === 'inst') t = '<b>Instalando a atualização</b><div class="note" style="margin:2px 0 0">O app fecha sozinho. Abra de novo em seguida.</div>';
  else if (d.st === 'inst-ask')
    t = '<b>Confirme a instalação</b><div class="note" style="margin:2px 0 0">O Android abriu uma tela pedindo confirmação. Toque em Atualizar.</div>';
  else if (d.st === 'perm') {
    t =
      '<b>Permita a atualização automática</b><div class="note" style="margin:2px 0 0">Libere "Instalar apps desta fonte" uma única vez. Depois o app se atualiza sozinho.</div>';
    x = '<button class="btn sm" data-a="allowinst">Permitir</button>';
  } else if (d.st === 'err') {
    t = '<b>Não consegui atualizar sozinho</b><div class="note" style="margin:2px 0 0">' + esc(d.msg || 'Tente de novo.') + '</div>';
    x = '<button class="btn sm" data-a="doupd">Tentar de novo</button>';
  } else {
    t = '<b>Nova versão disponível</b><div class="note" style="margin:2px 0 0">Build ' + u.build + '. Seus dados e jogos continuam no aparelho.</div>';
    x = '<button class="btn sm" data-a="doupd">Atualizar</button><button class="btn ghost sm" data-a="sub" data-v="update">Detalhes</button>';
  }
  return '<div class="panel upd"><div>' + t + '</div>' + x + '</div>';
}
function updPanel() {
  var u = S.upv || {},
    cb = curBuild(),
    msg = !cb
      ? 'Você está usando a versão de navegador, que sempre abre atualizada.'
      : u.st === 'checking'
        ? 'Verificando…'
        : u.st === 'new'
          ? 'Nova versão disponível (build ' + u.build + ').'
          : u.st === 'ok'
            ? 'Você está na última versão.'
            : u.st === 'err'
              ? 'Não consegui verificar agora.'
              : 'Instalado: build ' + cb + '.';
  return (
    '<div class="panel" style="margin-top:14px"><div class="f" style="margin-top:0;font-weight:700">Atualização do app</div><p class="note" style="margin:6px 0 8px">' +
    (cb ? 'Versão instalada: build ' + cb + '. ' : '') +
    msg +
    '</p>' +
    (cb
      ? (canAuto() ? '<div style="margin:4px 0 2px">' + sw('Atualizar sozinho (recomendado)', 'autoupd') + '</div>' : '') +
        '<div class="dev">' +
        (u.st === 'new' ? '<button class="btn sm" data-a="doupd">' + (canAuto() ? 'Atualizar agora' : 'Baixar e atualizar') + '</button>' : '') +
        '<button class="btn ghost sm" data-a="chkupd">Verificar agora</button></div><p class="note">' +
        (canAuto()
          ? 'Com a opção ligada, o app baixa e instala as versões novas sozinho. Na primeira vez o Android pede que você libere a instalação; depois, no Android 12 ou mais novo, a atualização costuma entrar sem perguntar. Seus dados ficam.'
          : 'Ao tocar em atualizar, o Android baixa o arquivo novo; abra-o para instalar por cima. Seus dados ficam.') +
        '</p>'
      : '') +
    '</div>'
  );
}
function applyNative() {
  /* Fora dos jogos o app fica sempre em pé; quem gira é o jogo (setOri em openGame). */
  if (native()) {
    try {
      window.GPNative.setFullscreen(!!S.cfg.fs);
      window.GPNative.setOrientation(cur ? oriFor(cur) : 'portrait');
    } catch (e) {}
    return;
  }
  try {
    if (!S.cfg.fs && document.fullscreenElement && document.exitFullscreen) document.exitFullscreen();
  } catch (e) {}
  if (!cur) setOri('portrait');
}
