import test from "node:test";
import assert from "node:assert/strict";
import { buildLearningRoadmap, type RoadmapCourse } from "../src/lib/learning-roadmap";
import { checkpointTargetLesson, passedRoadmapCheckpoint, roadmapCheckpointId, selectCheckpointQuestions } from "../src/lib/roadmap-checkpoint";
import { requireCheckpointTarget } from "../src/services/roadmap-checkpoint-access";
import { db } from "../src/lib/db";
import { learningRoadmap } from "../src/services/learning-roadmap";

const catalog: RoadmapCourse[] = ["A1", "A2", "B1"].map((level) => ({ id: `course-${level}`, title: level, level, premium: false,
  lessons: [1, 2, 3].map((order) => ({ id: `${level}-${order}`, order, title: `${level} bài ${order}`, description: "Luyện tập" })),
}));
const allNodes = (roadmap: ReturnType<typeof buildLearningRoadmap>) => roadmap.stages.flatMap((stage) => stage.units.flatMap((unit) => unit.nodes));

test("checkpoint threshold requires at least 80% with a complete bounded score, without rounding up", () => {
  assert.equal(passedRoadmapCheckpoint(7, 10), false);
  assert.equal(passedRoadmapCheckpoint(8, 10), true);
  assert.equal(passedRoadmapCheckpoint(2, 3), false);
  assert.equal(passedRoadmapCheckpoint(3, 3), true);
  assert.equal(passedRoadmapCheckpoint(2, 2), false);
  assert.equal(passedRoadmapCheckpoint(0, 0), false);
  assert.equal(passedRoadmapCheckpoint(11, 10), false);
  assert.equal(passedRoadmapCheckpoint(-1, 10), false);
  assert.equal(passedRoadmapCheckpoint(8.5, 10), false);
});
test("checkpoint IDs retain the exact lesson ID and do not accept unrelated or corrupt quizzes", () => {
  for (const lessonId of ["a2-1", "chinese-daily-life-morning-lesson", "custom:lesson/with space"]) assert.equal(checkpointTargetLesson(roadmapCheckpointId(lessonId)), lessonId);
  assert.equal(checkpointTargetLesson("practice-vocabulary"), null);
  assert.equal(checkpointTargetLesson("roadmap-checkpoint:v1:%"), null);
  assert.equal(checkpointTargetLesson("roadmap-checkpoint:v1:"), null);
});
test("passing a checkpoint skips prerequisites without fabricating completed lessons", () => {
  const roadmap = buildLearningRoadmap("en", catalog, ["A1-1"], false, ["B1-1"]);
  assert.equal(roadmap.current?.id, "B1-1");
  assert.equal(roadmap.current?.unlockedByCheckpoint, true);
  assert.equal(roadmap.completed, 1);
  assert.equal(roadmap.skipped, 5);
  assert.equal(roadmap.stages[0].completed, 1);
  assert.equal(roadmap.stages[0].skipped, 2);
  assert.deepEqual(allNodes(roadmap).map((node) => node.state), ["completed", "skipped", "skipped", "skipped", "skipped", "skipped", "current", "locked", "locked"]);
});
test("furthest passing checkpoint wins; revisiting a skipped lesson does not rewind the path", () => {
  const roadmap = buildLearningRoadmap("en", catalog, ["A1-1", "B1-1"], false, ["B1-1", "A2-1", "foreign-lesson"]);
  assert.equal(roadmap.current?.id, "B1-2");
  assert.equal(roadmap.completed, 2);
  assert.equal(roadmap.skipped, 5);
  assert.equal(buildLearningRoadmap("en", catalog, [], false, ["foreign-lesson"]).current?.id, "A1-1");
});
test("skipped prerequisites retain Premium restrictions", () => {
  const paid = catalog.map((course, index) => ({ ...course, premium: index === 1 }));
  const roadmap = buildLearningRoadmap("en", paid, [], false, ["B1-1"]);
  assert.equal(roadmap.current?.id, "B1-1");
  assert.equal(roadmap.skipped, 3);
  assert.ok(allNodes(roadmap).filter((node) => node.courseId === "course-A2").every((node) => node.state === "premium"));
});
test("checkpoint question selection rotates skills and levels, deduplicates IDs and caps the test", () => {
  const bank = ["grammar", "reading", "listening", "vocabulary"].flatMap((skill) => Array.from({ length: 8 }, (_, index) => ({ id: `${skill}-${index}`, skill, level: index % 2 ? "A1" : "A2" })));
  const selected = selectCheckpointQuestions([...bank, ...bank]);
  assert.equal(selected.length, 10);
  assert.equal(new Set(selected.map((question) => question.id)).size, 10);
  assert.equal(new Set(selected.map((question) => `${question.level}:${question.skill}`)).size, 8);
});

test("checkpoint access rechecks selected language, publication and Premium before a test is read or submitted", async (t) => {
  const originalLesson = db.lesson.findFirst;
  const originalUser = db.user.findUnique;
  let published = true;
  let premium = false;
  let language = "en";
  db.lesson.findFirst = (async () => published ? { course: { premium } } : null) as unknown as typeof db.lesson.findFirst;
  db.user.findUnique = (async () => ({ id: "learner", role: "USER", banned: false, profile: { targetLanguage: language }, subscription: null })) as unknown as typeof db.user.findUnique;
  t.after(() => { db.lesson.findFirst = originalLesson; db.user.findUnique = originalUser; });
  const quiz = { id: roadmapCheckpointId("A2-1"), language: "en" };
  assert.equal(await requireCheckpointTarget("learner", quiz), "A2-1");
  language = "zh";
  await assert.rejects(() => requireCheckpointTarget("learner", quiz), (error: unknown) => (error as { status: number }).status === 403);
  language = "en"; premium = true;
  await assert.rejects(() => requireCheckpointTarget("learner", quiz), (error: unknown) => (error as { status: number }).status === 403);
  premium = false; published = false;
  await assert.rejects(() => requireCheckpointTarget("learner", quiz), (error: unknown) => (error as { status: number }).status === 404);
});
test("only this learner's passing tests in this language unlock the roadmap", async (t) => {
  const originals = [db.course.findMany, db.lessonProgress.findMany, db.user.findUnique, db.quizAttempt.findMany] as const;
  let query: unknown;
  db.course.findMany = (async () => catalog) as unknown as typeof db.course.findMany;
  db.lessonProgress.findMany = (async () => []) as typeof db.lessonProgress.findMany;
  db.user.findUnique = (async () => ({ role: "USER", subscription: null })) as unknown as typeof db.user.findUnique;
  db.quizAttempt.findMany = (async (input: unknown) => { query = input; return [
    { score: 7, total: 10, quiz: { id: roadmapCheckpointId("B1-1") } },
    { score: 8, total: 10, quiz: { id: roadmapCheckpointId("A2-1") } },
  ]; }) as unknown as typeof db.quizAttempt.findMany;
  t.after(() => { [db.course.findMany, db.lessonProgress.findMany, db.user.findUnique, db.quizAttempt.findMany] = originals; });
  const result = await learningRoadmap("en", "learner");
  assert.equal(result.current?.id, "A2-1");
  assert.equal(result.completed, 0);
  assert.equal(result.skipped, 3);
  assert.deepEqual((query as { where: unknown }).where, { userId: "learner", quiz: { language: "en", kind: "roadmap-checkpoint" } });
});
