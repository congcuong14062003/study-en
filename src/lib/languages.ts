import { z } from "zod";

export const DEFAULT_LEARNING_LANGUAGE = "en";
const cefrLevels = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;
export const learningLanguages = {
  en: {
    name: "Tiếng Anh", native: "English", speech: "en-US", symbol: "EN", color: "blue",
    teachingName: "English", greeting: "Hello!",
    description: "Từ giao tiếp hằng ngày đến học tập và công việc.",
    levels: cefrLevels,
  },
  zh: {
    name: "Tiếng Trung", native: "中文 · Giản thể", speech: "zh-CN", symbol: "中", color: "orange",
    teachingName: "Mandarin Chinese (simplified characters; include Pinyin support for beginners)", greeting: "你好！",
    description: "Làm quen Pinyin, chữ Hán và hội thoại theo chủ đề.",
    levels: ["Nhập môn", "HSK 1", "HSK 2", "HSK 3", "HSK 4", "HSK 5", "Cơ bản", "Trung cấp", "Nâng cao"],
  },
  ja: {
    name: "Tiếng Nhật", native: "日本語", speech: "ja-JP", symbol: "日", color: "purple",
    teachingName: "Japanese (include kana readings for beginners)", greeting: "こんにちは！",
    description: "Khám phá Hiragana, Katakana, Kanji và giao tiếp tiếng Nhật.",
    levels: ["Nhập môn", "JLPT N5", "JLPT N4", "JLPT N3", "JLPT N2", "JLPT N1"],
  },
  ko: {
    name: "Tiếng Hàn", native: "한국어", speech: "ko-KR", symbol: "한", color: "green",
    teachingName: "Korean (include Hangul support for beginners)", greeting: "안녕하세요!",
    description: "Bắt đầu với Hangul và những cuộc trò chuyện hằng ngày.",
    levels: ["Nhập môn", "TOPIK 1", "TOPIK 2", "TOPIK 3", "TOPIK 4", "TOPIK 5", "TOPIK 6"],
  },
  fr: {
    name: "Tiếng Pháp", native: "Français", speech: "fr-FR", symbol: "FR", color: "blue",
    teachingName: "French", greeting: "Bonjour !",
    description: "Luyện phát âm, từ vựng và giao tiếp tiếng Pháp.", levels: cefrLevels,
  },
  de: {
    name: "Tiếng Đức", native: "Deutsch", speech: "de-DE", symbol: "DE", color: "orange",
    teachingName: "German", greeting: "Hallo!",
    description: "Xây nền tảng ngữ pháp và giao tiếp tiếng Đức.", levels: cefrLevels,
  },
  es: {
    name: "Tiếng Tây Ban Nha", native: "Español", speech: "es-ES", symbol: "ES", color: "orange",
    teachingName: "Spanish", greeting: "¡Hola!",
    description: "Học những cách diễn đạt gần gũi trong đời sống.", levels: cefrLevels,
  },
  it: {
    name: "Tiếng Ý", native: "Italiano", speech: "it-IT", symbol: "IT", color: "green",
    teachingName: "Italian", greeting: "Ciao!",
    description: "Làm quen tiếng Ý qua giao tiếp, du lịch và văn hóa.", levels: cefrLevels,
  },
  pt: {
    name: "Tiếng Bồ Đào Nha", native: "Português · Brasil", speech: "pt-BR", symbol: "PT", color: "green",
    teachingName: "Brazilian Portuguese", greeting: "Olá!",
    description: "Luyện nghe và giao tiếp tiếng Bồ Đào Nha giọng Brazil.", levels: cefrLevels,
  },
  ru: {
    name: "Tiếng Nga", native: "Русский", speech: "ru-RU", symbol: "РУ", color: "purple",
    teachingName: "Russian", greeting: "Привет!",
    description: "Khởi đầu với bảng chữ Cyrillic và hội thoại cơ bản.", levels: cefrLevels,
  },
  th: {
    name: "Tiếng Thái", native: "ไทย", speech: "th-TH", symbol: "ท", color: "purple",
    teachingName: "Thai", greeting: "สวัสดี!",
    description: "Làm quen chữ Thái, thanh điệu và giao tiếp du lịch.",
    levels: ["Nhập môn", "Cơ bản", "Trung cấp", "Nâng cao"],
  },
  id: {
    name: "Tiếng Indonesia", native: "Bahasa Indonesia", speech: "id-ID", symbol: "ID", color: "blue",
    teachingName: "Indonesian", greeting: "Halo!",
    description: "Xây vốn từ và thực hành hội thoại tiếng Indonesia.",
    levels: ["Nhập môn", "Cơ bản", "Trung cấp", "Nâng cao"],
  },
} as const;
export type LearningLanguage = keyof typeof learningLanguages;
export const learningLanguageCodes = Object.keys(learningLanguages) as [LearningLanguage, ...LearningLanguage[]];
export const learningLanguageSchema = z.enum(learningLanguageCodes);
export const availableLanguages: readonly LearningLanguage[] = ["en", "zh", "ja", "ko"];
export function developmentNotice(code: LearningLanguage) {
  return availableLanguages.includes(code) ? null : `Khóa học ${learningLanguages[code].name.replace(/^Tiếng /, "tiếng ")} đang phát triển.`;
}
export function activeLanguage(value?: string | null) {
  const code = learningLanguage(value);
  return availableLanguages.includes(code) ? code : DEFAULT_LEARNING_LANGUAGE;
}
export const learningLevels = [...new Set<string>(Object.values(learningLanguages).flatMap((item) => [...item.levels]))] as [string, ...string[]];

