import { db } from "@/lib/db";
import { ApiError } from "@/lib/security";
import { buildLearningRoadmap } from "@/lib/learning-roadmap";
import type { LearningLanguage } from "@/lib/languages";
import { lockUser } from "./learning";
import type { Prisma } from "@prisma/client";
import { checkpointTargetLesson, passedRoadmapCheckpoint, ROADMAP_CHECKPOINT_KIND } from "@/lib/roadmap-checkpoint";

export async function learningRoadmap(language: LearningLanguage, userId?: string, client: Prisma.TransactionClient = db) {
  const [courses, progress, user, checkpoints] = await Promise.all([
    client.course.findMany({ where: { language, published: true }, select: {
      id: true, title: true, level: true, premium: true,
      lessons: { where: { published: true }, orderBy: { order: "asc" }, select: { id: true, title: true, description: true, order: true } },
    } }),
    userId ? client.lessonProgress.findMany({ where: { userId, completed: true, lesson: { published: true, course: { language, published: true } } }, select: { lessonId: true } }) : [],
    userId ? client.user.findUnique({ where: { id: userId }, include: { subscription: true } }) : null,
    userId ? client.quizAttempt.findMany({ where: { userId, quiz: { language, kind: ROADMAP_CHECKPOINT_KIND } }, select: { score: true, total: true, quiz: { select: { id: true } } } }) : [],
  ]);
  const sub = user?.subscription;
  const premium = user?.role === "ADMIN" || Boolean(sub?.plan === "PREMIUM" && sub.status === "active" && (!sub.currentPeriodEnd || sub.currentPeriodEnd > new Date()));
  const unlockedLessonIds = checkpoints.filter((attempt) => passedRoadmapCheckpoint(attempt.score, attempt.total))
    .map((attempt) => checkpointTargetLesson(attempt.quiz.id)).filter((id): id is string => Boolean(id));
  return buildLearningRoadmap(language, courses, progress.map((row) => row.lessonId), premium, unlockedLessonIds);
}

export async function startRoadmapLesson(userId: string, language: LearningLanguage, lessonId?: string) {
  return db.$transaction(async (tx) => {
    await lockUser(tx, userId);
    const roadmap = await learningRoadmap(language, userId, tx);
    const node = lessonId ? roadmap.stages.flatMap((stage) => stage.units.flatMap((unit) => unit.nodes)).find((item) => item.id === lessonId) : roadmap.current;
    if (!node) {
      if (lessonId) throw new ApiError("Bài học không thuộc lộ trình đang chọn.", 404);
      return { href: "/study-plan", complete: true };
    }
    if (node.state === "premium") throw new ApiError("Bài học yêu cầu gói Premium còn hiệu lực.", 403);
    if (node.state === "locked") throw new ApiError("Hoàn thành bài hiện tại trước khi mở bài tiếp theo trên lộ trình.", 409);
    await tx.courseEnrollment.upsert({ where: { userId_courseId: { userId, courseId: node.courseId } }, create: { userId, courseId: node.courseId }, update: {} });
    return { href: `/lessons/${node.id}`, complete: false };
  }, { timeout: 15000 });
}
