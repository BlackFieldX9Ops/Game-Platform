// No banco guardamos só "gpmedia:/pasta/arquivo"; o endereço completo entra na hora de responder.
import { SUPABASE_URL } from './env.js';

export const MARK = 'gpmedia:/';
export const MEDIA_BASE = `${SUPABASE_URL}/storage/v1/object/public/media/`;
export const expandMedia = json => json.replaceAll('"' + MARK, '"' + MEDIA_BASE);
export const mediaUrl = v => (v && v.startsWith(MARK) ? MEDIA_BASE + v.slice(MARK.length) : v || null);
export const isMediaUrl = v => typeof v === 'string' && v.startsWith(MEDIA_BASE);
