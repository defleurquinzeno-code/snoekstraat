// Service worker voor pushmeldingen (Firebase Cloud Messaging stuurt een data-bericht,
// wij tonen het zelf). iOS eist dat elke push een zichtbare melding geeft.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()))

self.addEventListener('push', e => {
  let j = {}
  try { j = e.data ? e.data.json() : {} } catch { j = { data: { body: e.data ? e.data.text() : '' } } }
  const d = j.data || j.notification || {}
  e.waitUntil(self.registration.showNotification(d.title || 'Snoekstraat', {
    body: d.body || '',
    icon: './icon-192.png',
    badge: './icon-192.png',
    tag: d.tag || 'snoekstraat',
    data: { url: d.url || './' },
  }))
})

// tik op de melding: open de app (of breng hem naar voren)
self.addEventListener('notificationclick', e => {
  e.notification.close()
  const url = (e.notification.data && e.notification.data.url) || './'
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(lijst => {
    for (const c of lijst) if ('focus' in c) return c.focus()
    return self.clients.openWindow(url)
  }))
})
