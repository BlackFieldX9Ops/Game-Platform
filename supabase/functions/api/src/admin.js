// Painel de gestão: resumo, denúncias, usuários, moderação, jogos, mensagens, manutenção, alertas, lixeira, gráficos e auditoria.
import { all, get, run } from './db.js';
import { bad, int, parseJ, wrap } from './http.js';
import {
  ONLINE_SQL,
  PERMS,
  adminOnly,
  alertAdmins,
  auth,
  fmtUid,
  loadGame,
  logAct,
  maintenance,
  notify,
  permsOf,
  setMaintenance,
  staffCan,
  staffOnly,
} from './ctx.js';
import { AUD, enqueue, system } from './notifications.js';
import { removeGame } from './games.js';
import { pushAll, pushTo } from './realtime.js';
import { confirmCheck } from './staff-confirm.js';

export function mountAdmin(app) {
  // ---------- resumo e denúncias ----------
  app.get('/api/admin/overview', auth, staffOnly, async (req, res) => {
    const n = async (sql, ...p) => (await get(sql, ...p)).n;
    res.json({
      users: await n('SELECT COUNT(*) AS n FROM users'),
      games: await n("SELECT COUNT(*) AS n FROM games WHERE status='published'"),
      openReports: await n("SELECT COUNT(*) AS n FROM reports WHERE status='open'"),
      plays: await n('SELECT COALESCE(SUM(plays),0) AS n FROM games'),
      newUsers7d: await n("SELECT COUNT(*) AS n FROM users WHERE created_at >= now() - interval '7 days'"),
      suspended: await n("SELECT COUNT(*) AS n FROM users WHERE status = 'suspended'"),
      banned: await n("SELECT COUNT(*) AS n FROM users WHERE status = 'banned'"),
      staff: await n("SELECT COUNT(*) AS n FROM users WHERE role IN ('admin','mod')"),
      reviews: await n('SELECT COUNT(*) AS n FROM reviews'),
      posts: await n('SELECT COUNT(*) AS n FROM posts'),
      comments: await n('SELECT COUNT(*) AS n FROM comments'),
      online: await n(`SELECT COUNT(*) AS n FROM users WHERE ${ONLINE_SQL}`),
      recent: await all('SELECT id, actor, action, detail, created_at FROM logs ORDER BY id DESC LIMIT 8'),
      ...(req.user.role === 'admin'
        ? {
            coinsInCirculation: await n('SELECT COALESCE(SUM(coins),0) AS n FROM users'),
            sales: await n('SELECT COUNT(*) AS n FROM purchases'),
          }
        : {}),
    });
  });
  app.get('/api/admin/reports', auth, staffCan('reports'), async (_req, res) => {
    res.json({
      reports: await all(`SELECT r.id, r.target_type, r.target_id, r.reason, r.created_at, u.name AS reporter,
    CASE r.target_type WHEN 'game' THEN (SELECT title FROM games WHERE id = r.target_id)
      WHEN 'user' THEN (SELECT name FROM users WHERE id = r.target_id)
      WHEN 'post' THEN (SELECT substr(text, 1, 60) FROM posts WHERE id = r.target_id) END AS target_title FROM reports r JOIN users u ON u.id = r.reporter_id WHERE r.status = 'open' ORDER BY r.id`),
    });
  });
  app.post(
    '/api/admin/reports/:id/resolve',
    auth,
    staffCan('reports'),
    wrap(async (req, res) => {
      const r = await get("SELECT * FROM reports WHERE id = ? AND status = 'open'", int(req.params.id, 'id'));
      if (!r) bad('Denúncia não encontrada', 404);
      const action = req.body.action;
      if (!['dismiss', 'remove'].includes(action)) bad('Ação inválida');
      if (action === 'remove') {
        if (r.target_type === 'game') {
          const g = await get('SELECT * FROM games WHERE id = ?', r.target_id);
          if (g) await removeGame(g);
        }
        if (r.target_type === 'post') await run('DELETE FROM posts WHERE id = ?', r.target_id);
        if (r.target_type === 'user') await run("UPDATE users SET status = 'suspended' WHERE id = ? AND role <> 'admin'", r.target_id);
      }
      await run('UPDATE reports SET status = ? WHERE id = ?', action === 'remove' ? 'actioned' : 'dismissed', r.id);
      await logAct(req, action === 'remove' ? 'Conteúdo removido' : 'Denúncia mantida', `${r.target_type} #${r.target_id} · ${r.reason}`);
      res.json({ ok: true });
    }),
  );
  app.get('/api/admin/games', auth, adminOnly, async (req, res) => {
    const w = ["g.status != 'removed'"],
      p = [],
      q = req.query;
    if (q.creator === 'me') {
      w.push('g.owner_id = ?');
      p.push(req.user.id);
    }
    if (q.creator === 'others') {
      w.push('g.owner_id != ? AND g.ai = 0');
      p.push(req.user.id);
    }
    if (q.creator === 'ai') w.push('g.ai = 1');
    if (['published', 'unpublished'].includes(q.status)) {
      w.push('g.status = ?');
      p.push(q.status);
    }
    if (q.owner) {
      w.push('g.owner_id = ?');
      p.push(int(q.owner, 'owner'));
    }
    if (q.q) {
      w.push('g.title ILIKE ?');
      p.push(`%${String(q.q).slice(0, 40)}%`);
    }
    const rows = await all(
      `SELECT g.id, g.title, g.category, g.dim, g.status, g.visibility, g.featured, g.plays, g.ai, g.version, g.created_at, g.owner_id, u.name AS developer,
    g.cover, (SELECT COUNT(*) FROM reports r WHERE r.target_type = 'game' AND r.target_id = g.id AND r.status = 'open') AS reports
    FROM games g JOIN users u ON u.id = g.owner_id ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY g.id DESC LIMIT 200`,
      ...p,
    );
    res.json({
      games: rows.map(g => ({ ...g, featured: !!g.featured, ai: !!g.ai, mine: g.owner_id === req.user.id })),
    });
  });
  app.post(
    '/api/admin/games/:id/feature',
    auth,
    adminOnly,
    wrap(async (req, res) => {
      const g = await loadGame(int(req.params.id, 'id'), req.user),
        on = req.body.featured ? 1 : 0;
      if (on && (await get('SELECT COUNT(*) AS n FROM games WHERE featured = 1')).n >= 8 && !g.featured)
        bad('No máximo 8 jogos em destaque');
      await run('UPDATE games SET featured = ? WHERE id = ?', on, g.id);
      await logAct(req, on ? 'Jogo destacado' : 'Destaque removido', g.title);
      res.json({ ok: true });
    }),
  );
  app.get('/api/admin/logs', auth, adminOnly, async (_req, res) => {
    res.json({ logs: await all('SELECT id, actor, action, detail, created_at FROM logs ORDER BY id DESC LIMIT 60') });
  });

  const isAdmin = u => u.role === 'admin';
  const dateBR = s =>
    String(s || '')
      .slice(0, 10)
      .split('-')
      .reverse()
      .join('/');
  const esc = s => String(s).replace(/[%_\\]/g, m => '\\' + m);

  // ---------- usuários ----------
  app.get('/api/admin/users', auth, staffCan('users'), async (req, res) => {
    const q = req.query,
      w = [],
      p = [];
    if (q.q) {
      const t = String(q.q).trim().slice(0, 60),
        asId = /^#?\d{1,6}$/.test(t) ? Number(t.replace('#', '')) : null;
      const like = `%${esc(t.toLowerCase())}%`;
      w.push(
        `(LOWER(name) LIKE ? ESCAPE '\\'${isAdmin(req.user) ? " OR LOWER(email) LIKE ? ESCAPE '\\'" : ''}${asId !== null ? ' OR uid = ?' : ''})`,
      );
      p.push(like);
      if (isAdmin(req.user)) p.push(like);
      if (asId !== null) p.push(asId);
    }
    if (['active', 'suspended', 'banned'].includes(q.status)) {
      w.push('status = ?');
      p.push(q.status);
    }
    if (['user', 'mod', 'admin'].includes(q.role)) {
      w.push('role = ?');
      p.push(q.role);
    }
    if (q.plan === 'studio') w.push("(role = 'admin' OR (studio_until IS NOT NULL AND studio_until::timestamptz > now()))");
    const where = w.length ? 'WHERE ' + w.join(' AND ') : '';
    const limit = Math.min(500, Math.max(1, Number(q.limit) || 200)),
      offset = Math.max(0, Number(q.offset) || 0);
    const total = (await get(`SELECT COUNT(*) AS n FROM users ${where}`, ...p)).n;
    const email = isAdmin(req.user) ? 'email, ' : '';
    const users = await all(
      `SELECT id, uid, name, ${email}role, status, status_until, status_reason, xp, avatar, created_at, studio_until, (SELECT COUNT(*) FROM games WHERE owner_id = users.id AND status != 'removed') AS games FROM users ${where} ORDER BY id DESC LIMIT ? OFFSET ?`,
      ...p,
      limit,
      offset,
    );
    res.json({ users: users.map(u => ({ ...u, uidFmt: fmtUid(u) })), total });
  });

  app.get(
    '/api/admin/users/:id',
    auth,
    staffCan('users'),
    wrap(async (req, res) => {
      const id = int(req.params.id, 'id'),
        adm = isAdmin(req.user);
      const u = await get('SELECT * FROM users WHERE id = ?', id);
      if (!u) bad('Usuário não encontrado', 404);
      const n = async sql => (await get(sql, id)).n;
      const out = {
        id: u.id,
        uid: u.uid,
        uidFmt: fmtUid(u),
        name: u.name,
        role: u.role,
        status: u.status,
        status_until: u.status_until,
        status_reason: u.status_reason,
        xp: u.xp,
        avatar: u.avatar || null,
        bio: u.bio || '',
        created_at: u.created_at,
        counts: {
          games: await n("SELECT COUNT(*) AS n FROM games WHERE owner_id = ? AND status != 'removed'"),
          reviews: await n('SELECT COUNT(*) AS n FROM reviews WHERE user_id = ?'),
          posts: await n('SELECT COUNT(*) AS n FROM posts WHERE user_id = ?'),
          comments: await n('SELECT COUNT(*) AS n FROM comments WHERE user_id = ?'),
          library: await n('SELECT COUNT(*) AS n FROM library WHERE user_id = ?'),
          reportsAgainst: await n("SELECT COUNT(*) AS n FROM reports WHERE target_type = 'user' AND target_id = ?"),
          reportsMade: await n('SELECT COUNT(*) AS n FROM reports WHERE reporter_id = ?'),
        },
        games: await all(
          "SELECT id, title, status, plays, created_at FROM games WHERE owner_id = ? AND status != 'removed' ORDER BY id DESC LIMIT 8",
          id,
        ),
        recent: {
          posts: await all('SELECT id, substr(text,1,140) AS text, created_at FROM posts WHERE user_id = ? ORDER BY id DESC LIMIT 5', id),
          comments: await all(
            'SELECT id, substr(text,1,140) AS text, created_at FROM comments WHERE user_id = ? ORDER BY id DESC LIMIT 5',
            id,
          ),
          reviews: await all(
            'SELECT r.id, r.stars, substr(r.text,1,140) AS text, r.created_at, g.title AS game FROM reviews r JOIN games g ON g.id = r.game_id WHERE r.user_id = ? ORDER BY r.id DESC LIMIT 5',
            id,
          ),
        },
        history: await all(
          'SELECT id, actor, role, action, detail, created_at FROM logs WHERE target_id = ? ORDER BY id DESC LIMIT 30',
          id,
        ),
        perms: permsOf(u),
        lastSeen: u.last_seen || null,
      };
      if (adm) {
        out.email = u.email;
        out.emailVerified = !!u.email_verified;
        out.google = !!u.google_id;
        out.coins = u.coins || 0;
        out.studio_until = u.studio_until;
        out.premium_until = u.premium_until;
        out.purchases = await all(
          'SELECT p.game_id, g.title, p.created_at FROM purchases p JOIN games g ON g.id = p.game_id WHERE p.user_id = ? ORDER BY p.created_at DESC LIMIT 8',
          id,
        );
      }
      res.json({ user: out });
    }),
  );

  app.post(
    '/api/admin/users/:id/status',
    auth,
    staffCan('users'),
    wrap(async (req, res) => {
      const id = int(req.params.id, 'id'),
        status = req.body.status,
        adm = isAdmin(req.user);
      if (!['active', 'suspended', 'banned'].includes(status)) bad('Status inválido');
      const t = await get('SELECT * FROM users WHERE id = ?', id);
      if (!t) bad('Usuário não encontrado', 404);
      if (id === req.user.id) bad('Você não pode alterar a própria conta');
      if (t.role === 'admin') bad('Contas de administrador não podem ser suspensas aqui', 403);
      if (t.role === 'mod' && !adm) bad('Só o administrador altera moderadores', 403);
      const reason = typeof req.body.reason === 'string' ? req.body.reason.trim().slice(0, 140) : '';
      const days = req.body.days === undefined || req.body.days === null || req.body.days === '' ? null : Number(req.body.days);
      if (days !== null && (!Number.isInteger(days) || days < 1 || days > 365)) bad('Prazo inválido (1 a 365 dias)');
      if (status === 'banned' || t.status === 'banned') await confirmCheck(req);
      if (status === 'banned') {
        if (!adm) bad('Só o administrador pode banir', 403);
        if (reason.length < 5) bad('Escreva o motivo do banimento (mínimo 5 letras)');
      }
      if (status === 'suspended' && !adm) {
        if (days === null || days > 30) bad('Moderadores suspendem de 1 a 30 dias');
        if (reason.length < 5) bad('Escreva o motivo da suspensão (mínimo 5 letras)');
      }
      if (status === 'active' && t.status === 'banned' && !adm) bad('Só o administrador desbane', 403);
      if (status === 'active') await run("UPDATE users SET status = 'active', status_until = NULL, status_reason = '' WHERE id = ?", id);
      else if (status === 'banned')
        await run("UPDATE users SET status = 'banned', status_until = NULL, status_reason = ? WHERE id = ?", reason, id);
      else if (days)
        await run(
          "UPDATE users SET status = 'suspended', status_until = now() + ?::interval, status_reason = ? WHERE id = ?",
          `+${days} days`,
          reason,
          id,
        );
      else await run("UPDATE users SET status = 'suspended', status_until = NULL, status_reason = ? WHERE id = ?", reason, id);
      const label = { active: 'Usuário reativado', suspended: 'Usuário suspenso', banned: 'Usuário banido' }[status];
      await logAct(req, label, `${t.name}${days ? ` · ${days} dia(s)` : ''}${reason ? ` · ${reason}` : ''}`, id);
      const u2 = await get('SELECT status, status_until, status_reason FROM users WHERE id = ?', id);
      res.json({ ok: true, ...u2 });
    }),
  );

  // Perfil de acesso: só o administrador promove ou rebaixa moderadores.
  app.post(
    '/api/admin/users/:id/role',
    auth,
    adminOnly,
    wrap(async (req, res) => {
      await confirmCheck(req);
      const id = int(req.params.id, 'id'),
        role = req.body.role;
      if (!['user', 'mod'].includes(role)) bad('Perfil inválido');
      const t = await get('SELECT * FROM users WHERE id = ?', id);
      if (!t) bad('Usuário não encontrado', 404);
      if (id === req.user.id || t.role === 'admin') bad('Não é possível alterar o perfil de um administrador', 403);
      if (t.status !== 'active') bad('Reative a conta antes de mudar o perfil');
      await run('UPDATE users SET role = ? WHERE id = ?', role, id);
      await logAct(req, role === 'mod' ? 'Moderador nomeado' : 'Moderador removido', t.name, id);
      await notify(
        id,
        role === 'mod' ? 'Você agora é moderador' : 'Seu perfil de moderador foi removido',
        role === 'mod' ? 'Você pode moderar comentários e denúncias pelo painel no computador.' : '',
        '',
        'security',
      );
      res.json({ ok: true, role });
    }),
  );

  // ---------- moderação de conteúdo ----------
  const KINDS = {
    review: { table: 'reviews', label: 'avaliação' },
    comment: { table: 'comments', label: 'comentário' },
    post: { table: 'posts', label: 'publicação' },
  };
  app.get(
    '/api/admin/content',
    auth,
    staffCan('content'),
    wrap(async (req, res) => {
      const kind = req.query.kind;
      if (!KINDS[kind]) bad('Tipo inválido');
      const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50)),
        before = Number(req.query.before) || 0;
      const w = [],
        p = [];
      if (before) {
        w.push('t.id < ?');
        p.push(before);
      }
      if (req.query.q) {
        const like = `%${esc(String(req.query.q).trim().slice(0, 60).toLowerCase())}%`;
        w.push("(LOWER(t.text) LIKE ? ESCAPE '\\' OR LOWER(u.name) LIKE ? ESCAPE '\\')");
        p.push(like, like);
      }
      if (req.query.user) {
        w.push('t.user_id = ?');
        p.push(int(req.query.user, 'user'));
      }
      const where = w.length ? 'WHERE ' + w.join(' AND ') : '';
      const sel = {
        review: `SELECT t.id, t.text, t.stars, t.created_at, u.id AS author_id, u.name AS author, g.title AS target, NULL AS reports FROM reviews t JOIN users u ON u.id = t.user_id JOIN games g ON g.id = t.game_id`,
        comment: `SELECT t.id, t.text, NULL AS stars, t.created_at, u.id AS author_id, u.name AS author, substr(po.text,1,50) AS target, NULL AS reports FROM comments t JOIN users u ON u.id = t.user_id JOIN posts po ON po.id = t.post_id`,
        post: `SELECT t.id, t.text, NULL AS stars, t.created_at, u.id AS author_id, u.name AS author, g.title AS target, (SELECT COUNT(*) FROM reports r WHERE r.target_type = 'post' AND r.target_id = t.id AND r.status = 'open') AS reports FROM posts t JOIN users u ON u.id = t.user_id LEFT JOIN games g ON g.id = t.game_id`,
      }[kind];
      const items = await all(`${sel} ${where} ORDER BY t.id DESC LIMIT ?`, ...p, limit + 1);
      const more = items.length > limit;
      res.json({ items: items.slice(0, limit).map(i => ({ ...i, kind })), more });
    }),
  );

  app.post(
    '/api/admin/content/delete',
    auth,
    staffCan('content'),
    wrap(async (req, res) => {
      const list = Array.isArray(req.body.items) ? req.body.items.slice(0, 100) : [];
      if (!list.length) bad('Nada selecionado');
      const reason = typeof req.body.reason === 'string' ? req.body.reason.trim().slice(0, 100) : '';
      if (reason.length < 3) bad('Escreva o motivo da remoção');
      let removed = 0;
      for (const it of list) {
        const k = KINDS[it && it.kind],
          id = Number(it && it.id);
        if (!k || !Number.isInteger(id)) continue;
        const row = await get(
          `SELECT t.id, t.text, t.user_id, u.name, u.role FROM ${k.table} t JOIN users u ON u.id = t.user_id WHERE t.id = ?`,
          id,
        );
        if (!row) continue;
        if (row.role === 'admin' && !isAdmin(req.user)) continue;
        const full = await get(`SELECT * FROM ${k.table} WHERE id = ?`, id);
        await run(
          'INSERT INTO trash (kind, ref_id, user_id, author, data, reason, actor) VALUES (?,?,?,?,?,?,?)',
          it.kind,
          id,
          row.user_id,
          row.name,
          JSON.stringify(full),
          reason,
          req.user.name,
        );
        await run(`DELETE FROM ${k.table} WHERE id = ?`, id);
        await logAct(
          req,
          `Removido: ${k.label}`,
          `${row.name} · "${String(row.text || '')
            .replace(/\s+/g, ' ')
            .slice(0, 80)}" · ${reason}`,
          row.user_id,
        );
        await notify(row.user_id, `Sua ${k.label} foi removida`, reason);
        removed++;
      }
      res.json({ ok: true, removed });
    }),
  );

  // ---------- jogos e jogadores ----------
  // Quem está jogando agora: some ao sair do jogo, ao ficar offline ou depois de 45 minutos.
  const playersNow = async () => {
    const out = {};
    for (const p of await all(
      "SELECT p.game_id, p.user_id FROM playing p JOIN users u ON u.id = p.user_id WHERE p.at > now() - interval '45 minutes' AND u.last_seen > now() - interval '3 minutes'",
    ))
      (out[p.game_id] ||= []).push(p.user_id);
    return out;
  };

  app.get('/api/admin/games/stats', auth, staffCan('games'), async (req, res) => {
    const q = req.query,
      w = ["g.status != 'removed'"],
      p = [];
    if (['published', 'unpublished'].includes(q.status)) {
      w.push('g.status = ?');
      p.push(q.status);
    }
    if (q.q) {
      w.push("(LOWER(g.title) LIKE ? ESCAPE '\\' OR LOWER(u.name) LIKE ? ESCAPE '\\')");
      const l = `%${esc(String(q.q).trim().slice(0, 40).toLowerCase())}%`;
      p.push(l, l);
    }
    const now = await playersNow();
    const rows = (
      await all(
        `SELECT g.id, g.title, g.category, g.dim, g.status, g.visibility, g.featured, g.plays, g.settings, g.created_at, u.id AS owner_id, u.name AS developer,
      (SELECT COUNT(*) FROM library l WHERE l.game_id = g.id AND l.user_id != g.owner_id) AS library, (SELECT COUNT(*) FROM purchases pu WHERE pu.game_id = g.id) AS buyers,
      (SELECT COUNT(*) FROM game_plays gp WHERE gp.game_id = g.id) AS players, (SELECT COUNT(*) FROM reviews r WHERE r.game_id = g.id) AS reviews,
      (SELECT ROUND(AVG(r.stars), 1) FROM reviews r WHERE r.game_id = g.id) AS rating,
      (SELECT COUNT(*) FROM reports rp WHERE rp.target_type = 'game' AND rp.target_id = g.id AND rp.status = 'open') AS reports
      FROM games g JOIN users u ON u.id = g.owner_id WHERE ${w.join(' AND ')} LIMIT 500`,
        ...p,
      )
    ).map(g => ({
      ...g,
      featured: !!g.featured,
      price: Math.round(Number(parseJ(g.settings, {}).price)) || 0,
      settings: undefined,
      online: (now[g.id] || []).length,
    }));
    const key =
      { plays: 'plays', library: 'library', players: 'players', online: 'online', rating: 'rating', reports: 'reports', new: 'id' }[
        q.sort
      ] || 'plays';
    rows.sort((a, b) => (b[key] || 0) - (a[key] || 0) || b.id - a.id);
    res.json({
      games: rows.slice(0, 200),
      total: rows.length,
      totals: {
        games: rows.length,
        published: rows.filter(g => g.status === 'published').length,
        plays: rows.reduce((s, g) => s + g.plays, 0),
        library: rows.reduce((s, g) => s + g.library, 0),
        playingNow: Object.values(now).reduce((s, l) => s + l.length, 0),
      },
    });
  });

  app.get(
    '/api/admin/games/:id/players',
    auth,
    staffCan('games'),
    wrap(async (req, res) => {
      const id = int(req.params.id, 'id'),
        adm = isAdmin(req.user);
      const g = await get(
        'SELECT g.id, g.title, g.category, g.dim, g.status, g.visibility, g.featured, g.plays, g.version, g.created_at, g.updated_at, g.settings, u.id AS owner_id, u.name AS developer FROM games g JOIN users u ON u.id = g.owner_id WHERE g.id = ?',
        id,
      );
      if (!g) bad('Jogo não encontrado', 404);
      const names = async ids =>
        ids.length ? await all(`SELECT id, name FROM users WHERE id IN (${ids.map(() => '?').join(',')})`, ...ids) : [];
      const out = {
        game: {
          id: g.id,
          title: g.title,
          category: g.category,
          dim: g.dim,
          status: g.status,
          visibility: g.visibility,
          featured: !!g.featured,
          plays: g.plays,
          version: g.version,
          created_at: g.created_at,
          updated_at: g.updated_at,
          owner_id: g.owner_id,
          developer: g.developer,
          price: Math.round(Number(parseJ(g.settings, {}).price)) || 0,
        },
        playingNow: await names((await playersNow())[id] || []),
        counts: {
          library: (await get('SELECT COUNT(*) AS n FROM library WHERE game_id = ? AND user_id != ?', id, g.owner_id)).n,
          players: (await get('SELECT COUNT(*) AS n FROM game_plays WHERE game_id = ?', id)).n,
          wishlist: (await get('SELECT COUNT(*) AS n FROM wishlist WHERE game_id = ?', id)).n,
          reviews: (await get('SELECT COUNT(*) AS n FROM reviews WHERE game_id = ?', id)).n,
          reports: (await get("SELECT COUNT(*) AS n FROM reports WHERE target_type = 'game' AND target_id = ? AND status = 'open'", id)).n,
        },
        rating: (await get('SELECT ROUND(AVG(stars), 1) AS r FROM reviews WHERE game_id = ?', id)).r,
        players: await all(
          'SELECT u.id, u.name, gp.plays, gp.last_at FROM game_plays gp JOIN users u ON u.id = gp.user_id WHERE gp.game_id = ? ORDER BY gp.last_at DESC LIMIT 40',
          id,
        ),
        reviews: await all(
          'SELECT r.id, r.stars, substr(r.text,1,140) AS text, r.created_at, u.name AS author FROM reviews r JOIN users u ON u.id = r.user_id WHERE r.game_id = ? ORDER BY r.id DESC LIMIT 6',
          id,
        ),
      };
      if (adm) {
        out.counts.buyers = (await get('SELECT COUNT(*) AS n FROM purchases WHERE game_id = ?', id)).n;
        out.earned = (
          await get("SELECT COALESCE(SUM(cut),0) AS n FROM sales WHERE kind = 'game' AND ref = ? AND refunded_at IS NULL", String(id))
        ).n;
      }
      res.json(out);
    }),
  );

  // Despublicar / republicar: moderador e administrador, sempre com motivo ao despublicar.
  app.post(
    '/api/admin/games/:id/status',
    auth,
    staffCan('games'),
    wrap(async (req, res) => {
      const id = int(req.params.id, 'id'),
        status = req.body.status;
      if (!['published', 'unpublished'].includes(status)) bad('Estado inválido');
      const g = await get("SELECT * FROM games WHERE id = ? AND status != 'removed'", id);
      if (!g) bad('Jogo não encontrado', 404);
      const reason = typeof req.body.reason === 'string' ? req.body.reason.trim().slice(0, 140) : '';
      if (status === 'unpublished' && reason.length < 5) bad('Escreva o motivo (mínimo 5 letras)');
      await run('UPDATE games SET status = ?, updated_at = now() WHERE id = ?', status, id);
      if (status === 'unpublished') await run('UPDATE games SET featured = 0 WHERE id = ?', id);
      await logAct(
        req,
        status === 'published' ? 'Jogo republicado' : 'Jogo despublicado',
        `${g.title}${reason ? ' · ' + reason : ''}`,
        g.owner_id,
      );
      if (g.owner_id !== req.user.id)
        await notify(
          g.owner_id,
          status === 'published' ? 'Jogo republicado' : 'Jogo despublicado pela administração',
          status === 'published' ? `${g.title} voltou para a Loja.` : `${g.title}: ${reason}`,
        );
      res.json({ ok: true });
    }),
  );

  // ---------- mensagens da administração ----------
  const audIds = async k => (await all(`SELECT id FROM users WHERE ${AUD[k].sql}`, ...(AUD[k].p ? AUD[k].p() : []))).map(r => r.id);

  app.get('/api/admin/broadcast/count', auth, adminOnly, async (req, res) => {
    const k = req.query.audience;
    if (!AUD[k]) bad('Público inválido');
    res.json({ count: (await audIds(k)).length, name: AUD[k].name });
  });
  app.get('/api/admin/broadcasts', auth, adminOnly, async (_req, res) => {
    res.json({
      broadcasts: (
        await all(
          'SELECT b.id, b.actor, b.audience, b.user_id, u.name AS to_name, b.title, b.body, b.important, b.count, b.created_at FROM broadcasts b LEFT JOIN users u ON u.id = b.user_id ORDER BY b.id DESC LIMIT 40',
        )
      ).map(b => ({
        ...b,
        important: !!b.important,
        audienceName: b.audience === 'user' ? b.to_name || 'Usuário' : (AUD[b.audience] || {}).name || b.audience,
      })),
    });
  });
  app.post(
    '/api/admin/broadcast',
    auth,
    staffCan('msgs'),
    wrap(async (req, res) => {
      const b = req.body,
        aud = String(b.audience || '');
      const title = typeof b.title === 'string' ? b.title.trim() : '',
        body = typeof b.body === 'string' ? b.body.trim() : '';
      if (title.length < 2 || title.length > 60) bad('Título de 2 a 60 letras');
      if (body.length < 2 || body.length > 300) bad('Mensagem de 2 a 300 letras');
      const kind = b.important ? 'notice' : 'admin';
      let ids = [],
        target = null;
      if (aud === 'user') {
        target = await get('SELECT id, name, status FROM users WHERE id = ?', int(b.userId, 'userId'));
        if (!target) bad('Usuário não encontrado', 404);
        const nid = (
          await run(
            "INSERT INTO notifications (user_id, title, body, kind, category) VALUES (?,?,?,?, 'admin')",
            target.id,
            title,
            body,
            kind,
          )
        ).id;
        ids = [target.id];
        await enqueue(Number(nid), ids, 'admin', { title, body, important: !!b.important });
      } else {
        if (!isAdmin(req.user)) bad('Só o administrador envia para grupos', 403);
        await confirmCheck(req);
        if (!AUD[aud]) bad('Público inválido');
        ids = await audIds(aud);
        if (aud === 'all') {
          const nid = (
            await run("INSERT INTO notifications (user_id, title, body, kind, category) VALUES (NULL,?,?,?, 'admin')", title, body, kind)
          ).id;
          await enqueue(Number(nid), ids, 'admin', { title, body, important: !!b.important });
        } else
          for (const id of ids) {
            const nid = (
              await run("INSERT INTO notifications (user_id, title, body, kind, category) VALUES (?,?,?,?, 'admin')", id, title, body, kind)
            ).id;
            await enqueue(Number(nid), [id], 'admin', { title, body, important: !!b.important });
          }
      }
      await run(
        'INSERT INTO broadcasts (actor_id, actor, audience, user_id, title, body, important, count) VALUES (?,?,?,?,?,?,?,?)',
        req.user.id,
        req.user.name,
        aud,
        target ? target.id : null,
        title,
        body,
        b.important ? 1 : 0,
        ids.length,
      );
      await logAct(
        req,
        'Mensagem enviada',
        `${target ? target.name : AUD[aud].name} (${ids.length}) · ${title}`,
        target ? target.id : null,
      );
      if (aud === 'all') pushAll({ type: 'games' });
      else for (const id of ids) pushTo(id, { type: 'games' });
      res.json({ ok: true, count: ids.length });
    }),
  );

  // ---------- modo manutenção ----------
  app.get('/api/admin/maintenance', auth, adminOnly, (_req, res) => {
    const m = maintenance();
    res.json({ on: !!m, msg: m ? m.msg || '' : '' });
  });
  app.post(
    '/api/admin/maintenance',
    auth,
    adminOnly,
    wrap(async (req, res) => {
      const on = !!req.body.on,
        msg = typeof req.body.msg === 'string' ? req.body.msg.trim().slice(0, 140) : '';
      if (on && msg.length < 3) bad('Escreva o aviso que os jogadores vão ver');
      await confirmCheck(req);
      await setMaintenance({ on, msg });
      await system(
        on ? 'Manutenção programada' : 'Servidor de volta',
        on ? msg : 'A manutenção terminou. Pode voltar a jogar.',
        'maintenance',
        { important: on },
      );
      await alertAdmins(on ? 'Manutenção ligada' : 'Manutenção desligada', `${req.user.name}${msg ? ': ' + msg : ''}`);
      await logAct(req, on ? 'Manutenção ligada' : 'Manutenção desligada', msg);
      res.json({ ok: true, on, msg });
    }),
  );

  // ---------- alertas ----------
  app.get('/api/admin/alerts', auth, staffOnly, async (req, res) => {
    const out = [],
      n = async (sql, ...p) => (await get(sql, ...p)).n,
      adm = isAdmin(req.user);
    const open = await n("SELECT COUNT(*) AS n FROM reports WHERE status = 'open'");
    const old = (await get("SELECT MIN(created_at) AS t FROM reports WHERE status = 'open'")).t;
    if (open) out.push({ level: 'warn', text: `${open} denúncia(s) aguardando análise`, go: 'rep' });
    if (old && Date.parse(old.replace(' ', 'T') + 'Z') < Date.now() - 24 * 3600e3)
      out.push({ level: 'bad', text: 'Há denúncia parada há mais de 24 horas', go: 'rep' });
    for (const g of await all(
      "SELECT g.id, g.title, COUNT(*) AS c FROM reports r JOIN games g ON g.id = r.target_id WHERE r.target_type = 'game' AND r.status = 'open' GROUP BY g.id, g.title HAVING COUNT(*) >= 3",
    ))
      out.push({ level: 'bad', text: `O jogo "${g.title}" tem ${g.c} denúncias abertas`, go: 'games' });
    for (const u of await all(
      "SELECT u.id, u.name, COUNT(*) AS c FROM reports r JOIN users u ON u.id = r.target_id WHERE r.target_type = 'user' AND r.status = 'open' GROUP BY u.id, u.name HAVING COUNT(*) >= 3",
    ))
      out.push({ level: 'bad', text: `${u.name} recebeu ${u.c} denúncias abertas`, go: 'users' });
    const exp = await n(
      "SELECT COUNT(*) AS n FROM users WHERE status = 'suspended' AND status_until IS NOT NULL AND status_until <= now() + interval '1 day'",
    );
    if (exp) out.push({ level: 'info', text: `${exp} suspensão(ões) terminam nas próximas 24 horas`, go: 'users' });
    const burst = await n("SELECT COUNT(*) AS n FROM users WHERE created_at >= now() - interval '1 hour'");
    if (burst >= 20) out.push({ level: 'warn', text: `${burst} contas novas na última hora`, go: 'users' });
    if (adm) {
      const rf = await n("SELECT COUNT(*) AS n FROM sales WHERE refunded_at >= now() - interval '1 day'");
      if (rf >= 3) out.push({ level: 'warn', text: `${rf} estornos nas últimas 24 horas`, go: 'buy' });
    }
    if (maintenance()) out.push({ level: 'warn', text: 'O modo manutenção está LIGADO: jogadores não conseguem usar o app', go: 'over' });
    res.json({ alerts: out });
  });

  // ---------- permissões por pessoa ----------
  app.post(
    '/api/admin/users/:id/perms',
    auth,
    adminOnly,
    wrap(async (req, res) => {
      await confirmCheck(req);
      const id = int(req.params.id, 'id'),
        t = await get('SELECT * FROM users WHERE id = ?', id);
      if (!t) bad('Usuário não encontrado', 404);
      if (t.role !== 'mod') bad('Só moderadores têm permissões ajustáveis', 400);
      const list = Array.isArray(req.body.perms) ? [...new Set(req.body.perms.map(String))].filter(k => PERMS[k]) : null;
      if (!list) bad('Lista de permissões inválida');
      await run('UPDATE users SET perms = ? WHERE id = ?', JSON.stringify(list), id);
      await logAct(req, 'Permissões alteradas', `${t.name} · ${list.map(k => PERMS[k]).join(', ') || 'nenhuma'}`, id);
      await notify(
        id,
        'Suas permissões mudaram',
        list.length ? 'Você pode: ' + list.map(k => PERMS[k]).join(', ') : 'Você ficou sem permissões no painel.',
        '',
        'security',
      );
      res.json({ ok: true, perms: list });
    }),
  );
  app.get('/api/admin/perms', auth, adminOnly, (_req, res) => res.json({ perms: PERMS }));

  // ---------- lixeira (desfazer remoções de conteúdo) ----------
  app.get('/api/admin/trash', auth, staffCan('content'), async (req, res) => {
    const rows = await all(
      "SELECT id, kind, ref_id, user_id, author, data, reason, actor, created_at FROM trash WHERE restored_at IS NULL AND created_at >= now() - interval '30 days' ORDER BY id DESC LIMIT 100",
    );
    res.json({
      items: rows.map(r => {
        const d = parseJ(r.data, {});
        return {
          id: r.id,
          kind: r.kind,
          label: (KINDS[r.kind] || {}).label || r.kind,
          author: r.author,
          user_id: r.user_id,
          text: String(d.text || '').slice(0, 160),
          stars: d.stars || null,
          reason: r.reason,
          actor: r.actor,
          created_at: r.created_at,
        };
      }),
    });
  });
  app.post(
    '/api/admin/trash/:id/restore',
    auth,
    staffCan('content'),
    wrap(async (req, res) => {
      const r = await get('SELECT * FROM trash WHERE id = ? AND restored_at IS NULL', int(req.params.id, 'id'));
      if (!r) bad('Item não encontrado na lixeira', 404);
      const k = KINDS[r.kind],
        d = parseJ(r.data, null);
      if (!k || !d) bad('Item inválido', 400);
      const cols = Object.keys(d);
      try {
        await run(
          `INSERT INTO ${k.table} (${cols.join(',')}) OVERRIDING SYSTEM VALUE VALUES (${cols.map(() => '?').join(',')})`,
          ...cols.map(c => d[c]),
        );
      } catch (e) {
        bad(/UNIQUE/i.test(e.message) ? 'Este item já existe de novo' : 'Não dá para restaurar: o conteúdo de origem não existe mais', 409);
      }
      await run('UPDATE trash SET restored_at = now() WHERE id = ?', r.id);
      await logAct(
        req,
        `Restaurado: ${k.label}`,
        `${r.author} · "${String(d.text || '')
          .replace(/\s+/g, ' ')
          .slice(0, 80)}"`,
        r.user_id,
      );
      if (r.user_id) await notify(r.user_id, `Sua ${k.label} foi restaurada`, 'A moderação reviu a remoção.');
      res.json({ ok: true });
    }),
  );

  // ---------- gráficos ----------
  app.get('/api/admin/charts', auth, staffOnly, async (req, res) => {
    const days = Math.min(60, Math.max(7, Number(req.query.days) || 14)),
      adm = req.user.role === 'admin';
    const list = [];
    for (let i = days - 1; i >= 0; i--) list.push(new Date(Date.now() - i * 86400e3).toISOString().slice(0, 10));
    const series = async (sql, ...p) => {
      const m = {};
      for (const r of await all(sql, ...p)) m[r.d] = r.n;
      return list.map(d => m[d] || 0);
    };
    const from = list[0];
    const out = {
      days: list,
      users: await series('SELECT day(created_at) AS d, COUNT(*) AS n FROM users WHERE day(created_at) >= ? GROUP BY 1', from),
      plays: await series('SELECT day AS d, plays AS n FROM plays_daily WHERE day >= ?', from),
      games: await series(
        "SELECT day(created_at) AS d, COUNT(*) AS n FROM games WHERE status != 'removed' AND day(created_at) >= ? GROUP BY 1",
        from,
      ),
      reports: await series('SELECT day(created_at) AS d, COUNT(*) AS n FROM reports WHERE day(created_at) >= ? GROUP BY 1', from),
    };
    if (adm || permsOf(req.user).includes('finance'))
      out.sales = await series(
        'SELECT day(created_at) AS d, COUNT(*) AS n FROM sales WHERE refunded_at IS NULL AND day(created_at) >= ? GROUP BY 1',
        from,
      );
    if (adm || permsOf(req.user).includes('finance'))
      out.revenue = await series(
        'SELECT day(created_at) AS d, COALESCE(SUM(cents),0) AS n FROM sales WHERE refunded_at IS NULL AND day(created_at) >= ? GROUP BY 1',
        from,
      );
    res.json(out);
  });

  // ---------- exportar auditoria (CSV) ----------
  const csvCell = v => {
    let s = String(v ?? '');
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  };
  app.get('/api/admin/audit.csv', auth, staffCan('audit'), async (req, res) => {
    const rows = await all('SELECT id, created_at, actor, role, action, detail, target_id FROM logs ORDER BY id DESC LIMIT 5000');
    const body = [
      'id,quando,quem,perfil,acao,detalhe,alvo',
      ...rows.map(r => [r.id, r.created_at, r.actor, r.role || '', r.action, r.detail, r.target_id || ''].map(csvCell).join(',')),
    ].join('\r\n');
    res.set({ 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="auditoria.csv"' }).send('﻿' + body);
  });

  // ---------- auditoria ----------
  app.get('/api/admin/audit', auth, staffCan('audit'), async (req, res) => {
    const q = req.query,
      w = [],
      p = [];
    if (q.target) {
      w.push('target_id = ?');
      p.push(int(q.target, 'target'));
    }
    if (q.actor) {
      w.push('actor_id = ?');
      p.push(int(q.actor, 'actor'));
    }
    if (q.q) {
      const like = `%${esc(String(q.q).slice(0, 60).toLowerCase())}%`;
      w.push("(LOWER(action) LIKE ? ESCAPE '\\' OR LOWER(detail) LIKE ? ESCAPE '\\' OR LOWER(actor) LIKE ? ESCAPE '\\')");
      p.push(like, like, like);
    }
    if (q.before) {
      w.push('id < ?');
      p.push(Number(q.before) || 0);
    }
    const where = w.length ? 'WHERE ' + w.join(' AND ') : '';
    const rows = await all(
      `SELECT id, actor_id, actor, role, action, detail, target_id, created_at FROM logs ${where} ORDER BY id DESC LIMIT 101`,
      ...p,
    );
    res.json({ logs: rows.slice(0, 100), more: rows.length > 100 });
  });
}
