// Itens de aparência: os padrões da plataforma e os criados pelo administrador (com imagem, fonte e texturas).
import { all, get, run } from './db.js';
import { bad, int, parseJ, wrap } from './http.js';
import { onLoad } from './config.js';
import { adminOnly, auth, logAct } from './ctx.js';
import { confirmCheck } from './staff-confirm.js';
import { dropMedia, saveMedia, sniffFont } from './storage.js';
import { isMediaUrl } from './storage-url.js';

const I = (id, slot, name, coins, premium = false) => ({ id, slot, name, coins, premium });
const ITEMS = [
  I('fr_gold', 'frame', 'Moldura dourada', 150),
  I('fr_neon', 'frame', 'Moldura neon', 150),
  I('fr_fire', 'frame', 'Moldura de fogo', 250),
  I('fr_ice', 'frame', 'Moldura de gelo', 200),
  I('fr_royal', 'frame', 'Moldura real', 300),
  I('fr_gem', 'frame', 'Moldura gema', 400, true),
  I('bn_aurora', 'banner', 'Fundo aurora', 200),
  I('bn_sunset', 'banner', 'Fundo pôr do sol', 200),
  I('bn_space', 'banner', 'Fundo espaço', 300),
  I('bn_forest', 'banner', 'Fundo floresta', 200),
  I('bn_candy', 'banner', 'Fundo doce', 250),
  I('bn_gold', 'banner', 'Fundo ouro', 400, true),
  I('ti_pioneer', 'title', 'Pioneiro', 100),
  I('ti_builder', 'title', 'Construtor', 150),
  I('ti_speed', 'title', 'Velocista', 150),
  I('ti_legend', 'title', 'Lenda', 300),
  I('ti_premium', 'title', 'Premium', 0, true),
  I('nc_gold', 'ncolor', 'Nome dourado', 120),
  I('nc_cyan', 'ncolor', 'Nome ciano', 120),
  I('nc_pink', 'ncolor', 'Nome rosa', 120),
  I('nc_green', 'ncolor', 'Nome verde', 120),
  I('nc_rainbow', 'ncolor', 'Nome arco-íris', 300),
  I('th_ocean', 'theme', 'Tema oceano', 250),
  I('th_forest', 'theme', 'Tema floresta', 250),
  I('th_rose', 'theme', 'Tema rosa', 250),
  I('th_sun', 'theme', 'Tema sol', 250),
  I('th_gold', 'theme', 'Tema ouro', 300, true),
  I('bb_cyan', 'bubble', 'Balão ciano', 100),
  I('bb_pink', 'bubble', 'Balão rosa', 100),
  I('bb_green', 'bubble', 'Balão verde', 100),
  I('bb_orange', 'bubble', 'Balão laranja', 100),
  I('bb_aurora', 'bubble', 'Balão aurora', 200),
  I('bb_gold', 'bubble', 'Balão ouro', 300, true),
];
export { ITEMS };
export const SLOTS = ['frame', 'banner', 'title', 'ncolor', 'theme', 'bubble'];
const SKIN_SLOTS = SLOTS;
const SKIN_FONTS = ['padrao', 'gotica', 'fantasia', 'cursiva', 'maquina', 'redonda', 'grossa'];
// Partes do app que um tema pode vestir com uma imagem própria.
const TEX_KEYS = ['splash', 'hero', 'tile1', 'tile2', 'tile3', 'tile4', 'card', 'icon', 'corner_l', 'corner_r', 'nav'];
const HEX = /^#[0-9a-fA-F]{6}$/,
  DAY = /^\d{4}-\d{2}-\d{2}$/;

// Lista em memória, recarregada junto com as configurações.
let skins = [];
const today = () => new Date().toISOString().slice(0, 10);
export const inWindow = i => (!i.starts_at || i.starts_at <= today()) && (!i.ends_at || i.ends_at >= today());
const rowToSkin = r => {
  const texUrl = parseJ(r.tex, {});
  return {
    id: 'c' + r.id,
    n: r.id,
    slot: r.slot,
    name: r.name,
    coins: r.coins,
    premium: !!r.premium,
    active: !!r.active,
    tag: r.tag || '',
    starts_at: r.starts_at || null,
    ends_at: r.ends_at || null,
    data: parseJ(r.data, {}),
    ver: r.ver,
    hasImg: !!r.img,
    hasFont: !!r.font,
    img: r.img,
    font: r.font,
    tex: Object.keys(texUrl),
    texUrl,
    custom: true,
  };
};
async function loadSkins() {
  skins = (await all('SELECT * FROM store_items ORDER BY id')).map(rowToSkin);
}
onLoad(loadSkins);
export const skinItems = () => skins;
export const allItems = () => [...ITEMS, ...skins];
export const itemName = id => (id && allItems().find(i => i.id === id)?.name) || null;
export const pubSkin = ({ n, active, ...r }) => r;
export const skinDefs = () => skins.map(pubSkin);

