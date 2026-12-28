import { db } from "@/lib/db";
import { ApiError } from "@/lib/security";
import { checkpointTargetLesson } from "@/lib/roadmap-checkpoint";
import type { Prisma } from "@prisma/client";

/** A test cannot bypass target-language, publication or Premium checks. */
export async function requireCheckpointTarget(userId: string, quiz: { id: string; language: string }, client: Prisma.TransactionClient = db) {
  const lessonId = checkpointTargetLesson(quiz.id);
  if (!lessonId) throw new ApiError("Bài học vượt không hợp lệ.", 404);
  const [lesson, user] = await Promise.all([
    client.lesson.findFirst({ where: { id: lessonId, published: true, course: { published: true, language: quiz.language } }, select: { course: { select: { premium: true } } } }),
    client.user.findUnique({ where: { id: userId }, include: { profile: true, subscription: true } }),
  ]);
  if (!lesson) throw new ApiError("Chặng học vượt không còn khả dụng.", 404);
  if (!user || user.banned) throw new ApiError("Tài khoản không khả dụng.", 401);
  if ((user.profile?.targetLanguage || "en") !== quiz.language) throw new ApiError("Hãy chuyển sang đúng ngôn ngữ của bài học vượt.", 403);
  const sub = user.subscription;
  if (lesson.course.premium && user.role !== "ADMIN" && !(sub?.plan === "PREMIUM" && sub.status === "active" && (!sub.currentPeriodEnd || sub.currentPeriodEnd > new Date())))
    throw new ApiError("Chặng học vượt yêu cầu gói Premium còn hiệu lực.", 403);
  return lessonId;
}
