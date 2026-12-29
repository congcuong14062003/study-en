import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { encode } from "next-auth/jwt";
import { db } from "../src/lib/db";
import { dispatchReminders } from "../src/services/reminder-push";
import { ensureDailyReminder } from "../src/services/reminders";

async function main() {
  assert(["localhost", "127.0.0.1"].includes(new URL(process.env.DATABASE_URL!).hostname));
  assert.equal(await db.reminderDevice.count(), 0, "Run against a local database without live subscriptions");
  const id = randomUUID();
  const user = await db.user.create({ data: { id, email: id + "@example.invalid",
    profile: { create: { reminderTime: "23:59", targetLanguage: "zh" } },
    progress: { create: { streak: 3, lastStudyDate: "2026-01-01" } },
  } });
  try {
    const token = await encode({ secret: process.env.NEXTAUTH_SECRET!, maxAge: 300,
      token: { sub: id, id, role: "USER", sessionVersion: 0, deadline: Date.now()+300000 } });
    const base = "http://localhost:3000";
    const headers = { Origin: base, Cookie: "next-auth.session-token=" + token, "Content-Type": "application/json" };
    const request = (action: string, body: unknown) => fetch(base + "/api/reminders/" + action,
      { method: "POST", headers, body: JSON.stringify(body) });
    const status = await fetch(base + "/api/reminders", { headers });
    assert.equal(status.status, 200);
    assert.equal((await status.json()).publicKey.length, 87);
    const sub = { endpoint: "https://fcm.googleapis.com/fcm/send/" + id, keys: { auth: "a".repeat(22), p256dh: "B".repeat(87) } };
    assert.equal((await request("enable", { ...sub, endpoint: base })).status, 400);
    assert.equal((await request("enable", sub)).status, 200);
    const now = new Date("2026-01-02T16:59:00Z");
    assert.equal(await ensureDailyReminder(id, new Date(+now - 60000)), undefined);
    let count = 0;
    const send = async () => { count++; };
    await Promise.all([dispatchReminders(now, send), dispatchReminders(now, send)]);
    assert.equal(count, 1);
    const notices = await db.notification.findMany({ where: { userId: id } });
    assert.equal(notices.length, 1);
    assert.match(notices[0].title, /tiếng Trung/);
    assert.match(notices[0].body, /3 ngày/);
    await db.userProgress.update({ where: { userId: id }, data: { lastStudyDate: "2026-01-03" } });
    await dispatchReminders(new Date(+now + 86400000), send);
    await db.profile.update({ where: { userId: id }, data: { notificationsEnabled: false } });
    await dispatchReminders(new Date(+now + 172800000), send);
    assert.equal(count, 1);
    assert.equal((await request("disable", sub)).status, 200);
    assert.equal(await db.reminderDevice.count({ where: { userId: id } }), 0);
    console.log("Reminder HTTP, timezone, concurrent scheduling, streak and opt-out checks passed");
  } finally { await db.user.delete({ where: { id: user.id } }); }
}
main().finally(() => db.$disconnect());
