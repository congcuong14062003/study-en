import { dispatchReminderEmails } from "./reminder-email";
import { sendNotification } from "web-push";
import { z } from "zod";
import { db } from "@/lib/db";
import { ApiError } from "@/lib/security";
import { studyDate } from "./learning";
import { ensureDailyReminder, reminderClock } from "./reminders";
import type { ReminderDevice } from "@prisma/client";

const endpoint = z.string().max(1800).regex(/^https:\/\/(?:fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|(?:[a-z0-9-]+\.)*push\.apple\.com|(?:[a-z0-9-]+\.)*notify\.windows\.com)\/[a-zA-Z0-9._~:%/?=&+-]+$/);
const keys = z.object({ auth: z.string().regex(/^[\w-]{22}$/), p256dh: z.string().regex(/^B[\w-]{86}$/) });
export const publicKey = () => process.env.VAPID_PRIVATE_KEY && process.env.VAPID_PUBLIC_KEY || "";

async function deliver(device: ReminderDevice, message: { title: string; body: string }) {
  try {
    await sendNotification({ endpoint: device.endpoint, keys: { auth: device.auth, p256dh: device.p256dh } },
      JSON.stringify({ title: message.title, body: message.body }), {
        TTL: 600, timeout: 8000, vapidDetails: {
          publicKey: publicKey(), privateKey: process.env.VAPID_PRIVATE_KEY!,
          subject: process.env.VAPID_SUBJECT || "mailto:hello@example.com",
        },
      });
  } catch (error) {
    const status = (error as {statusCode?: number}).statusCode;
    if (status === 404 || status === 410)
      await db.reminderDevice.deleteMany({ where: { endpoint: device.endpoint, userId: device.userId } });
    throw new ApiError("Không gửi được thông báo. Hãy kiểm tra mạng và bật lại lời nhắc trên thiết bị.", 502);
  }
}

export async function manageReminder(userId: string, action: string, raw: unknown) {
  const input = z.object({ endpoint, keys: keys.optional() }).parse(raw);
  const where = { userId, endpoint: input.endpoint };
  if (action === "disable") return db.reminderDevice.deleteMany({ where });
  if (action === "enable" && input.keys && publicKey()) {
    const device = await db.reminderDevice.upsert({
      where: { endpoint: input.endpoint }, create: { ...where, ...input.keys },
      update: { userId, ...input.keys, retryAt: null, attempts: 0 }, select: { userId: true },
    });
    return { enabled: device.userId === userId };
  }
  if (action === "status") return { enabled: !!(await db.reminderDevice.findFirst({ where })) };
  throw new ApiError("Không thể đăng ký thông báo trên thiết bị này.");
}

export async function dispatchReminders(now = new Date(), send = deliver, onlyUserId?: string) {
  const date = studyDate(now);
  const started = Date.now();
  const available = { OR: [{ retryAt: null }, { retryAt: { lte: now } }] };
  const due = await db.reminderDevice.findMany({
    where: { ...available, userId: onlyUserId, sentDate: { not: date }, user: {
      banned: false, profile: { notificationsEnabled: true, reminderTime: { lte: reminderClock(now) } },
      OR: [{ progress: null }, { progress: { lastStudyDate: null } }, { progress: { lastStudyDate: { not: date } } }],
    } }, take: 100, orderBy: { endpoint: "asc" },
  });
  for (const device of due) {
    if (Date.now() - started > 25000) break;
    const lease = new Date(+now + 5 * 60000);
    const attempt = device.retryAt && studyDate(device.retryAt) === date ? device.attempts + 1 : 1;
    const claim = await db.reminderDevice.updateMany({
      where: { ...available, endpoint: device.endpoint, userId: device.userId, sentDate: device.sentDate },
      data: { retryAt: lease, attempts: attempt },
    });
    if (claim.count) {
      const where = { endpoint: device.endpoint, userId: device.userId, retryAt: lease };
      try {
        const message = await ensureDailyReminder(device.userId, now);
        if (message) await send(device, message);
        await db.reminderDevice.updateMany({ where, data: { sentDate: date, retryAt: null, attempts: 0 } });
      } catch {
        console.warn("Study reminder delivery failed", { attempt });
        const midnight = new Date(Date.parse(date + "T00:00:00+07:00") + 86400000);
        await db.reminderDevice.updateMany({ where, data: {
          retryAt: attempt >= 3 ? midnight : new Date(+now + attempt * 5 * 60000),
          attempts: attempt >= 3 ? 0 : attempt,
        } });
      }
    }
  }
}

export function startReminderWorker() {
  async function tick(channel: string, run: () => Promise<unknown>) {
    try { await run(); }
    catch { console.error("Study reminder scheduling failed", channel); }
    setTimeout(() => void tick(channel, run), 30000).unref();
  }
  if (publicKey()) void tick("push", dispatchReminders);
  if (process.env.SMTP_HOST && process.env.SMTP_FROM) void tick("email", dispatchReminderEmails);
}
