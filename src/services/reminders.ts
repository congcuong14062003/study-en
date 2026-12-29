import { db } from "@/lib/db";
import { studyDate } from "./learning";
import { learningLanguage, learningLanguages } from "@/lib/languages";
export function reminderClock(now: Date) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).format(now);
}
export async function ensureDailyReminder(userId: string, now = new Date()) {
  const [profile, progress] = await Promise.all([
    db.profile.findUnique({ where: { userId } }),
    db.userProgress.findUnique({ where: { userId } }),
  ]);
  if (!profile?.notificationsEnabled) return;
  const date = studyDate(now);
  const time = reminderClock(now);
  if (time < profile.reminderTime || progress?.lastStudyDate === date) return;
  const streak = progress?.lastStudyDate === studyDate(new Date(now.getTime() - 86400000)) ? progress.streak : 0;
  const reminder = await db.notification.upsert({
    where: { id: `reminder-${userId}-${date}` },
    create: {
      id: `reminder-${userId}-${date}`,
      userId,
      type: "reminder",
      title: `Đến giờ học ${learningLanguages[learningLanguage(profile.targetLanguage)].name.replace(/^Tiếng /, "tiếng ")} cùng Cú Mây!`,
      body: streak ? `Bạn đã học ${streak} ngày liên tiếp. Cùng Mây học một bài để nối dài chuỗi nhé!` : `Cùng Mây bắt đầu một bài ngắn nhé! Mục tiêu hôm nay là ${profile.dailyMinutes} phút.`,
      href: "/courses",
    },
    // A non-empty update lets Prisma use PostgreSQL ON CONFLICT for concurrent checks.
    update: { href: "/courses" },
  });
  return reminder.read ? null : reminder;
}
