import { db } from "@/lib/db";
import { ApiError } from "@/lib/security";
import type { LearningLanguage } from "@/lib/languages";
import { ROADMAP_CHECKPOINT_KIND, ROADMAP_CHECKPOINT_MIN_QUESTIONS, roadmapCheckpointId, selectCheckpointQuestions } from "@/lib/roadmap-checkpoint";
import { learningRoadmap } from "./learning-roadmap";
import { publicQuiz } from "./content";

export async function startRoadmapCheckpoint(userId: string, language: LearningLanguage, lessonId: string) {
  const roadmap = await learningRoadmap(language, userId);
  const nodes = roadmap.stages.flatMap((stage) => stage.units.flatMap((unit) => unit.nodes));
  const targetIndex = nodes.findIndex((node) => node.id === lessonId);
  const target = nodes[targetIndex];
  if (!target) throw new ApiError("Bài học không thuộc lộ trình đang chọn.", 404);
  if (target.state === "premium") throw new ApiError("Chặng học vượt yêu cầu gói Premium còn hiệu lực.", 403);
  if (target.state !== "locked") throw new ApiError("Chặng này đã mở. Bạn có thể bắt đầu học ngay.", 409);
  const quizId = roadmapCheckpointId(lessonId);
  const existing = await db.quiz.findUnique({ where: { id: quizId }, select: { id: true } });
  if (existing) return publicQuiz(quizId, userId);

  const prerequisites = nodes.slice(0, targetIndex).filter((node) => node.state !== "premium").reverse();
  const lessons = await db.lesson.findMany({ where: { id: { in: prerequisites.map((node) => node.id) }, published: true, course: { published: true, language } }, select: { id: true, questionIds: true } });
  const byLesson = new Map(lessons.map((lesson) => [lesson.id, lesson.questionIds]));
  const ids = [...new Set(prerequisites.flatMap((node) => byLesson.get(node.id) || []))];
  const bank = await db.question.findMany({ where: { id: { in: ids }, language } });
  const byId = new Map(bank.map((question) => [question.id, question]));
  const selected = selectCheckpointQuestions(ids.flatMap((id) => { const question = byId.get(id); return question ? [question] : []; }));
  if (selected.length < ROADMAP_CHECKPOINT_MIN_QUESTIONS) throw new ApiError("Chặng này chưa đủ câu hỏi để tổ chức kiểm tra học vượt. Bạn vẫn có thể học theo lộ trình.", 409);
  const questionIds = selected.map((_, index) => `${quizId}:q${index + 1}`);
  await db.$transaction(async (tx) => {
    // Immutable copies keep a started test stable if an editor later changes the source questions.
    for (const [index, question] of selected.entries()) {
      const data = { id: questionIds[index], language: question.language, skill: question.skill, level: question.level,
        prompt: question.prompt, options: question.options, correctAnswer: question.correctAnswer, explanation: question.explanation,
        passage: question.passage, audioText: question.audioText };
      await tx.question.upsert({ where: { id: data.id }, create: data, update: {} });
    }
    const data = { id: quizId, language, title: `Học vượt đến ${target.title}`, kind: ROADMAP_CHECKPOINT_KIND, questionIds };
    await tx.quiz.upsert({ where: { id: quizId }, create: data, update: {} });
  });
  return publicQuiz(quizId, userId);
}
