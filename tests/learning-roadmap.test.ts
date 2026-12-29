import test from "node:test";
import assert from "node:assert/strict";
import { buildLearningRoadmap, lessonPoints, type RoadmapCourse } from "../src/lib/learning-roadmap";
import { courses, lessons } from "../prisma/content";
import { extraCourses, extraLessons } from "../prisma/expanded-content";
import { c2Courses, c2Lessons } from "../prisma/c2-content";
import { chineseCourses } from "../prisma/chinese-courses";
import { db } from "../src/lib/db";
import { startRoadmapLesson } from "../src/services/learning-roadmap";

const course = (id: string, level: string, premium = false): RoadmapCourse => ({ id, title: id, level, premium, lessons: [1, 2].map((order) => ({ id: `${id}-${order}`, title: `Bài ${order}`, description: "Học và luyện tập", order })) });
const nodes = (roadmap: ReturnType<typeof buildLearningRoadmap>) => roadmap.stages.flatMap((stage) => stage.units.flatMap((unit) => unit.nodes));

test("four lessons share a point, remain ordered across units, and unlock independently", () => {
  const item = course("english-a1", "A1");
  item.lessons = Array.from({ length: 28 }, (_, i) => ({
    order: Math.floor(i / 4) + 1, part: i % 4 + 1, id: String(i), title: "Activity " + i, description: "",
  })).reverse();
  const roadmap = buildLearningRoadmap("en", [item], ["0", "1", "2"]);
  const units = roadmap.stages[0].units;
  assert.deepEqual(units.map(unit => unit.nodes.length), [24, 4]);
  assert.equal(lessonPoints(units[0].nodes).length, 6);
  assert.deepEqual(lessonPoints(units[0].nodes)[0].map(node => node.part), [1, 2, 3, 4]);
  assert.equal(roadmap.current?.id, "3");
  assert.equal(nodes(roadmap)[4].state, "locked");
  assert.equal(buildLearningRoadmap("en", [item], ["0", "1", "2", "3"]).current?.id, "4");
});

test("roadmap orders levels and lessons, continues across courses and preserves completed IDs", () => {
  const catalog = [course("english-a2", "A2"), course("english-a1", "A1")];
  catalog[1].lessons.reverse();
  const initial = buildLearningRoadmap("en", catalog, []);
  assert.deepEqual(nodes(initial).map((node) => node.id), ["english-a1-1", "english-a1-2", "english-a2-1", "english-a2-2"]);
  assert.deepEqual(nodes(initial).map((node) => node.state), ["current", "locked", "locked", "locked"]);
  const advanced = buildLearningRoadmap("en", catalog, ["english-a1-1", "english-a1-2", "retired-lesson"]);
  assert.equal(advanced.current?.id, "english-a2-1");
  assert.equal(advanced.activeStageId, "en-a2");
  assert.equal(advanced.completed, 2);
  const finished = buildLearningRoadmap("en", catalog, nodes(initial).map((node) => node.id));
  assert.equal(finished.current, null);
  assert.equal(finished.total, finished.completed);
});
test("premium lessons remain separate and do not block the next free lesson", () => {
  const result = buildLearningRoadmap("en", [course("english-a1", "A1", true), course("english-a2", "A2")], []);
  assert.equal(result.current?.id, "english-a2-1");
  assert.equal(nodes(result)[0].state, "premium");
  assert.equal(buildLearningRoadmap("en", [course("english-a1", "A1", true)], [], true).current?.id, "english-a1-1");
});
test("all English authored lessons appear exactly once across six levels; empty future stages add no fake lessons", () => {
  const authored = [...lessons, ...extraLessons, ...c2Lessons];
  const catalog = [...courses, ...extraCourses, ...c2Courses].map((item) => ({ ...item, premium: false, lessons: authored.filter((lesson) => lesson.courseId === item.id) }));
  const result = buildLearningRoadmap("en", catalog, []);
  assert.equal(result.stages.length, 6);
  assert.ok(result.stages.every((stage) => stage.total > 0));
  assert.equal(result.total, authored.length);
  assert.equal(new Set(nodes(result).map((node) => node.id)).size, authored.length);
  const chinese = buildLearningRoadmap("zh", chineseCourses.map((item) => ({ ...item, premium: false, lessons: item.topics.map((topic, i) => ({ id: topic.id, title: topic.title, description: topic.note, order: i + 1 })) })), []);
  assert.equal(chinese.total, 40);
  assert.equal(chinese.stages.find((stage) => stage.label === "HSK 5")?.total, 0);
  assert.equal(chinese.stages.find((stage) => stage.label === "Nâng cao")?.total, 0);
});

test("roadmap start enrolls the next course, rejects future and foreign lessons, and permits review", async (t) => {
  const original = db.$transaction;
  const enrollments: unknown[] = [];
  const tx = {
    $queryRaw: async () => [],
    course: { findMany: async () => [course("english-a1", "A1"), course("english-a2", "A2")] },
    lessonProgress: { findMany: async () => [{ lessonId: "english-a1-1", completed: true }, { lessonId: "english-a1-2", completed: true }] },
    user: { findUnique: async () => ({ role: "USER", subscription: null }) },
    quizAttempt: { findMany: async () => [] },
    courseEnrollment: { upsert: async (input: unknown) => { enrollments.push(input); } },
  };
  db.$transaction = (async (run: (client: unknown) => Promise<unknown>) => run(tx)) as typeof db.$transaction;
  t.after(() => { db.$transaction = original; });
  assert.deepEqual(await startRoadmapLesson("learner", "en"), { href: "/lessons/english-a2-1", complete: false });
  assert.deepEqual(enrollments[0], { where: { userId_courseId: { userId: "learner", courseId: "english-a2" } }, create: { userId: "learner", courseId: "english-a2" }, update: {} });
  await assert.rejects(() => startRoadmapLesson("learner", "en", "english-a2-2"), (error: unknown) => (error as { status: number }).status === 409);
  await assert.rejects(() => startRoadmapLesson("learner", "en", "chinese-lesson"), (error: unknown) => (error as { status: number }).status === 404);
  assert.deepEqual(await startRoadmapLesson("learner", "en", "english-a1-1"), { href: "/lessons/english-a1-1", complete: false });
});
