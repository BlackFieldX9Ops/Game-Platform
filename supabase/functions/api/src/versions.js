// Versões: manifesto do app, interface remota (publicada com o site), APK do GitHub e configuração remota.
import { all, get, run } from './db.js';
import { API_URL, PROD, REPO as GH, WEB_URL, env } from './env.js';
import { bad, int, parseJ, wrap, wrapIO } from './http.js';
import { setSetting, setting } from './config.js';
import { adminOnly, auth, logAct, softAuth } from './ctx.js';
import { notifyUpdate } from './notifications.js';
import { confirmCheck } from './staff-confirm.js';
import { limiter, sha256 } from './security-core.js';

export const VERSION = '2.0.0';
const GHAPI = env.GH_API_BASE || 'https://api.github.com';
const KINDS = ['check', 'download', 'installed', 'failed', 'ota', 'ota_fail', 'ota_rollback', 'offline'];
const DEF_CONFIG = { pollMinutes: 30, shortcuts: ['store', 'lib', 'missions', 'ach'], uiScaleMax: 140 };
const HOSTS =
  /^(github\.com|objects\.githubusercontent\.com|release-assets\.githubusercontent\.com|github-releases\.githubusercontent\.com)$/;
const cfg = () => ({ ...DEF_CONFIG, ...setting('app_config', {}) });
const cfgVer = () => Number(setting('app_cfg_ver', 1)) || 1;

// O build do site publica ui.json com versão, tamanho e SHA-256 da interface.
let uiCache = { at: 0, v: null };
async function uiInfo() {
  if (Date.now() - uiCache.at < (PROD ? 60_000 : 400)) return uiCache.v;
  try {
    const j = await (await fetch(`${WEB_URL}/ui.json`, { signal: AbortSignal.timeout(4000) })).json();
    uiCache = {
      at: Date.now(),
      v: /^[0-9a-f]{64}$/.test(j.sha256)
        ? { version: String(j.version), sha256: j.sha256, size: Number(j.size) || 0, url: `${WEB_URL}/${j.file || 'app.html'}` }
        : null,
    };
  } catch {
    uiCache = { at: Date.now() - 45_000, v: uiCache.v };
  }
  return uiCache.v;
}
const contentVersion = async () => {
  const g = await get(
    "SELECT COUNT(*) AS n, COALESCE(MAX(updated_at)::text,'') AS u FROM games WHERE status = 'published' AND visibility = 'public'",
  );
  const cat = setting('categories', ''),
    pr = setting('price_ov', '');
  return sha256(`${g.n}|${g.u}|${JSON.stringify(cat)}|${JSON.stringify(pr)}|${cfgVer()}`).slice(0, 12);
};
const shape = r =>
  !r
    ? null
    : {
        id: r.id,
        build: r.build,
        name: r.name,
        platform: r.platform,
        notes: r.notes,
        fixes: parseJ(r.fixes, []),
        mandatory: !!r.mandatory,
        url: r.url,
        sha256: r.sha256,
        size: r.size,
        active: !!r.active,
        actor: r.actor,
        created_at: r.created_at,
      };
const latestFor = async platform =>
  shape(await get('SELECT * FROM app_versions WHERE platform = ? AND active = 1 ORDER BY build DESC LIMIT 1', platform));

