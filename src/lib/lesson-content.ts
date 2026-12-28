export type LessonContent = {
  vocabularyIds: string[]; questionIds: string[];
  grammarId?: string | null; listeningId?: string | null; readingId?: string | null;
};

/** Titles and order do not make identical material a new lesson. */
export function lessonContentKey(lesson: LessonContent) {
  const ids = (values: string[]) => [...new Set(values)].sort();
  return JSON.stringify([ids(lesson.vocabularyIds), lesson.grammarId || null,
    lesson.listeningId || null, lesson.readingId || null, ids(lesson.questionIds)]);
}
