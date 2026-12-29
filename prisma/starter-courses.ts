import type { PrismaClient } from "@prisma/client";
import { learningLanguages, practiceQuizId } from "../src/lib/languages";
import { starterTopics } from "./starter-topics";

export async function seedStarterCourses(db: PrismaClient) {
  for (const language of ["ja", "ko"] as const) {
    const topics = starterTopics[language];
    const { name, color, levels } = learningLanguages[language];
    const base = { language, level: levels[0] };
    const course = {
      ...base, id: language + "-starter", title: name + " · Giao tiếp nhập môn",
      category: "Giao tiếp", duration: topics.length + " bài ngắn", instructor: "Study To Master",
      description: "Luyện nghe, nói và đọc những câu đầu tiên khi gặp bạn mới, gọi món, hỏi đường và kể về một ngày của bạn.",
      outcomes: ["Giới thiệu bản thân", "Gọi món và hỏi đường", "Nói về thói quen hằng ngày"],
      color, icon: "messages", published: true, premium: false,
    };
    await db.$transaction(async (tx) => {
      await tx.course.upsert({ where: { id: course.id }, create: course, update: course });
      const practice: Record<string, string[]> = {};
      for (const [index, topic] of topics.entries()) {
        const { title, entries, structure, note, gap } = topic;
        const id = course.id + "-" + (index + 1);
        const vocabularyIds = [];
        for (const [n, [word, meaning, example, translation]] of entries.entries()) {
          const item = {
            ...base, id: id + "-word-" + n, word, ipa: "", meaning, definition: meaning,
            partOfSpeech: "từ/cụm từ", example, translation, category: title,
            synonyms: [], antonyms: [], collocations: [], wordFamily: [],
          };
          const saved = await tx.vocabulary.upsert({ where: { word }, create: item, update: {} });
          if (saved.language !== language) throw new Error("Trùng từ khác ngôn ngữ: " + word);
          vocabularyIds.push(saved.id);
        }
        const sentence = entries[0][2];
        const grammar = {
          ...base, id: id + "-grammar", title, description: entries[0][3], structure: [structure],
          examples: [sentence], notes: note, commonMistake: "Chú ý vị trí các thành phần trong mẫu " + structure,
        };
        const listening = {
          ...base, id: id + "-listening", title, topic: title, duration: 1,
          transcript: entries.slice(0, 2).map(e => e[2]).join(" "),
          translation: entries.slice(0, 2).map(e => e[3]).join(" "),
        };
        const reading = {
          ...base, id: id + "-reading", title, category: "Cuộc sống", minutes: 1,
          body: entries.slice(2).map(e => e[2]).join(" "),
          translation: entries.slice(2).map(e => e[3]).join(" "),
        };
        const speaking = { ...base, id: id + "-speaking", title, text: listening.transcript, tip: note };
        const writing = {
          ...base, id: id + "-writing", title, type: "Viết câu", minWords: 3,
          prompt: "Viết hai câu về chủ đề “" + title + "”. Gợi ý: " + entries.map(e => e[0]).join(", "),
        };
        await tx.grammarLesson.upsert({ where: { id: grammar.id }, create: grammar, update: grammar });
        await tx.listeningLesson.upsert({ where: { id: listening.id }, create: listening, update: listening });
        await tx.readingArticle.upsert({ where: { id: reading.id }, create: reading, update: reading });
        await tx.speakingExercise.upsert({ where: { id: speaking.id }, create: speaking, update: speaking });
        await tx.writingExercise.upsert({ where: { id: writing.id }, create: writing, update: writing });

        const questionIds = [];
        const translations = entries.map(e => e[3]);
        const questions = [
          { skill: "vocabulary", prompt: "“" + entries[2][0] + "” nghĩa là gì?", options: entries.map(e => e[1]), answer: entries[2][1], explanation: entries[2][2] + " — " + entries[2][3] },
          { skill: "grammar", prompt: sentence.replace(gap[0], "___") + " (" + entries[0][3] + ")", options: gap, answer: gap[0], explanation: sentence + " " + note },
          { skill: "listening", prompt: "Câu thứ hai bạn nghe có nghĩa là gì?", options: translations, answer: entries[1][3], explanation: listening.translation, audioText: listening.transcript },
          { skill: "reading", prompt: "Câu cuối trong đoạn có nghĩa là gì?", options: translations, answer: entries[3][3], explanation: reading.translation, passage: reading.body },
        ];
        for (const { answer, ...input } of questions) {
          const options = [...input.options.slice(index), ...input.options.slice(0, index)];
          const question = { ...base, ...input, id: id + "-q-" + input.skill, options, correctAnswer: options.indexOf(answer) };
          await tx.question.upsert({ where: { id: question.id }, create: question, update: question });
          questionIds.push(question.id);
          (practice[input.skill] ??= []).push(question.id);
        }
        const lesson = {
          id: id + "-lesson", courseId: course.id, title, order: index + 1, description: structure,
          vocabularyIds, grammarId: grammar.id, listeningId: listening.id, readingId: reading.id, questionIds,
        };
        await tx.lesson.upsert({ where: { id: lesson.id }, create: lesson, update: lesson });
        const quiz = { id: "quiz-" + lesson.id, language, title, kind: "lesson", lessonId: lesson.id, questionIds };
        await tx.quiz.upsert({ where: { id: quiz.id }, create: quiz, update: quiz });
      }
      for (const [skill, questionIds] of Object.entries(practice)) {
        const quiz = { id: practiceQuizId(language, skill), language, title: name + " · " + skill, kind: "practice", questionIds };
        await tx.quiz.upsert({ where: { id: quiz.id }, create: quiz, update: quiz });
      }
    }, { timeout: 30000 });
  }
}
