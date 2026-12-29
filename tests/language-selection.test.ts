import test from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/lib/db";
import { activeLanguage, availableLanguages, learningLanguageCodes } from "../src/lib/languages";
import { selectLearningLanguage } from "../src/services/languages";
import { learningOverview } from "../src/services/learning-overview";

function stub(t: { after: (fn: () => void) => void }, target: object, method: string, replacement: unknown) {
  const object = target as Record<string, unknown>;
  const original = object[method];
  object[method] = replacement;
  t.after(() => { object[method] = original; });
}

test("only available languages can be saved without changing English placement results", async (t) => {
  const saved: unknown[] = [];
  const filters: unknown[] = [];
  const tx = {
    $queryRaw: async () => [],
    user: { findUniqueOrThrow: async () => ({ role: "USER", subscription: null }) },
    course: { findFirst: async (args: { where: unknown }) => { filters.push(args.where); return null; } },
    profile: { upsert: async (args: unknown) => { saved.push(args); } },
  };
  stub(t, db, "$transaction", async (run: (client: unknown) => Promise<unknown>) => run(tx));
  assert.deepEqual(availableLanguages, ["en", "zh", "ja", "ko"]);
  for (const language of availableLanguages) {
    assert.equal(activeLanguage(language), language);
    assert.deepEqual(await selectLearningLanguage("learner", language), { language, resumeHref: "/courses" });
    assert.deepEqual(saved.at(-1), { where: { userId: "learner" }, create: { userId: "learner", targetLanguage: language }, update: { targetLanguage: language } });
    assert.deepEqual(filters.at(-1), { language, published: true, premium: false });
  }
  await assert.rejects(() => selectLearningLanguage("learner", "unsupported"));
  for (const language of learningLanguageCodes.filter(code => !availableLanguages.includes(code))) {
    assert.equal(activeLanguage(language), "en");
    await assert.rejects(() => selectLearningLanguage("learner", language), /đang phát triển/);
  }
  assert.equal(saved.length, availableLanguages.length);
  assert.equal(filters.length, availableLanguages.length);
});

test("switching to a populated language resumes its own saved lesson", async (t) => {
  const calls: { where: unknown }[] = [];
  const tx = {
    $queryRaw: async () => [],
    user: { findUniqueOrThrow: async () => ({ role: "USER", subscription: null }) },
    course: { findFirst: async () => ({ id: "korean-first" }) },
    profile: { upsert: async () => ({}) },
    courseEnrollment: { findFirst: async (args: { where: unknown }) => { calls.push(args); return { courseId: "korean-enrolled" }; } },
    lessonProgress: { findFirst: async (args: { where: unknown }) => { calls.push(args); return { lessonId: "korean-in-progress" }; } },
  };
  stub(t, db, "$transaction", async (run: (client: unknown) => Promise<unknown>) => run(tx));
  assert.deepEqual(await selectLearningLanguage("learner", "ko"), { language: "ko", resumeHref: "/lessons/korean-in-progress" });
  assert.deepEqual(calls[0].where, { userId: "learner", course: { language: "ko", published: true, premium: false } });
  assert.deepEqual(calls[1].where, { userId: "learner", completed: false, lesson: { published: true, course: {
    language: "ko", published: true, premium: false, enrollments: { some: { userId: "learner" } },
  } } });
});

test("overview reports empty languages and keeps catalog and completion counts separate", async (t) => {
  stub(t, db.course, "findMany", async () => [
    { language: "en", _count: { lessons: 4 } }, { language: "zh", _count: { lessons: 3 } },
    { language: "fr", _count: { lessons: 2 } }, { language: "fr", _count: { lessons: 5 } },
  ]);
  stub(t, db.lessonProgress, "findMany", async () => [
    { lesson: { course: { language: "en" } } }, { lesson: { course: { language: "fr" } } },
  ]);
  stub(t, db.courseEnrollment, "findMany", async () => [
    { courseId: "french-latest", course: { language: "fr" } },
    { courseId: "french-old", course: { language: "fr" } },
  ]);
  const result = await learningOverview("learner");
  assert.deepEqual(result.map((row) => row.language), learningLanguageCodes);
  assert.deepEqual(result.find((row) => row.language === "fr"), {
    language: "fr", courses: 2, lessons: 7, completed: 1, enrolled: true, resumeHref: "/courses/french-latest",
  });
  assert.deepEqual(result.find((row) => row.language === "ja"), {
    language: "ja", courses: 0, lessons: 0, completed: 0, enrolled: false, resumeHref: "/courses",
  });
  assert.equal(result.find((row) => row.language === "zh")?.completed, 0);
});
