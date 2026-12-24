// Tempo real: avisa os aparelhos conectados pelo Supabase Realtime.
// Cada jogador tem um canal com nome secreto (assinado); "gp-all" só carrega sinais sem dados pessoais.
import { AsyncLocalStorage } from 'node:async_hooks';
import { SUPABASE_URL, PUBLIC_KEY, keyHeaders, later } from './env.js';
import { seal } from './security-core.js';

const box = new AsyncLocalStorage();
export const userTopic = async id => `u-${id}-${(await seal('rt:' + id)).slice(0, 32)}`;
export const pushTo = (id, payload) => {
  box.getStore()?.push([id, payload]);
};
export const pushAll = payload => pushTo(0, payload);

async function flush(items) {
  if (!items.length || !SUPABASE_URL) return;
  const messages = [];
  for (const [id, payload] of items.slice(0, 500))
    messages.push({ topic: id ? await userTopic(id) : 'gp-all', event: 'gp', payload, private: false });
  const r = await fetch(`${SUPABASE_URL}/realtime/v1/api/broadcast`, {
    method: 'POST',
    headers: { ...keyHeaders(), 'content-type': 'application/json' },
    body: JSON.stringify({ messages }),
  });
  if (!r.ok) console.error('realtime', r.status, (await r.text()).slice(0, 200));
}
// Os avisos só saem depois que a requisição terminou (e a transação foi confirmada).
export async function withRealtime(fn, after) {
  const items = [];
  const out = await box.run(items, fn);
  if (out.status < 400) later(flush(items));
  after?.(out);
  return out;
}
export const connection = async u => ({
  url: SUPABASE_URL.replace(/^http/, 'ws') + '/realtime/v1/websocket',
  key: PUBLIC_KEY,
  topics: [await userTopic(u.id), 'gp-all'],
});
