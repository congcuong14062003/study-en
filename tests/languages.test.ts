import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_LEARNING_LANGUAGE, learningLanguageCodes, learningLanguages, learningLevel, practiceQuizId, learningLanguage, learningLanguageSchema, languageTextUnits, speechLanguage, segmentLearningText } from "../src/lib/languages";
import { courseSchema } from "../src/lib/validation";
import { tokenizeSentence, insertSentenceToken } from "../src/lib/sentence-order";
import { splitReadingWords, isReadingWord, lookupReadingWord, buildGlossary } from "../src/lib/reading-glossary";
import { compareTranscript } from "../src/services/speech";
import { chineseTopics } from "../prisma/chinese-content";
import { starterTopics } from "../prisma/starter-topics";

test("Japanese and Korean starter lessons have playable matching, sentence and audio activities", () => {
  for (const code of ["ja", "ko"] as const) {
    for (const { entries, gap } of starterTopics[code]) {
      const sentence = entries[0][2];
      assert.ok(sentence.includes(gap[0]));
      assert.equal(new Set(entries.map(e => e[1])).size, 4);
      assert.ok(tokenizeSentence(sentence).length > 2);
      assert.equal(splitReadingWords(sentence).join(""), sentence);
      assert.ok(languageTextUnits(entries.map(e => e[2]).join(" ")) >= 3);
      for (const [word, , example] of entries) {
        assert.ok(example.includes(word));
        assert.equal(speechLanguage(example), learningLanguages[code].speech);
      }
    }
  }
});

test("supported learning languages preserve English defaults", () => {
  assert.equal(DEFAULT_LEARNING_LANGUAGE, "en");
  assert.equal(learningLanguage(), "en");
  assert.equal(learningLanguage(null), "en");
  assert.equal(learningLanguage(""), "en");
  assert.equal(learningLanguage("invalid"), "en");
  assert.ok(!learningLanguageSchema.safeParse("invalid").success);
  assert.deepEqual(learningLanguageCodes, ["en", "zh", "ja", "ko", "fr", "de", "es", "it", "pt", "ru", "th", "id"]);
  for (const language of learningLanguageCodes) {
    assert.equal(learningLanguage(language), language);
    assert.equal(learningLanguageSchema.parse(language), language);
    assert.equal(speechLanguage("example", language), learningLanguages[language].speech);
  }
});
test("each language can be configured with its own levels without using English assessment results", () => {
  const course = { title: "Starter course", category: "Giao tiếp", description: "Khóa học cho người mới bắt đầu.", duration: "10 bài", instructor: "Teacher" };
  assert.equal(courseSchema.parse({ ...course, level: "A1" }).language, "en");
  assert.equal(learningLevel("en", "C1"), "C1");
  for (const language of learningLanguageCodes) {
    assert.equal(learningLevel(language), learningLanguages[language].levels[0]);
    if (language !== "en") assert.equal(learningLevel(language, "C1"), learningLanguages[language].levels[0]);
    for (const level of learningLanguages[language].levels) {
      assert.ok(courseSchema.safeParse({ ...course, language, level }).success, `${language}: ${level}`);
    }
    assert.equal(practiceQuizId(language, "grammar"), `practice-${language === "en" ? "" : `${language}-`}grammar`);
  }
  assert.equal(practiceQuizId("en"), "practice-vocabulary");
  assert.equal(speechLanguage("Bonjour !", "fr"), "fr-FR");
  assert.equal(speechLanguage("日本語です。"), "ja-JP");
  assert.equal(speechLanguage("안녕하세요!"), "ko-KR");
  assert.equal(speechLanguage("Привет!"), "ru-RU");
  assert.equal(speechLanguage("สวัสดี"), "th-TH");
});
test("Chinese word segmentation preserves every character and supports middle insertion", () => {
  const text = "我想喝茶。";
  assert.equal(segmentLearningText(text).join(""), text);
  const bank = tokenizeSentence(text);
  assert.equal(bank.map((x) => x.value).join(""), text);
  assert.ok(bank.length > 2);
  const first = insertSentenceToken(bank, [], bank[1].id, 0);
  const second = insertSentenceToken(first.bank, first.answer, bank[0].id, 0);
  assert.deepEqual(second.answer.map((x) => x.id), [bank[0].id, bank[1].id]);
  assert.deepEqual(tokenizeSentence("I like tea.").map((x) => x.value), ["I", "like", "tea", "."]);
});
test("speech locale and text length handle Han without spaces", () => {
  assert.equal(speechLanguage("你好！"), "zh-CN");
  assert.equal(speechLanguage("Hello!"), "en-US");
  assert.equal(languageTextUnits("你好，我是学生。"), 6);
  assert.equal(languageTextUnits("I am a student."), 4);
  assert.equal(compareTranscript("我想喝茶。", "我想喝茶").recognizedAccuracy, 100);
  assert.ok(compareTranscript("我想喝茶。", "我想喝水").recognizedAccuracy < 100);
  assert.equal(compareTranscript("我想喝茶。", "hello").recognizedAccuracy, 0);
});
test("Chinese hover dictionary segments Han and preserves Pinyin", () => {
  assert.equal(splitReadingWords("你好！谢谢你。").join(""), "你好！谢谢你。");
  assert.ok(isReadingWord("谢谢"));
  assert.ok(!isReadingWord("。"));
  const entry = { id: "zh-test", word: "谢谢", pinyin: "xièxie", meaning: "cảm ơn" };
  assert.deepEqual(lookupReadingWord("谢谢", buildGlossary([entry])), entry);
});
test("starter corpus has six independent topics, 24 unique Han words and translations", () => {
  assert.equal(chineseTopics.length, 6);
  assert.equal(new Set(chineseTopics.map((x) => x.id)).size, 6);
  const words = chineseTopics.flatMap((topic) => topic.words);
  assert.equal(words.length, 24);
  assert.equal(new Set(words.map((x) => x[0])).size, 24);
  for (const topic of chineseTopics) {
    assert.ok(topic.pinyin && topic.translation && topic.question);
    assert.equal(new Set(topic.options).size, topic.options.length);
    for (const [word, pinyin, meaning, example, translation] of topic.words) {
      assert.match(word, /\p{Script=Han}/u);
      assert.ok(pinyin && meaning && translation);
      assert.match(example, /\p{Script=Han}/u);
    }
  }
});
