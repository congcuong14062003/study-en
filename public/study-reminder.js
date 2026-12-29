self.addEventListener("push", event => {
  const { title, body } = event.data.json();
  event.waitUntil(self.registration.showNotification(title, {
    body, icon: "/brand/owl-may/wave.png", tag: "study-reminder",
  }));
});
self.addEventListener("notificationclick", event => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow("/courses"));
});
