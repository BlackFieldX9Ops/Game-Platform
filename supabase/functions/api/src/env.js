// Variáveis de ambiente em um só lugar. No Supabase, SUPABASE_* já vêm preenchidas.
export const env = typeof Deno !== 'undefined' ? Deno.env.toObject() : process.env;
export const PROD = env.GP_ENV !== 'dev';
const dict = v => {
  try {
    return JSON.parse(v || '{}');
  } catch {
    return {};
  }
};
export const SUPABASE_URL = (env.SUPABASE_URL || '').replace(/\/+$/, '');
export const SECRET_KEY = dict(env.SUPABASE_SECRET_KEYS).default || env.SUPABASE_SERVICE_ROLE_KEY || '';
export const PUBLIC_KEY = dict(env.SUPABASE_PUBLISHABLE_KEYS).default || env.SUPABASE_ANON_KEY || '';
export const REPO = env.GH_REPO || 'BlackFieldX9Ops/Game-Platform';
const [owner, name] = REPO.split('/');
// Endereço da API (webhooks, retorno do Google) e do site (links, interface remota).
export const API_URL = (env.PUBLIC_URL || (SUPABASE_URL ? SUPABASE_URL + '/functions/v1' : '')).replace(/\/+$/, '');
export const WEB_URL = (env.WEB_URL || `https://${owner.toLowerCase()}.github.io/${name}`).replace(/\/+$/, '');
export const keyHeaders = () => ({
  apikey: SECRET_KEY,
  ...(SECRET_KEY.startsWith('sb_') ? {} : { authorization: 'Bearer ' + SECRET_KEY }),
});
// Trabalho que continua depois da resposta (envio de notificações, tempo real).
export const later = p => {
  const q = Promise.resolve(p).catch(e => console.error('tarefa em segundo plano:', e.message));
  if (typeof EdgeRuntime !== 'undefined') EdgeRuntime.waitUntil(q);
  return q;
};
