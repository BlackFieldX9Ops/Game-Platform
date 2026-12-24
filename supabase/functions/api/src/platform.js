// Plataforma: identidade, banner da Início, regras, configurações do painel, formatação protegida e lançamento.
import { get, run, tx } from './db.js';
import { env } from './env.js';
import { bad, wrap, wrapIO } from './http.js';
import { FIELDS, GROUPS, delSetting, save, setSetting, setting, val, values } from './config.js';
import { adminOnly, auth, logAct, logNow } from './ctx.js';
import { CATS } from './notifications.js';
import { runBackup } from './backups.js';
import { confirmCheck } from './staff-confirm.js';
import { checkPassword, clearLimit, limit, randomHex } from './security-core.js';
import { dropMedia, saveMedia } from './storage.js';
import { isMediaUrl } from './storage-url.js';

export const RULES_DEF = {
  intro:
    'Estas regras valem para todo mundo que usa o Game Platform. Quem quebrar as regras pode ter jogos removidos, a conta suspensa ou banida.',
  sections: [
    {
      title: 'Respeito entre jogadores',
      body: 'Trate todos com respeito. Não é permitido assediar, ameaçar, humilhar ou discriminar ninguém no chat, no feed, nas comunidades ou nos comentários dos jogos.',
    },
    {
      title: 'Conteúdo dos jogos',
      body: 'Publique só jogos que você criou ou tem permissão para usar. É proibido conteúdo sexual, violência explícita gratuita, apologia ao ódio, golpes e qualquer coisa ilegal. Jogos não podem coletar dados dos jogadores nem tentar sair da área onde rodam.',
    },
    {
      title: 'Contas e segurança',
      body: 'Cada pessoa usa a própria conta e não compartilha a senha. Não tente invadir contas, burlar o sistema de moedas ou usar bugs para ganhar vantagem. A equipe pode pedir comprovação em caso de suspeita.',
    },
    {
      title: 'Compras e moedas',
      body: 'Moedas e planos são digitais e ficam ligados à sua conta. Pedidos de estorno são analisados pela equipe caso a caso. Pagamentos só são entregues depois de confirmados.',
    },
    {
      title: 'Denúncias e moderação',
      body: 'Use o botão de denúncia para avisar a equipe sobre abusos. Denúncias falsas repetidas também podem gerar punição. Decisões da moderação ficam registradas.',
    },
    {
      title: 'Privacidade',
      body: 'Guardamos apenas o necessário para o app funcionar: nome, e-mail, progresso, compras e mensagens. Você pode pedir a exclusão da sua conta à equipe.',
    },
  ],
  devices: [
    {
      name: 'Android',
      req: 'Android 7.0 (Nougat) ou mais novo',
      rec: 'Android 10 ou mais novo',
      note: 'Aparelhos com Android 6 ou menos não conseguem instalar o app. Use o site no navegador.',
    },
    {
      name: 'Memória (RAM)',
      req: '2 GB',
      rec: '4 GB ou mais',
      note: 'Jogos 3D pedem mais memória. Com pouca RAM, feche outros apps antes de jogar.',
    },
    { name: 'Espaço livre', req: '150 MB', rec: '500 MB ou mais', note: 'Para o app, atualizações e saves.' },
    {
      name: 'WebView do Android',
      req: 'Atualizado pela Play Store (Chrome 100 ou mais novo)',
      rec: 'Sempre atualizado',
      note: 'Os jogos rodam no WebView do sistema. Se um jogo não abre, atualize o "Android System WebView".',
    },
    {
      name: 'Internet',
      req: 'Necessária para entrar, Loja, Chat e salvar progresso',
      rec: 'Wi-Fi ou 4G estável',
      note: 'Sem internet o app abre com o que já foi carregado e avisa que está offline.',
    },
    {
      name: 'Computador / navegador',
      req: 'Chrome, Edge ou Firefox atualizados',
      rec: 'Chrome ou Edge',
      note: 'O painel de gestão é para telas largas (a partir de 1000 px).',
    },
  ],
};
export const BANNERS_DEF = { auto: 6, slides: [] };
export const PLATFORM_DEF = {
  name: 'Game Platform',
  tagline: 'Jogue. Crie. Compartilhe.',
  supportEmail: '',
  termsUrl: '',
  privacyUrl: '',
  welcome: '',
};

const kv = (k, def) => ({ ...def, ...setting(k, {}) });
const put = setSetting;

