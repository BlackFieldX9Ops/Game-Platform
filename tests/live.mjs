// Conecta no tempo real como o app faz: pega os canais em /api/realtime e entra em cada um.
import { WebSocket } from 'ws';
export async function live(base, token, onMessage) {
  const c = await (await fetch(base + '/api/realtime', { headers: { authorization: 'Bearer ' + token } })).json();
  const ws = new WebSocket(`${c.url}?apikey=${c.key}&vsn=1.0.0`);
  await new Promise(r => ws.on('open', r));
  let left = c.topics.length;
  await new Promise(done => {
    ws.on('message', d => {
      const m = JSON.parse(d);
      if (m.event === 'phx_reply' && --left === 0) done();
      if (m.event === 'broadcast') onMessage?.(m.payload.payload);
    });
    c.topics.forEach((t, i) =>
      ws.send(
        JSON.stringify({
          topic: 'realtime:' + t,
          event: 'phx_join',
          ref: String(i),
          payload: { config: { broadcast: { self: false }, private: false } },
        }),
      ),
    );
  });
  return ws;
}
export const codeOf = async j => (j.codeUrl ? (await fetch(j.codeUrl)).text() : '');
