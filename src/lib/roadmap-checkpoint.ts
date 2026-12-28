export const ROADMAP_CHECKPOINT_KIND = "roadmap-checkpoint";
export const ROADMAP_CHECKPOINT_PASS_PERCENT = 80;
export const ROADMAP_CHECKPOINT_MIN_QUESTIONS = 3;
const prefix = "roadmap-checkpoint:v1:";

export function roadmapCheckpointId(lessonId: string) { return `${prefix}${encodeURIComponent(lessonId)}`; }
export function checkpointTargetLesson(quizId: string) {
  if (!quizId.startsWith(prefix)) return null;
  try { return decodeURIComponent(quizId.slice(prefix.length)) || null; } catch { return null; }
}
export function passedRoadmapCheckpoint(score: number, total: number) {
  return Number.isInteger(score) && Number.isInteger(total) && total >= ROADMAP_CHECKPOINT_MIN_QUESTIONS && score >= 0 && score <= total && score * 100 >= total * ROADMAP_CHECKPOINT_PASS_PERCENT;
}

/** Rotate between the available level/skill groups rather than filling a test with one repeated skill. */
export function selectCheckpointQuestions<T extends { id: string; level: string; skill: string }>(questions: T[], limit = 10): T[] {
  const groups = new Map<string, T[]>();
  const seen = new Set<string>();
  for (const question of questions) {
    if (seen.has(question.id)) continue;
    seen.add(question.id);
    const key = `${question.level}:${question.skill}`;
    const group = groups.get(key) || [];
    group.push(question); groups.set(key, group);
  }
  const selected: T[] = [];
  while (selected.length < limit) {
    let added = false;
    for (const group of groups.values()) {
      const question = group.shift();
      if (question) { selected.push(question); added = true; }
      if (selected.length >= limit) break;
    }
    if (!added) break;
  }
  return selected;
}
