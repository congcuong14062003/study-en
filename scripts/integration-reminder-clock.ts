import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { db } from "../src/lib/db";
import { dispatchReminders } from "../src/services/reminder-push";
import { dispatchReminderEmails } from "../src/services/reminder-email";

async function main() {
  assert(["localhost", "127.0.0.1"].includes(new URL(process.env.DATABASE_URL!).hostname), "Local database only");
  const id = randomUUID();
  const now = new Date("2099-01-02T13:00:00Z");
  await db.user.create({ data: { id, email: id + "@example.invalid", emailVerified: now,
    profile: { create: { emailReminders: true } }, progress: { create: {} },
    reminderDevices: { create: { endpoint: "https://fcm.googleapis.com/fcm/send/" + id, auth: "test", p256dh: "test" } },
  } });
  try {
    const failures = async () => { throw new Error("temporary push failure"); };
    await dispatchReminders(new Date(+now - 60000), failures, id);
    assert.equal((await db.reminderDevice.findFirstOrThrow({ where: {userId:id} })).attempts, 0);
    await dispatchReminders(now, failures, id);
    let pushed = 0;
    const send = async () => { pushed++; };
    await dispatchReminders(new Date(+now + 240000), send, id);
    assert.equal(pushed, 0);
    const retry = new Date(+now + 300000);
    await Promise.all([dispatchReminders(retry, send, id), dispatchReminders(retry, send, id)]);
    assert.equal(pushed, 1);
    await dispatchReminders(new Date(+retry + 60000), send, id);
    assert.equal(pushed, 1);
    let emails = 0;
    await Promise.all([0,1].map(() => dispatchReminderEmails(now, async () => {emails++;}, id)));
    assert.equal(emails, 1);
    console.log("Local reminder timing, push retry lease and email/push concurrent deduplication passed");
  } finally {
    await db.user.delete({where:{id}});
  }
}
main().finally(() => db.$disconnect());
