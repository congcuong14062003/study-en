import type { LearningLanguage } from "./languages";

export type RoadmapStageConfig = { id: string; label: string; title: string; description: string; levels: readonly string[]; color: string };
export const roadmapStages: Partial<Record<LearningLanguage, readonly RoadmapStageConfig[]>> = {
  en: [
    { id: "en-a1", label: "A1", title: "Những lời đầu tiên", description: "Chào hỏi, phát âm và những câu chuyện quanh bạn.", levels: ["A1"], color: "green" },
    { id: "en-a2", label: "A2", title: "Bước ra thế giới", description: "Sinh hoạt, mua sắm, du lịch và kể chuyện đơn giản.", levels: ["A2"], color: "blue" },
    { id: "en-b1", label: "B1", title: "Kết nối tự tin", description: "Chia sẻ trải nghiệm và phối hợp trong công việc.", levels: ["B1"], color: "purple" },
    { id: "en-b2", label: "B2", title: "Diễn đạt có chiều sâu", description: "Thuyết trình, xây lập luận và xử lý tình huống.", levels: ["B2"], color: "orange" },
    { id: "en-c1", label: "C1", title: "Làm chủ ý tưởng", description: "Ngôn ngữ học thuật, sắc thái và tư duy phản biện.", levels: ["C1"], color: "purple" },
    { id: "en-c2", label: "C2", title: "Tinh tế trong ngôn ngữ", description: "Tổng hợp, đàm phán và diễn đạt ý phức tạp.", levels: ["C2"], color: "blue" },
  ],
  zh: [
    { id: "zh-intro", label: "Nhập môn", title: "你好 · Bắt đầu từ lời chào", description: "Làm quen Pinyin, thanh điệu và những câu đầu tiên.", levels: ["Nhập môn"], color: "green" },
    { id: "zh-basic", label: "Giao tiếp cơ bản", title: "每天 · Một chút mỗi ngày", description: "Ăn uống, mua sắm, đi lại, học tập và công việc.", levels: ["Cơ bản"], color: "blue" },
    { id: "zh-hsk1", label: "HSK 1", title: "Xây vốn từ nền tảng", description: "Nhận biết và dùng từ trong các câu ví dụ ngắn.", levels: ["HSK 1"], color: "orange" },
    { id: "zh-hsk2", label: "HSK 2", title: "Mở rộng cuộc trò chuyện", description: "Củng cố vốn từ và đọc hiểu tình huống quen thuộc.", levels: ["HSK 2"], color: "purple" },
    { id: "zh-intermediate", label: "Giao tiếp trung cấp", title: "表达 · Kể chuyện, nêu ý kiến", description: "Nói về trải nghiệm, so sánh và trình bày dự định.", levels: ["Trung cấp"], color: "green" },
    { id: "zh-hsk3", label: "HSK 3", title: "Kết nối nhiều ý hơn", description: "Mở rộng vốn từ qua nghe và đọc câu ví dụ.", levels: ["HSK 3"], color: "blue" },
    { id: "zh-hsk4", label: "HSK 4", title: "Tiến tới chủ đề phức tạp", description: "Từ vựng về xã hội, công việc và cách diễn đạt.", levels: ["HSK 4"], color: "purple" },
    { id: "zh-hsk5", label: "HSK 5", title: "Đọc và diễn đạt sâu hơn", description: "Củng cố vốn từ nâng cao trong thư viện hiện có.", levels: ["HSK 5"], color: "orange" },
    { id: "zh-advanced", label: "Nâng cao", title: "Tiếp tục khám phá", description: "Nội dung nâng cao sẽ được mở khi có bài học xuất bản.", levels: ["Nâng cao"], color: "purple" },
  ],
};

