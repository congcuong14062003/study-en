import test from "node:test";
import assert from "node:assert/strict";
import { buildPronunciationQuiz, pronunciationGroups, pronunciationLocale } from "../src/lib/pronunciation-curriculum";
import { startPronunciationPractice, pronunciationProgress } from "../src/services/pronunciation";
import { db } from "../src/lib/db";

test("phonetics chart has 44 English sounds, four main tones plus neutral, 21 initials and 36 finals", () => {
  assert.equal(pronunciationGroups.filter((group) => group.language === "en").reduce((sum, group) => sum + group.sounds.length, 0), 44);
  for (const [id, count] of [["zh-tones", 5], ["zh-initials", 21], ["zh-finals", 36], ["zh-spelling", 2]] as const) assert.equal(pronunciationGroups.find((group) => group.id === id)?.sounds.length, count);
  assert.equal(pronunciationLocale("en"), "en-GB");
  assert.equal(pronunciationLocale("zh"), "zh-CN");
  const ids = pronunciationGroups.flatMap((group) => group.sounds.map((sound) => sound.id));
  assert.equal(new Set(ids).size, ids.length);
});
test("short pronunciation practices cover every sound once and do not leak fake questions or duplicate options", () => {
  for (const group of pronunciationGroups) {
    const questionIds: string[] = [];
    for (let batch = 0; batch < Math.ceil(group.sounds.length / 5); batch++) {
      const quiz = buildPronunciationQuiz(group.id, batch)!;
      assert.ok(quiz.questions.length > 0 && quiz.questions.length <= 5);
      assert.equal(quiz.language, group.language);
      for (const question of quiz.questions) {
        questionIds.push(question.id);
        assert.equal(new Set(question.options).size, question.options.length);
        assert.ok(question.options.length >= 2);
        assert.ok(question.correctAnswer >= 0 && question.correctAnswer < question.options.length);
        assert.ok(question.explanation && question.audioText);
      }
    }
    assert.equal(new Set(questionIds).size, group.sounds.length);
  }
  assert.equal(buildPronunciationQuiz("missing", 0), null);
  assert.equal(buildPronunciationQuiz("zh-tones", -1), null);
  assert.equal(buildPronunciationQuiz("zh-tones", 1), null);
});
test("practice rejects other languages and invalid batches before writing content", async () => {
  await assert.rejects(() => startPronunciationPractice("learner", "en", { groupId: "zh-tones", batch: 0 }), (error: unknown) => (error as { status: number }).status === 404);
  await assert.rejects(() => startPronunciationPractice("learner", "zh", { groupId: "zh-tones", batch: 99 }));
});
test("pronunciation progress uses only this learner's correct saved answers in the selected language", async (t) => {
  const original = db.answer.findMany;
  let query: unknown;
  db.answer.findMany = (async (input: unknown) => { query = input; return [{ questionId: "phoneme-zh-tones-1" }]; }) as typeof db.answer.findMany;
  t.after(() => { db.answer.findMany = original; });
  assert.deepEqual(await pronunciationProgress("learner", "zh"), { language: "zh", completedSoundIds: ["zh-tones-1"] });
  const args = query as { where: { correct: boolean; attempt: unknown; questionId: { in: string[] } }; distinct: string[] };
  assert.equal(args.where.correct, true);
  assert.deepEqual(args.where.attempt, { userId: "learner", quiz: { kind: "pronunciation", language: "zh" } });
  assert.ok(args.where.questionId.in.every((id) => id.startsWith("phoneme-zh-")));
  assert.deepEqual(args.distinct, ["questionId"]);
});
