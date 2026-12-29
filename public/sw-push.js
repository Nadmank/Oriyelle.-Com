/* Oriyelle Web Push Service Worker Handler */

self.addEventListener('push', function (event) {
  let payload = {
    title: 'Oriyelle.com',
    body: 'নতুন আপডেট এসেছে। দেখতে ট্যাপ করুন।',
    url: '/',
    tag: 'oriyelle-alert',
    icon: '/oriyelle-icon-192.png',
    badge: '/oriyelle-icon-192.png',
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      if (parsed && typeof parsed === 'object') {
        payload = {
          ...payload,
          title: typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title.trim() : payload.title,
          body: typeof parsed.body === 'string' && parsed.body.trim() ? parsed.body.trim() : payload.body,
          url: typeof parsed.url === 'string' && parsed.url.startsWith('/') ? parsed.url : '/',
          tag: typeof parsed.tag === 'string' && parsed.tag.trim() ? parsed.tag.trim() : payload.tag,
          icon: typeof parsed.icon === 'string' && parsed.icon.trim() ? parsed.icon.trim() : payload.icon,
          badge: typeof parsed.badge === 'string' && parsed.badge.trim() ? parsed.badge.trim() : payload.badge,
        };
      }
    } catch {
      try {
        const text = event.data.text();
        if (text && text.trim()) {
          payload.body = text.trim();
        }
      } catch {
        // Use default payload
      }
    }
  }

  const options = {
    body: payload.body,
    icon: payload.icon,
    badge: payload.badge,
    tag: payload.tag,
    renotify: true,
    vibrate: [180, 90, 180],
    data: {
      url: payload.url,
    },
  };

  event.waitUntil(self.registration.showNotification(payload.title, options));
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  const rawUrl =
    event.notification &&
    event.notification.data &&
    typeof event.notification.data.url === 'string' &&
    event.notification.data.url.startsWith('/')
      ? event.notification.data.url
      : '/';

  const targetUrl = new URL(rawUrl, self.location.origin).href;

  event.waitUntil(
    self.clients
      .matchAll({type: 'window', includeUncontrolled: true})
      .then(function (clientList) {
        for (let i = 0; i < clientList.length; i += 1) {
          const client = clientList[i];
          if ('focus' in client) {
            try {
              const clientUrl = new URL(client.url);
              if (clientUrl.origin === self.location.origin) {
                if ('navigate' in client && clientUrl.pathname !== rawUrl) {
                  return client.navigate(targetUrl).then(function (navigated) {
                    return navigated ? navigated.focus() : client.focus();
                  });
                }
                return client.focus();
              }
            } catch {
              return client.focus();
            }
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return undefined;
      }),
  );
});
