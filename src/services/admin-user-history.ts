import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { ApiError } from "@/lib/security";
import { activityDateRange, vietnamDayRange, type AdminUserHistory } from "@/lib/admin-activity";

// The admin API checks requireAdmin() before calling this service.
export async function adminUserHistory(userId: string, before?: string): Promise<AdminUserHistory> {
  if (before !== undefined && !activityDateRange(before)) throw new ApiError("Mốc ngày không hợp lệ.");
  const user = await db.user.findUnique({
    where: { id: userId }, select: { id: true, name: true, email: true, image: true, createdAt: true },
  });
  if (!user) throw new ApiError("Không tìm thấy học viên.", 404);
  const today = vietnamDayRange().date;
  const createdDay = vietnamDayRange(user.createdAt).date;
  // Prisma DateTime columns contain UTC timestamps without a PostgreSQL timezone.
  // Union all persisted learning sources: DailyGoal alone misses unfinished sessions,
  // writing, exams and AI conversations. Only day summaries are loaded here.
  const rows = await db.$queryRaw<AdminUserHistory["days"]>(Prisma.sql`
    WITH activity_days AS (
      SELECT "date" AS day FROM "DailyGoal" WHERE "userId" = ${userId}
      UNION
      SELECT (("startedAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Ho_Chi_Minh')::date::text FROM "StudySession" WHERE "userId" = ${userId}
      UNION
      SELECT (("endedAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Ho_Chi_Minh')::date::text FROM "StudySession" WHERE "userId" = ${userId} AND "endedAt" IS NOT NULL
      UNION
      SELECT (("completedAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Ho_Chi_Minh')::date::text FROM "LessonProgress" WHERE "userId" = ${userId} AND "completed" = true AND "completedAt" IS NOT NULL
      UNION
      SELECT (("reviewedAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Ho_Chi_Minh')::date::text FROM "VocabularyReview" WHERE "userId" = ${userId}
      UNION
      SELECT (("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Ho_Chi_Minh')::date::text FROM "QuizAttempt" WHERE "userId" = ${userId}
      UNION
      SELECT (("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Ho_Chi_Minh')::date::text FROM "WritingSubmission" WHERE "userId" = ${userId}
      UNION
      SELECT (("startedAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Ho_Chi_Minh')::date::text FROM "ExamAttempt" WHERE "userId" = ${userId}
      UNION
      SELECT (("submittedAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Ho_Chi_Minh')::date::text FROM "ExamAttempt" WHERE "userId" = ${userId} AND "submittedAt" IS NOT NULL
      UNION
      SELECT ((m."createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Ho_Chi_Minh')::date::text
      FROM "AIMessage" m JOIN "AIConversation" c ON c.id = m."conversationId"
      WHERE c."userId" = ${userId} AND m.role = 'user'
    )
    SELECT a.day AS date, COALESCE(g.seconds, 0)::int AS seconds, COALESCE(g.xp, 0)::int AS xp
    FROM activity_days a
    LEFT JOIN "DailyGoal" g ON g."userId" = ${userId} AND g.date = a.day
    WHERE a.day >= ${createdDay} AND a.day <= ${today}
      ${before === undefined ? Prisma.empty : Prisma.sql`AND a.day < ${before}`}
    ORDER BY a.day DESC LIMIT 31
  `);
  const days = rows.slice(0, 30);
  return {
    user: { ...user, createdAt: user.createdAt.toISOString() }, today, days,
    hasOlder: rows.length > 30, nextBefore: rows.length > 30 ? days[days.length - 1].date : null,
  };
}
