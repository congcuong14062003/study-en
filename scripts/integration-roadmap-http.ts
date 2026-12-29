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
    await request("roadmap/jump", "POST", { lessonId: "a2-1" }, 401, false);
    await request("roadmap/jump", "POST", {}, 400);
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
      const firstPoint = courseNodes.filter(node => node.order === roadmap.current!.order);
      assert.deepEqual(firstPoint.map(node => node.part), [1, 2, 3, 4]);
      const seen = new Set<string>();
      for (const node of firstPoint) {
        const { href } = await request("roadmap/start", "POST", {});
        assert.equal(href, "/lessons/" + node.id);
        const { quiz } = await request(href.slice(1));
        const questions = await db.question.findMany({ where: { id: { in: quiz.questions.map((q: { id: string }) => q.id) } } });
        assert.ok(questions.length >= 3);
        seen.add(JSON.stringify(questions.map(q => [q.prompt, q.audioText, q.passage]).sort()));
        if (node.part === 1) {
          for (let step = 1; step <= 5; step++) await request("lessons/" + node.id + "/progress", "POST", { step });
        }
        const answers = questions.map(q => ({ questionId: q.id, selected: q.correctAnswer }));
        const result = await request("quiz/submit", "POST", { quizId: quiz.id, answers });
        assert.equal(result.percent, 100);
      }
      assert.equal(seen.size, 4);
      assert.equal((await request("roadmap")).current.id, courseNodes[4].id);
      for (const node of courseNodes) await db.lessonProgress.upsert({ where: { userId_lessonId: { userId: user.id, lessonId: node.id } }, create: { userId: user.id, lessonId: node.id, completed: true, completedAt: new Date(), step: 6 }, update: { completed: true, completedAt: new Date(), step: 6 } });
      const advanced: LearningRoadmap = await request("roadmap");
      assert.equal(advanced.completed, courseNodes.length);
      assert.ok(advanced.current);
      assert.notEqual(advanced.current.courseId, roadmap.current.courseId);
      const next = await request("roadmap/start", "POST", {});
      assert.equal(next.href, `/lessons/${advanced.current.id}`);
      assert.ok(await db.courseEnrollment.findUnique({ where: { userId_courseId: { userId: user.id, courseId: advanced.current.courseId } } }));
      await request("roadmap/start", "POST", { lessonId: "foreign-lesson" }, 404);

      const jumpStage = advanced.stages.find((stage) => stage.total > 0 && stage.units[0]?.nodes[0]?.state === "locked");
      assert.ok(jumpStage);
      const target = jumpStage.units[0].nodes[0];
      const quizCount = await db.quizAttempt.count({ where: { userId: user.id } });
      const progressBefore = await db.userProgress.findUniqueOrThrow({ where: { userId: user.id } });
      const partial = await db.lessonProgress.create({ data: { userId: user.id, lessonId: target.id, step: 2 } });
      await request("roadmap/jump", "POST", { lessonId: "foreign-lesson" }, 404);
      const middle = jumpStage.units[0].nodes[1];
      if (middle?.state === "locked") await request("roadmap/jump", "POST", { lessonId: middle.id }, 409);
      const premium = nodes.find(node => node.state === "premium");
      if (premium) await request("roadmap/jump", "POST", { lessonId: premium.id }, 403);
      const jump = await request("roadmap/jump", "POST", { lessonId: target.id });
      assert.equal(jump.href, `/lessons/${target.id}`);
      assert.equal((await request(jump.href.slice(1))).lesson.id, target.id);
      assert.equal((await request("roadmap/jump", "POST", { lessonId: target.id })).href, jump.href);
      assert.equal(await db.quizAttempt.count({ where: { userId: user.id } }), quizCount);
      assert.equal((await db.userProgress.findUniqueOrThrow({ where: { userId: user.id } })).xp, progressBefore.xp);
      assert.equal((await db.lessonProgress.findUniqueOrThrow({ where: { id: partial.id } })).step, 2);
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
    assert.ok((await request("roadmap")).skipped > 0, "Direct jump survives switching languages");
    console.log("Roadmap HTTP checks passed: sequential unlocks, direct course jumps, honest skipped/completed counts, review without rewinding, cross-course continuation, language isolation, saved phonetics and repeat-safe XP.");
  } finally {
    await db.user.delete({ where: { id: user.id } });
    await db.rateLimit.deleteMany({ where: { key: { in: [`mutation:${user.id}`, `ai:chat:${user.id}`, `ai:writing:${user.id}`] } } });
    await db.$disconnect();
  }
}
main().catch((error) => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; });