async function fromGithub() {
  const r = await fetch(`${GHAPI}/repos/${GH}/releases/tags/apk-latest`, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'GamePlatformServer' },
  });
  if (!r.ok) bad('Não consegui ler a versão no GitHub (' + r.status + ')', 502);
  const j = await r.json(),
    m = /build\s*[:=]?\s*(\d+)/i.exec(j.body || '') || /(\d+)/.exec(j.name || ''),
    a = (j.assets || []).find(x => /\.apk$/i.test(x.name));
  if (!m || !a) bad('A versão do GitHub não tem número de build ou APK', 502);
  let sha = String(a.digest || '').replace(/^sha256:/, '');
  if (!/^[0-9a-f]{64}$/i.test(sha)) {
    const d = await fetch(a.browser_download_url, { headers: { 'User-Agent': 'GamePlatformServer' } });
    if (!d.ok) bad('Não consegui baixar o APK para conferir (' + d.status + ')', 502);
    sha = sha256(Buffer.from(await d.arrayBuffer()));
  }
  return {
    build: Number(m[1]),
    name: '2.0.' + m[1],
    url: a.browser_download_url,
    sha256: sha.toLowerCase(),
    size: a.size || 0,
    notes: String(j.body || '').slice(0, 400),
  };
}
function checkUrl(u) {
  let x;
  try {
    x = new URL(u);
  } catch {
    bad('Endereço do APK inválido');
  }
  const own = (() => {
    try {
      return new URL(WEB_URL).host;
    } catch {
      return '';
    }
  })();
  if (x.protocol !== 'https:' || !(HITS_OK(x.host) || x.host === own)) bad('O APK precisa ficar no GitHub ou no servidor oficial (https)');
}
const HITS_OK = h => HOSTS.test(h) || (env.TEST_HOSTS === '1' && /^localhost(:\d+)?$/.test(h));
async function upsert(req, v) {
  const build = Number(v.build);
  if (!Number.isInteger(build) || build < 1 || build > 9_999_999) bad('Número de build inválido');
  const url = String(v.url || '');
  if (url) checkUrl(url);
  const sha = String(v.sha256 || '').toLowerCase();
  if (url && !/^[0-9a-f]{64}$/.test(sha)) bad('SHA-256 do APK é obrigatório (64 caracteres)');
  const name = String(v.name || '2.0.' + build)
      .trim()
      .slice(0, 24),
    notes = String(v.notes || '')
      .trim()
      .slice(0, 600);
  const fixes = (Array.isArray(v.fixes) ? v.fixes : String(v.fixes || '').split('\n'))
    .map(x => String(x).trim())
    .filter(Boolean)
    .slice(0, 12)
    .map(x => x.slice(0, 140));
  const platform = v.platform === 'linux' ? 'linux' : 'android',
    old = await get('SELECT id FROM app_versions WHERE platform = ? AND build = ?', platform, build);
  if (old)
    await run(
      'UPDATE app_versions SET name=?, notes=?, fixes=?, mandatory=?, url=?, sha256=?, size=?, active=1, actor=? WHERE id=?',
      name,
      notes,
      JSON.stringify(fixes),
      v.mandatory ? 1 : 0,
      url,
      sha,
      Number(v.size) || 0,
      req.user.name,
      old.id,
    );
  else
    await run(
      'INSERT INTO app_versions (build, name, platform, notes, fixes, mandatory, url, sha256, size, actor) VALUES (?,?,?,?,?,?,?,?,?,?)',
      build,
      name,
      platform,
      notes,
      JSON.stringify(fixes),
      v.mandatory ? 1 : 0,
      url,
      sha,
      Number(v.size) || 0,
      req.user.name,
    );
  await logAct(
    req,
    old ? 'Versão do app atualizada' : 'Versão do app publicada',
    `build ${build} (${name})${v.mandatory ? ' · obrigatória' : ''}`,
  );
  return build;
}
// Sincronização automática com o GitHub: a cada build nova o APK muda (e o SHA-256 também), então o servidor
// mantém a versão publicada igual à do GitHub sozinho. Sem isso o app recusa instalar (o SHA não confere).
const autoState = { at: 0, ok: null, build: 0, err: '' };
export async function autoSync() {
  if (setting('app_auto_sync', '1') === '0') return autoState;
  autoState.at = Date.now();
  try {
    const v = await fromGithub();
    const cur = await get("SELECT * FROM app_versions WHERE platform = 'android' AND build = ?", v.build);
    if (cur && cur.sha256 === v.sha256 && cur.url === v.url && cur.active) {
      autoState.ok = true;
      autoState.build = v.build;
      autoState.err = '';
      return autoState;
    }
    const req = { user: { id: null, name: 'Servidor (automático)', role: 'admin' }, ip: '' };
    await upsert(req, {
      ...v,
      notes: (cur && cur.notes) || v.notes || '',
      fixes: (cur && parseJ(cur.fixes, [])) || [],
      mandatory: cur ? !!cur.mandatory : false,
    });
    autoState.ok = true;
    autoState.build = v.build;
    autoState.err = '';
  } catch (e) {
    autoState.ok = false;
    autoState.err = String((e && e.message) || e).slice(0, 160);
  }
  return autoState;
}

