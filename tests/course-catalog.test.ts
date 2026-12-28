import assert from "node:assert/strict";
import test from "node:test";
import { db } from "../src/lib/db";
import { lessonContentKey } from "../src/lib/lesson-content";
import { buildLearningPathLessons, legacyLearningPathLessons } from "../prisma/path-content";
import { courseCatalogItems } from "../src/services/course-catalog";
import { courseSchema } from "../src/lib/validation";
import { adminWrite } from "../src/services/admin";

test("reordering identical resources does not create a new lesson", () => {
  const lesson = { vocabularyIds: ["a", "b"], questionIds: ["q", "r"], readingId: "reading" };
  assert.equal(lessonContentKey(lesson), lessonContentKey({ ...lesson, vocabularyIds: ["b", "a"], questionIds: ["r", "q"] }));
  assert.notEqual(lessonContentKey(lesson), lessonContentKey({ ...lesson, readingId: "different" }));
});

test("short courses are not padded with recycled material; legacy ids remain identifiable", () => {
  const lesson = { id: "first", courseId: "course", order: 1, title: "First", description: "Learn", vocabularyIds: ["a"], questionIds: ["q"], grammarId: null, readingId: null, listeningId: null };
  const courses = [{ id: "course", title: "Course" }];
  assert.deepEqual(buildLearningPathLessons(courses, [lesson]), []);
  assert.equal(legacyLearningPathLessons(courses, [lesson]).length, 5);
  assert.equal(legacyLearningPathLessons(courses, [lesson])[0].id, "course-path-2");
});

test("catalog loads lesson counts and user progress for only the requested course page", async (t) => {
  const calls: Record<string, unknown>[] = [];
  const stubs = [
    [db.course, "findMany", [{ id: "a", _count: { enrollments: 2, lessons: 8 } }, { id: "b", _count: { enrollments: 1, lessons: 4 } }]],
    [db.courseEnrollment, "findMany", [{ courseId: "a" }]],
    [db.lessonProgress, "findMany", [{ lesson: { courseId: "a" } }, { lesson: { courseId: "a" } }]],
  ] as const;
  for (const [delegate, method, result] of stubs) {
    const object = delegate as unknown as Record<string, unknown>;
    const original = object[method];
    object[method] = async (args: Record<string, unknown>) => { calls.push(args); return result; };
    t.after(() => { object[method] = original; });
  }
  const result = await courseCatalogItems({ language: "zh", published: true }, 12, 6, "learner");
  assert.equal(calls[0].skip, 12);
  assert.equal(calls[0].take, 6);
  assert.equal((calls[0].include as Record<string, unknown>).lessons, undefined);
  assert.deepEqual(result.map((c) => [c.lessonCount, c.completedLessonCount, c.enrolled, c.lessons]), [[8, 2, true, []], [4, 0, false, []]]);
  assert.deepEqual(calls[1].where, { userId: "learner", courseId: { in: ["a", "b"] } });
});

test("course schema accepts HSK levels for the existing Chinese curriculum", () => {
  assert.ok(courseSchema.safeParse({ language: "zh", title: "HSK course", level: "HSK 1", category: "Giao tiếp", description: "Khóa học tiếng Trung nhập môn", duration: "8 bài", instructor: "Teacher", outcomes: [], published: false, premium: false }).success);
});

test("admin cannot publish a renamed copy of identical lesson material", async (t) => {
  const objects = [
    [db.course, "findUnique", { language: "en" }],
    [db.vocabulary, "count", 1], [db.question, "count", 1],
  ] as const;
  for (const [delegate, method, result] of objects) {
    const object = delegate as unknown as Record<string, unknown>;
    const original = object[method];
    object[method] = async () => result;
    t.after(() => { object[method] = original; });
  }
  const original = db.$transaction;
  let writes = 0;
  db.$transaction = (async (run: (tx: unknown) => Promise<unknown>) => run({
    $queryRaw: async () => [],
    lesson: {
      findMany: async () => [{ title: "Existing", vocabularyIds: ["word"], questionIds: ["q"], grammarId: null, listeningId: null, readingId: null }],
      create: async () => { writes++; },
    },
  })) as typeof db.$transaction;
  t.after(() => { db.$transaction = original; });
  await assert.rejects(() => adminWrite("lessons", undefined, {
    courseId: "course", title: "Different title", description: "Same content", order: 2,
    vocabularyIds: ["word"], questionIds: ["q"], published: true,
  }, "POST", "admin"), (error: unknown) => (error as { status: number }).status === 409);
  assert.equal(writes, 0);
});
