import { z } from "zod";
import { db } from "@/lib/db";
import { isAIConfigured } from "@/lib/ai-config";
import { ApiError } from "@/lib/security";
import { courseSchema } from "@/lib/validation";
import { learningLanguageSchema, learningLevels, learningLanguages } from "@/lib/languages";
import { lessonContentKey } from "@/lib/lesson-content";
import { paginationMeta, readPagination } from "@/lib/pagination";
import type { Prisma } from "@prisma/client";
const str = z.string().min(1).max(12000);
const strings = z.array(z.string().max(500)).max(50);
export const cmsSchemas = {
  courses: courseSchema,
  vocabulary: z.object({
    language: learningLanguageSchema.default("en"),
    pinyin: z.string().max(240).nullable().optional(),
    word: str,
    ipa: z.string().max(200).optional().default(""),
    meaning: str,
    definition: z
      .string()
      .trim()
      .min(1, "Vui lòng nhập định nghĩa.")
      .max(12000),
    partOfSpeech: str,
    example: str,
    translation: str,
    category: str,
    level: z.enum(learningLevels),
    synonyms: strings,
    antonyms: strings,
    collocations: strings,
    wordFamily: strings,
    audioUrl: z.url().startsWith("https://").nullable().optional(),
    imageUrl: z.string().regex(/^\/(?:uploads|vocabulary)\/[A-Za-z0-9._-]+\.(?:png|jpe?g|webp)$/).nullable().optional(),
  }),
  grammar: z.object({
    language: learningLanguageSchema.default("en"),
    title: str,
    level: str,
    description: str,
    structure: strings,
    examples: strings,
    notes: str,
    commonMistake: str,
  }),
  listening: z.object({
    language: learningLanguageSchema.default("en"),
    pinyin: z.string().max(12000).nullable().optional(),
    title: str,
    level: str,
    topic: str,
    duration: z.number().int().min(1).max(120),
    transcript: str,
    translation: str,
    audioUrl: z.url().startsWith("https://").nullable().optional(),
  }),
  reading: z.object({
    language: learningLanguageSchema.default("en"),
    pinyin: z.string().max(12000).nullable().optional(),
    title: str,
    level: str,
    category: str,
    minutes: z.number().int().min(1).max(120),
    body: str,
    translation: str,
  }),
  questions: z
    .object({
      language: learningLanguageSchema.default("en"),
      skill: z.enum(["vocabulary", "grammar", "reading", "listening"]),
      level: str,
      prompt: str,
      options: z.array(z.string().min(1).max(1000)).min(2).max(6),
      correctAnswer: z.number().int().min(0),
      explanation: str,
      passage: z.string().nullable().optional(),
      audioText: z.string().nullable().optional(),
    })
    .refine(
      (v) => v.correctAnswer < v.options.length,
      "Chỉ số đáp án phải nằm trong danh sách lựa chọn.",
    ),
  lessons: z.object({
    courseId: str,
    title: str,
    description: str,
    order: z.number().int().min(1).max(500),
    vocabularyIds: strings,
    grammarId: z.string().nullable().optional(),
    listeningId: z.string().nullable().optional(),
    readingId: z.string().nullable().optional(),
    questionIds: strings,
    published: z.boolean(),
  }),
};
export async function adminRead(
  section: string,
  searchParams = new URLSearchParams(),
) {
  switch (section) {
    case "users":
      return db.user.findMany({
        select: {
          id: true,
          name: true,
          email: true,
          image: true,
          role: true,
          banned: true,
          createdAt: true,
          profile: { select: { level: true } },
          subscription: { select: { plan: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 200,
      });
    case "courses": {
      if (searchParams.get("paginated") !== "1")
        return db.course.findMany({
          include: { _count: { select: { lessons: true, enrollments: true } } },
        });
      const query = (searchParams.get("q") || "").trim().slice(0, 100);
      const level = searchParams.get("level");
      const where: Prisma.CourseWhereInput = {
        ...(level ? { level } : {}),
        ...(query
          ? {
              OR: [
                { title: { contains: query, mode: "insensitive" } },
                { description: { contains: query, mode: "insensitive" } },
                { category: { contains: query, mode: "insensitive" } },
              ],
            }
          : {}),
      };
      const { page, pageSize, skip } = readPagination(searchParams, 20, 100);
      const [items, total] = await Promise.all([
        db.course.findMany({
          where,
          include: { _count: { select: { lessons: true, enrollments: true } } },
          orderBy: { updatedAt: "desc" },
          skip,
          take: pageSize,
        }),
        db.course.count({ where }),
      ]);
      return {
        items,
        pagination: paginationMeta(total, page, pageSize),
        facets: {},
      };
    }
    case "vocabulary": {
      if (searchParams.get("paginated") !== "1")
        return db.vocabulary.findMany({ orderBy: { word: "asc" } });
      const query = (searchParams.get("q") || "").trim().slice(0, 100);
      const level = searchParams.get("level");
      const where: Prisma.VocabularyWhereInput = {
        ...(level ? { level } : {}),
        ...(query
          ? {
              OR: [
                { word: { contains: query, mode: "insensitive" } },
                { meaning: { contains: query, mode: "insensitive" } },
                { definition: { contains: query, mode: "insensitive" } },
              ],
            }
          : {}),
      };
      const { page, pageSize, skip } = readPagination(searchParams, 20, 100);
      const [items, total] = await Promise.all([
        db.vocabulary.findMany({
          where,
          orderBy: { word: "asc" },
          skip,
          take: pageSize,
        }),
        db.vocabulary.count({ where }),
      ]);
      return {
        items,
        pagination: paginationMeta(total, page, pageSize),
        facets: {},
      };
    }
    case "grammar":
      return db.grammarLesson.findMany();
    case "listening":
      return db.listeningLesson.findMany();
    case "reading":
      return db.readingArticle.findMany();
    case "questions":
      return db.question.findMany();
    case "lessons":
      return db.lesson.findMany({
        orderBy: [{ courseId: "asc" }, { order: "asc" }, { part: "asc" }],
      });
    case "subscriptions":
      return db.subscription.findMany({
        include: { user: { select: { name: true, email: true, image: true } } },
      });
    case "reports":
      return db.quizAttempt.findMany({
        include: {
          user: { select: { name: true, email: true, image: true } },
          quiz: { select: { title: true } },
        },
        take: 100,
        orderBy: { createdAt: "desc" },
      });
    default: {
      const [
        users,
        active,
        premium,
        revenue,
        courses,
        lessons,
        complete,
        daily,
      ] = await Promise.all([
        db.user.count(),
        db.userProgress.count({
          where: {
            lastStudyDate: {
              gte: new Date(Date.now() - 7 * 86400000)
                .toISOString()
                .slice(0, 10),
            },
          },
        }),
        db.subscription.count({ where: { plan: "PREMIUM", status: "active" } }),
        db.payment.aggregate({
          _sum: { amount: true },
          where: { status: "paid" },
        }),
        db.course.count(),
        db.lesson.count(),
        db.lessonProgress.count({ where: { completed: true } }),
        db.dailyGoal.groupBy({
          by: ["date"],
          _count: { userId: true },
          _sum: { seconds: true },
          orderBy: { date: "desc" },
          take: 14,
        }),
      ]);
      return {
        users,
        active,
        premium,
        revenue: revenue._sum.amount || 0,
        courses,
        lessons,
        complete,
        daily,
        aiConfigured: isAIConfigured(),
        emailConfigured: Boolean(process.env.SMTP_HOST),
        googleConfigured: Boolean(process.env.GOOGLE_CLIENT_ID),
      };
    }
  }
}
export async function adminWrite(
  section: string,
  id: string | undefined,
  raw: unknown,
  method: string,
  adminId: string,
) {
  if (section === "users") {
    if (!id) throw new ApiError("Thiếu người dùng.");
    if (id === adminId)
      throw new ApiError(
        "Không thể thay đổi quyền hoặc xóa tài khoản quản trị đang sử dụng.",
      );
    const target = await db.user.findUnique({ where: { id } });
    if (!target) throw new ApiError("Không tìm thấy người dùng.", 404);
    if (target.role === "ADMIN")
      throw new ApiError(
        "Hãy quản lý tài khoản quản trị khác qua quy trình quản trị máy chủ.",
        403,
      );
    if (method === "DELETE")
      return db.user.delete({ where: { id }, select: { id: true } });
    const parsed = z
      .object({
        name: z.string().min(2).max(80),
        banned: z.boolean(),
        role: z.enum(["USER", "PREMIUM"]),
      })
      .parse(raw);
    return db.$transaction(async (tx) => {
      await tx.subscription.upsert({
        where: { userId: id },
        create: {
          userId: id,
          plan: parsed.role === "PREMIUM" ? "PREMIUM" : "FREE",
          status: "active",
        },
        update: {
          plan: parsed.role === "PREMIUM" ? "PREMIUM" : "FREE",
          status: "active",
          currentPeriodEnd: null,
        },
      });
      return tx.user.update({
        where: { id },
        data: { ...parsed, sessionVersion: { increment: 1 } },
        select: { id: true },
      });
    });
  }
  if (!(section in cmsSchemas))
    throw new ApiError("Module này chỉ cho phép xem.", 405);
  if (method === "DELETE") {
    if (!id) throw new ApiError("Thiếu nội dung cần xóa.");
    switch (section) {
      case "courses":
        if (await db.courseEnrollment.count({ where: { courseId: id } }))
          throw new ApiError(
            "Khóa học đã có học viên. Hãy chuyển về bản nháp.",
            409,
          );
        return db.course.delete({ where: { id } });
      case "vocabulary":
        if (await db.lesson.count({ where: { vocabularyIds: { has: id } } }))
          throw new ApiError("Từ đang được dùng trong bài học.", 409);
        return db.vocabulary.delete({ where: { id } });
      case "grammar":
        if (await db.lesson.count({ where: { grammarId: id } }))
          throw new ApiError("Nội dung đang được dùng trong bài học.", 409);
        return db.grammarLesson.delete({ where: { id } });
      case "listening":
        if (await db.lesson.count({ where: { listeningId: id } }))
          throw new ApiError("Nội dung đang được dùng trong bài học.", 409);
        return db.listeningLesson.delete({ where: { id } });
      case "reading":
        if (await db.lesson.count({ where: { readingId: id } }))
          throw new ApiError("Nội dung đang được dùng trong bài học.", 409);
        return db.readingArticle.delete({ where: { id } });
      case "questions":
        if (await db.quiz.count({ where: { questionIds: { has: id } } }))
          throw new ApiError("Câu hỏi đang được dùng trong quiz.", 409);
        return db.question.delete({ where: { id } });
      case "lessons":
        if (await db.lessonProgress.count({ where: { lessonId: id } }))
          throw new ApiError("Bài học đã có tiến độ. Hãy ẩn bài học.", 409);
        return db.lesson.delete({ where: { id } });
    }
  }
  switch (section) {
    case "courses": {
      const data = courseSchema.parse(raw);
      if (!(learningLanguages[data.language].levels as readonly string[]).includes(data.level))
        throw new ApiError("Trình độ không thuộc ngôn ngữ đã chọn.");
      return id
        ? db.course.update({ where: { id }, data })
        : db.course.create({ data });
    }
    case "vocabulary": {
      const data = cmsSchemas.vocabulary.parse(raw);
      const word = data.word.trim();
      const existing = await db.vocabulary.findFirst({
        where: {
          word: { equals: word, mode: "insensitive" },
          ...(id ? { id: { not: id } } : {}),
        },
        select: { word: true },
      });
      if (existing)
        throw new ApiError(`Từ vựng “${existing.word}” đã tồn tại.`, 409);
      const vocabulary = { ...data, word };
      return id
        ? db.vocabulary.update({ where: { id }, data: vocabulary })
        : db.vocabulary.create({ data: vocabulary });
    }
    case "grammar": {
      const data = cmsSchemas.grammar.parse(raw);
      return id
        ? db.grammarLesson.update({ where: { id }, data })
        : db.grammarLesson.create({ data });
    }
    case "listening": {
      const data = cmsSchemas.listening.parse(raw);
      return id
        ? db.listeningLesson.update({ where: { id }, data })
        : db.listeningLesson.create({ data });
    }
    case "reading": {
      const data = cmsSchemas.reading.parse(raw);
      return id
        ? db.readingArticle.update({ where: { id }, data })
        : db.readingArticle.create({ data });
    }
    case "questions": {
      const data = cmsSchemas.questions.parse(raw);
      return id
        ? db.question.update({ where: { id }, data })
        : db.question.create({ data });
    }
    case "lessons": {
      const data = cmsSchemas.lessons.parse(raw);
      const course = await db.course.findUnique({ where: { id: data.courseId } });
      if (!course) throw new ApiError("Không tìm thấy khóa học.", 404);
      const [words, questions, grammar, listening, reading] = await Promise.all(
        [
          db.vocabulary.count({ where: { id: { in: data.vocabularyIds }, language: course.language } }),
          db.question.count({ where: { id: { in: data.questionIds }, language: course.language } }),
          data.grammarId
            ? db.grammarLesson.findFirst({ where: { id: data.grammarId, language: course.language } })
            : true,
          data.listeningId
            ? db.listeningLesson.findFirst({ where: { id: data.listeningId, language: course.language } })
            : true,
          data.readingId
            ? db.readingArticle.findFirst({ where: { id: data.readingId, language: course.language } })
            : true,
        ],
      );
      if (
        words !== data.vocabularyIds.length ||
        questions !== data.questionIds.length ||
        !grammar ||
        !listening ||
        !reading ||
        data.questionIds.length === 0
      )
        throw new ApiError(
          "Nội dung không tồn tại, khác ngôn ngữ khóa học, trùng lặp hoặc thiếu câu hỏi.",
        );
      return db.$transaction(async (tx) => {
        // Serialize saves within a course, including simultaneous publication.
        await tx.$queryRaw`SELECT "id" FROM "Course" WHERE "id" = ${data.courseId} FOR UPDATE`;
        if (data.published) {
          const siblings = await tx.lesson.findMany({ where: { courseId: data.courseId, published: true, ...(id ? { id: { not: id } } : {}) } });
          const duplicate = siblings.find((lesson) => lessonContentKey(lesson) === lessonContentKey(data));
          if (duplicate) throw new ApiError(`Nội dung trùng với bài “${duplicate.title}”. Hãy bổ sung nội dung mới hoặc lưu bản nháp.`, 409);
        }
        const lesson = id
          ? await tx.lesson.update({ where: { id }, data })
          : await tx.lesson.create({ data });
        await tx.quiz.upsert({
          where: { id: `quiz-${lesson.id}` },
          create: {
            id: `quiz-${lesson.id}`,
            lessonId: lesson.id,
            title: lesson.title,
            kind: "lesson",
            language: course.language,
            questionIds: lesson.questionIds,
          },
          update: { title: lesson.title, questionIds: lesson.questionIds, language: course.language },
        });
        return lesson;
      });
    }
  }
}
