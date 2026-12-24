// Jogos: publicar, editar, listar, jogar, placar, avaliações, biblioteca, favoritos, denúncias e números do criador.
import crypto from 'node:crypto';
import { all, get, run } from './db.js';
import { PROD, env } from './env.js';
import { bad, int, parseJ, str, wrap } from './http.js';
import { badWord, delSetting, setSetting, setting, val } from './config.js';
import {
  GAME_COLS,
  addXp,
  adminOnly,
  alertAdmins,
  auth,
  canEdit,
  hasStudio,
  levelOf,
  loadGame,
  logAct,
  needsBuy,
  notify,
  shapeGame,
  softAuth,
} from './ctx.js';
import { gameUpdated, newGame } from './notifications.js';
import { pushAll } from './realtime.js';
import { analyze } from './scan.js';
import { itemName } from './skins.js';
import { PHOTO, dropMedia, remove, saveMedia, signedUrl, upload } from './storage.js';
import { isMediaUrl } from './storage-url.js';

const CATEGORIES = [
  'Aventura',
  'RPG',
  'Corrida',
  'Ação',
  'Estratégia',
  'Terror',
  'Plataforma',
  'Quebra-cabeça',
  'Battle Royale',
  'Tiro',
  'Luta',
  'Esportes',
  'Simulação',
  'Musical',
  'Educativo',
  'Engine HTML',
  'Engine',
  'Utilitário',
];
const KINDS = ['Jogo', 'Aplicativo', 'Engine', 'Ferramenta'];
const DIMS = ['2D', '3D', 'Misto'];
const AGES = ['Livre', '10+', '12+', '14+', '16+', '18+'];
const LIBS = ['three', 'phaser', 'p5', 'pixi'];
const MAX_CODE = 15_000_000; // cabe com folga na memória da função

const kinds = () => setting('kinds', KINDS);
export const categories = () => setting('categories', CATEGORIES);