export function learningLanguage(value?: string | null): LearningLanguage {
  const parsed = learningLanguageSchema.safeParse(value);
  return parsed.success ? parsed.data : DEFAULT_LEARNING_LANGUAGE;
}
export function learningLevel(language: LearningLanguage, englishLevel?: string | null) {
  return language === "en" ? englishLevel || "A1" : learningLanguages[language].levels[0];
}
export function practiceQuizId(language: LearningLanguage, skill = "vocabulary") {
  return `practice-${language === DEFAULT_LEARNING_LANGUAGE ? "" : `${language}-`}${skill}`;
}
export function speechLanguage(text: string, language?: string | null) {
  const parsed = learningLanguageSchema.safeParse(language);
  if (parsed.success) return learningLanguages[parsed.data].speech;
  if (/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(text)) return "ja-JP";
  if (/\p{Script=Hangul}/u.test(text)) return "ko-KR";
  if (/\p{Script=Thai}/u.test(text)) return "th-TH";
  if (/\p{Script=Cyrillic}/u.test(text)) return "ru-RU";
  return /\p{Script=Han}/u.test(text) ? "zh-CN" : "en-US";
}
export function languageTextUnits(text: string) {
  if (/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(text))
    return segmentLearningText(text).filter((part) => /[\p{L}\p{N}]/u.test(part)).length;
  return /\p{Script=Han}/u.test(text)
    ? Array.from(text.matchAll(/\p{Script=Han}/gu)).length
    : text.trim().split(/\s+/).filter(Boolean).length;
}
export function segmentLocale(text: string) {
  if (/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(text)) return "ja";
  if (/\p{Script=Hangul}/u.test(text)) return "ko";
  return /\p{Script=Han}/u.test(text) ? "zh" : null;
}
export function segmentLearningText(text: string) {
  const locale = segmentLocale(text);
  if (!locale)
    return text.split(/([A-Za-z]+(?:['’\-][A-Za-z]+)*)/g).filter(Boolean);
  return Array.from(
    new Intl.Segmenter(locale, { granularity: "word" }).segment(text),
    (part) => part.segment,
  );
}
