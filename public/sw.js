self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
    const tab = windows.find(w => new URL(w.url).origin === self.location.origin);
    return tab ? tab.focus() : self.clients.openWindow('/');
  }));
});