export type RoadmapCourse = {
  id: string; title: string; level: string; premium: boolean;
  lessons: { id: string; title: string; description: string; order: number; part?: number }[];
};
export function lessonPoints<T extends { order: number; part?: number }>(lessons: readonly T[]) {
  const points = new Map<number, T[]>();
  for (const lesson of [...lessons].sort((a, b) => a.order - b.order || (a.part ?? 1) - (b.part ?? 1))) {
    const group = points.get(lesson.order) ?? [];
    group.push(lesson);
    points.set(lesson.order, group);
  }
  return [...points.values()];
}
const coursePriority = ["english-a1", "pronunciation-a1", "english-a2", "daily-conversation-a2", "travel-a2", "business-b1", "workplace-b1", "technology-b1", "speaking-confidence-b1", "chinese-starter", "chinese-daily-life", "chinese-food-ordering", "chinese-shopping", "chinese-directions", "chinese-travel-hotel", "chinese-social-life", "chinese-health", "chinese-study-work", "chinese-experiences", "chinese-opinions-plans"];

/** A continuous view of published lessons, with stable IDs and real completion data. */
export function buildLearningRoadmap(language: LearningLanguage, courses: RoadmapCourse[], completedIds: readonly string[], premium = false, unlockedLessonIds: readonly string[] = []) {
  const completed = new Set(completedIds);
  const configs = [...(roadmapStages[language] || [])];
  const extraLevels = [...new Set(courses.map((course) => course.level))].filter((level) => !configs.some((stage) => stage.levels.includes(level)));
  for (const level of extraLevels) configs.push({ id: `${language}-${encodeURIComponent(level)}`, label: level, title: level, description: "Tiếp tục với các bài học đã xuất bản.", levels: [level], color: "blue" });
  const ordered = [...courses].sort((a, b) => {
    const priority = (id: string) => { const index = coursePriority.indexOf(id); return index < 0 ? coursePriority.length : index; };
    return priority(a.id) - priority(b.id) || a.id.localeCompare(b.id, "en", { numeric: true });
  });
  const orderedIds = configs.flatMap((config) => ordered.filter((course) => config.levels.includes(course.level))
    .flatMap((course) => lessonPoints(course.lessons).flat().map((lesson) => lesson.id)));
  const unlocked = new Set(unlockedLessonIds);
  const unlockedIndex = unlockedLessonIds.reduce((latest, id) => Math.max(latest, orderedIds.indexOf(id)), -1);
  let foundCurrent = false;
  let position = 0;
  const stages = configs.map((config) => {
    const units = ordered.filter((course) => config.levels.includes(course.level)).flatMap((course) => {
      const points = lessonPoints(course.lessons);
      return Array.from({ length: Math.ceil(points.length / 6) }, (_, part) => {
        const nodes = points.slice(part * 6, part * 6 + 6).flat().map((lesson) => {
          const done = completed.has(lesson.id);
          const restricted = course.premium && !premium;
          const skipped = !done && !restricted && position < unlockedIndex;
          const current = !done && !restricted && !skipped && !foundCurrent;
          if (current) foundCurrent = true;
          return { ...lesson, courseId: course.id, courseTitle: course.title, position: ++position, unlockedByCheckpoint: unlocked.has(lesson.id),
            state: done ? "completed" as const : restricted ? "premium" as const : skipped ? "skipped" as const : current ? "current" as const : "locked" as const };
        });
        return { id: `${course.id}-${part + 1}`, courseId: course.id, title: course.title, part: part + 1, nodes };
      });
    });
    const nodes = units.flatMap((unit) => unit.nodes);
    return { ...config, units, total: nodes.length, completed: nodes.filter((node) => node.state === "completed").length, skipped: nodes.filter((node) => node.state === "skipped").length };
  });
  const nodes = stages.flatMap((stage) => stage.units.flatMap((unit) => unit.nodes));
  const current = nodes.find((node) => node.state === "current") || null;
  return { language, stages, current, total: nodes.length, completed: nodes.filter((node) => node.state === "completed").length, skipped: nodes.filter((node) => node.state === "skipped").length,
    activeStageId: stages.find((stage) => stage.units.some((unit) => unit.nodes.some((node) => node.state === "current")))?.id || stages.find((stage) => stage.total)?.id || stages[0]?.id || null };
}
export type LearningRoadmap = ReturnType<typeof buildLearningRoadmap>;
