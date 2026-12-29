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
  const due = {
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
    select: { userId: true, targetLanguage: true, dailyMinutes: true,
      user: { select: { email: true, progress: { select: { lastStudyDate: true, streak: true } } } } },
  });
  for (const profile of batch) {
    const { email, progress } = profile.user;
    // Recheck opt-in and study activity while claiming the day's single delivery.
    const claim = await db.profile.updateMany({
      where: { ...due, userId: profile.userId, user: { ...due.user, email } },
      data: { emailReminderDate: date },
    });
    if (!claim.count) continue;
    try {
      await send(email, reminderEmail({
        date, language: profile.targetLanguage, minutes: profile.dailyMinutes,
        lastStudyDate: progress?.lastStudyDate, streak: progress?.streak ?? 0,
      }));
    } catch { console.warn("Study reminder email failed", date); }
  }
}
