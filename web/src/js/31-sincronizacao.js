/* ---------- servidor central, sincronização e atualização automática ---------- */
/* O endereço do servidor é gravado na página pelo build (web/config.json). */
function isApp() {
  return native() || dkNative();
}
function isLocal() {
  return /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && !isApp();
}
function srvInit() {
  return isLocal() ? ld('gp_server', metaServer()) : metaServer();
}
function srvSecure() {
  var b = base() || location.origin;
  try {
    var x = new URL(b);
    return x.protocol === 'https:' || /^(localhost|127\.0\.0\.1)$/.test(x.hostname);
  } catch (e) {
    return false;
  }
}
function curUi() {
  return metaC('gp-ui') || '';
}
function plat() {
  return native() ? 'android' : 'web';
}
var SY = {
  m: ld('gp_manifest', null),
  busy: 0,
  at: +ld('gp_syncAt', 0) || 0,
  fails: 0,
  tm: 0,
  offline: false,
  err: '',
  otaReady: '',
  uiNew: '',
  uiNeedsApk: 0,
};
async function sha256hex(buf) {
  var h = await crypto.subtle.digest('SHA-256', buf);
  return [].map
    .call(new Uint8Array(h), function (b) {
      return ('0' + b.toString(16)).slice(-2);
    })
    .join('');
}
function apkUrlOk(u) {
  try {
    var x = new URL(u);
    return (
      x.protocol === 'https:' &&
      (/^(github\.com|objects\.githubusercontent\.com|release-assets\.githubusercontent\.com|github-releases\.githubusercontent\.com)$/.test(x.host) ||
        x.host === new URL(base() || location.origin).host)
    );
  } catch (e) {
    return false;
  }
}
function syncValid(m) {
  if (
    !m ||
    m.ok !== true ||
    !m.server ||
    m.server.api !== 1 ||
    !m.app ||
    typeof m.app.update !== 'boolean' ||
    !m.content ||
    typeof m.content.version !== 'string' ||
    !m.config ||
    typeof m.config.pollMinutes !== 'number'
  )
    return false;
  var l = m.app.latest;
  if (l && (typeof l.build !== 'number' || (l.url && (!apkUrlOk(l.url) || !/^[0-9a-f]{64}$/.test(l.sha256 || ''))))) return false;
  if (m.ui && (typeof m.ui.version !== 'string' || !/^[0-9a-f]{64}$/.test(m.ui.sha256 || ''))) return false;
  return true;
}
function syncEvent(kind, ok, detail, to) {
  try {
    if (kind === 'check') {
      var l = +ld('gp_chkev', 0) || 0;
      if (Date.now() - l < 6 * 36e5) return;
      sv('gp_chkev', Date.now());
    }
    fetch(base() + '/api/app/event', {
      method: 'POST',
      headers: Object.assign({ 'content-type': 'application/json' }, S.token ? { authorization: 'Bearer ' + S.token } : {}),
      body: JSON.stringify({ kind: kind, platform: plat(), from: curBuild(), to: to || 0, ui: curUi(), ok: !!ok, detail: String(detail || '').slice(0, 120) }),
    }).catch(function () {});
  } catch (e) {}
}
async function syncRun(manual) {
  if (SY.busy) return SY.m;
  SY.busy = 1;
  SY.err = '';
  if (manual) render(true);
  try {
    var c = new AbortController(),
      tm = setTimeout(function () {
        c.abort();
      }, 9000);
    var r = await fetch(base() + '/api/app/manifest?platform=android&build=' + curBuild(), { cache: 'no-store', signal: c.signal });
    clearTimeout(tm);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    var m = await r.json();
    if (!syncValid(m)) throw new Error('Resposta do servidor não confere');
    var back = SY.fails > 0 || SY.offline;
    SY.m = m;
    SY.fails = 0;
    SY.at = Date.now();
    SY.offline = false;
    sv('gp_manifest', m);
    sv('gp_syncAt', SY.at);
    syncApply(m, manual, false);
    syncEvent('check', 1);
    if (back && on()) {
      if (!ws || ws.readyState > 1) connectWs();
      refreshAll();
    }
  } catch (e) {
    SY.fails++;
    SY.err = e.name === 'AbortError' ? 'O servidor demorou para responder' : String(e.message || e);
    SY.offline = !navigator.onLine || /fetch|network|abort|load failed/i.test(String(e.message) + e.name);
    if (SY.m) syncApply(SY.m, false, true);
    else if (curBuild()) checkUpdateGh(manual);
    if (manual) toast(SY.offline ? 'Sem internet. Usando os dados salvos.' : 'Não consegui falar com o servidor agora.');
  }
  SY.busy = 0;
  syncSchedule();
  render(true);
  forceRender();
  return SY.m;
}
function syncDelay() {
  var poll = Math.max(5, Math.min(720, (SY.m && SY.m.config && SY.m.config.pollMinutes) || 30)) * 6e4;
  return SY.fails ? Math.min(poll, 15e3 * Math.pow(2, Math.min(SY.fails, 6))) : poll;
}
function syncSchedule() {
  clearTimeout(SY.tm);
  SY.tm = setTimeout(function () {
    syncRun(false);
  }, syncDelay());
}
function syncApply(m, manual, cached) {
  var cb = curBuild(),
    a = m.app,
    l = a.latest;
  S.rcfg = m.config;
  if (!cached) {
    if (m.config.version !== +ld('gp_cfgv', 0)) {
      sv('gp_cfgv', m.config.version);
      uiApply();
    }
    var pv = ld('gp_cv', '');
    if (pv && pv !== m.content.version) {
      sv('gp_cv', m.content.version);
      if (on()) {
        refreshAll();
      } else if (S.tab === 'store' && typeof loadStore === 'function') {
        loadStore();
      }
    } else if (!pv) sv('gp_cv', m.content.version);
  }
  if (cb) {
    if (l && l.url) {
      S.upv = {
        st: a.update ? 'new' : 'ok',
        build: l.build,
        name: l.name,
        notes: l.notes,
        fixes: l.fixes || [],
        size: l.size || 0,
        url: l.url,
        sha: l.sha256,
        mandatory: !!a.mandatory,
        src: 'server',
      };
      try {
        localStorage.setItem('gp_updchk', String(Date.now()));
      } catch (e) {}
      if (a.update && !cached && !manual && ld('gp_updnote', 0) < l.build) {
        sv('gp_updnote', l.build);
        pushUpd('Atualização disponível', 'Versão ' + (l.name || 'build ' + l.build) + ' pronta. Abra Configurações para atualizar.', 'settings', 'update');
      }
      if (manual) toast(a.update ? 'Há uma versão nova' : 'Você já está na última versão');
      if (!a.update && S.ud && S.ud.st !== 'err') S.ud = null;
    } else if (!cached) {
      checkUpdateGh(manual).then(function () {
        if (a.mandatory && S.upv && S.upv.st === 'new') {
          S.upv.mandatory = true;
          forceRender();
        }
      });
    }
  }
  var u = m.ui,
    cu = curUi();
  if (u && cu && u.version !== cu && !cached) {
    if (isApp()) {
      if (u.minNative && u.minNative > cb) {
        SY.uiNeedsApk = u.minNative;
      } else if (u.ota && !SY.otaReady) otaFetch(u);
    } else if (!isApp()) SY.uiNew = u.version;
  } else if (u && u.version === cu) {
    SY.uiNew = '';
    SY.otaReady = '';
    SY.uiNeedsApk = 0;
  }
  if (!cached) webUiBanner();
  maybeAuto();
}
/* ---- interface remota (OTA) ---- */
async function otaFetch(u) {
  if (SY.ota || !window.crypto || !crypto.subtle) return;
  var cur;
  try {
    cur = JSON.parse(localStorage.getItem('gp_ota') || 'null');
  } catch (e) {
    cur = null;
  }
  if (cur && cur.v === u.version && cur.forBuild === curBuild()) {
    SY.otaReady = u.version;
    return;
  }
  if (ld('gp_ota_bad', '') === u.version) return;
  SY.ota = 1;
  try {
    var r = await fetch(/^https?:/.test(u.url) ? u.url : base() + u.url, { cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    var buf = await r.arrayBuffer();
    if (u.size && buf.byteLength !== u.size) throw new Error('tamanho diferente do esperado');
    var h = await sha256hex(buf);
    if (h !== u.sha256) throw new Error('assinatura SHA-256 não confere');
    var html = new TextDecoder().decode(buf);
    if (html.indexOf('<meta name="gp-ui" content="' + u.version + '">') < 0) throw new Error('interface sem versão');
    try {
      localStorage.setItem('gp_ota_html', html);
      localStorage.setItem('gp_ota', JSON.stringify({ v: u.version, sha: h, forBuild: curBuild(), at: Date.now() }));
      localStorage.removeItem('gp_ota_try');
    } catch (q) {
      try {
        localStorage.removeItem('gp_ota_html');
        localStorage.removeItem('gp_ota');
      } catch (e2) {}
      throw new Error('sem espaço para guardar a interface');
    }
    SY.otaReady = u.version;
    syncEvent('ota', 1, u.version);
    /* app recém-aberto e parado na Início: aplica sozinho (uma vez por versão), sem pedir para fechar o app */
    try {
      var pl0 = document.getElementById('player'),
        ae = document.activeElement;
      if (
        performance.now() < 45000 &&
        (!pl0 || pl0.hidden) &&
        !(ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)) &&
        sessionStorage.getItem('gp_ota_auto') !== u.version
      ) {
        sessionStorage.setItem('gp_ota_auto', u.version);
        SY.ota = 0;
        toast('Interface nova! Reiniciando…');
        setTimeout(function () {
          location.reload();
        }, 900);
        return;
      }
    } catch (e3) {}
    toast('Interface nova pronta. Toque em Reiniciar na Início.');
    render(true);
  } catch (e) {
    syncEvent('ota_fail', 0, String(e.message || e));
  }
  SY.ota = 0;
}
function otaBanner() {
  if (!SY.otaReady || !native()) return '';
  return '<div class="panel upd"><div><b>Interface nova pronta</b><div class="note" style="margin:2px 0 0">Toque em Reiniciar para ver as novidades. Seus dados e jogos continuam.</div></div><button class="btn sm" data-a="otareload">Reiniciar agora</button></div>';
}
function otaApplyNow() {
  if (SY.otaReady) {
    var pl = document.getElementById('player');
    if (pl && !pl.hidden) return;
    location.reload();
  }
}
function otaBoot() {
  if (window.__GP_OTA) {
    setTimeout(function () {
      window.__GP_OK = 1;
      try {
        localStorage.setItem('gp_ota_try', JSON.stringify({ v: window.__GP_OTA, n: 0, ok: 1 }));
      } catch (e) {}
    }, 4000);
    SY.otaReady = '';
  }
  var rb = ld('gp_ota_rb', '');
  if (rb) {
    sv('gp_ota_rb', '');
    syncEvent('ota_rollback', 0, 'versão ' + rb + ' voltou para a interface do app');
  }
}
/* ---- navegador: aviso de interface nova ---- */
function webUiBanner() {
  var el = document.getElementById('uib');
  if (!SY.uiNew || isApp()) {
    if (el) el.remove();
    return;
  }
  if (!el) {
    el = document.createElement('div');
    el.id = 'uib';
    document.body.appendChild(el);
  }
  el.innerHTML = '<span>Há uma versão nova do app.</span><button data-a="uireload">Recarregar</button><button data-a="uilater" aria-label="Fechar">×</button>';
}
/* ---- atualização por GitHub (reserva, quando o servidor ainda não tem versão publicada) ---- */
async function checkUpdateGh(manual) {
  var cb = curBuild();
  if (!cb) return;
  try {
    var r = await fetch('https://api.github.com/repos/' + repo() + '/releases/tags/' + 'apk-latest', { headers: { Accept: 'application/vnd.github+json' } });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    var j = await r.json(),
      m = /build\s*[:=]?\s*(\d+)/i.exec(j.body || '') || /(\d+)/.exec(j.name || ''),
      nb = m ? +m[1] : 0;
    var a = (j.assets || []).filter(function (x) {
      return /\.apk$/i.test(x.name);
    })[0];
    if (!a || !nb) throw new Error('release sem versão');
    var sha = String(a.digest || '').replace(/^sha256:/, '');
    S.upv = {
      st: nb > cb ? 'new' : 'ok',
      build: nb,
      name: '2.0.' + nb,
      notes: '',
      fixes: [],
      size: a.size || 0,
      url: a.browser_download_url,
      sha: /^[0-9a-f]{64}$/i.test(sha) ? sha.toLowerCase() : '',
      src: 'github',
    };
    try {
      localStorage.setItem('gp_updchk', String(Date.now()));
    } catch (e) {}
    if (nb > cb && !manual && ld('gp_updnote', 0) < nb) {
      sv('gp_updnote', nb);
      pushUpd('Atualização disponível', 'Há uma versão nova do app (build ' + nb + '). Abra Configurações para atualizar.', 'settings', 'update');
    }
    if (manual) toast(nb > cb ? 'Há uma versão nova' : 'Você já está na última versão');
  } catch (e) {
    if (!S.upv || S.upv.st === 'checking') S.upv = { st: 'err' };
    if (manual) toast('Não consegui verificar agora. Confira a internet.');
  }
  render(true);
  maybeAuto();
}
function checkUpdate(manual) {
  if (!curBuild()) {
    S.upv = { st: 'web' };
    if (manual) toast(SY.uiNew ? 'Há uma versão nova da interface' : 'Este é o app de navegador; ele já abre sempre na última versão');
    if (manual) syncRun(true);
    else render(true);
    return Promise.resolve();
  }
  S.upv = S.upv && S.upv.st === 'new' ? S.upv : { st: 'checking' };
  return syncRun(manual);
}
/* ---- baixar e instalar o APK (com conferência do SHA-256 no Android) ---- */
function installer() {
  try {
    return native() && window.GPNative.getInstaller ? String(window.GPNative.getInstaller() || '') : '';
  } catch (e) {
    return '';
  }
}
function viaPlay() {
  return /vending/.test(installer());
}
function startInstall(auto) {
  var u0 = S.upv;
  if (!u0 || u0.st !== 'new' || !u0.url) return;
  if (!canAuto() || viaPlay() || (S.ud && (S.ud.st === 'dl' || S.ud.st === 'inst'))) {
    startInstall2(auto);
    return;
  }
  /* antes de baixar, pergunta de novo ao servidor: o SHA-256 do APK muda a cada build e o app precisa do mais recente */
  if (S.instBusy) return;
  S.instBusy = 1;
  var done = 0;
  function go() {
    if (done) return;
    done = 1;
    S.instBusy = 0;
    startInstall2(auto);
  }
  Promise.resolve()
    .then(function () {
      return syncRun(false);
    })
    .then(go, go);
  setTimeout(go, 5000);
}
function startInstall2(auto) {
  var u = S.upv;
  if (!u || u.st !== 'new' || !u.url) return;
  if (viaPlay() && window.GPNative.openStore) {
    try {
      window.GPNative.openStore();
      return;
    } catch (e) {}
  }
  if (!canAuto()) {
    openUrl(u.url);
    syncEvent('download', 1, 'abriu o link', u.build);
    return;
  }
  if (S.ud && (S.ud.st === 'dl' || S.ud.st === 'inst')) return;
  var ok = true;
  try {
    ok = window.GPNative.canInstall ? !!window.GPNative.canInstall() : true;
  } catch (e) {}
  if (!ok) {
    S.ud = { st: 'perm' };
    render(true);
    forceRender();
    if (!auto && window.GPNative.openInstallSettings) window.GPNative.openInstallSettings();
    return;
  }
  S.ud = { st: 'dl', pct: 0 };
  render(true);
  forceRender();
  syncEvent('download', 1, '', u.build);
  try {
    if (window.GPNative.installApkVerified && u.sha) window.GPNative.installApkVerified(u.url, u.sha, u.size || 0);
    else window.GPNative.installApk(u.url);
  } catch (e) {
    S.ud = { st: 'err', msg: String(e), t: Date.now() };
    syncEvent('failed', 0, String(e), u.build);
    render(true);
    forceRender();
  }
}
function maybeAuto() {
  var u = S.upv;
  if (!canAuto() || !u || u.st !== 'new') return;
  if (!S.cfg.autoupd && !u.mandatory) return;
  var pl = document.getElementById('player');
  if (pl && !pl.hidden && !u.mandatory) return;
  var d = S.ud;
  if (d && (d.st === 'dl' || d.st === 'inst' || d.st === 'inst-ask')) return;
  if (d && d.st === 'err' && Date.now() - (d.t || 0) < 600000) return;
  if (d && d.st === 'perm') {
    try {
      if (!(window.GPNative.canInstall && window.GPNative.canInstall())) return;
    } catch (e) {
      return;
    }
  }
  startInstall(true);
}
window.GPUpd = function (st, v) {
  if (st === 'dl') {
    var p = +v || 0;
    if (S.ud && S.ud.st === 'dl') {
      S.ud.pct = p;
      [].forEach.call(document.querySelectorAll('[data-updpct]'), function (e) {
        e.textContent = p + '%';
      });
      [].forEach.call(document.querySelectorAll('.updbar i'), function (e) {
        e.style.width = p + '%';
      });
      return;
    }
    S.ud = { st: 'dl', pct: p };
    render(true);
    forceRender();
    return;
  }
  S.ud = { st: st, msg: v, t: Date.now() };
  if (st === 'err' || st === 'sha') syncEvent('failed', 0, String(v || st), S.upv && S.upv.build);
  if (st === 'inst') syncEvent('installed', 1, '', S.upv && S.upv.build);
  render(true);
  forceRender();
};
/* ---- atualização obrigatória: tela que bloqueia o app ---- */
function forceRender() {
  var u = S.upv,
    need = !!(curBuild() && u && u.st === 'new' && u.mandatory),
    el = document.getElementById('frc');
  if (!need) {
    if (el) el.remove();
    return;
  }
  if (!el) {
    el = document.createElement('div');
    el.id = 'frc';
    el.setAttribute('role', 'alertdialog');
    document.body.appendChild(el);
  }
  el.innerHTML = '<div class="frcb"><h2>Atualização obrigatória</h2>' + updBody(true) + '</div>';
}
function updErr(m) {
  m = String(m || '');
  if (/INCOMPATIBLE|signatures? do not match|signature/i.test(m))
    return 'Este aparelho tem uma versão instalada com outra assinatura. Desinstale o app e instale a nova versão; sua conta e seus dados ficam guardados no servidor.';
  if (/STORAGE|space/i.test(m)) return 'Falta espaço no aparelho. Libere um pouco e tente de novo.';
  if (/INVALID_APK|PARSE|CONFLICT|DOWNGRADE/i.test(m))
    return 'O Android recusou este arquivo (' + m.slice(0, 80) + '). Baixe pelo navegador e instale por cima.';
  if (/Servidor respondeu|timeout|Unable to resolve|failed to connect|connect/i.test(m))
    return 'Sem conexão com o servidor de download. Confira a internet e tente de novo.';
  return m || 'Tente de novo.';
}
function fmtMB(b) {
  return b ? (b / 1048576).toFixed(1).replace('.', ',') + ' MB' : '';
}
function nl2(s) {
  return esc(String(s || '')).replace(/\n+/g, '<br>');
}
function updBody(force) {
  var u = S.upv || {},
    d = S.ud || {},
    cb = curBuild(),
    x = '',
    t = '';
  var ver =
    '<dl class="kv"><dt>Instalada</dt><dd>1.2 · build ' +
    cb +
    '</dd><dt>Nova versão</dt><dd>' +
    esc(u.name || '') +
    ' · build ' +
    u.build +
    (u.size ? ' · ' + fmtMB(u.size) : '') +
    '</dd></dl>';
  var what =
    (u.notes
      ? '<div class="f" style="margin-top:12px;font-weight:700">O que há de novo</div><p class="note" style="margin:4px 0;white-space:normal">' +
        nl2(u.notes) +
        '</p>'
      : '') +
    (u.fixes && u.fixes.length
      ? '<div class="f" style="margin-top:10px;font-weight:700">Correções e melhorias</div><ul class="fixl">' +
        u.fixes
          .map(function (f) {
            return '<li>' + esc(f) + '</li>';
          })
          .join('') +
        '</ul>'
      : '');
  if (d.st === 'dl')
    t =
      '<div class="bar-xp updbar" style="margin:12px 0 4px"><i style="width:' +
      (d.pct || 0) +
      '%"></i></div><div class="note" style="margin:0">Baixando e conferindo a assinatura… <b data-updpct>' +
      (d.pct || 0) +
      '%</b></div>';
  else if (d.st === 'inst') t = '<div class="note" style="margin:12px 0 0"><b>Instalando.</b> O app fecha sozinho. Abra de novo em seguida.</div>';
  else if (d.st === 'inst-ask')
    t = '<div class="note" style="margin:12px 0 0"><b>Confirme a instalação.</b> O Android abriu uma tela pedindo confirmação. Toque em Atualizar.</div>';
  else if (d.st === 'perm') {
    t = '<div class="note" style="margin:12px 0 0"><b>Permita a atualização automática.</b> Libere "Instalar apps desta fonte" uma única vez.</div>';
    x = '<button class="btn" data-a="allowinst">Permitir</button>';
  } else if (d.st === 'sha') {
    t =
      '<div class="note" style="margin:12px 0 0;color:#fca5a5"><b>O arquivo baixado não passou na conferência de segurança.</b> Nada foi instalado. Isso acontece quando uma versão nova acabou de sair e o servidor ainda está se atualizando. Espere um minuto e tente de novo, ou baixe pelo navegador.</div>';
    x = '<button class="btn" data-a="doupd">Tentar de novo</button><button class="btn ghost" data-a="dlmanual">Baixar pelo navegador</button>';
  } else if (d.st === 'err') {
    t = '<div class="note" style="margin:12px 0 0;color:#fca5a5"><b>Não consegui atualizar.</b> ' + esc(updErr(d.msg)) + '</div>';
    x = '<button class="btn" data-a="doupd">Tentar de novo</button><button class="btn ghost" data-a="dlmanual">Baixar pelo navegador</button>';
  } else x = '<button class="btn" data-a="doupd">' + (viaPlay() ? 'Abrir na Play Store' : canAuto() ? 'Atualizar agora' : 'Baixar a atualização') + '</button>';
  return (
    ver +
    what +
    t +
    '<div class="dev" style="margin-top:14px">' +
    x +
    (force ? '' : '<button class="btn ghost" data-a="back">Depois</button>') +
    '</div>' +
    (force
      ? '<p class="note" style="margin-top:10px">Seus dados, favoritos, conquistas e progresso ficam guardados. Esta versão corrige algo importante para continuar usando o app.</p>'
      : '')
  );
}
function ago(t) {
  return t ? relTs(t) : 'nunca';
}
function updView() {
  var u = S.upv || {},
    m = SY.m,
    cb = curBuild(),
    new_ = u.st === 'new';
  var h = subhead('Atualização do app');
  var st = new_
    ? '<span class="badge warn">' + (u.mandatory ? 'Obrigatória' : 'Opcional') + '</span>'
    : u.st === 'ok' || (!cb && !SY.uiNew)
      ? '<span class="badge ok">Em dia</span>'
      : u.st === 'checking'
        ? '<span class="badge">Verificando…</span>'
        : u.st === 'err'
          ? '<span class="badge warn">Sem resposta</span>'
          : '';
  var main;
  if (new_) main = '<div class="panel"><div class="row" style="margin:0 0 4px"><b>Nova versão disponível</b>' + st + '</div>' + updBody(false) + '</div>';
  else
    main =
      '<div class="panel"><div class="row" style="margin:0"><b>' +
      (cb
        ? u.st === 'err'
          ? 'Não consegui verificar'
          : 'Você está na última versão'
        : SY.uiNew
          ? 'Há uma interface nova'
          : 'Você usa a versão de navegador') +
      '</b>' +
      st +
      '</div>' +
      '<p class="note" style="margin:6px 0 0">' +
      (cb ? 'Versão instalada: 1.2 · build ' + cb + '.' : 'No navegador o app abre sempre na última versão.') +
      (SY.otaReady ? ' Uma interface nova está pronta.' : '') +
      (SY.uiNeedsApk ? ' A próxima interface exige um app mais novo: atualize o app.' : '') +
      '</p>' +
      (SY.uiNew && !cb ? '<div class="dev" style="margin-top:10px"><button class="btn sm" data-a="uireload">Recarregar agora</button></div>' : '') +
      (SY.otaReady && cb ? '<div class="dev" style="margin-top:10px"><button class="btn sm" data-a="otareload">Reiniciar agora</button></div>' : '') +
      '</div>';
  var adm = wsIsAdmin();
  var net =
    '<div class="panel" style="margin-top:12px"><div class="f" style="margin:0 0 6px;font-weight:700">' +
    (adm ? 'Conexão com o servidor' : 'Conexão') +
    '</div><dl class="kv">' +
    (adm ? '<dt>Servidor</dt><dd>' + esc((base() || location.origin).replace(/^https?:\/\//, '').split('/')[0]) + '</dd>' : '') +
    '<dt>Estado</dt><dd>' +
    (SY.offline ? 'Sem internet (usando dados salvos)' : SY.fails ? 'Sem resposta (tentando de novo)' : S.srvOk || SY.at ? 'Conectado' : 'Verificando…') +
    '</dd><dt>Última verificação</dt><dd>' +
    ago(SY.at) +
    '</dd>' +
    (adm ? '<dt>Segurança</dt><dd>' + (srvSecure() ? 'HTTPS' : 'Sem HTTPS') + (m ? ' · respostas conferidas' : '') + '</dd>' : '') +
    '</dl>' +
    (SY.err && adm ? '<p class="note" style="margin:6px 0 0">' + esc(SY.err) + '</p>' : '') +
    '<div class="dev" style="margin-top:10px"><button class="btn ghost sm" data-a="chkupd">Verificar agora</button></div></div>';
  var vs =
    '<div class="panel" style="margin-top:12px"><div class="f" style="margin:0 0 6px;font-weight:700">Versões</div><dl class="kv"><dt>Aplicativo</dt><dd>2.0' +
    (cb ? ' · build ' + cb : ' · navegador') +
    '</dd><dt>Interface</dt><dd>' +
    esc(curUi() || '—') +
    (SY.otaReady ? ' → ' + esc(SY.otaReady) : SY.uiNew ? ' → ' + esc(SY.uiNew) : '') +
    '</dd>' +
    (adm
      ? '<dt>Serviços</dt><dd>' +
        (m ? esc(m.server.version || '') + ' · API ' + m.server.api : '—') +
        '</dd><dt>Conteúdo</dt><dd>' +
        (m ? esc(m.content.version) : '—') +
        '</dd><dt>Configuração</dt><dd>' +
        (m ? 'v' + m.config.version : '—') +
        '</dd>'
      : '') +
    '</dl></div>';
  return (
    h +
    main +
    net +
    vs +
    (cb && canAuto()
      ? '<div class="panel" style="margin-top:12px;padding-top:2px;padding-bottom:2px">' + sw('Atualizar sozinho (recomendado)', 'autoupd') + '</div>'
      : '')
  );
}
/* ---- servidor oficial nas configurações ---- */
function srvBox() {
  if (!wsIsAdmin()) return '';
  if (!isLocal())
    return (
      '<div class="row" style="margin-top:8px"><span><b>Servidor oficial</b><span class="note" style="display:block;margin:2px 0 0">' +
      esc(
        base()
          .replace(/^https:\/\//, '')
          .split('/')[0],
      ) +
      '</span></span><span class="note" style="margin:0"><span class="sd ' +
      (S.srvOk ? 'on' : '') +
      '"></span> ' +
      (S.srvOk ? 'Conectado' : SY.offline ? 'Sem internet' : 'Sem conexão') +
      '</span></div>'
    );
  return (
    '<label class="f" for="srvUrl" style="margin-top:8px">Endereço do servidor</label><input class="in" id="srvUrl" value="' +
    esc(S.server) +
    '" placeholder="https://seu-servidor.com (vazio usa este site)" autocapitalize="off" autocomplete="off" inputmode="url">' +
    '<div class="row" style="margin-top:10px"><span class="note" style="margin:0"><span class="sd ' +
    (S.srvOk ? 'on' : '') +
    '"></span> ' +
    (S.srvOk ? 'Servidor conectado' : 'Sem conexão') +
    '</span><button class="btn ghost sm" data-a="srvsave">Salvar e testar</button></div>'
  );
}
/* ---- dados salvos para quando faltar internet ---- */
function cacheSave() {
  if (!on()) return;
  try {
    var o = { u: S.user.id, t: Date.now(), games: S.rgames, posts: S.rposts, friends: S.rfriends, upd: S.rupd, cats: S.srvCats },
      j = JSON.stringify(o);
    if (j.length > 2e6) {
      o.games = S.rgames.map(function (g) {
        var c = Object.assign({}, g);
        delete c.cover;
        return c;
      });
      j = JSON.stringify(o);
    }
    localStorage.setItem('gp_cache', j);
  } catch (e) {
    try {
      localStorage.removeItem('gp_cache');
    } catch (e2) {}
  }
}
function cacheLoad() {
  try {
    var o = JSON.parse(localStorage.getItem('gp_cache') || 'null');
    if (!o || !S.user || o.u !== S.user.id) return false;
    S.rgames = o.games || [];
    S.rposts = o.posts || [];
    S.rfriends = o.friends || [];
    S.rupd = o.upd || [];
    S.srvCats = o.cats || null;
    S.cacheAt = o.t;
    return true;
  } catch (e) {
    return false;
  }
}
function offBar() {
  if (!(SY.offline || (!S.srvOk && SY.fails > 0))) return '';
  return (
    '<div class="warnbar off">' +
    ic('alert') +
    '<div><b>' +
    (SY.offline ? 'Sem internet' : 'Servidor indisponível') +
    '</b>Mostrando os dados salvos' +
    (S.cacheAt ? ' (' + ago(S.cacheAt) + ')' : '') +
    '. Tentando reconectar sozinho.</div></div>'
  );
}
window.addEventListener('online', function () {
  SY.fails = 0;
  syncRun(false);
});
window.addEventListener('offline', function () {
  SY.offline = true;
  render(true);
});
document.addEventListener('visibilitychange', function () {
  if (document.hidden) return;
  if (Date.now() - SY.at > 5 * 6e4) syncRun(false);
  if (SY.otaReady && Date.now() - (SY.otaHide || Date.now()) > 3e4) otaApplyNow();
});
document.addEventListener('visibilitychange', function () {
  if (document.hidden) SY.otaHide = Date.now();
});
function syncBoot() {
  otaBoot();
  setTimeout(function () {
    syncRun(false);
  }, 1200);
}
