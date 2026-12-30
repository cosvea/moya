// 모야 알림: 사이트를 닫아 두어도 휴대폰에 알림을 보여줘요
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("push", e => {
  let d = {};
  try { const p = e.data.json(); d = { ...p.notification, ...p.data }; } catch { /* 내용이 없으면 기본 문구 */ }
  e.waitUntil(self.registration.showNotification(d.title || "모야", {
    body: d.body || "새 소식이 있어요.", icon: "icon-192.png", badge: "badge.png", tag: d.tag || undefined, data: { go: d.go === "admin" ? "admin" : "my" }
  }));
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const url = new URL("./#" + (e.notification.data?.go || "my"), self.registration.scope).href;
  e.waitUntil((async () => {
    for (const c of await self.clients.matchAll({ type: "window", includeUncontrolled: true })) {
      if (c.url.startsWith(self.registration.scope)) { try { await c.focus(); c.postMessage({ go: e.notification.data?.go || "my" }); return; } catch { /* 새로 열기 */ } }
    }
    await self.clients.openWindow(url);
  })());
});
