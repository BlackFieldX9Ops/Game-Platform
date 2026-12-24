// Arquivos no Supabase Storage. "media" é público (capas, fotos, texturas); "games" e "backups" são privados.
import crypto from 'node:crypto';
import { SUPABASE_URL, keyHeaders } from './env.js';
import { bad } from './http.js';
import { MARK } from './storage-url.js';

const at = (bucket, path) => `${SUPABASE_URL}/storage/v1/object/${bucket}/${path}`;
const EXT = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'font/woff2': 'woff2',
  'font/woff': 'woff',
  'font/ttf': 'ttf',
  'font/otf': 'otf',
};

export async function upload(bucket, path, data, type) {
  const r = await fetch(at(bucket, path), {
    method: 'POST',
    headers: { ...keyHeaders(), 'content-type': type, 'x-upsert': 'true', 'cache-control': 'max-age=31536000' },
    body: data,
  });
  if (!r.ok) {
    console.error('storage', bucket, r.status, (await r.text()).slice(0, 200));
    bad('Não consegui guardar o arquivo agora. Tente de novo.', 502);
  }
  return path;
}
export async function download(bucket, path) {
  const r = await fetch(at(bucket, path), { headers: keyHeaders() });
  if (!r.ok) bad('Arquivo não encontrado', 404);
  return r;
}
export async function remove(bucket, paths) {
  const list = paths.filter(Boolean);
  if (!list.length) return;
  await fetch(`${SUPABASE_URL}/storage/v1/object/${bucket}`, {
    method: 'DELETE',
    headers: { ...keyHeaders(), 'content-type': 'application/json' },
    body: JSON.stringify({ prefixes: list }),
  }).catch(() => {});
}
// Endereço temporário para baixar um arquivo privado direto do armazenamento (não passa pela função).
export async function signedUrl(bucket, path, seconds = 120) {
  const r = await fetch(`${SUPABASE_URL}/storage/v1/object/sign/${bucket}/${path}`, {
    method: 'POST',
    headers: { ...keyHeaders(), 'content-type': 'application/json' },
    body: JSON.stringify({ expiresIn: seconds }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.signedURL) bad('Arquivo indisponível', 502);
  return `${SUPABASE_URL}/storage/v1${j.signedURL}`;
}

// Confere o tipo pelos bytes reais do arquivo, não pelo que o aparelho informou.
export function sniffImage(b) {
  if (b[0] === 0x89 && b.toString('latin1', 1, 4) === 'PNG') return 'image/png';
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  if (b.toString('latin1', 0, 4) === 'GIF8') return 'image/gif';
  if (b[0] === 0xff && b[1] === 0xd8) return 'image/jpeg';
  return null;
}
export function sniffFont(b) {
  const m = b.toString('latin1', 0, 4);
  return { wOF2: 'font/woff2', wOFF: 'font/woff', OTTO: 'font/otf', true: 'font/ttf', '\0\x01\0\0': 'font/ttf' }[m] || null;
}
const DATA = /^data:[a-z0-9/+.-]*;base64,([A-Za-z0-9+/=]+)$/;
// Recebe "data:...;base64,..." e devolve o caminho no armazenamento. O nome é aleatório: não dá para adivinhar.
export async function saveMedia(folder, dataUrl, { max, msg, sniff = sniffImage, types }) {
  const m = typeof dataUrl === 'string' && dataUrl.length <= max && DATA.exec(dataUrl);
  if (!m) bad(msg);
  const bytes = Buffer.from(m[1], 'base64'),
    type = sniff(bytes);
  if (!type || (types && !types.includes(type))) bad(msg);
  return MARK + (await upload('media', `${folder}/${crypto.randomUUID()}.${EXT[type]}`, bytes, type));
}
export const PHOTO = ['image/jpeg', 'image/png', 'image/webp'];
// Apaga imagens que deixaram de ser usadas.
export const dropMedia = (...marks) =>
  remove(
    'media',
    marks.filter(m => m && m.startsWith(MARK)).map(m => m.slice(MARK.length)),
  );
