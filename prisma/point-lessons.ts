import type { PrismaClient, Question, Vocabulary } from "@prisma/client";
import { availableLanguages } from "../src/lib/languages";
import { separateReviews } from "./point-reviews";

type Word = Pick<Vocabulary, "id" | "word" | "meaning" | "example" | "language" | "level" | "category">;
type Topic = { id: string; title: string; order: number; courseId: string; vocabularyIds: string[]; course: { language: string; level: string } };

function rotate<T>(items: T[], offset: number) {
  const n = offset % items.length;
  return [...items.slice(n), ...items.slice(0, n)];
}

function gap(word: Word) {
  const start = word.example.toLowerCase().indexOf(word.word.toLowerCase());
  if (start < 0) return null;
  const tail = word.example.slice(start + word.word.length);
  const suffix = word.language === "en" ? tail.match(/^[a-z]+/i)?.[0] || "" : "";
  return { prompt: word.example.slice(0, start) + "____" + tail.slice(suffix.length), answer: word.word + suffix };
}

function meaning(word: Word) {
  const short = word.meaning.split(";")[0].replace(/\s*\(LT:.*$/, "").trim();
  return short || word.meaning;
}

export function exerciseKey(questions: Pick<Question, "language" | "prompt" | "audioText" | "passage">[]) {
  return JSON.stringify(questions.map(q => [q.language, q.prompt, q.audioText, q.passage]).sort());
}

// A point keeps its original multi-skill lesson. Each extra lesson has a
// separate question bank, persisted score and independent completion record.
export function pointExercises(topic: Topic, words: Word[]) {
  const { language, level } = topic.course;
  const sections = [
    ["Luyện tai", "Nghe từng từ và chọn nghĩa tiếng Việt.", "listening"],
    ["Từ trong câu", "Dựa vào ngữ cảnh để điền từ còn thiếu.", "vocabulary"],
    ["Đọc và liên kết", "Tìm hai từ tương ứng với hai nghĩa theo đúng thứ tự.", "reading"],
  ];
  return sections.map(([name, description, skill], index) => {
    const part = index + 2;
    const id = topic.id + "-part-" + part;
    const group = rotate(words, index * 5).slice(0, 5);
    const hint = (word: Word) => group.some(w => w !== word && meaning(w) === meaning(word)) ? word.meaning : meaning(word);
    const questions = group.map((entry, i): Question => {
      const next = group[(i + 1) % group.length];
      const pair = (a: Word, b: Word) => a.word + " · " + b.word;
      const item = {
        id: id + "-q" + (i + 1), language, skill, level,
        explanation: entry.word + " — " + entry.meaning + ". " + entry.example,
        audioText: part === 2 ? entry.word : null,
        passage: null,
      };
      const prompt = part === 2 ? "Bạn vừa nghe từ nào? Chọn nghĩa phù hợp."
        : part === 3 ? gap(entry)!.prompt + " (" + hint(entry) + ")"
        : "Chọn đúng thứ tự “" + hint(entry) + "” rồi “" + hint(next) + "”.";
      const distractor = group[(i + 2) % group.length];
      const choices = part === 4
        ? [pair(entry, next), pair(next, entry), pair(entry, distractor), pair(distractor, next)]
        : rotate(group, i).slice(0, 4).map(w => part === 2 ? hint(w) : gap(w)!.answer);
      const options = rotate(choices, i + part + topic.order);
      return { ...item, prompt, options, correctAnswer: options.indexOf(choices[0]),
        explanation: part === 4 ? entry.word + " — " + entry.meaning + ". " + next.word + " — " + next.meaning + "." : item.explanation };
    });
    const title = name + " · " + topic.title;
    const questionIds = questions.map(q => q.id);
    const lesson = { id, courseId: topic.courseId, order: topic.order, part, title, description,
      vocabularyIds: group.map(w => w.id), questionIds, published: true };
    const quiz = { id: "quiz-" + id, language, title, kind: "lesson", lessonId: id, questionIds };
    return { questions, lesson, quiz };
  });
}

export async function seedPointLessons(db: PrismaClient) {
  await separateReviews(db);
  const topics = await db.lesson.findMany({
    where: { part: 1, published: true, course: { published: true, language: { in: [...availableLanguages] } } },
    include: { course: { select: { language: true, level: true } } },
    orderBy: [{ courseId: "asc" }, { order: "asc" }],
  });
  const words = await db.vocabulary.findMany({
    where: { language: { in: [...availableLanguages] } },
    select: { id: true, word: true, meaning: true, example: true, language: true, level: true, category: true },
    orderBy: { id: "asc" },
  });
  const lookup = new Map(words.map(w => [w.id, w]));
  const existing = await db.lesson.findMany({ where: { part: { gt: 1 } }, select: { id: true, courseId: true, order: true, part: true } });
  const occupied = new Set(existing.map(l => JSON.stringify([l.courseId, l.order, l.part])));
  const quizzes = await db.quiz.findMany({ where: { lesson: { published: true } }, select: { questionIds: true } });
  const questionBank = await db.question.findMany({ where: { id: { in: quizzes.flatMap(q => q.questionIds) } },
    select: { id: true, language: true, prompt: true, audioText: true, passage: true } });
  const byId = new Map(questionBank.map(q => [q.id, q]));
  const seen = new Set<string>();
  for (const quiz of quizzes) {
    seen.add(exerciseKey(quiz.questionIds.flatMap(id => byId.get(id) ?? [])));
  }
  const pending: ReturnType<typeof pointExercises> = [];
  for (const topic of topics) {
    const missing = [2, 3, 4].filter(part => !occupied.has(JSON.stringify([topic.courseId, topic.order, part])));
    if (!missing.length) continue;
    const primary = topic.vocabularyIds.flatMap(id => lookup.get(id) ?? []).filter(w => w.language === topic.course.language && gap(w));
    const categories = new Set(primary.map(w => w.category));
    const candidates = words.filter(w => w.language === topic.course.language && w.level === topic.course.level
      && categories.has(w.category) && !primary.includes(w) && gap(w));
    const meanings = new Set<string>();
    const pool = [...primary, ...candidates].filter(w => {
      if (meanings.has(meaning(w))) return false;
      meanings.add(meaning(w));
      return true;
    });
    const size = Math.min(15, Math.max(3, primary.length), pool.length);
    if (size < 3) {
      console.warn("Chưa đủ từ có ví dụ để mở rộng bài " + topic.id);
      continue;
    }
    let built = false;
    for (let offset = 0; offset <= pool.length - size; offset++) {
      const parts = pointExercises(topic, pool.slice(offset, offset + size)).filter(p => missing.includes(p.lesson.part));
      const keys = parts.map(p => exerciseKey(p.questions));
      if (keys.some(key => seen.has(key))) continue;
      keys.forEach(key => seen.add(key));
      pending.push(...parts);
      built = true;
      break;
    }
    if (!built) console.warn("Cần thêm ngữ liệu khác cho " + topic.id);
  }
  if (pending.length) {
    await db.$transaction([
      db.lesson.createMany({ data: pending.map(p => p.lesson) }),
      db.question.createMany({ data: pending.flatMap(p => p.questions) }),
      db.quiz.createMany({ data: pending.map(p => p.quiz) }),
    ]);
  }
  return { points: topics.length, added: pending.length };
}