export function mountSkins(app) {
  // definições de aparência: o app usa para desenhar os perfis dos outros jogadores
  app.get('/api/skins', (_req, res) => res.json({ skins: skinDefs() }));
  // ---- criador de itens (administrador) ----
  const SK_MAX_IMG = 4_200_000,
    SK_MAX_FONT = 560_000;
  const colorOf = (v, nm, req_ = false) => {
    if (v === undefined || v === null || v === '') {
      if (req_) bad(nm + ': escolha uma cor');
      return '';
    }
    if (!HEX.test(String(v))) bad(nm + ': cor inválida');
    return String(v).toLowerCase();
  };
  const cleanData = (slot, d) => {
    d = d && typeof d === 'object' ? d : {};
    const o = {};
    if (slot === 'frame') {
      o.glow = colorOf(d.glow, 'Brilho');
      o.anim = ['none', 'spin', 'pulse'].includes(d.anim) ? d.anim : 'none';
    } else if (slot === 'banner') {
      o.c1 = colorOf(d.c1, 'Cor 1');
      o.c2 = colorOf(d.c2, 'Cor 2');
      o.c3 = colorOf(d.c3, 'Cor 3');
      o.fx = ['none', 'move'].includes(d.fx) ? d.fx : 'none';
    } else if (slot === 'title') {
      o.color = colorOf(d.color, 'Cor do título');
      o.bg = colorOf(d.bg, 'Fundo do título');
    } else if (slot === 'ncolor') {
      o.c1 = colorOf(d.c1, 'Cor 1', true);
      o.c2 = colorOf(d.c2, 'Cor 2');
    } else if (slot === 'bubble') {
      o.bg = colorOf(d.bg, 'Cor do balão', true);
      o.bg2 = colorOf(d.bg2, 'Cor 2 do balão');
      o.fg = colorOf(d.fg, 'Cor do texto');
    } else if (slot === 'theme') {
      for (const [k, n] of [
        ['accent', 'Cor principal'],
        ['accent2', 'Cor secundária'],
        ['bg', 'Fundo'],
        ['surface', 'Cartões'],
        ['fg', 'Texto'],
        ['muted', 'Texto fraco'],
        ['line', 'Linhas'],
      ])
        o[k] = colorOf(d[k], n, k === 'accent');
      o.font = SKIN_FONTS.includes(d.font) ? d.font : 'padrao';
      o.shade = Math.max(0, Math.min(90, parseInt(d.shade, 10) || 0));
      o.fit = ['cover', 'tile'].includes(d.fit) ? d.fit : 'cover';
      o.light = !!d.light;
    }
    return o;
  };
  const imgIn = (v, cur) =>
    v === undefined || v === 'keep' || isMediaUrl(v)
      ? cur
      : v
        ? saveMedia('skins', v, { max: SK_MAX_IMG, msg: 'Use imagem PNG, APNG, WebP, GIF ou JPG de até 3 MB' })
        : null;
  const fontIn = (v, cur) =>
    v === undefined || v === 'keep' || isMediaUrl(v)
      ? cur
      : v
        ? saveMedia('skins', v, { max: SK_MAX_FONT, msg: 'Use fonte .woff2, .woff, .ttf ou .otf de até 400 KB', sniff: sniffFont })
        : null;
  const dateIn = (v, nm) => {
    if (v === undefined || v === null || v === '') return null;
    if (!DAY.test(String(v))) bad(nm + ': use a data no formato AAAA-MM-DD');
    return String(v);
  };
  const adminSkin = r => {
    const s = rowToSkin(r);
    return {
      ...pubSkin(s),
      id: s.id,
      active: s.active,
      owners: r.owners,
      onSale: s.active && inWindow(s),
    };
  };
  const OWNERS = "SELECT s.*, (SELECT COUNT(*) FROM user_items u WHERE u.item_id = 'c' || s.id) AS owners FROM store_items s";
  const skinRows = () => all(OWNERS + ' ORDER BY s.id DESC');
  app.get('/api/admin/store-items', auth, adminOnly, async (_req, res) =>
    res.json({ items: (await skinRows()).map(adminSkin), fonts: SKIN_FONTS, slots: SKIN_SLOTS }),
  );
  const saveSkin = async (req, id) => {
    const b = req.body || {},
      cur = id ? await get('SELECT * FROM store_items WHERE id = ?', id) : null;
    if (id && !cur) bad('Item não encontrado', 404);
    const slot = cur ? cur.slot : String(b.slot || '');
    if (!SKIN_SLOTS.includes(slot)) bad('Tipo de item inválido');
    const name = String(b.name !== undefined ? b.name : cur ? cur.name : '')
      .trim()
      .slice(0, 40);
    if (name.length < 2) bad('Dê um nome ao item (mínimo 2 letras)');
    const coins = b.coins !== undefined ? Number(b.coins) : cur ? cur.coins : 0;
    if (!Number.isInteger(coins) || coins < 0 || coins > 100000) bad('Preço em moedas inválido (0 a 100000)');
    const data = b.data !== undefined ? cleanData(slot, b.data) : parseJ(cur && cur.data, {});
    const img = await imgIn(b.img, cur ? cur.img : null),
      font = slot === 'theme' ? await fontIn(b.font, cur ? cur.font : null) : null;
    const starts = b.starts_at !== undefined ? dateIn(b.starts_at, 'Início') : cur ? cur.starts_at : null,
      ends = b.ends_at !== undefined ? dateIn(b.ends_at, 'Fim') : cur ? cur.ends_at : null;
    if (starts && ends && ends < starts) bad('A data final não pode ser antes da inicial');
    if (slot === 'frame' && !img && !data.glow) bad('Moldura: coloque uma imagem ou escolha a cor do brilho');
    if (slot === 'banner' && !img && !data.c1) bad('Fundo: coloque uma imagem ou escolha ao menos a cor 1');
    if (slot === 'theme' && !data.accent) bad('Tema: escolha a cor principal');
    // texturas (só tema): { chave: 'keep' | dataURL | null }
    const texIn = {};
    if (slot === 'theme' && b.tex && typeof b.tex === 'object') {
      for (const [k, v] of Object.entries(b.tex)) {
        if (!TEX_KEYS.includes(k)) bad('Textura desconhecida: ' + k);
        if (v === 'keep' || v === undefined) continue;
        texIn[k] = v === null || v === '' ? null : await imgIn(v, null);
      }
    }
    const premium = b.premium !== undefined ? (b.premium ? 1 : 0) : cur ? cur.premium : 0,
      active = b.active !== undefined ? (b.active ? 1 : 0) : cur ? cur.active : 1;
    const tag = String(b.tag !== undefined ? b.tag : cur ? cur.tag : '')
      .trim()
      .slice(0, 24);
    if (cur) {
      const visual = img !== cur.img || font !== cur.font || JSON.stringify(data) !== cur.data || Object.keys(texIn).length > 0;
      const tex = parseJ(cur.tex, {}),
        gone = Object.keys(texIn).map(k => tex[k]);
      for (const [k, v] of Object.entries(texIn)) {
        if (v) tex[k] = v;
        else delete tex[k];
      }
      await run(
        'UPDATE store_items SET name = ?, coins = ?, premium = ?, active = ?, tag = ?, starts_at = ?, ends_at = ?, data = ?, img = ?, font = ?, tex = ?, ver = ver + ?, updated_at = now() WHERE id = ?',
        name,
        coins,
        premium,
        active,
        tag,
        starts,
        ends,
        JSON.stringify(data),
        img,
        font,
        JSON.stringify(tex),
        visual ? 1 : 0,
        cur.id,
      );
      await dropMedia(...gone, img !== cur.img && cur.img, font !== cur.font && cur.font);
      return cur.id;
    }
    if ((await get('SELECT COUNT(*) AS n FROM store_items')).n >= 300) bad('Limite de 300 itens criados');
    const nid = (
      await run(
        'INSERT INTO store_items (slot, name, coins, premium, active, tag, starts_at, ends_at, data, img, font, tex) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
        slot,
        name,
        coins,
        premium,
        active,
        tag,
        starts,
        ends,
        JSON.stringify(data),
        img,
        font,
        JSON.stringify(Object.fromEntries(Object.entries(texIn).filter(e => e[1]))),
      )
    ).id;
    return nid;
  };
  const lastSkin = async id => adminSkin(await get(OWNERS + ' WHERE s.id = ?', id));
  app.post(
    '/api/admin/store-items',
    auth,
    adminOnly,
    wrap(async (req, res) => {
      const id = Number(await saveSkin(req, 0));
      await loadSkins();
      const it = await lastSkin(id);
      await logAct(req, 'Loja: item criado', `${it.name} (${it.slot})`);
      res.json({ ok: true, item: it });
    }),
  );
  app.put(
    '/api/admin/store-items/:id',
    auth,
    adminOnly,
    wrap(async (req, res) => {
      const id = int(req.params.id, 'id');
      await saveSkin(req, id);
      await loadSkins();
      const it = await lastSkin(id);
      await logAct(req, 'Loja: item editado', `${it.name} (${it.slot})`);
      res.json({ ok: true, item: it });
    }),
  );
  app.delete(
    '/api/admin/store-items/:id',
    auth,
    adminOnly,
    wrap(async (req, res) => {
      await confirmCheck(req);
      const id = int(req.params.id, 'id'),
        r = await get('SELECT * FROM store_items WHERE id = ?', id);
      if (!r) bad('Item não encontrado', 404);
      const key = 'c' + id;
      for (const sl of SKIN_SLOTS) await run(`UPDATE users SET ${sl} = NULL WHERE ${sl} = ?`, key);
      const owners = (await get('SELECT COUNT(*) AS n FROM user_items WHERE item_id = ?', key)).n;
      await run('DELETE FROM user_items WHERE item_id = ?', key);
      await dropMedia(r.img, r.font, ...Object.values(parseJ(r.tex, {})));
      await run('DELETE FROM store_items WHERE id = ?', id);
      await loadSkins();
      await logAct(req, 'Loja: item apagado', `${r.name} (${r.slot}) · ${owners} jogador(es) tinham`);
      res.json({ ok: true, owners });
    }),
  );
}
