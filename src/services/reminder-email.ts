import { db } from "@/lib/db";
import { createMailTransport } from "@/lib/mail";
import { reminderEmail } from "@/lib/reminder-email";
import { studyDate } from "./learning";
import { reminderClock } from "./reminders";

async function sendEmail(to: string, message: ReturnType<typeof reminderEmail>) {
  const { transport, from } = createMailTransport();
  await transport.sendMail({ from, to: { address: to, name: "" }, ...message });
}

export async function dispatchReminderEmails(now = new Date(), send = sendEmail, onlyUserId?: string) {
  const date = studyDate(now);
  const stats = { sent: 0, failed: 0 };
  const started = Date.now();
  const due = {
    OR: [{ emailRetryAt: null }, { emailRetryAt: { lte: now } }],
    emailReminders: true, emailReminderDate: { lt: date }, reminderTime: { lte: reminderClock(now) },
    user: {
      banned: false,
      AND: [
        { OR: [{ emailVerified: { not: null } }, { emailVerificationRequired: false }] },
        { OR: [{ progress: null }, { progress: { lastStudyDate: null } }, { progress: { lastStudyDate: { not: date } } }] },
      ],
    },
  };
  const batch = await db.profile.findMany({
    where: { ...due, userId: onlyUserId }, take: 100, orderBy: { reminderTime: "asc" },
    select: { userId: true, targetLanguage: true, dailyMinutes: true, emailAttempts: true, emailRetryAt: true,
      user: { select: { email: true, progress: { select: { lastStudyDate: true, streak: true } } } } },
  });
  for (const profile of batch) {
    if (Date.now() - started > 25000) break;
    const { email, progress } = profile.user;
    const lease = new Date(+now + 5 * 60000);
    const attempt = profile.emailRetryAt && studyDate(profile.emailRetryAt) === date ? profile.emailAttempts + 1 : 1;
    const claim = await db.profile.updateMany({
      where: { ...due, userId: profile.userId, user: { ...due.user, email } },
      data: { emailRetryAt: lease, emailAttempts: attempt },
    });
    if (!claim.count) continue;
    const where = { userId: profile.userId, emailRetryAt: lease };
    try {
      await send(email, reminderEmail({
        date, language: profile.targetLanguage, minutes: profile.dailyMinutes,
        lastStudyDate: progress?.lastStudyDate, streak: progress?.streak ?? 0,
      }));
    } catch (error) {
      stats.failed++;
      const { code, responseCode } = error as { code?: string; responseCode?: number };
      console.warn("Study reminder email failed", { date, attempt, code, responseCode });
      const stop = attempt >= 3 || (responseCode ?? 0) >= 500;
      const midnight = new Date(Date.parse(date + "T00:00:00+07:00") + 86400000);
      await db.profile.updateMany({ where, data: {
        emailRetryAt: stop ? midnight : new Date(+now + attempt * 5 * 60000),
        emailAttempts: stop ? 0 : attempt,
      } });
      continue;
    }
    await db.profile.updateMany({ where, data: { emailReminderDate: date, emailRetryAt: null, emailAttempts: 0 } });
    stats.sent++;
  }
  return stats;
}
