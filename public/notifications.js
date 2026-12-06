self.addEventListener('push', (event) =>
  event.waitUntil(
    (async () => {
      let data = {};
      try {
        const r = await fetch('/api/live/notification', {
          credentials: 'same-origin',
          cache: 'no-store'
        });
        if (r.ok) data = await r.json();
      } catch {}
      await self.registration.showNotification(data.title || 'Асгард Онлайн', {
        body: data.body || 'Откройте игровую почту.',
        tag: 'asgard-inbox'
      });
    })()
  )
);
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(clients.openWindow('/?inbox=1'));
});
