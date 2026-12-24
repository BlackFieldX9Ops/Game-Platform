/* Game Platform: notificações no navegador e abertura sem internet (só a página do app; dados sempre vêm do servidor). */
const PAGE = 'gp-page-v1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (
    e.request.mode !== 'navigate' ||
    new URL(e.request.url).origin !== location.origin ||
    /auth\.html$/.test(new URL(e.request.url).pathname)
  )
    return;
  e.respondWith(
    fetch(e.request)
      .then(r => {
        if (r.ok) {
          const c = r.clone();
          caches.open(PAGE).then(x => x.put('page', c));
        }
        return r;
      })
      .catch(async () => (await (await caches.open(PAGE)).match('page')) || Response.error()),
  );
});
self.addEventListener('push', e => {
  let d = {};
  try {
    d = e.data ? e.data.json() : {};
  } catch {
    d = { title: 'Game Platform', body: e.data ? e.data.text() : '' };
  }
  e.waitUntil(
    self.registration.showNotification(d.title || 'Game Platform', {
      body: d.body || '',
      tag: 'gp-n' + (d.id || Date.now()),
      silent: !!d.silent,
      vibrate: d.vibrate || [],
      requireInteraction: !!d.priority,
      icon: 'icon-192.png',
      badge: 'icon-192.png',
      data: d,
    }),
  );
});
self.addEventListener('notificationclick', e => {
  const d = e.notification.data || {};
  e.notification.close();
  e.waitUntil(
    (async () => {
      for (const c of await self.clients.matchAll({ type: 'window', includeUncontrolled: true }))
        if ('focus' in c) {
          c.postMessage({ type: 'gp-notif', id: d.id, ref: d.ref, cat: d.cat, q: d.q, t: d.t });
          return c.focus();
        }
      return self.clients.openWindow(new URL(`./?n=${d.id || ''}&q=${d.q || ''}&t=${d.t || ''}`, self.registration.scope).href);
    })(),
  );
});
