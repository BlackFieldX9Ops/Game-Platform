// Comunidade: feed, comentários, seguidores, amigos, conversas, grupos e comunidades.
import { all, get, run } from './db.js';
import { bad, int, str, wrap } from './http.js';
import { badWord, val } from './config.js';
import { auth, isOnline, loadGame, softAuth } from './ctx.js';
import { emit } from './notifications.js';
import { pushTo } from './realtime.js';
import { itemName } from './skins.js';
import { PHOTO, saveMedia } from './storage.js';
import { isMediaUrl } from './storage-url.js';

const withSkin = r => ({ ...r, author_titleName: itemName(r.author_title) });
const areFriends = async (a, b) =>
  !!(await get(
    "SELECT 1 FROM friends WHERE status='accepted' AND ((requester_id=? AND addressee_id=?) OR (requester_id=? AND addressee_id=?))",
    a,
    b,
    b,
    a,
  ));

const SELECT_USER =
  'SELECT u.id, u.uid, u.name, u.avatar, EXISTS (SELECT 1 FROM follows f WHERE f.follower_id = ? AND f.followed_id = u.id) AS following FROM users u';

export function mountCommunity(app) {
  const chatRules = async (userId, text, img) => {
    const w = badWord(text);
    if (w) bad('Sua mensagem tem uma palavra que não é permitida.');
    if (img && !val('allowImages')) bad('O envio de imagens está desligado no momento.', 403);
    const gap = val('slowModeSec');
    if (gap) {
      const left = (
        await get(
          'SELECT ceil(? - extract(epoch FROM now() - max(t)))::int AS s FROM (SELECT max(created_at) t FROM messages WHERE from_id = ? UNION ALL SELECT max(created_at) FROM room_msgs WHERE user_id = ?) x',
          gap,
          userId,
          userId,
        )
      ).s;
      if (left > 0) bad(`Espere ${left} s para enviar outra mensagem.`, 429);
    }
    if (gap) {
      const { s } = await get(
        'SELECT ceil(?::int - extract(epoch FROM now() - max(t)))::int AS s FROM (SELECT max(created_at) t FROM messages WHERE from_id = ? UNION ALL SELECT max(created_at) FROM room_msgs WHERE user_id = ?) x',
        gap,
        userId,
        userId,
      );
      if (s > 0) bad(`Espere ${s} s para enviar outra mensagem.`, 429);
    }
  };

  const notifyK = (userId, title, body, kind, ref = '') => emit(userId, title, body, { kind, ref });
  const image = v =>
    v === undefined || v === null || v === ''
      ? null
      : saveMedia('chat', v, { max: 400_000, msg: 'Imagem inválida (JPG, PNG ou WebP de até 250 KB)', types: PHOTO });
  async function mentions(text, by, ref, where) {
    const seen = new Set();
    for (const m of text.matchAll(/@([A-Za-z0-9_.-]{3,20})/g)) {
      if (seen.has(m[1].toLowerCase())) continue;
      seen.add(m[1].toLowerCase());
      const u = await get("SELECT id FROM users WHERE name = ? AND status = 'active'", m[1]);
      if (u && u.id !== by.id) await notifyK(u.id, 'Você foi mencionado', `${by.name} mencionou você ${where}.`, 'mention', ref);
    }
  }
  const findUser = async b => {
    if (b.id !== undefined && b.id !== null && b.id !== '') {
      const id = Number(String(b.id).replace(/^#/, ''));
      if (Number.isInteger(id) && id > 0) return await get("SELECT * FROM users WHERE id = ? AND status = 'active'", id);
    }
    if (typeof b.name === 'string' && b.name.trim()) {
      const n = b.name.trim().replace(/^@/, '');
      if (/^#\d+$/.test(n)) return await get("SELECT * FROM users WHERE uid = ? AND status = 'active'", Number(n.slice(1)));
      return await get("SELECT * FROM users WHERE name = ? AND status = 'active'", n);
    }
    return null;
  };

  /* ---------- usuários e seguidores ---------- */
  app.get(
    '/api/users/search',
    auth,
    wrap(async (req, res) => {
      const q = String(req.query.q || '')
        .trim()
        .replace(/^@/, '');
      if (q.length < 1) return res.json({ users: [] });
      const rows = /^#\d+$/.test(q)
        ? await all(SELECT_USER + " WHERE u.uid = ? AND u.status = 'active'", req.user.id, Number(q.slice(1)))
        : await all(
            SELECT_USER + " WHERE u.name ILIKE ? AND u.status = 'active' AND u.id != ? ORDER BY u.name LIMIT 20",
            req.user.id,
            q.replace(/[\\%_]/g, '\\$&') + '%',
            req.user.id,
          );
      res.json({
        users: rows.map(u => ({ ...u, following: !!u.following })),
      });
    }),
  );
  app.post(
    '/api/users/:id/follow',
    auth,
    wrap(async (req, res) => {
      const id = int(req.params.id, 'id');
      if (id === req.user.id) bad('Você não pode seguir a si mesmo');
      if (!(await get("SELECT 1 FROM users WHERE id = ? AND status='active'", id))) bad('Jogador não encontrado', 404);
      const had = await get('SELECT 1 FROM follows WHERE follower_id=? AND followed_id=?', req.user.id, id);
      if (had) await run('DELETE FROM follows WHERE follower_id=? AND followed_id=?', req.user.id, id);
      else {
        await run('INSERT INTO follows (follower_id, followed_id) VALUES (?,?)', req.user.id, id);
        await notifyK(id, 'Novo seguidor', `${req.user.name} começou a seguir você.`, 'follow', 'user:' + req.user.id);
      }
      res.json({ following: !had });
    }),
  );
  app.get('/api/following', auth, async (req, res) => {
    res.json({
      following: await all(
        'SELECT u.id, u.name, u.avatar FROM follows f JOIN users u ON u.id = f.followed_id WHERE f.follower_id = ? ORDER BY u.name',
        req.user.id,
      ),
    });
  });

  /* ---------- feed, curtidas e comentários ---------- */
  const member = async (spaceId, userId) =>
    await get("SELECT * FROM space_members WHERE space_id=? AND user_id=? AND status='active'", spaceId, userId);
  const spaceRow = async id => await get('SELECT * FROM spaces WHERE id = ?', id);
  // Espaço privado só aparece para quem participa (ou convidado/pendente) e para a administração.
  async function seeSpace(s, user) {
    if (!s) return false;
    if (s.access !== 'private') return true;
    return !!user && (user.role === 'admin' || !!(await get('SELECT 1 FROM space_members WHERE space_id=? AND user_id=?', s.id, user.id)));
  }
  async function loadSpace(id, user) {
    const s = await spaceRow(id);
    if (!(await seeSpace(s, user))) bad('Não encontrado', 404);
    return s;
  }
  const isStaff = async (s, user) =>
    user.role === 'admin' ||
    !!(await get(
      "SELECT 1 FROM space_members WHERE space_id=? AND user_id=? AND status='active' AND role IN ('owner','admin')",
      s.id,
      user.id,
    ));

  app.get(
    '/api/posts',
    softAuth,
    wrap(async (req, res) => {
      const me = req.user ? req.user.id : 0;
      const filter = ['foryou', 'following', 'games'].includes(req.query.filter) ? req.query.filter : 'foryou';
      const where = [],
        args = [];
      if (req.query.space) {
        const s = await loadSpace(int(req.query.space, 'space'), req.user);
        where.push('p.space_id = ?');
        args.push(s.id);
      } else {
        where.push("(p.space_id IS NULL OR p.space_id IN (SELECT space_id FROM space_members WHERE user_id = ? AND status = 'active'))");
        args.push(me);
      }
      if (filter === 'following') {
        where.push('(p.user_id IN (SELECT followed_id FROM follows WHERE follower_id = ?) OR p.user_id = ?)');
        args.push(me, me);
      }
      if (filter === 'games') where.push('p.game_id IS NOT NULL');
      const rows = await all(
        `SELECT p.id, p.text, p.created_at, p.game_id, p.space_id, p.user_id AS author_id, u.name AS author, u.avatar AS author_avatar, u.frame AS author_frame, u.ncolor AS author_ncolor, u.title AS author_title, u.bubble AS author_bubble,
      g.title AS game_title, sp.name AS space_name,
      (SELECT COUNT(*) FROM likes l WHERE l.post_id = p.id) AS likes,
      (SELECT COUNT(*) FROM likes l WHERE l.post_id = p.id AND l.user_id = ${me}) AS liked,
      (SELECT COUNT(*) FROM comments k WHERE k.post_id = p.id) AS comments,
      (SELECT COUNT(*) FROM follows f WHERE f.follower_id = ${me} AND f.followed_id = p.user_id) AS following
      FROM posts p JOIN users u ON u.id = p.user_id
      LEFT JOIN games g ON g.id = p.game_id AND g.status = 'published' AND g.visibility != 'private'
      LEFT JOIN spaces sp ON sp.id = p.space_id
      WHERE ${where.join(' AND ')} ORDER BY p.id DESC LIMIT 50`,
        ...args,
      );
      res.json({ posts: rows.map(r => withSkin({ ...r, liked: !!r.liked, following: !!r.following })) });
    }),
  );
  app.post(
    '/api/posts',
    auth,
    wrap(async (req, res) => {
      const text = str(req.body.text, 'Texto', 1, val('maxPostLen'));
      if (badWord(text)) bad('Sua publicação tem uma palavra que não é permitida.');
      let gameId = null;
      if (req.body.gameId) gameId = (await loadGame(int(req.body.gameId, 'gameId'), req.user)).id;
      let spaceId = null;
      if (req.body.spaceId) {
        const s = await loadSpace(int(req.body.spaceId, 'spaceId'), req.user);
        if (!(await member(s.id, req.user.id))) bad('Entre para publicar aqui', 403);
        spaceId = s.id;
      }
      const r = await run('INSERT INTO posts (user_id, game_id, space_id, text) VALUES (?,?,?,?)', req.user.id, gameId, spaceId, text);
      await mentions(text, req.user, 'post:' + r.id, 'em uma publicação');
      res.status(201).json({ id: r.id });
    }),
  );
  app.get(
    '/api/posts/:id/comments',
    softAuth,
    wrap(async (req, res) => {
      const p = await get('SELECT * FROM posts WHERE id = ?', int(req.params.id, 'id'));
      if (!p) bad('Post não encontrado', 404);
      if (p.space_id) await loadSpace(p.space_id, req.user);
      res.json({
        comments: (
          await all(
            'SELECT k.id, k.text, k.created_at, k.user_id, u.name AS author, u.avatar AS author_avatar, u.frame AS author_frame, u.ncolor AS author_ncolor, u.title AS author_title, u.bubble AS author_bubble FROM comments k JOIN users u ON u.id = k.user_id WHERE k.post_id = ? ORDER BY k.id LIMIT 200',
            p.id,
          )
        ).map(withSkin),
      });
    }),
  );
  app.post(
    '/api/posts/:id/comments',
    auth,
    wrap(async (req, res) => {
      const p = await get('SELECT * FROM posts WHERE id = ?', int(req.params.id, 'id'));
      if (!p) bad('Post não encontrado', 404);
      if (p.space_id) {
        await loadSpace(p.space_id, req.user);
        if (!(await member(p.space_id, req.user.id))) bad('Entre para comentar', 403);
      }
      const text = str(req.body.text, 'Comentário', 1, 300);
      if (badWord(text)) bad('Seu comentário tem uma palavra que não é permitida.');
      const r = await run('INSERT INTO comments (post_id, user_id, text) VALUES (?,?,?)', p.id, req.user.id, text);
      if (p.user_id !== req.user.id)
        await notifyK(p.user_id, 'Nova resposta', `${req.user.name} respondeu sua publicação.`, 'reply', 'post:' + p.id);
      await mentions(text, req.user, 'post:' + p.id, 'em um comentário');
      res.status(201).json({ id: r.id });
    }),
  );
  app.delete(
    '/api/comments/:id',
    auth,
    wrap(async (req, res) => {
      const k = await get('SELECT * FROM comments WHERE id = ?', int(req.params.id, 'id'));
      if (!k) bad('Comentário não encontrado', 404);
      if (k.user_id !== req.user.id && req.user.role !== 'admin') bad('Sem permissão', 403);
      await run('DELETE FROM comments WHERE id = ?', k.id);
      res.json({ ok: true });
    }),
  );

  /* ---------- amigos por nome ou ID, convite para jogo ---------- */
  app.post(
    '/api/friends/request',
    auth,
    wrap(async (req, res) => {
      const t = await findUser(req.body);
      if (!t) bad('Jogador não encontrado', 404);
      if (t.id === req.user.id) bad('Você não pode adicionar a si mesmo');
      const ex = await get(
        'SELECT * FROM friends WHERE (requester_id=? AND addressee_id=?) OR (requester_id=? AND addressee_id=?)',
        req.user.id,
        t.id,
        t.id,
        req.user.id,
      );
      if (ex) bad(ex.status === 'accepted' ? 'Vocês já são amigos' : 'Já existe um pedido pendente', 409);
      await run('INSERT INTO friends (requester_id, addressee_id) VALUES (?,?)', req.user.id, t.id);
      await notifyK(t.id, 'Pedido de amizade', `${req.user.name} quer ser seu amigo.`, 'friend', 'user:' + req.user.id);
      res.status(201).json({ ok: true });
    }),
  );
  app.post(
    '/api/friends/:id/invite-game',
    auth,
    wrap(async (req, res) => {
      const to = int(req.params.id, 'id');
      if (!(await areFriends(req.user.id, to))) bad('Só é possível convidar amigos', 403);
      const g = await loadGame(int(req.body.gameId, 'gameId'), req.user);
      const r = await run('INSERT INTO messages (from_id, to_id, text, game_id) VALUES (?,?,?,?)', req.user.id, to, 'Vamos jogar?', g.id);
      await notifyK(to, 'Convite para jogar', `${req.user.name} convidou você para jogar ${g.title}.`, 'gameinvite', 'game:' + g.id);
      pushTo(to, { type: 'message', message: { ...(await dmRow(r.id)), from_name: req.user.name } });
      res.status(201).json({ ok: true });
    }),
  );

  /* ---------- mensagens diretas ---------- */
  const dmRow = async id =>
    await get(
      'SELECT m.id, m.from_id, m.to_id, m.text, m.image, m.game_id, m.created_at, g.title AS game_title FROM messages m LEFT JOIN games g ON g.id = m.game_id WHERE m.id = ?',
      id,
    );
  app.get(
    '/api/messages/:userId',
    auth,
    wrap(async (req, res) => {
      const o = int(req.params.userId, 'userId');
      if (!(await areFriends(req.user.id, o))) bad('Só é possível conversar com amigos', 403);
      const rows = await all(
        `SELECT m.id, m.from_id, m.to_id, m.text, m.image, m.game_id, m.created_at, g.title AS game_title FROM messages m LEFT JOIN games g ON g.id = m.game_id
      WHERE (m.from_id=? AND m.to_id=?) OR (m.from_id=? AND m.to_id=?) ORDER BY m.id DESC LIMIT 100`,
        req.user.id,
        o,
        o,
        req.user.id,
      );
      await run('UPDATE messages SET read_at = now() WHERE to_id = ? AND from_id = ? AND read_at IS NULL', req.user.id, o);
      res.json({ messages: rows.reverse() });
    }),
  );
  app.post(
    '/api/messages',
    auth,
    wrap(async (req, res) => {
      const to = int(req.body.to, 'to');
      if (!(await areFriends(req.user.id, to))) bad('Só é possível conversar com amigos', 403);
      const raw = req.body.image;
      const text = typeof req.body.text === 'string' ? req.body.text.trim().slice(0, val('maxMsgLen')) : '';
      let gid = null;
      if (req.body.gameId) gid = (await loadGame(int(req.body.gameId, 'gameId'), req.user)).id;
      if (!text && !raw && !gid) bad('Escreva uma mensagem');
      await chatRules(req.user.id, text, raw);
      const img = await image(raw);
      const r = await run(
        'INSERT INTO messages (from_id, to_id, text, image, game_id) VALUES (?,?,?,?,?)',
        req.user.id,
        to,
        text,
        img,
        gid,
      );
      const msg = await dmRow(r.id);
      pushTo(to, { type: 'message', message: { ...msg, from_name: req.user.name } });
      if (!(await isOnline(to)))
        await emit(to, `Mensagem de ${req.user.name}`, (text || (img ? 'Enviou uma imagem' : 'Convidou você para um jogo')).slice(0, 100), {
          cat: 'message',
          ref: 'user:' + req.user.id,
          dedupe: `dm:${req.user.id}:${to}`,
          window: 10,
        });
      await mentions(text, req.user, 'user:' + req.user.id, 'em uma conversa');
      res.status(201).json({ message: msg });
    }),
  );

  /* ---------- lista de conversas (diretas + grupos + comunidades) ---------- */
  app.get('/api/conversations', auth, async (req, res) => {
    const me = req.user.id,
      out = [];
    const friends = await all(
      `SELECT u.id, u.name, u.avatar, u.frame, u.ncolor, u.title, u.bubble, (u.last_seen > now() - interval '3 minutes') AS online FROM friends f JOIN users u ON u.id = CASE WHEN f.requester_id = ? THEN f.addressee_id ELSE f.requester_id END
      WHERE f.status = 'accepted' AND (f.requester_id = ? OR f.addressee_id = ?)`,
      me,
      me,
      me,
    );
    for (const f of friends) {
      const last = await get(
        'SELECT id, from_id, text, image, game_id, created_at FROM messages WHERE (from_id=? AND to_id=?) OR (from_id=? AND to_id=?) ORDER BY id DESC LIMIT 1',
        me,
        f.id,
        f.id,
        me,
      );
      const unread = (await get('SELECT COUNT(*) AS n FROM messages WHERE to_id = ? AND from_id = ? AND read_at IS NULL', me, f.id)).n;
      out.push({
        type: 'direct',
        id: f.id,
        name: f.name,
        avatar: f.avatar,
        frame: f.frame || null,
        ncolor: f.ncolor || null,
        titleName: itemName(f.title),
        bubble: f.bubble || null,
        online: !!f.online,
        unread,
        last: last ? preview(last) : '',
        at: last ? last.created_at : '',
        lastId: last ? last.id : 0,
      });
    }
    const spaces = await all(
      "SELECT s.id, s.kind, s.name, s.cover FROM spaces s JOIN space_members m ON m.space_id = s.id WHERE m.user_id = ? AND m.status = 'active'",
      me,
    );
    for (const s of spaces) {
      const last = await get(
        'SELECT m.id, m.user_id, m.text, m.image, m.game_id, m.created_at, u.name AS author FROM room_msgs m JOIN users u ON u.id = m.user_id WHERE m.space_id = ? ORDER BY m.id DESC LIMIT 1',
        s.id,
      );
      const rd = await get('SELECT last_id FROM room_reads WHERE user_id = ? AND space_id = ?', me, s.id);
      const unread = (
        await get('SELECT COUNT(*) AS n FROM room_msgs WHERE space_id = ? AND id > ? AND user_id != ?', s.id, rd ? rd.last_id : 0, me)
      ).n;
      out.push({
        type: s.kind,
        id: s.id,
        name: s.name,
        avatar: s.cover,
        unread,
        last: last ? (last.user_id === me ? 'Você: ' : last.author + ': ') + preview(last) : '',
        at: last ? last.created_at : '',
        lastId: last ? last.id : 0,
      });
    }
    out.sort((a, b) => (b.at || '').localeCompare(a.at || '') || b.lastId - a.lastId);
    res.json({ conversations: out, unread: out.reduce((n, x) => n + x.unread, 0) });
  });
  function preview(m) {
    return m.text || (m.image ? 'Foto' : m.game_id ? 'Jogo compartilhado' : '');
  }

  /* ---------- grupos e comunidades ---------- */
  const ACCESS = { group: ['public', 'private'], community: ['open', 'restricted'] };
  const spaceCols = `s.id, s.kind, s.name, s.description, s.cover, s.category, s.rules, s.access, s.owner_id, s.created_at,
    (SELECT COUNT(*) FROM space_members m WHERE m.space_id = s.id AND m.status = 'active') AS members`;
  const shapeSpace = async (s, user) => {
    const m = user ? await get('SELECT role, status FROM space_members WHERE space_id=? AND user_id=?', s.id, user.id) : null;
    return { ...s, my_status: m ? m.status : null, my_role: m ? m.role : null };
  };
  app.get(
    '/api/spaces',
    softAuth,
    wrap(async (req, res) => {
      const kind = ['group', 'community'].includes(req.query.kind) ? req.query.kind : null;
      const me = req.user ? req.user.id : 0,
        q = String(req.query.q || '').trim();
      const where = [
          "(s.access != 'private' OR EXISTS (SELECT 1 FROM space_members x WHERE x.space_id = s.id AND x.user_id = ?)" +
            (req.user && req.user.role === 'admin' ? ' OR true' : '') +
            ')',
        ],
        args = [me];
      if (kind) {
        where.push('s.kind = ?');
        args.push(kind);
      }
      if (req.query.mine)
        (where.push("EXISTS (SELECT 1 FROM space_members y WHERE y.space_id = s.id AND y.user_id = ? AND y.status = 'active')"),
          args.push(me));
      if (q) {
        where.push("s.name ILIKE ? ESCAPE '\\'");
        args.push('%' + q.replace(/[\\%_]/g, '\\$&') + '%');
      }
      const rows = await all(
        `SELECT ${spaceCols}, mm.status AS my_status, mm.role AS my_role FROM spaces s LEFT JOIN space_members mm ON mm.space_id = s.id AND mm.user_id = ? WHERE ${where.join(' AND ')} ORDER BY s.id DESC LIMIT 100`,
        me,
        ...args,
      );
      res.json({ spaces: rows });
    }),
  );
  app.post(
    '/api/spaces',
    auth,
    wrap(async (req, res) => {
      const b = req.body,
        kind = b.kind;
      if (!ACCESS[kind]) bad('Tipo inválido');
      if (!val('allowSpaceCreate') && !['admin', 'mod'].includes(req.user.role))
        bad('A criação de grupos e comunidades está desligada no momento.', 403);
      const name = str(b.name, 'Nome', 3, 40);
      const description = typeof b.description === 'string' ? b.description.trim().slice(0, 300) : '';
      const rules = typeof b.rules === 'string' ? b.rules.trim().slice(0, 600) : '';
      const access = b.access === undefined ? ACCESS[kind][0] : b.access;
      if (!ACCESS[kind].includes(access)) bad('Acesso inválido');
      const category = kind === 'community' ? (typeof b.category === 'string' ? b.category.trim().slice(0, 30) : '') : '';
      const cover = await image(b.cover);
      const r = await run(
        'INSERT INTO spaces (kind, name, description, cover, category, rules, access, owner_id) VALUES (?,?,?,?,?,?,?,?)',
        kind,
        name,
        description,
        cover,
        category,
        rules,
        access,
        req.user.id,
      );
      const id = r.id;
      await run("INSERT INTO space_members (space_id, user_id, role, status) VALUES (?,?,'owner','active')", id, req.user.id);
      const label = kind === 'group' ? 'grupo' : 'comunidade';
      for (const who of (Array.isArray(b.members) ? b.members : []).slice(0, 30)) {
        const u = await findUser(typeof who === 'object' ? who : { name: String(who) });
        if (!u || u.id === req.user.id || (await get('SELECT 1 FROM space_members WHERE space_id=? AND user_id=?', id, u.id))) continue;
        await run("INSERT INTO space_members (space_id, user_id, status) VALUES (?,?,'invited')", id, u.id);
        await notifyK(u.id, 'Convite', `${req.user.name} convidou você para o ${label} ${name}.`, 'invite', 'space:' + id);
      }
      res.status(201).json({ id });
    }),
  );
  app.get(
    '/api/spaces/:id',
    softAuth,
    wrap(async (req, res) => {
      const s = await loadSpace(int(req.params.id, 'id'), req.user);
      const full = await get(`SELECT ${spaceCols} FROM spaces s WHERE s.id = ?`, s.id);
      const members = (
        await all(
          `SELECT u.id, u.name, u.avatar, u.frame, u.ncolor, u.title, u.bubble, m.role, m.status, (u.last_seen > now() - interval '3 minutes') AS online FROM space_members m JOIN users u ON u.id = m.user_id
      WHERE m.space_id = ? AND m.status IN ('active','pending') ORDER BY CASE m.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END, u.name LIMIT 200`,
          s.id,
        )
      ).map(m => ({ ...m, titleName: itemName(m.title), online: m.status === 'active' && !!m.online }));
      const mine = await shapeSpace(full, req.user);
      const staff = !!req.user && (await isStaff(s, req.user));
      const events = await all(
        'SELECT e.id, e.title, e.description, e.starts_at, e.user_id, u.name AS author FROM space_events e JOIN users u ON u.id = e.user_id WHERE e.space_id = ? ORDER BY e.starts_at LIMIT 50',
        s.id,
      );
      res.json({ space: { ...mine, staff }, members: members.filter(m => staff || m.status === 'active'), events });
    }),
  );
  app.put(
    '/api/spaces/:id',
    auth,
    wrap(async (req, res) => {
      const s = await loadSpace(int(req.params.id, 'id'), req.user);
      if (s.owner_id !== req.user.id && req.user.role !== 'admin') bad('Só o criador pode editar', 403);
      const b = req.body;
      const name = b.name === undefined ? s.name : str(b.name, 'Nome', 3, 40);
      const description = b.description === undefined ? s.description : String(b.description).trim().slice(0, 300);
      const rules = b.rules === undefined ? s.rules : String(b.rules).trim().slice(0, 600);
      const access = b.access === undefined ? s.access : b.access;
      if (!ACCESS[s.kind].includes(access)) bad('Acesso inválido');
      const category = b.category === undefined ? s.category : String(b.category).trim().slice(0, 30);
      const cover = 'cover' in b && !isMediaUrl(b.cover) ? await image(b.cover) : s.cover;
      await run(
        'UPDATE spaces SET name=?, description=?, rules=?, access=?, category=?, cover=? WHERE id=?',
        name,
        description,
        rules,
        access,
        category,
        cover,
        s.id,
      );
      res.json({ ok: true });
    }),
  );
  app.delete(
    '/api/spaces/:id',
    auth,
    wrap(async (req, res) => {
      const s = await loadSpace(int(req.params.id, 'id'), req.user);
      if (s.owner_id !== req.user.id && req.user.role !== 'admin') bad('Só o criador pode excluir', 403);
      await run('DELETE FROM spaces WHERE id = ?', s.id);
      res.json({ ok: true });
    }),
  );
  app.post(
    '/api/spaces/:id/join',
    auth,
    wrap(async (req, res) => {
      const s = await loadSpace(int(req.params.id, 'id'), req.user);
      const m = await get('SELECT * FROM space_members WHERE space_id=? AND user_id=?', s.id, req.user.id);
      if (m && m.status === 'active') return res.json({ status: 'active' });
      if (m && m.status === 'invited') {
        await run("UPDATE space_members SET status='active' WHERE space_id=? AND user_id=?", s.id, req.user.id);
        return res.json({ status: 'active' });
      }
      if (m) return res.json({ status: 'pending' });
      const open = s.access === 'public' || s.access === 'open';
      if (!open) {
        await run("INSERT INTO space_members (space_id, user_id, status) VALUES (?,?,'pending')", s.id, req.user.id);
        await notifyK(s.owner_id, 'Pedido para entrar', `${req.user.name} quer entrar em ${s.name}.`, 'joinreq', 'space:' + s.id);
        return res.status(202).json({ status: 'pending' });
      }
      await run("INSERT INTO space_members (space_id, user_id, status) VALUES (?,?,'active')", s.id, req.user.id);
      res.status(201).json({ status: 'active' });
    }),
  );
  app.post(
    '/api/spaces/:id/decline',
    auth,
    wrap(async (req, res) => {
      const s = await loadSpace(int(req.params.id, 'id'), req.user);
      await run("DELETE FROM space_members WHERE space_id=? AND user_id=? AND status IN ('invited','pending')", s.id, req.user.id);
      res.json({ ok: true });
    }),
  );
  app.post(
    '/api/spaces/:id/leave',
    auth,
    wrap(async (req, res) => {
      const s = await loadSpace(int(req.params.id, 'id'), req.user);
      if (s.owner_id === req.user.id) bad('O criador não pode sair; exclua o espaço se quiser encerrá-lo');
      await run('DELETE FROM space_members WHERE space_id=? AND user_id=?', s.id, req.user.id);
      res.json({ ok: true });
    }),
  );
  app.post(
    '/api/spaces/:id/invite',
    auth,
    wrap(async (req, res) => {
      const s = await loadSpace(int(req.params.id, 'id'), req.user);
      if (!(await member(s.id, req.user.id))) bad('Só participantes convidam', 403);
      if (s.access !== 'public' && s.access !== 'open' && !(await isStaff(s, req.user))) bad('Só os administradores convidam aqui', 403);
      const u = await findUser(req.body);
      if (!u) bad('Jogador não encontrado', 404);
      const m = await get('SELECT * FROM space_members WHERE space_id=? AND user_id=?', s.id, u.id);
      if (m && m.status === 'active') bad('Já participa', 409);
      if (m && m.status === 'pending') await run("UPDATE space_members SET status='active' WHERE space_id=? AND user_id=?", s.id, u.id);
      else if (!m) await run("INSERT INTO space_members (space_id, user_id, status) VALUES (?,?,'invited')", s.id, u.id);
      await notifyK(u.id, 'Convite', `${req.user.name} convidou você para ${s.name}.`, 'invite', 'space:' + s.id);
      res.status(201).json({ ok: true });
    }),
  );
  app.post(
    '/api/spaces/:id/members/:uid/approve',
    auth,
    wrap(async (req, res) => {
      const s = await loadSpace(int(req.params.id, 'id'), req.user);
      if (!(await isStaff(s, req.user))) bad('Sem permissão', 403);
      const uid = int(req.params.uid, 'uid');
      const r = await run("UPDATE space_members SET status='active' WHERE space_id=? AND user_id=? AND status='pending'", s.id, uid);
      if (!r.changes) bad('Pedido não encontrado', 404);
      await notifyK(uid, 'Pedido aceito', `Você entrou em ${s.name}.`, 'invite', 'space:' + s.id);
      res.json({ ok: true });
    }),
  );
  app.delete(
    '/api/spaces/:id/members/:uid',
    auth,
    wrap(async (req, res) => {
      const s = await loadSpace(int(req.params.id, 'id'), req.user);
      const uid = int(req.params.uid, 'uid');
      if (uid === s.owner_id) bad('O criador não pode ser removido', 403);
      if (!(await isStaff(s, req.user))) bad('Sem permissão', 403);
      await run('DELETE FROM space_members WHERE space_id=? AND user_id=?', s.id, uid);
      res.json({ ok: true });
    }),
  );
  app.post(
    '/api/spaces/:id/events',
    auth,
    wrap(async (req, res) => {
      const s = await loadSpace(int(req.params.id, 'id'), req.user);
      if (s.kind !== 'community') bad('Só comunidades têm eventos');
      if (!(await isStaff(s, req.user))) bad('Só administradores criam eventos', 403);
      const title = str(req.body.title, 'Título', 3, 60);
      const description = typeof req.body.description === 'string' ? req.body.description.trim().slice(0, 200) : '';
      const at = String(req.body.startsAt || '');
      if (!/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/.test(at) || Number.isNaN(Date.parse(at))) bad('Data inválida');
      const r = await run(
        'INSERT INTO space_events (space_id, user_id, title, description, starts_at) VALUES (?,?,?,?,?)',
        s.id,
        req.user.id,
        title,
        description,
        at,
      );
      for (const m of await all(
        "SELECT user_id FROM space_members WHERE space_id=? AND status='active' AND user_id != ?",
        s.id,
        req.user.id,
      ))
        await notifyK(m.user_id, 'Novo evento', `${title} em ${s.name}.`, 'event', 'space:' + s.id);
      res.status(201).json({ id: r.id });
    }),
  );
  app.delete(
    '/api/spaces/:id/events/:eid',
    auth,
    wrap(async (req, res) => {
      const s = await loadSpace(int(req.params.id, 'id'), req.user);
      if (!(await isStaff(s, req.user))) bad('Sem permissão', 403);
      await run('DELETE FROM space_events WHERE id=? AND space_id=?', int(req.params.eid, 'eid'), s.id);
      res.json({ ok: true });
    }),
  );

  /* ---------- chat de grupo e de comunidade ---------- */
  const roomRow = async id =>
    await get(
      'SELECT m.id, m.space_id, m.user_id, m.text, m.image, m.game_id, m.created_at, u.name AS author, u.avatar AS author_avatar, u.frame AS author_frame, u.ncolor AS author_ncolor, u.title AS author_title, u.bubble AS author_bubble, g.title AS game_title FROM room_msgs m JOIN users u ON u.id = m.user_id LEFT JOIN games g ON g.id = m.game_id WHERE m.id = ?',
      id,
    );
  app.get(
    '/api/spaces/:id/messages',
    auth,
    wrap(async (req, res) => {
      const s = await loadSpace(int(req.params.id, 'id'), req.user);
      if (!(await member(s.id, req.user.id))) bad('Entre para ver o chat', 403);
      const rows = (
        await all(
          `SELECT m.id, m.space_id, m.user_id, m.text, m.image, m.game_id, m.created_at, u.name AS author, u.avatar AS author_avatar, u.frame AS author_frame, u.ncolor AS author_ncolor, u.title AS author_title, u.bubble AS author_bubble, g.title AS game_title
      FROM room_msgs m JOIN users u ON u.id = m.user_id LEFT JOIN games g ON g.id = m.game_id WHERE m.space_id = ? ORDER BY m.id DESC LIMIT 100`,
          s.id,
        )
      ).reverse();
      const lastId = rows.length ? rows[rows.length - 1].id : 0;
      await run(
        'INSERT INTO room_reads (user_id, space_id, last_id) VALUES (?,?,?) ON CONFLICT(user_id, space_id) DO UPDATE SET last_id = GREATEST(room_reads.last_id, excluded.last_id)',
        req.user.id,
        s.id,
        lastId,
      );
      res.json({ messages: rows.map(withSkin) });
    }),
  );
  app.post(
    '/api/spaces/:id/messages',
    auth,
    wrap(async (req, res) => {
      const s = await loadSpace(int(req.params.id, 'id'), req.user);
      if (!(await member(s.id, req.user.id))) bad('Entre para conversar', 403);
      const raw = req.body.image;
      const text = typeof req.body.text === 'string' ? req.body.text.trim().slice(0, val('maxMsgLen')) : '';
      let gid = null;
      if (req.body.gameId) gid = (await loadGame(int(req.body.gameId, 'gameId'), req.user)).id;
      if (!text && !raw && !gid) bad('Escreva uma mensagem');
      await chatRules(req.user.id, text, raw);
      const img = await image(raw);
      const r = await run(
        'INSERT INTO room_msgs (space_id, user_id, text, image, game_id) VALUES (?,?,?,?,?)',
        s.id,
        req.user.id,
        text,
        img,
        gid,
      );
      const msg = withSkin(await roomRow(r.id));
      await run(
        'INSERT INTO room_reads (user_id, space_id, last_id) VALUES (?,?,?) ON CONFLICT(user_id, space_id) DO UPDATE SET last_id = GREATEST(room_reads.last_id, excluded.last_id)',
        req.user.id,
        s.id,
        msg.id,
      );
      for (const m of await all(
        "SELECT user_id FROM space_members WHERE space_id=? AND status='active' AND user_id != ?",
        s.id,
        req.user.id,
      ))
        pushTo(m.user_id, { type: 'room', message: msg, space: { id: s.id, name: s.name, kind: s.kind } });
      await mentions(text, req.user, 'space:' + s.id, 'em ' + s.name);
      res.status(201).json({ message: msg });
    }),
  );

  /* ---------- curtidas e remoção ---------- */
  app.post(
    '/api/posts/:id/like',
    auth,
    wrap(async (req, res) => {
      const id = int(req.params.id, 'id');
      if (!(await get('SELECT 1 FROM posts WHERE id = ?', id))) bad('Post não encontrado', 404);
      const had = await get('SELECT 1 FROM likes WHERE post_id = ? AND user_id = ?', id, req.user.id);
      if (had) await run('DELETE FROM likes WHERE post_id = ? AND user_id = ?', id, req.user.id);
      else await run('INSERT INTO likes (post_id, user_id) VALUES (?,?)', id, req.user.id);
      res.json({ liked: !had });
    }),
  );
  app.delete(
    '/api/posts/:id',
    auth,
    wrap(async (req, res) => {
      const p = await get('SELECT * FROM posts WHERE id = ?', int(req.params.id, 'id'));
      if (!p) bad('Post não encontrado', 404);
      if (p.user_id !== req.user.id && req.user.role !== 'admin') bad('Sem permissão', 403);
      await run('DELETE FROM posts WHERE id = ?', p.id);
      res.json({ ok: true });
    }),
  );

  /* ---------- lista de amigos ---------- */
  app.get('/api/friends', auth, async (req, res) => {
    const rows = await all(
      `SELECT f.status, f.requester_id, f.addressee_id,
    u.id AS id, u.name AS name, u.avatar AS avatar, (u.last_seen > now() - interval '3 minutes') AS on_now FROM friends f
    JOIN users u ON u.id = CASE WHEN f.requester_id = ? THEN f.addressee_id ELSE f.requester_id END
    WHERE f.requester_id = ? OR f.addressee_id = ?`,
      req.user.id,
      req.user.id,
      req.user.id,
    );
    res.json({
      friends: rows.map(r => ({
        id: r.id,
        name: r.name,
        avatar: r.avatar,
        status: r.status,
        incoming: r.status === 'pending' && r.addressee_id === req.user.id,
        online: r.status === 'accepted' && !!r.on_now,
      })),
    });
  });
  app.post(
    '/api/friends/:id/accept',
    auth,
    wrap(async (req, res) => {
      const r = await run(
        "UPDATE friends SET status='accepted' WHERE requester_id = ? AND addressee_id = ? AND status='pending'",
        int(req.params.id, 'id'),
        req.user.id,
      );
      if (!r.changes) bad('Pedido não encontrado', 404);
      await emit(Number(req.params.id), 'Amizade aceita', `${req.user.name} aceitou seu pedido. Vocês já podem conversar.`, {
        kind: 'friend',
        ref: 'user:' + req.user.id,
      });
      res.json({ ok: true });
    }),
  );
  app.delete(
    '/api/friends/:id',
    auth,
    wrap(async (req, res) => {
      const id = int(req.params.id, 'id');
      await run(
        'DELETE FROM friends WHERE (requester_id=? AND addressee_id=?) OR (requester_id=? AND addressee_id=?)',
        req.user.id,
        id,
        id,
        req.user.id,
      );
      res.json({ ok: true });
    }),
  );
}
