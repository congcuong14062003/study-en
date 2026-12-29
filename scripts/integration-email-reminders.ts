import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import nodemailer from "nodemailer";
import { db } from "../src/lib/db";
import { dispatchReminderEmails } from "../src/services/reminder-email";
import { reminderEmail } from "../src/lib/reminder-email";

async function main() {
  assert(["localhost", "127.0.0.1"].includes(new URL(process.env.DATABASE_URL!).hostname));
  const id = randomUUID();
  // Future dates keep this fixture out of the live scheduler.
  const now = new Date("2099-01-02T13:00:00Z");
  const user = await db.user.create({ data: {
    id, email: id + "@example.invalid", emailVerified: new Date(),
    profile: { create: { emailReminderDate: "2099-01-01", notificationsEnabled: false, targetLanguage: "zh" } },
    progress: { create: { streak: 7, lastStudyDate: "2099-01-01" } },
  } });
  try {
    const messages: ReturnType<typeof reminderEmail>[] = [];
    const run = (date: Date) => dispatchReminderEmails(date, async (to, message) => {
      assert.equal(to, user.email);
      messages.push(message);
    }, id);
    await run(now);
    assert.equal(messages.length, 0);
    await db.profile.update({ where: {userId:id}, data: { emailReminders: true } });
    await run(new Date(+now - 60000));
    assert.equal(messages.length, 0);
    const failure = await dispatchReminderEmails(now, async () => {
      throw Object.assign(new Error("temporary failure"), { responseCode: 451 });
    }, id);
    assert.equal(failure.failed, 1);
    await run(new Date(+now + 240000));
    assert.equal(messages.length, 0);
    const retry = new Date(+now + 300000);
    await Promise.all([run(retry),run(retry)]);
    await run(new Date(+now + 600000));
    assert.equal(messages.length, 1);
    const message = messages[0];
    assert.match(message.html, /tiếng Trung/i);
    assert.match(message.subject, /7 ngày/);
    const transport = nodemailer.createTransport({ streamTransport: true, buffer: true });
    const result = await transport.sendMail({ ...message, from: "owl@example.invalid", to: user.email });
    const mime = result.message.toString();
    assert.match(mime, /Content-ID: <owl-celebrate@studytomaster>/i);
    assert.match(mime, /Content-Type: image\/png/i);
    await db.userProgress.update({where:{userId:id},data:{lastStudyDate:"2099-01-03"}});
    await run(new Date(+now + 86400000));
    await db.profile.update({ where: {userId:id}, data: { emailReminders: false } });
    await run(new Date(+now + 2*86400000));
    assert.equal(messages.length, 1);
    console.log("Email opt-in, timing, concurrency, streak, inline PNG, study and opt-out passed");
  } finally { await db.user.delete({ where: {id} }); }
}
main().finally(() => db.$disconnect());
