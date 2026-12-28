import { z } from "zod";
import { db } from "@/lib/db";
import { ApiError } from "@/lib/security";
import { buildPronunciationQuiz, pronunciationGroups } from "@/lib/pronunciation-curriculum";
import type { LearningLanguage } from "@/lib/languages";
import { publicQuiz } from "./content";

export async function pronunciationProgress(userId: string, language: LearningLanguage) {
  const groups = pronunciationGroups.filter((group) => group.language === language);
  const soundIds = groups.flatMap((group) => group.sounds.map((sound) => sound.id));
  const answers = soundIds.length ? await db.answer.findMany({
    where: { questionId: { in: soundIds.map((id) => `phoneme-${id}`) }, correct: true, attempt: { userId, quiz: { kind: "pronunciation", language } } },
    distinct: ["questionId"], select: { questionId: true },
  }) : [];
  return { language, completedSoundIds: answers.map((answer) => answer.questionId.slice("phoneme-".length)) };
}

/** Materialize only the requested configured practice; existing quiz grading saves attempts and XP. */
export async function startPronunciationPractice(userId: string, language: LearningLanguage, raw: unknown) {
  const input = z.object({ groupId: z.string().max(60), batch: z.number().int().min(0).max(30) }).parse(raw);
  const configured = buildPronunciationQuiz(input.groupId, input.batch);
  if (!configured || configured.language !== language) throw new ApiError("Bài luyện không thuộc ngôn ngữ đang chọn.", 404);
  const { questions, ...quiz } = configured;
  await db.$transaction(async (tx) => {
    for (const question of questions) await tx.question.upsert({ where: { id: question.id }, create: question, update: question });
    await tx.quiz.upsert({ where: { id: quiz.id }, create: quiz, update: quiz });
  });
  return publicQuiz(configured.id, userId);
}