function gameInput(b) {
  const title = str(b.title, 'Nome', 2, 40);
  const description = typeof b.description === 'string' ? b.description.trim().slice(0, 200) : '';
  if (!categories().includes(b.category)) bad('Categoria inválida');
  const age = b.age ?? 'Livre';
  if (!AGES.includes(age)) bad('Classificação inválida');
  if (!DIMS.includes(b.dim)) bad('A dimensão deve ser 2D, 3D ou Misto (2D e 3D)');
  const libs = Array.isArray(b.libs) ? b.libs : [];
  if (libs.some(l => !LIBS.includes(l))) bad('Biblioteca não suportada');
  if (typeof b.code !== 'string' || !b.code.trim()) bad('O código do jogo é obrigatório');
  if (b.code.length > MAX_CODE) bad('Código maior que 15 MB');
  const orientation = b.orientation === undefined ? 'auto' : b.orientation;
  if (!['auto', 'portrait', 'landscape'].includes(orientation)) bad('Orientação inválida');
  const tags = [
    ...new Set((Array.isArray(b.tags) ? b.tags : []).map(t => String(t).trim().toLowerCase().slice(0, 20)).filter(Boolean)),
  ].slice(0, 8);
  const version = b.version === undefined ? '1.0.0' : String(b.version).trim();
  if (!/^[0-9A-Za-z][0-9A-Za-z.+-]{0,11}$/.test(version)) bad('Versão inválida (ex.: 1.0.0)');
  const visibility = b.visibility === undefined ? 'public' : b.visibility;
  if (!['public', 'private', 'unlisted'].includes(visibility)) bad('Visibilidade inválida');
  const st = b.settings && typeof b.settings === 'object' ? b.settings : {};
  const settings = {
    fullscreen: st.fullscreen === 0 || st.fullscreen === false ? 0 : 1,
    saveProgress: st.saveProgress ? 1 : 0,
    monetization: ['free', 'ads', 'paid'].includes(st.monetization) ? st.monetization : 'free',
    controls: (Array.isArray(st.controls) ? st.controls : ['touch', 'keyboard']).filter(c => ['touch', 'keyboard', 'gamepad'].includes(c)),
    ext: [],
  };
  if (settings.monetization === 'paid') {
    const price = Math.round(Number(st.price));
    if (!(price >= 1 && price <= 9999)) bad('Jogo pago: informe o preço em moedas (1 a 9999)');
    settings.price = price;
  } else settings.price = 0;
  settings.early = st.early ? 1 : 0;
  {
    const kd = st.kind === undefined || st.kind === null || st.kind === '' ? kinds()[0] : String(st.kind);
    if (!kinds().includes(kd)) bad('Tipo de projeto inválido');
    settings.kind = kd;
  }
  settings.notes = typeof st.notes === 'string' ? st.notes.trim().slice(0, 300) : '';
  let extBytes = 0;
  for (const x of (Array.isArray(st.ext) ? st.ext : []).slice(0, 6)) {
    const n = typeof x?.n === 'string' ? x.n.trim().slice(0, 40) : '';
    if (!n) bad('Biblioteca externa sem nome');
    if (typeof x.u === 'string' && x.u) {
      if (!/^https:\/\/[^\s"'<>]{4,300}$/.test(x.u)) bad('Biblioteca externa: use um endereço https');
      settings.ext.push({ n, u: x.u });
    } else if (typeof x.c === 'string' && x.c) {
      extBytes += x.c.length;
      if (extBytes > 300_000) bad('Bibliotecas externas passam de 300 KB');
      settings.ext.push({ n, c: x.c });
    }
  }
  // Missões do criador: exclusivas deste jogo (o app só gera as padrão quando não há nenhuma).
  settings.missions = [];
  for (const [i, x] of (Array.isArray(st.missions) ? st.missions : []).slice(0, 8).entries()) {
    const t = typeof x?.t === 'string' ? x.t.trim().slice(0, 40) : '';
    if (t.length < 3) bad('Missão ' + (i + 1) + ': dê um nome com pelo menos 3 letras');
    const k = ['plays', 'minutes'].includes(x.k) ? x.k : 'plays';
    const goal = Math.round(Number(x.goal));
    if (!(goal >= 1 && goal <= (k === 'plays' ? 9999 : 6000))) bad('Missão ' + (i + 1) + ': meta inválida');
    const xp = Math.round(Number(x.xp));
    if (!(xp >= 5 && xp <= 500)) bad('Missão ' + (i + 1) + ': o XP vai de 5 a 500');
    const m = {
      id: /^[a-z0-9]{1,8}$/.test(x.id) ? x.id : 'm' + (i + 1),
      t,
      d: typeof x.d === 'string' ? x.d.trim().slice(0, 120) : '',
      k,
      goal,
      xp,
    };
    if (x.secret) {
      m.secret = 1;
      m.req = Math.min(999, Math.max(1, Math.round(Number(x.req)) || 5));
    }
    if (settings.missions.some(o => o.id === m.id)) m.id = 'm' + (i + 1) + 'x';
    settings.missions.push(m);
  }
  settings.req = analyze(b.code, libs, settings.ext);
  return {
    title,
    description,
    category: b.category,
    age,
    dim: b.dim,
    libs: JSON.stringify([...new Set(libs)]),
    orientation,
    tags: JSON.stringify(tags),
    version,
    visibility,
    settings: JSON.stringify(settings),
    ai: b.ai ? 1 : 0,
  };
}

const coverIn = async (b, cur) =>
  !('cover' in b) || isMediaUrl(b.cover)
    ? cur
    : b.cover
      ? saveMedia('covers', b.cover, { max: 200_000, msg: 'Capa inválida (use JPG, PNG ou WebP de até 150 KB)', types: PHOTO })
      : null;
async function saveCode(ownerId, code) {
  const bytes = Buffer.from(code, 'utf8');
  return { path: await upload('games', `${ownerId}/${crypto.randomUUID()}.html`, bytes, 'text/plain; charset=utf-8'), size: bytes.length };
}
// Apagar tira o jogo da plataforma inteira. Quem comprou continua com ele: o jogo fica guardado só para os compradores.
export async function removeGame(g) {
  if (await get('SELECT 1 AS x FROM purchases WHERE game_id = ? LIMIT 1', g.id)) {
    await run("UPDATE games SET status = 'removed', featured = 0 WHERE id = ?", g.id);
    await run('DELETE FROM library WHERE game_id = ? AND user_id NOT IN (SELECT user_id FROM purchases WHERE game_id = ?)', g.id, g.id);
    await run('DELETE FROM wishlist WHERE game_id = ?', g.id);
  } else {
    await run('DELETE FROM games WHERE id = ?', g.id);
    await remove('games', [g.code_path]);
    await dropMedia(g.cover);
  }
  pushAll({ type: 'games' });
}

export function mountGames(app) {
  // Lista da Loja. Ordenação: destaques primeiro, depois os mais jogados (ou os mais novos, melhores e em alta).
  const SORT = {
    popular: 'g.featured DESC, g.plays DESC, g.id DESC',
    new: 'g.id DESC',
    rating: 'rating DESC NULLS LAST, review_count DESC, g.id DESC',
    hot: "(SELECT COUNT(*) FROM game_plays gp WHERE gp.game_id = g.id AND gp.last_at > now() - interval '7 days') DESC, g.plays DESC, g.id DESC",
  };
  app.get(
    '/api/games',
    wrap(async (req, res) => {
      const where = ["g.status = 'published'", "g.visibility = 'public'"],
        p = [],
        q = req.query;
      if (q.category) {
        where.push('g.category = ?');
        p.push(String(q.category));
      }
      if (q.dim) {
        where.push('g.dim = ?');
        p.push(String(q.dim));
      }
      if (q.q) {
        where.push('(g.title ILIKE ? OR g.description ILIKE ? OR g.tags ILIKE ?)');
        const l = `%${String(q.q)
          .slice(0, 40)
          .replace(/[\\%_]/g, '\\$&')}%`;
        p.push(l, l, l);
      }
      if (q.owner) {
        where.push('g.owner_id = ?');
        p.push(int(q.owner, 'owner'));
      }
      const limit = Math.max(1, Math.min(Math.floor(Number(q.limit)) || 24, 60)),
        offset = Math.max(Math.floor(Number(q.offset)) || 0, 0);
      const rows = await all(
        `SELECT ${GAME_COLS} FROM games g JOIN users u ON u.id = g.owner_id WHERE ${where.join(' AND ')} ORDER BY ${SORT[q.sort] || SORT.popular} LIMIT ? OFFSET ?`,
        ...p,
        limit,
        offset,
      );
      res.json({ games: rows.map(shapeGame) });
    }),
  );
  app.get(
    '/api/games/:id',
    softAuth,
    wrap(async (req, res) => {
      const id = int(req.params.id, 'id');
      await loadGame(id, req.user);
      res.json({ game: shapeGame(await get(`SELECT ${GAME_COLS} FROM games g JOIN users u ON u.id = g.owner_id WHERE g.id = ?`, id)) });
    }),
  );
  // Código-fonte para o dono editar (não conta partida nem XP).
  app.get(
    '/api/games/:id/source',
    auth,
    wrap(async (req, res) => {
      const g = await loadGame(int(req.params.id, 'id'), req.user);
      if (!canEdit(g, req.user)) bad('Só o dono ou um administrador vê o código-fonte', 403);
      res.json({
        codeUrl: await signedUrl('games', g.code_path),
        libs: parseJ(g.libs, []),
        game: shapeGame(await get(`SELECT ${GAME_COLS} FROM games g JOIN users u ON u.id = g.owner_id WHERE g.id = ?`, g.id)),
      });
    }),
  );
  // Começa uma partida: devolve um endereço temporário para o app baixar o jogo direto do armazenamento.
  // A mesma pessoa só soma partida de novo depois de 30 s, e XP depois de 10 min no mesmo jogo (com teto por dia).
  app.post(
    '/api/games/:id/play',
    auth,
    wrap(async (req, res) => {
      const g = await loadGame(int(req.params.id, 'id'), req.user),
        uid = req.user.id;
      if (g.status === 'unpublished') bad('Jogo despublicado', 404);
      if (await needsBuy(g, req.user)) bad('Compre o jogo para jogar', 402);
      const last = await get(
        "SELECT last_at > now() - interval '30 seconds' AS again, xp_at > now() - interval '10 minutes' AS paid FROM game_plays WHERE user_id = ? AND game_id = ?",
        uid,
        g.id,
      );
      let gained = 0;
      if (!last || !last.again) {
        await run('UPDATE games SET plays = plays + 1 WHERE id = ?', g.id);
        await run(
          'INSERT INTO plays_daily (day, plays) VALUES (day(now()), 1) ON CONFLICT (day) DO UPDATE SET plays = plays_daily.plays + 1',
        );
        await run(
          'INSERT INTO game_plays (user_id, game_id, plays) VALUES (?,?,1) ON CONFLICT (user_id, game_id) DO UPDATE SET plays = game_plays.plays + 1, last_at = now()',
          uid,
          g.id,
        );
      }
      if (!last || !last.paid) {
        gained = await addXp(uid, 25);
        if (gained) await run('UPDATE game_plays SET xp_at = now() WHERE user_id = ? AND game_id = ?', uid, g.id);
      }
      await run(
        'INSERT INTO playing (user_id, game_id) VALUES (?,?) ON CONFLICT (user_id) DO UPDATE SET game_id = excluded.game_id, at = now()',
        uid,
        g.id,
      );
      const st = parseJ(g.settings, {});
      res.json({
        title: g.title,
        codeUrl: await signedUrl('games', g.code_path),
        libs: parseJ(g.libs, []),
        ext: st.ext || [],
        settings: st,
        xp: req.user.xp + gained,
        gained,
      });
    }),
  );
  app.post('/api/games/:id/leave', auth, async (req, res) => {
    await run('DELETE FROM playing WHERE user_id = ? AND game_id = ?', req.user.id, int(req.params.id, 'id'));
    res.json({ ok: true });
  });

  /* ---------- placar ---------- */
  // O jogo envia a pontuação pela ponte GP.score(n); só vale para quem abriu uma partida desse jogo na última meia hora.
  app.post(
    '/api/games/:id/score',
    auth,
    wrap(async (req, res) => {
      const g = await loadGame(int(req.params.id, 'id'), req.user),
        score = Number(req.body.score);
      if (!Number.isFinite(score) || Math.abs(score) > 1e12) bad('Pontuação inválida');
      if (
        !(await get(
          "SELECT 1 AS x FROM playing WHERE user_id = ? AND game_id = ? AND at > now() - interval '45 minutes'",
          req.user.id,
          g.id,
        ))
      )
        bad('Abra o jogo para marcar pontos', 409);
      const old = await get('SELECT score FROM scores WHERE game_id = ? AND user_id = ?', g.id, req.user.id);
      await run(
        'INSERT INTO scores (game_id, user_id, score) VALUES (?,?,?) ON CONFLICT (game_id, user_id) DO UPDATE SET score = excluded.score, updated_at = now() WHERE scores.score < excluded.score',
        g.id,
        req.user.id,
        score,
      );
      const best = Math.max(score, old ? old.score : -Infinity);
      res.json({
        best,
        record: !old || score > old.score,
        rank: (await get('SELECT COUNT(*) + 1 AS n FROM scores WHERE game_id = ? AND score > ?', g.id, best)).n,
      });
    }),
  );
  const face = 'u.id, u.name, u.avatar, u.frame, u.ncolor, u.title';
  app.get(
    '/api/games/:id/ranking',
    softAuth,
    wrap(async (req, res) => {
      const g = await loadGame(int(req.params.id, 'id'), req.user);
      const top = await all(
        `SELECT ${face}, s.score, RANK() OVER (ORDER BY s.score DESC) AS rank FROM scores s JOIN users u ON u.id = s.user_id WHERE s.game_id = ? AND u.status = 'active' ORDER BY s.score DESC, s.updated_at LIMIT 20`,
        g.id,
      );
      const mine =
        req.user &&
        (await get(
          'SELECT score, (SELECT COUNT(*) + 1 FROM scores x WHERE x.game_id = s.game_id AND x.score > s.score) AS rank FROM scores s WHERE s.game_id = ? AND s.user_id = ?',
          g.id,
          req.user.id,
        ));
      res.json({ top: top.map(r => ({ ...r, titleName: itemName(r.title) })), mine: mine || null });
    }),
  );
  app.get('/api/ranking', softAuth, async (req, res) => {
    const top = await all(
      `SELECT ${face}, u.xp, RANK() OVER (ORDER BY u.xp DESC) AS rank FROM users u WHERE u.status = 'active' AND u.xp > 0 ORDER BY u.xp DESC, u.id LIMIT 50`,
    );
    const mine = req.user
      ? {
          xp: req.user.xp,
          level: levelOf(req.user.xp),
          rank: (await get("SELECT COUNT(*) + 1 AS n FROM users WHERE status = 'active' AND xp > ?", req.user.xp)).n,
        }
      : null;
    res.json({ top: top.map(r => ({ ...r, level: levelOf(r.xp), titleName: itemName(r.title) })), mine });
  });
  // Análise do arquivo antes de publicar: o Studio mostra o que o app entendeu (tamanho, motor, memória estimada).
  app.post(
    '/api/games/analyze',
    auth,
    wrap((req, res) => {
      if (typeof req.body.code !== 'string' || !req.body.code.trim()) bad('Envie o código do jogo');
      if (req.body.code.length > MAX_CODE) bad('Código maior que 15 MB');
      const libs = (Array.isArray(req.body.libs) ? req.body.libs : []).filter(l => LIBS.includes(l));
      const ext = (Array.isArray(req.body.ext) ? req.body.ext : []).slice(0, 6).map(x => ({
        n: String(x?.n || ''),
        u: typeof x?.u === 'string' ? x.u : undefined,
        c: typeof x?.c === 'string' ? x.c.slice(0, 300_000) : undefined,
      }));
      res.json({ req: analyze(req.body.code, libs, ext) });
    }),
  );
  app.post(
    '/api/games',
    auth,
    wrap(async (req, res) => {
      if ((PROD || env.STUDIO_GATE !== 'off') && !hasStudio(req.user))
        bad('O Studio é exclusivo de quem tem o plano. Veja os planos na Loja.', 403);
      const d = gameInput(req.body),
        u = req.user;
      if ((await get("SELECT COUNT(*) AS n FROM games WHERE owner_id = ? AND status = 'published'", u.id)).n >= 50)
        bad('Limite de 50 jogos publicados');
      const cover = await coverIn(req.body, null),
        file = await saveCode(u.id, req.body.code);
      const r = await run(
        'INSERT INTO games (owner_id, title, description, category, age, dim, libs, code_path, code_size, cover, orientation, tags, version, visibility, settings, ai) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
        u.id,
        d.title,
        d.description,
        d.category,
        d.age,
        d.dim,
        d.libs,
        file.path,
        file.size,
        cover,
        d.orientation,
        d.tags,
        d.version,
        d.visibility,
        d.settings,
        d.ai,
      );
      await logAct(req, 'Jogo publicado', d.title);
      await run('INSERT INTO library (user_id, game_id) VALUES (?,?) ON CONFLICT DO NOTHING', u.id, r.id);
      await notify(u.id, 'Jogo publicado', `${d.title} já está na Loja.`, 'game:' + r.id);
      if (d.visibility === 'public') await newGame({ id: r.id, title: d.title }, u);
      res.status(201).json({ id: r.id });
    }),
  );
  app.put(
    '/api/games/:id',
    auth,
    wrap(async (req, res) => {
      const g = await loadGame(int(req.params.id, 'id'), req.user);
      if (!canEdit(g, req.user)) bad('Você só pode editar seus jogos', 403);
      const d = gameInput(req.body),
        cover = await coverIn(req.body, g.cover),
        file = await saveCode(g.owner_id, req.body.code);
      await run(
        'UPDATE games SET title=?, description=?, category=?, age=?, dim=?, libs=?, code_path=?, code_size=?, orientation=?, tags=?, version=?, visibility=?, settings=?, ai=?, cover=?, updated_at=now() WHERE id=?',
        d.title,
        d.description,
        d.category,
        d.age,
        d.dim,
        d.libs,
        file.path,
        file.size,
        d.orientation,
        d.tags,
        d.version,
        d.visibility,
        d.settings,
        d.ai,
        cover,
        g.id,
      );
      await remove('games', [g.code_path]);
      if (cover !== g.cover) await dropMedia(g.cover);
      if (g.status === 'published' && d.version !== g.version)
        await gameUpdated({ id: g.id, title: d.title, owner_id: g.owner_id }, d.version);
      if (g.owner_id !== req.user.id) {
        await logAct(req, 'Jogo editado pelo admin', g.title);
        await notify(g.owner_id, 'Seu jogo foi atualizado', `${d.title} foi editado pela administração.`, 'game:' + g.id);
      }
      res.json({ ok: true });
    }),
  );
  app.post(
    '/api/games/:id/status',
    auth,
    wrap(async (req, res) => {
      const g = await loadGame(int(req.params.id, 'id'), req.user);
      if (!canEdit(g, req.user)) bad('Sem permissão', 403);
      const status = req.body.status;
      if (!['published', 'unpublished'].includes(status)) bad('Estado inválido');
      await run('UPDATE games SET status = ?, updated_at = now() WHERE id = ?', status, g.id);
      if (status === 'unpublished') await run('UPDATE games SET featured = 0 WHERE id = ?', g.id);
      if (g.owner_id !== req.user.id) {
        await logAct(req, status === 'published' ? 'Jogo republicado pelo admin' : 'Jogo despublicado pelo admin', g.title);
        await notify(g.owner_id, status === 'published' ? 'Jogo republicado' : 'Jogo despublicado', g.title, 'game:' + g.id);
      }
      res.json({ ok: true });
    }),
  );
  // Todos os jogos do próprio usuário, em qualquer estado.
  app.get('/api/my/games', auth, async (req, res) => {
    res.json({
      games: (
        await all(
          `SELECT ${GAME_COLS} FROM games g JOIN users u ON u.id = g.owner_id WHERE g.owner_id = ? AND g.status != 'removed' ORDER BY g.id DESC LIMIT 100`,
          req.user.id,
        )
      ).map(shapeGame),
    });
  });
  app.delete(
    '/api/games/:id',
    auth,
    wrap(async (req, res) => {
      const g = await loadGame(int(req.params.id, 'id'), req.user);
      if (!canEdit(g, req.user)) bad('Sem permissão', 403);
      await removeGame(g);
      if (req.user.role === 'admin') await logAct(req, g.owner_id === req.user.id ? 'Jogo próprio excluído' : 'Jogo removido', g.title);
      res.json({ ok: true });
    }),
  );

  /* ---------- avaliações ---------- */
  app.get(
    '/api/games/:id/reviews',
    softAuth,
    wrap(async (req, res) => {
      const id = int(req.params.id, 'id');
      await loadGame(id, req.user);
      res.json({
        reviews: await all(
          'SELECT r.id, r.stars, r.text, r.created_at, u.name AS author FROM reviews r JOIN users u ON u.id = r.user_id WHERE r.game_id = ? ORDER BY r.id DESC LIMIT 100',
          id,
        ),
      });
    }),
  );
  app.post(
    '/api/games/:id/reviews',
    auth,
    wrap(async (req, res) => {
      const g = await loadGame(int(req.params.id, 'id'), req.user);
      const stars = Number(req.body.stars);
      if (!Number.isInteger(stars) || stars < 1 || stars > 5) bad('A nota deve ir de 1 a 5');
      const text = typeof req.body.text === 'string' ? req.body.text.trim().slice(0, 300) : '';
      if (badWord(text)) bad('Sua avaliação tem uma palavra que não é permitida.');
      await run(
        'INSERT INTO reviews (game_id, user_id, stars, text) VALUES (?,?,?,?) ON CONFLICT(game_id, user_id) DO UPDATE SET stars=excluded.stars, text=excluded.text',
        g.id,
        req.user.id,
        stars,
        text,
      );
      if (g.owner_id !== req.user.id)
        await notify(g.owner_id, 'Nova avaliação', `${req.user.name} avaliou ${g.title} com ${stars} estrelas.`, 'game:' + g.id);
      res.status(201).json({ ok: true });
    }),
  );

  /* ---------- biblioteca e desejos ---------- */
  for (const [route, table] of [
    ['library', 'library'],
    ['wishlist', 'wishlist'],
  ]) {
    app.get(`/api/${route}`, auth, async (req, res) => {
      const rows = await all(
        `SELECT ${GAME_COLS} FROM ${table} t JOIN games g ON g.id = t.game_id JOIN users u ON u.id = g.owner_id WHERE t.user_id = ? AND (g.status = 'published'${table === 'library' ? " OR (g.status = 'removed' AND EXISTS (SELECT 1 FROM purchases pu WHERE pu.user_id = t.user_id AND pu.game_id = g.id))" : ''})`,
        req.user.id,
      );
      res.json({ games: rows.map(shapeGame) });
    });
    app.put(
      `/api/${route}/:gameId`,
      auth,
      wrap(async (req, res) => {
        const g = await loadGame(int(req.params.gameId, 'id'), req.user);
        if (table === 'library' && (await needsBuy(g, req.user))) bad('Compre o jogo para colocar na biblioteca', 402);
        await run(`INSERT INTO ${table} (user_id, game_id) VALUES (?,?) ON CONFLICT DO NOTHING`, req.user.id, g.id);
        res.json({ ok: true });
      }),
    );
    app.delete(
      `/api/${route}/:gameId`,
      auth,
      wrap(async (req, res) => {
        await run(`DELETE FROM ${table} WHERE user_id = ? AND game_id = ?`, req.user.id, int(req.params.gameId, 'id'));
        res.json({ ok: true });
      }),
    );
  }

  /* ---------- denúncias ---------- */
  app.post(
    '/api/reports',
    auth,
    wrap(async (req, res) => {
      const type = req.body.targetType;
      if (!['game', 'post', 'user'].includes(type)) bad('Tipo de denúncia inválido');
      const id = int(req.body.targetId, 'targetId'),
        reason = str(req.body.reason, 'Motivo', 3, 200);
      const table = { game: 'games', post: 'posts', user: 'users' }[type];
      if (!(await get(`SELECT 1 FROM ${table} WHERE id = ?`, id))) bad('Conteúdo não encontrado', 404);
      if (
        (await get("SELECT COUNT(*) AS n FROM reports WHERE reporter_id = ? AND created_at > now() - interval '1 hour'", req.user.id)).n >=
        val('reportsPerHour')
      )
        bad('Você enviou muitas denúncias em pouco tempo. Tente mais tarde.', 429);
      await run('INSERT INTO reports (reporter_id, target_type, target_id, reason) VALUES (?,?,?,?)', req.user.id, type, id, reason);
      const open = (await get("SELECT COUNT(*) AS n FROM reports WHERE target_type = ? AND target_id = ? AND status = 'open'", type, id)).n;
      if (val('reportsToAlert') > 0 && open === val('reportsToAlert'))
        await alertAdmins(
          'Denúncias em excesso',
          `${{ game: 'Um jogo', post: 'Uma publicação', user: 'Um jogador' }[type]} (#${id}) chegou a ${open} denúncias abertas. Abra o painel para analisar.`,
        );
      res.status(201).json({ ok: true });
    }),
  );

  /* ---------- números do criador ---------- */
  app.get('/api/creator/stats', auth, async (req, res) => {
    const games = await all(
      `SELECT g.id, g.title, g.plays,
    (SELECT ROUND(AVG(stars),1) FROM reviews r WHERE r.game_id = g.id) AS rating,
    (SELECT COUNT(*) FROM reviews r WHERE r.game_id = g.id) AS reviews,
    (SELECT COUNT(*) FROM library l WHERE l.game_id = g.id) AS in_libraries,
    (SELECT COUNT(*) FROM wishlist w WHERE w.game_id = g.id) AS in_wishlists,
    (SELECT COUNT(*) FROM coin_log c WHERE c.ref = 'sale:' || g.id AND c.user_id = g.owner_id) AS sales,
    (SELECT COALESCE(SUM(c.delta),0) FROM coin_log c WHERE c.ref = 'sale:' || g.id AND c.user_id = g.owner_id) AS earned
    FROM games g WHERE g.owner_id = ? AND g.status = 'published' ORDER BY g.plays DESC`,
      req.user.id,
    );
    res.json({
      games,
      totals: {
        games: games.length,
        plays: games.reduce((a, g) => a + g.plays, 0),
        reviews: games.reduce((a, g) => a + g.reviews, 0),
        sales: games.reduce((a, g) => a + g.sales, 0),
        earned: games.reduce((a, g) => a + g.earned, 0),
      },
    });
  });

  /* ---------- categorias e tipos do Studio ---------- */
  app.get('/api/categories', (_req, res) => res.json({ categories: categories() }));
  const listPut = (key, label, min, max, len) =>
    wrap(async (req, res) => {
      const list = Array.isArray(req.body[key]) ? req.body[key].map(c => (typeof c === 'string' ? c.trim().replace(/\s+/g, ' ') : '')) : [];
      if (list.length < min || list.length > max) bad(`Mantenha entre ${min} e ${max} ${label}`);
      if (list.some(c => c.length < 2 || c.length > len)) bad(`Cada item deve ter de 2 a ${len} letras`);
      if (new Set(list.map(c => c.toLowerCase())).size !== list.length) bad('Há itens repetidos');
      const before = key === 'kinds' ? kinds() : categories();
      await setSetting(key, list);
      await logAct(
        req,
        key === 'kinds' ? 'Tipos de projeto alterados' : 'Categorias alteradas',
        `${before.length} → ${list.length}: ` + list.join(', '),
      );
      res.json({ [key]: list });
    });
  app.get('/api/kinds', (_req, res) => res.json({ kinds: kinds(), dims: DIMS }));
  app.put('/api/admin/categories', auth, adminOnly, listPut('categories', 'categorias', 2, 40, 24));
  app.put('/api/admin/kinds', auth, adminOnly, listPut('kinds', 'tipos', 1, 10, 24));
  app.post(
    '/api/admin/studio-defaults',
    auth,
    adminOnly,
    wrap(async (req, res) => {
      await delSetting('categories', 'kinds');
      await logAct(req, 'Categorias e tipos do Studio restaurados', 'padrão');
      res.json({ categories: categories(), kinds: kinds() });
    }),
  );
}