export function mountPlatform(app) {
  const txt = (v, max) =>
    String(v ?? '')
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
      .trim()
      .slice(0, max);
  const url = (v, nm) => {
    const t = txt(v, 200);
    if (t && !/^https:\/\/[^\s]+$/.test(t)) bad(nm + ' deve começar com https://');
    return t;
  };

  // ---------- identidade e regras (públicas para leitura) ----------
  app.get('/api/platform', async (_req, res) =>
    res.json({
      platform: kv('platform', PLATFORM_DEF),
      launched: !!launched(),
      notice: val('homeNotice'),
      appSig: val('appSig'),
      feat: { chat: !!val('featChat'), missions: !!val('featMissions'), shortcuts: !!val('featShortcuts') },
    }),
  );
  // ---------- banner de boas-vindas (carrossel da Início) ----------
  const BN_MAX = 8,
    BN_IMG_MAX = 700_000;
  const BN_TABS = ['home', 'store', 'library', 'chat', 'profile', 'studio'];
  const bnBtn = (b, nm) => {
    const act = ['none', 'playnow', 'studio', 'game', 'tab', 'url'].includes(b && b.act) ? b.act : 'none';
    if (act === 'none') return { act: 'none', label: '', val: '' };
    const label = txt(b.label, 24);
    if (!label) bad(nm + ': escreva o texto do botão');
    let val = '';
    if (act === 'game') {
      val = txt(b.val, 12);
      if (!/^\d+$/.test(val)) bad(nm + ': escolha um jogo válido');
    }
    if (act === 'tab') {
      val = txt(b.val, 12);
      if (!BN_TABS.includes(val)) bad(nm + ': aba inválida');
    }
    if (act === 'url') val = url(b.val, nm + ': o link');
    if (act === 'url' && !val) bad(nm + ': informe o link');
    return { act, label, val };
  };
  const bnPublic = (s, adm) => ({ id: s.id, title: s.title, text: s.text, on: s.on !== false, b1: s.b1, b2: s.b2, image: s.img || '' });
  app.get('/api/banners', (_req, res) => {
    const d = kv('banners', BANNERS_DEF);
    res.set('Cache-Control', 'no-cache').json({ auto: d.auto, slides: (d.slides || []).filter(s => s.on !== false).map(s => bnPublic(s)) });
  });
  app.get('/api/admin/banners', auth, adminOnly, (_req, res) => {
    const d = kv('banners', BANNERS_DEF);
    res.json({ auto: d.auto, slides: (d.slides || []).map(s => bnPublic(s)), max: BN_MAX });
  });
  app.put(
    '/api/admin/banners',
    auth,
    adminOnly,
    wrap(async (req, res) => {
      const b = req.body || {},
        cur = kv('banners', BANNERS_DEF),
        old = {};
      (cur.slides || []).forEach(s => {
        old[s.id] = s;
      });
      if (!Array.isArray(b.slides) || b.slides.length > BN_MAX) bad('Use até ' + BN_MAX + ' slides');
      const auto = Math.max(0, Math.min(30, parseInt(b.auto, 10) || 0));
      const slides = [];
      for (const [i, x] of b.slides.entries()) {
        const nm = 'Slide ' + (i + 1);
        if (!x || typeof x !== 'object') bad(nm + ' inválido');
        const prev = x.id && old[x.id];
        const id = prev ? prev.id : randomHex(4);
        let img = '';
        if (typeof x.image === 'string' && x.image.startsWith('data:'))
          img = await saveMedia('home', x.image, {
            max: BN_IMG_MAX,
            msg: nm + ': imagem inválida ou pesada demais (use JPG, PNG, WebP ou GIF de até 500 KB)',
          });
        else if (prev && prev.img && (x.image === 'keep' || isMediaUrl(x.image))) img = prev.img;
        const title = txt(x.title, 60),
          text = txt(x.text, 140);
        if (!title && !img) bad(nm + ': escreva um título ou escolha uma imagem');
        slides.push({ id, title, text, on: x.on !== false, b1: bnBtn(x.b1, nm + ', botão 1'), b2: bnBtn(x.b2, nm + ', botão 2'), img });
      }
      await put('banners', { auto, slides });
      await dropMedia(...(cur.slides || []).map(s => s.img).filter(m => m && !slides.some(s => s.img === m)));
      await logAct(req, 'Banner de boas-vindas alterado', slides.length + ' slide(s), giro de ' + auto + 's');
      res.json({ ok: true, auto, slides: slides.map(s => bnPublic(s)) });
    }),
  );

  app.get('/api/rules', (_req, res) => {
    const r = kv('rules', RULES_DEF);
    res.json({ rules: { intro: r.intro, sections: r.sections, devices: r.devices, updated_at: r.updated_at || null } });
  });
  app.get('/api/admin/platform', auth, adminOnly, (_req, res) =>
    res.json({ platform: kv('platform', PLATFORM_DEF), rules: kv('rules', RULES_DEF), defaults: { rules: RULES_DEF } }),
  );
  app.post(
    '/api/admin/platform',
    auth,
    adminOnly,
    wrap(async (req, res) => {
      const b = req.body || {},
        cur = kv('platform', PLATFORM_DEF),
        next = { ...cur },
        notes = [];
      const set = (f, v, nm) => {
        if (v !== cur[f]) {
          next[f] = v;
          notes.push(nm);
        }
      };
      if (b.name !== undefined) {
        const n = txt(b.name, 40);
        if (n.length < 2) bad('Nome da plataforma muito curto');
        set('name', n, 'nome');
      }
      if (b.tagline !== undefined) set('tagline', txt(b.tagline, 80), 'frase');
      if (b.supportEmail !== undefined) {
        const e = txt(b.supportEmail, 120);
        if (e && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) bad('E-mail de suporte inválido');
        set('supportEmail', e, 'e-mail de suporte');
      }
      if (b.termsUrl !== undefined) set('termsUrl', url(b.termsUrl, 'O link dos termos'), 'link dos termos');
      if (b.privacyUrl !== undefined) set('privacyUrl', url(b.privacyUrl, 'O link da privacidade'), 'link da privacidade');
      if (b.welcome !== undefined) set('welcome', txt(b.welcome, 300), 'mensagem de boas-vindas');
      if (!notes.length) return res.json({ ok: true, unchanged: true, platform: cur });
      await put('platform', next);
      await logAct(req, 'Configurações gerais alteradas', notes.join(' · '));
      res.json({ ok: true, platform: next });
    }),
  );
  app.post(
    '/api/admin/rules',
    auth,
    adminOnly,
    wrap(async (req, res) => {
      const b = req.body || {};
      if (b.reset) {
        await delSetting('rules');
        await logAct(req, 'Regras de uso restauradas ao padrão', '');
        return res.json({ ok: true, rules: kv('rules', RULES_DEF) });
      }
      if (!Array.isArray(b.sections) || b.sections.length > 20) bad('Regras inválidas (até 20 blocos)');
      if (!Array.isArray(b.devices) || b.devices.length > 20) bad('Lista de aparelhos inválida (até 20 linhas)');
      const sections = b.sections.map(s => ({ title: txt(s && s.title, 60), body: txt(s && s.body, 1200) })).filter(s => s.title && s.body);
      const devices = b.devices
        .map(d => ({ name: txt(d && d.name, 40), req: txt(d && d.req, 100), rec: txt(d && d.rec, 100), note: txt(d && d.note, 240) }))
        .filter(d => d.name && d.req);
      if (!sections.length) bad('Escreva pelo menos uma regra');
      const next = { intro: txt(b.intro, 400), sections, devices, updated_at: new Date().toISOString() };
      await put('rules', next);
      await logAct(req, 'Regras de uso e aparelhos editados', `${sections.length} regra(s) · ${devices.length} requisito(s)`);
      res.json({ ok: true, rules: next });
    }),
  );

  // ---------- configurações do administrador (cadastro único, desenhado pelo painel) ----------
  app.get('/api/admin/config', auth, adminOnly, (_req, res) =>
    res.json({
      groups: GROUPS,
      fields: FIELDS,
      values: values(),
      cats: Object.fromEntries(Object.entries(CATS).map(([k, v]) => [k, { name: v.name, locked: !!v.locked }])),
    }),
  );
  app.post(
    '/api/admin/config',
    auth,
    adminOnly,
    wrap(async (req, res) => {
      const notes = await save(req.body || {}, CATS);
      if (!notes.length) return res.json({ ok: true, unchanged: true, values: values() });
      await logAct(req, 'Configurações alteradas', notes.join(' · ').slice(0, 480));
      res.json({ ok: true, values: values() });
    }),
  );

  // ---------- lançamento global e formatação ----------
  const launched = () => setting('launched');
  const SCOPES = {
    sales: {
      name: 'Compras e vendas',
      desc: 'Vendas, pedidos, jogos comprados e usos de cupom (o contador dos cupons volta a zero).',
      tables: ['sales', 'orders', 'purchases', 'coupon_uses'],
      extra: async () => await run('UPDATE coupons SET used = 0'),
    },
    wallet: {
      name: 'Moedas, skins e planos dos jogadores',
      desc: 'Saldo de moedas, extrato, skins compradas e planos Studio e Premium dos jogadores (administradores mantêm o acesso).',
      tables: ['coin_log', 'user_items'],
      extra: async () => {
        await run('UPDATE users SET coins = 0, frame = NULL, banner = NULL, title = NULL, ncolor = NULL, theme = NULL, bubble = NULL');
        await run("UPDATE users SET studio_until = NULL, premium_until = NULL WHERE role <> 'admin'");
      },
    },
    activity: {
      name: 'Atividade recente',
      desc: 'Jogadas, estatísticas diárias, avisos enviados, notificações, fila de push e mensagens globais.',
      tables: [
        'plays_daily',
        'game_plays',
        'notifications',
        'notif_reads',
        'notif_dismissed',
        'push_queue',
        'campaigns',
        'broadcasts',
        'app_events',
        'xp_daily',
        'scores',
      ],
    },
    audit: {
      name: 'Histórico da auditoria',
      desc: 'Apaga o registro de ações da equipe. Não recomendado: a própria formatação é registrada depois.',
      tables: ['logs'],
    },
  };
  const count = async t => (await get(`SELECT COUNT(*) AS n FROM ${t}`)).n;
  const preview = async () => {
    const out = {};
    for (const [k, s] of Object.entries(SCOPES)) {
      let rows = 0;
      for (const t of s.tables) rows += await count(t);
      if (k === 'wallet' && (await get('SELECT COALESCE(SUM(coins), 0) AS n FROM users')).n > 0) rows++;
      out[k] = { name: s.name, desc: s.desc, rows };
    }
    return out;
  };
  // cinco erros seguidos bloqueiam as ações protegidas por 15 minutos
  const LOCK = Number(env.ADMINX_LOCK_MS) || 15 * 60_000,
    lockKey = req => 'danger:' + req.user.id;
  const guard = async req => {
    const f = await get('SELECT * FROM rate_limits WHERE key = ?', lockKey(req));
    if (f && f.reset_at > Date.now() && f.n >= 5) bad('Muitas tentativas erradas. Aguarde 15 minutos.', 429);
  };
  const wrong = async (req, why) => {
    await limit(lockKey(req), 1e9, LOCK);
    await logNow(req, 'Tentativa de ação protegida falhou', why);
    bad(why, 403);
  };
  const checkPass = async (req, pass) => {
    const u = await get('SELECT pass_hash FROM users WHERE id = ?', req.user.id);
    if (!u || !u.pass_hash) bad('Sua conta não tem senha. Defina uma senha em Recuperar senha antes de usar esta função.', 409);
    if (!(await checkPassword(pass, u.pass_hash))) await wrong(req, 'Senha incorreta');
  };

  app.get('/api/admin/reset', auth, adminOnly, async (_req, res) =>
    res.json({ launched: launched(), scopes: await preview(), phrase: 'FORMATAR TUDO' }),
  );
  app.post(
    '/api/admin/reset',
    auth,
    adminOnly,
    wrapIO(async (req, res) => {
      await guard(req);
      const b = req.body || {};
      const L = launched();
      if (L)
        bad(
          'A formatação está desativada: a plataforma foi lançada em ' +
            String(L.at || '')
              .slice(0, 10)
              .split('-')
              .reverse()
              .join('/') +
            '.',
          423,
        );
      const scopes = Array.isArray(b.scopes) ? [...new Set(b.scopes.map(String))].filter(k => SCOPES[k]) : [];
      if (!scopes.length) bad('Escolha o que será apagado');
      await checkPass(req, b.password);
      if (String(b.phrase || '').trim() !== 'FORMATAR TUDO') await wrong(req, 'Digite exatamente: FORMATAR TUDO');
      await confirmCheck(req);
      const backup = await runBackup(true);
      if (!backup) bad('Não consegui fazer o backup. Nada foi apagado.', 500);
      const removed = {};
      await tx(async () => {
        for (const k of scopes) {
          for (const t of SCOPES[k].tables) {
            removed[t] = await count(t);
            await run(`DELETE FROM ${t}`);
          }
          if (SCOPES[k].extra) await SCOPES[k].extra();
        }
      });
      await clearLimit(lockKey(req));
      await logAct(req, 'Dados formatados', `${scopes.map(k => SCOPES[k].name).join(', ')} · backup ${backup}`);
      res.json({ ok: true, backup, removed, scopes: await preview() });
    }),
  );
  app.post(
    '/api/admin/launch',
    auth,
    adminOnly,
    wrap(async (req, res) => {
      await guard(req);
      if (launched()) bad('A plataforma já foi marcada como lançada.', 409);
      const b = req.body || {};
      await checkPass(req, b.password);
      if (String(b.phrase || '').trim() !== 'LANÇAR') await wrong(req, 'Digite exatamente: LANÇAR');
      await confirmCheck(req);
      const at = new Date().toISOString();
      await put('launched', { at, by: req.user.name });
      await logAct(req, 'Plataforma lançada (formatação desativada para sempre)', '');
      res.json({ ok: true, launched: { at, by: req.user.name } });
    }),
  );
}
