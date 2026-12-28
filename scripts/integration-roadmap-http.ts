import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { encode } from "next-auth/jwt";
import { db } from "../src/lib/db";
import { pronunciationGroups } from "../src/lib/pronunciation-curriculum";
import type { LearningRoadmap } from "../src/lib/learning-roadmap";

async function main() {
  const local = ["localhost", "127.0.0.1", "[::1]"];
  const base = new URL(process.env.ROADMAP_TEST_BASE_URL || "http://localhost:3001");
  assert.ok(base.protocol === "http:" && local.includes(base.hostname));
  assert.ok(local.includes(new URL(process.env.DATABASE_URL || "").hostname), "Only a localhost test database is permitted");
  const secret = process.env.NEXTAUTH_SECRET;
  assert.ok(secret);
  const user = await db.user.create({ data: {
    email: `roadmap-test-${randomUUID()}@example.invalid`, name: "Temporary roadmap test",
    profile: { create: { onboardingComplete: true, placementComplete: true, level: "B1" } },
    progress: { create: {} }, subscription: { create: {} },
  } });
  const token = await encode({ secret, maxAge: 1200, token: { sub: user.id, id: user.id, role: "USER", sessionVersion: 0, deadline: Date.now() + 1200000 } });
  async function request(path: string, method = "GET", body?: unknown, expected = 200, authenticated = true) {
    const response = await fetch(new URL(`/api/${path}`, base), { method,
      headers: { Origin: base.origin, ...(authenticated ? { Cookie: `next-auth.session-token=${token}` } : {}), ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(90000),
    });
    const result = await response.json();
    assert.equal(response.status, expected, `${method} ${path}: ${JSON.stringify(result).slice(0, 220)}`);
    return result;
  }
  try {
    await request("roadmap", "GET", undefined, 200, false);
    await request("roadmap/start", "POST", {}, 401, false);
    await request("roadmap/checkpoint", "POST", { lessonId: "a2-1" }, 401, false);
    await request("roadmap/checkpoint", "POST", {}, 400);
    await request("pronunciation", "GET", undefined, 401, false);
    await request("pronunciation/practice", "POST", { groupId: "zh-tones", batch: 0 }, 401, false);
    for (const language of ["en", "zh"] as const) {
      await request("learning-language", "POST", { language });
      const roadmap: LearningRoadmap = await request("roadmap");
      assert.equal(roadmap.language, language);
      assert.ok(roadmap.total > 0);
      const nodes = roadmap.stages.flatMap((stage) => stage.units.flatMap((unit) => unit.nodes));
      assert.equal(nodes.filter((node) => node.state === "current").length, 1);
      assert.ok(roadmap.current);
      const locked = nodes.find((node) => node.state === "locked");
      assert.ok(locked);
      await request("roadmap/start", "POST", { lessonId: locked.id }, 409);
      const start = await request("roadmap/start", "POST", { lessonId: roadmap.current.id });
      assert.equal(start.href, `/lessons/${roadmap.current.id}`);
      const lesson = await request(`lessons/${roadmap.current.id}`);
      assert.equal(lesson.lesson.course.language, language);
      const courseNodes = nodes.filter((node) => node.courseId === roadmap.current!.courseId);
      for (const node of courseNodes) await db.lessonProgress.upsert({ where: { userId_lessonId: { userId: user.id, lessonId: node.id } }, create: { userId: user.id, lessonId: node.id, completed: true, completedAt: new Date(), step: 6 }, update: { completed: true, completedAt: new Date(), step: 6 } });
      const advanced: LearningRoadmap = await request("roadmap");
      assert.equal(advanced.completed, courseNodes.length);
      assert.ok(advanced.current);
      assert.notEqual(advanced.current.courseId, roadmap.current.courseId);
      const next = await request("roadmap/start", "POST", {});
      assert.equal(next.href, `/lessons/${advanced.current.id}`);
      assert.ok(await db.courseEnrollment.findUnique({ where: { userId_courseId: { userId: user.id, courseId: advanced.current.courseId } } }));
      await request("roadmap/start", "POST", { lessonId: "foreign-lesson" }, 404);

      // A failed check must leave the current node alone; 80% must unlock without completing skipped lessons.
      const jumpStage = advanced.stages.find((stage) => stage.total > 0 && stage.units[0]?.nodes[0]?.state === "locked");
      assert.ok(jumpStage);
      const target = jumpStage.units[0].nodes[0];
      const checkpoint = await request("roadmap/checkpoint", "POST", { lessonId: target.id });
      assert.ok(checkpoint.questions.length >= 3 && checkpoint.questions.length <= 10);
      assert.ok(checkpoint.questions.every((question: Record<string, unknown>) => question.correctAnswer === undefined));
      const snapshot = await db.question.findMany({ where: { id: { in: checkpoint.questions.map((question: { id: string }) => question.id) } } });
      const failingAnswers = snapshot.map((question, index) => ({ questionId: question.id, selected: index < Math.floor(snapshot.length * 0.7) ? question.correctAnswer : (question.correctAnswer + 1) % question.options.length }));
      const failed = await request("quiz/submit", "POST", { quizId: checkpoint.id, answers: failingAnswers });
      assert.equal(failed.passed, false);
      assert.equal(failed.xp, 0);
      assert.equal((await request("roadmap")).current.id, advanced.current.id);
      const passingAnswers = snapshot.map((question, index) => ({ questionId: question.id, selected: index < Math.ceil(snapshot.length * 0.8) ? question.correctAnswer : (question.correctAnswer + 1) % question.options.length }));
      const passed = await request("quiz/submit", "POST", { quizId: checkpoint.id, answers: passingAnswers });
      assert.equal(passed.passed, true);
      assert.equal(passed.xp, 0);
      const unlocked: LearningRoadmap = await request("roadmap");
      assert.equal(unlocked.current?.id, target.id);
      assert.equal(unlocked.current?.unlockedByCheckpoint, true);
      assert.equal(unlocked.completed, courseNodes.length);
      assert.ok(unlocked.skipped > 0);
      assert.equal(await db.lessonProgress.count({ where: { userId: user.id, completed: true, lesson: { course: { language } } } }), courseNodes.length);
      assert.equal((await request("roadmap/start", "POST", { lessonId: target.id })).href, `/lessons/${target.id}`);
      const skipped = unlocked.stages.flatMap((stage) => stage.units.flatMap((unit) => unit.nodes)).find((node) => node.state === "skipped");
      assert.ok(skipped);
      assert.equal((await request("roadmap/start", "POST", { lessonId: skipped.id })).href, `/lessons/${skipped.id}`);
      assert.equal((await request("roadmap")).current.id, target.id, "Reviewing skipped material must not rewind the recommended path");

      const groupId = language === "en" ? "en-short-vowels" : "zh-tones";
      const quiz = await request("pronunciation/practice", "POST", { groupId, batch: 0 });
      assert.equal(quiz.questions.length, 5);
      assert.ok(quiz.questions.every((question: Record<string, unknown>) => question.correctAnswer === undefined));
      const questions = await db.question.findMany({ where: { id: { in: quiz.questions.map((question: { id: string }) => question.id) } } });
      const answers = questions.map((question) => ({ questionId: question.id, selected: question.correctAnswer }));
      const result = await request("quiz/submit", "POST", { quizId: quiz.id, answers });
      assert.equal(result.percent, 100);
      const progress = await request("pronunciation");
      assert.equal(progress.completedSoundIds.length, 5);
      assert.deepEqual(new Set(progress.completedSoundIds), new Set(pronunciationGroups.find((group) => group.id === groupId)!.sounds.slice(0, 5).map((sound) => sound.id)));
      assert.equal((await request("quiz/submit", "POST", { quizId: quiz.id, answers })).xp, 0);
      await request("pronunciation/practice", "POST", { groupId: language === "en" ? "zh-tones" : "en-short-vowels", batch: 0 }, 404);
      assert.equal((await request("me")).profile.level, "B1", "Phonetics must not overwrite English placement");
    }
    await request("learning-language", "POST", { language: "en" });
    assert.equal((await request("pronunciation")).completedSoundIds.length, 5);
    assert.ok((await request("roadmap")).skipped > 0, "Checkpoint unlock survives switching languages");
    console.log("Roadmap HTTP checks passed: sequential unlocks, 80% checkpoints, honest skipped/completed counts, review without rewinding, cross-course continuation, language isolation, saved phonetics and repeat-safe XP.");
  } finally {
    await db.user.delete({ where: { id: user.id } });
    await db.rateLimit.deleteMany({ where: { key: { in: [`mutation:${user.id}`, `ai:chat:${user.id}`, `ai:writing:${user.id}`] } } });
    await db.$disconnect();
  }
}
main().catch((error) => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; });