export function mountVersions(app) {
  app.get('/api/app/manifest', async (req, res) => {
    const platform = req.query.platform === 'linux' ? 'linux' : 'android',
      build = Number(req.query.build) || 0;
    const latest = await latestFor(platform),
      minBuild = Math.max(Number(setting('app_min_build', 0)) || 0, 0);
    const ui = await uiInfo(),
      ota = setting('app_ui_ota', '1') !== '0';
    const forced = !!build && !!((minBuild > 0 && build < minBuild) || (latest && latest.mandatory && build < latest.build));
    res.set('Cache-Control', 'no-store').json({
      ok: true,
      time: Date.now(),
      server: { name: 'Game Platform', version: VERSION, api: 1, official: API_URL },
      app: { latest, minBuild, update: !!(latest && build && latest.build > build), mandatory: forced },
      ui: ui
        ? {
            version: ui.version,
            sha256: ui.sha256,
            size: ui.size,
            url: ui.url,
            ota,
            minNative: Number(setting('app_ui_min_native', 0)) || 0,
          }
        : null,
      content: { version: await contentVersion() },
      config: { version: cfgVer(), ...cfg() },
    });
  });
  app.post('/api/app/event', softAuth, limiter('appevent', 30, 60_000, 'Muitos eventos'), async (req, res) => {
    const ip = req.ip || '';
    const b = req.body || {};
    if (!KINDS.includes(b.kind)) return res.status(400).json({ error: 'Evento inválido' });
    await run(
      'INSERT INTO app_events (kind, platform, from_build, to_build, ui, ok, detail, user_id, ip) VALUES (?,?,?,?,?,?,?,?,?)',
      b.kind,
      String(b.platform || '').slice(0, 12),
      Number(b.from) || 0,
      Number(b.to) || 0,
      String(b.ui || '').slice(0, 24),
      b.ok === false ? 0 : 1,
      String(b.detail || '').slice(0, 160),
      req.user ? req.user.id : null,
      ip.slice(0, 45),
    );
    res.json({ ok: true });
  });

  // ---- painel: versões, configuração e histórico ----
  app.get('/api/admin/versions', auth, adminOnly, async (_req, res) => {
    const ui = await uiInfo();
    res.json({
      versions: (await all('SELECT * FROM app_versions ORDER BY build DESC, id DESC LIMIT 60')).map(shape),
      settings: {
        minBuild: Number(setting('app_min_build', 0)) || 0,
        uiOta: setting('app_ui_ota', '1') !== '0',
        uiMinNative: Number(setting('app_ui_min_native', 0)) || 0,
        config: cfg(),
        configVersion: cfgVer(),
      },
      ui,
      content: await contentVersion(),
      server: VERSION,
      events: await all(
        'SELECT e.id, e.kind, e.platform, e.from_build, e.to_build, e.ui, e.ok, e.detail, e.created_at, u.name AS user FROM app_events e LEFT JOIN users u ON u.id = e.user_id ORDER BY e.id DESC LIMIT 80',
      ),
      stats: await all("SELECT kind, ok, COUNT(*) AS n FROM app_events WHERE created_at >= now() - interval '7 days' GROUP BY kind, ok"),
      builds: await all(
        "SELECT from_build AS build, COUNT(*) AS n FROM app_events WHERE kind = 'check' AND from_build > 0 AND created_at >= now() - interval '7 days' GROUP BY from_build ORDER BY n DESC LIMIT 8",
      ),
    });
  });
  app.post(
    '/api/admin/versions',
    auth,
    adminOnly,
    wrap(async (req, res) => {
      await confirmCheck(req);
      const build = await upsert(req, req.body || {});
      if (req.body.notify) await notifyUpdate(req.body.name || '2.0.' + build, String(req.body.notes || '').slice(0, 120));
      res.json({ ok: true, build });
    }),
  );
  app.post(
    '/api/admin/versions/sync',
    auth,
    adminOnly,
    wrapIO(async (req, res) => {
      await confirmCheck(req);
      const v = await fromGithub();
      const old = await get("SELECT * FROM app_versions WHERE platform = 'android' AND build = ?", v.build);
      const build = await upsert(req, {
        ...v,
        notes: (req.body && req.body.notes) || (old && old.notes) || '',
        fixes: (req.body && req.body.fixes) || (old && parseJ(old.fixes, [])) || [],
        mandatory: req.body && req.body.mandatory !== undefined ? req.body.mandatory : old && old.mandatory,
      });
      if (req.body && req.body.notify) await notifyUpdate(v.name, String((req.body && req.body.notes) || '').slice(0, 120));
      res.json({ ok: true, build, sha256: v.sha256 });
    }),
  );
  app.post(
    '/api/admin/versions/:id/toggle',
    auth,
    adminOnly,
    wrap(async (req, res) => {
      await confirmCheck(req);
      const r = await get('SELECT * FROM app_versions WHERE id = ?', int(req.params.id, 'id'));
      if (!r) bad('Versão não encontrada', 404);
      await run('UPDATE app_versions SET active = ? WHERE id = ?', r.active ? 0 : 1, r.id);
      await logAct(req, r.active ? 'Versão retirada' : 'Versão reativada', `build ${r.build}`);
      res.json({ ok: true, active: !r.active });
    }),
  );
  app.post(
    '/api/admin/versions/:id/mandatory',
    auth,
    adminOnly,
    wrap(async (req, res) => {
      await confirmCheck(req);
      const r = await get('SELECT * FROM app_versions WHERE id = ?', int(req.params.id, 'id'));
      if (!r) bad('Versão não encontrada', 404);
      await run('UPDATE app_versions SET mandatory = ? WHERE id = ?', r.mandatory ? 0 : 1, r.id);
      await logAct(req, r.mandatory ? 'Atualização opcional' : 'Atualização obrigatória', `build ${r.build}`);
      res.json({ ok: true, mandatory: !r.mandatory });
    }),
  );
  app.post(
    '/api/admin/app-settings',
    auth,
    adminOnly,
    wrap(async (req, res) => {
      await confirmCheck(req);
      const b = req.body || {},
        out = [];
      if (b.minBuild !== undefined) {
        const n = Number(b.minBuild);
        if (!Number.isInteger(n) || n < 0 || n > 9_999_999) bad('Build mínima inválida');
        await setSetting('app_min_build', n);
        out.push('build mínima ' + n);
      }
      if (b.uiOta !== undefined) {
        await setSetting('app_ui_ota', b.uiOta ? '1' : '0');
        out.push('interface remota ' + (b.uiOta ? 'ligada' : 'desligada'));
      }
      if (b.uiMinNative !== undefined) {
        const n = Number(b.uiMinNative);
        if (!Number.isInteger(n) || n < 0) bad('Build nativa mínima inválida');
        await setSetting('app_ui_min_native', n);
        out.push('interface exige APK ' + n);
      }
      if (b.config && typeof b.config === 'object') {
        const cur = cfg(),
          nx = { ...cur };
        if (b.config.pollMinutes !== undefined) {
          const n = Number(b.config.pollMinutes);
          if (!Number.isInteger(n) || n < 5 || n > 720) bad('Verificação a cada 5 a 720 minutos');
          nx.pollMinutes = n;
        }
        if (Array.isArray(b.config.shortcuts))
          nx.shortcuts = b.config.shortcuts
            .map(String)
            .filter(x => /^[a-z_]{2,16}$/.test(x))
            .slice(0, 8);
        if (b.config.uiScaleMax !== undefined) {
          const n = Number(b.config.uiScaleMax);
          if (!Number.isInteger(n) || n < 100 || n > 200) bad('Tamanho máximo de 100 a 200%');
          nx.uiScaleMax = n;
        }
        await setSetting('app_config', nx);
        await setSetting('app_cfg_ver', cfgVer() + 1);
        out.push('configuração remota v' + cfgVer());
      }
      if (!out.length) bad('Nada para alterar');
      await logAct(req, 'Configurações do app', out.join(' · '));
      res.json({ ok: true });
    }),
  );
  app.get('/api/admin/versions/auto', auth, adminOnly, (_req, res) =>
    res.json({ ...autoState, on: !(setting('app_auto_sync', '1') === '0') }),
  );
  app.post(
    '/api/admin/versions/auto',
    auth,
    adminOnly,
    wrapIO(async (req, res) => {
      const b = req.body || {};
      if (b.on !== undefined) {
        await setSetting('app_auto_sync', b.on ? '1' : '0');
        await logAct(req, 'Sincronização automática do APK', b.on ? 'ligada' : 'desligada');
      }
      if (b.now) await autoSync();
      res.json({ ...autoState, on: !(setting('app_auto_sync', '1') === '0') });
    }),
  );
}
