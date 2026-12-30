import { createHash } from "node:crypto";
import { unstable_cache, revalidateTag } from "next/cache";
import { db } from "@/lib/db";
import { nextReminderRun } from "@/lib/reminder-schedule";

const TAG = "study-reminder-schedule-v1";

export function invalidateReminderSchedule() {
  // Blocking expiry is required: a learner can move a reminder to the next minute.
  revalidateTag(TAG, { expire: 0 });
}

export function getNextReminderRun() {
  const email = !!(process.env.SMTP_HOST && process.env.SMTP_FROM);
  const push = !!(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
  if (!email && !push) return Promise.resolve(null);
  // Isolate Production/Preview/databases without putting credentials into cache keys.
  const scope = createHash("sha256").update(process.env.DATABASE_URL || "local").digest("hex");
  return unstable_cache(async () => {
    const profiles = await db.profile.findMany({
      where: { user: { banned: false }, OR: [
        ...(email ? [{ emailReminders: true }] : []),
        ...(push ? [{ notificationsEnabled: true, user: { reminderDevices: { some: {} } } }] : []),
      ] },
      select: {
        reminderTime: true, emailReminders: true, emailReminderDate: true, emailRetryAt: true,
        notificationsEnabled: true,
        user: { select: {
          emailVerified: true, emailVerificationRequired: true,
          progress: { select: { lastStudyDate: true } },
          reminderDevices: { select: { sentDate: true, retryAt: true } },
        } },
      },
    });
    const nextRunAt = nextReminderRun(profiles.map(profile => ({
      reminderTime: profile.reminderTime,
      lastStudyDate: profile.user.progress?.lastStudyDate ?? null,
      emailEnabled: email && profile.emailReminders &&
        (!!profile.user.emailVerified || !profile.user.emailVerificationRequired),
      emailReminderDate: profile.emailReminderDate,
      emailRetryAt: profile.emailRetryAt,
      devices: push && profile.notificationsEnabled ? profile.user.reminderDevices : [],
    })), new Date());
    console.info("Study reminder schedule loaded", { nextRunAt, profiles: profiles.length });
    return nextRunAt;
  }, [TAG, scope, String(email), String(push)], { tags: [TAG], revalidate: false })();
}
