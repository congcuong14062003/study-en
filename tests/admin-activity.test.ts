import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { activityDateRange, vietnamDayRange } from "../src/lib/admin-activity";
import { db } from "../src/lib/db";
import { adminUserActivity } from "../src/services/admin-user-activity";

test("today switches at midnight in Vietnam, including year rollover", () => {
  const before = vietnamDayRange(new Date("2026-12-31T16:59:59.999Z"));
  const after = vietnamDayRange(new Date("2026-12-31T17:00:00Z"));
  assert.equal(before.date, "2026-12-31");
  assert.equal(after.date, "2027-01-01");
  assert.equal(after.start.toISOString(), "2026-12-31T17:00:00.000Z");
  assert.equal(after.end.toISOString(), "2027-01-01T17:00:00.000Z");
  assert.equal(before.end.getTime(), after.start.getTime());
});

function fixture(t: TestContext, rows: Record<string, unknown> = {}) {
  const calls: { model: string; args: Record<string, unknown> }[] = [];
  const user = { id: "learner", name: "Học viên", email: "test@example.com", image: null, createdAt: new Date("2026-01-01Z") };
  for (const model of ["user", "dailyGoal", "studySession", "lessonProgress", "vocabularyReview", "quizAttempt", "writingSubmission", "examAttempt", "aIConversation", "lesson", "readingArticle", "listeningLesson", "speakingExercise"]) {
    const delegate = db[model as keyof typeof db] as unknown as Record<string, unknown>;
    const method = ["user", "dailyGoal"].includes(model) ? "findUnique" : "findMany";
    const original = delegate[method];
    delegate[method] = async (args: Record<string, unknown>) => {
      calls.push({ model, args });
      return model in rows ? rows[model] : model === "user" ? user : model === "dailyGoal" ? null : [];
    };
    t.after(() => { delegate[method] = original; });
  }
  return calls;
}

test("a learner with no saved activity has zero totals and no fabricated events", async (t) => {
  const calls = fixture(t);
  const data = await adminUserActivity("learner");
  assert.deepEqual(data.summary, { seconds: 0, xp: 0 });
  assert.deepEqual(data.events, []);
  assert.equal(data.truncated, false);
  for (const call of calls.filter((c) => ["studySession", "lessonProgress", "vocabularyReview", "quizAttempt", "writingSubmission", "examAttempt", "aIConversation"].includes(c.model))) {
    assert.equal((call.args.where as { userId: string }).userId, "learner");
    assert.equal(call.args.take, 201);
  }
  const reviewWhere = calls.find((c) => c.model === "vocabularyReview")!.args.where as { reviewedAt: { gte: Date; lt: Date } };
  const range = vietnamDayRange();
  assert.equal(reviewWhere.reviewedAt.gte.getTime(), range.start.getTime());
  assert.equal(reviewWhere.reviewedAt.lt.getTime(), range.end.getTime());
});

test("activity resolves titles, separates opened sessions from completion and uses daily totals without double counting", async (t) => {
  const { start } = vietnamDayRange();
  const at = new Date(start.getTime() + 60000);
  const later = new Date(start.getTime() + 120000);
  fixture(t, {
    dailyGoal: { seconds: 120, xp: 25 },
    studySession: [{ id: "s", kind: "lesson", resourceId: "l", startedAt: at, endedAt: null, seconds: 0 }],
    lesson: [{ id: "l", title: "Daily routines" }],
    lessonProgress: [{ id: "p", completedAt: later, lesson: { title: "Daily routines" } }],
    vocabularyReview: [{ id: "v", reviewedAt: later, rating: "easy", vocabulary: { word: "hello", meaning: "xin chào" } }],
    quizAttempt: [{ id: "q", createdAt: at, score: 4, total: 5, quiz: { title: "Practice" } }],
    aIConversation: [{ id: "ai", title: "Greetings", messages: [{ createdAt: later }], _count: { messages: 3 } }],
  });
  const data = await adminUserActivity("learner");
  assert.deepEqual(data.summary, { seconds: 120, xp: 25 });
  assert.equal(data.events.length, 5);
  assert.equal(data.events.find((e) => e.id === "session-s")!.title, "Daily routines");
  assert.match(data.events.find((e) => e.id === "session-s")!.detail, /chưa ghi nhận kết thúc/);
  assert.match(data.events.find((e) => e.id === "review-v")!.detail, /xin chào · Dễ/);
  assert.equal(data.events.find((e) => e.id === "quiz-q")!.detail, "Đúng 4/5 câu");
  assert.match(data.events.find((e) => e.id === "ai-ai")!.detail, /3 tin nhắn/);
  assert.ok(data.events.every((e, i) => i === 0 || data.events[i - 1].at >= e.at));
});

test("sessions and exams spanning midnight show today's ending rather than a prior-day event", async (t) => {
  const { start } = vietnamDayRange();
  const yesterday = new Date(start.getTime() - 60000);
  const today = new Date(start.getTime() + 60000);
  fixture(t, {
    studySession: [{ id: "s", kind: "reading", resourceId: "deleted", startedAt: yesterday, endedAt: today, seconds: 120 }],
    examAttempt: [{ id: "e", startedAt: yesterday, submittedAt: today, score: 2, total: 3, paper: { title: "TOEIC" } }],
  });
  const data = await adminUserActivity("learner");
  assert.equal(data.events.length, 2);
  assert.ok(data.events.every((e) => e.at === today.toISOString()));
  assert.equal(data.events.some((e) => e.id === "exam-start-e"), false);
  assert.match(data.events.find((e) => e.id === "session-s")!.title, /không còn tồn tại/);
});

test("large histories are capped with an explicit truncation flag", async (t) => {
  const at = vietnamDayRange().start;
  fixture(t, { examAttempt: Array.from({ length: 201 }, (_, i) => ({ id: String(i), startedAt: at, submittedAt: at, score: 1, total: 1, paper: { title: "Exam" } })) });
  const data = await adminUserActivity("learner");
  assert.equal(data.events.length, 300);
  assert.equal(data.truncated, true);
});

test("unknown learners return 404 without reading activity", async (t) => {
  const calls = fixture(t, { user: null });
  await assert.rejects(() => adminUserActivity("missing"), (error: unknown) => (error as { status: number }).status === 404);
  assert.equal(calls.length, 1);
});

test("selected dates use Vietnam day boundaries instead of today's date", async (t) => {
  const calls = fixture(t);
  const data = await adminUserActivity("learner", "2026-02-28");
  assert.equal(data.date, "2026-02-28");
  const where = calls.find((c) => c.model === "vocabularyReview")!.args.where as { reviewedAt: { gte: Date; lt: Date } };
  assert.equal(where.reviewedAt.gte.toISOString(), "2026-02-27T17:00:00.000Z");
  assert.equal(where.reviewedAt.lt.toISOString(), "2026-02-28T17:00:00.000Z");
});

test("date selection rejects impossible dates, future dates and days before registration", async (t) => {
  fixture(t);
  for (const date of ["2026-02-30", "2026-13-01", "02/12/2026", "", "2026-2-01", "2025-12-31", "9999-01-01"]) {
    await assert.rejects(() => adminUserActivity("learner", date), (error: unknown) => (error as { status: number }).status === 400);
  }
  assert.equal(activityDateRange("2026-02-29"), null);
  assert.ok(activityDateRange("2024-02-29"));
});
