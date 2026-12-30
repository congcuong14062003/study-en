import { manageReminder, publicKey } from "@/services/reminder-push";
import { invalidateReminderSchedule } from "@/services/reminder-schedule";
import { after } from "next/server";
import { ensureDailyReminder, reminderClock } from "@/services/reminders";
import { dispatchReminderEmails } from "@/services/reminder-email";
import { compareTranscript } from "@/services/speech";
import { z } from "zod";
import { db } from "@/lib/db";
import { isAIConfigured } from "@/lib/ai-config";
import { currentUser, requireUser, requireAdmin } from "@/lib/auth";
import { speakingMetadata, speakingLibraryOrder } from "../../../../prisma/speaking-samples";
import {
  ApiError,
  checkOrigin,
  errorResponse,
  readJson,
  rateLimit,
} from "@/lib/security";
import { onboardingSchema, noteSchema, profileSchema } from "@/lib/validation";
import { dashboardData } from "@/services/dashboard";
import { checkLessonAnswer, lessonData, publicQuiz } from "@/services/content";
import {
  addStarterFlashcards,
  lockUser,
  removeVocabulary,
  reviewVocabulary,
  startVocabulary,
  submitQuiz,
  reward,
  studyDate,
} from "@/services/learning";
import {
  chat,
  analyzeWriting,
  translateReadingWord,
  translateVocabularyExample,
  getAIStatus,
  recommendLearning,
  speakingPhonetics,
  speakingTranslation,
} from "@/services/ai";
import { adminRead, adminWrite } from "@/services/admin";
import { adminUserActivity } from "@/services/admin-user-activity";
import { adminUserHistory } from "@/services/admin-user-history";
import { finishStudy } from "@/services/study-time";
import { paginationMeta, readPagination } from "@/lib/pagination";
import { examCatalog, readExamAttempt, saveExamAnswers, startExam, submitExam } from "@/services/exams";
import { examModeSchema } from "@/lib/exams";
import type { Prisma } from "@prisma/client";
import { learningLanguage, practiceQuizId } from "@/lib/languages";
import { selectLearningLanguage } from "@/services/languages";
import { learningOverview } from "@/services/learning-overview";
import { courseCatalogItems } from "@/services/course-catalog";
import { learningRoadmap, startRoadmapLesson } from "@/services/learning-roadmap";
import { pronunciationProgress, startPronunciationPractice } from "@/services/pronunciation";
type Context = {
  params: Promise<{
    path: string[];
  }>;
};
export async function GET(request: Request, { params }: Context) {
  try {
    const { path } = await params;
    const [resource, id, action] = path;
    const url = new URL(request.url);
    const language = learningLanguage((await currentUser())?.profile?.targetLanguage);
    let data: unknown;
    switch (resource) {
      case "exams": {
        const user = await requireUser();
        if (learningLanguage(user.profile?.targetLanguage) !== "en")
          throw new ApiError("Luyện đề TOEIC/IELTS chỉ dành cho lộ trình tiếng Anh. Hãy chuyển sang tiếng Anh để luyện đề.", 403);
        if (id) throw new ApiError("API không tồn tại.", 404);
        data = await examCatalog(user.id);
        break;
      }
      case "exam-attempts": {
        const user = await requireUser();
        if (!id || action) throw new ApiError("API không tồn tại.", 404);
        data = await readExamAttempt(user.id, id);
        break;
      }
      case "health":
        await db.$queryRaw`SELECT 1`;
        data = { status: "ok", database: "postgresql" };
        break;
      case "config":
        data = {
          ai: isAIConfigured(),
          email: Boolean(process.env.SMTP_HOST),
          google: Boolean(process.env.GOOGLE_CLIENT_ID),
        };
        break;
      case "courses": {
        const user = await currentUser();
        const query = (url.searchParams.get("q") || "").trim().slice(0, 100);
        const level = url.searchParams.get("level");
        const category = url.searchParams.get("category");
        const where: Prisma.CourseWhereInput = {
          published: true,
          ...(!id ? { language } : {}),
          ...(id ? { id } : {}),
          ...(level ? { level } : {}),
          ...(category ? { category } : {}),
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
        const include = {
          lessons: {
            where: { published: true },
            orderBy: [{ order: "asc" as const }, { part: "asc" as const }],
            select: { id: true, title: true, description: true, order: true, part: true },
          },
          _count: { select: { enrollments: true } },
        };
        const courses = id ? await db.course.findMany({ where, include }) : [];
        if (id) {
          if (!courses[0]) throw new ApiError("Không tìm thấy khóa học.", 404);
          const [enrollment, progress] = user
            ? await Promise.all([
                db.courseEnrollment.findUnique({
                  where: { userId_courseId: { userId: user.id, courseId: id } },
                }),
                db.lessonProgress.findMany({
                  where: { userId: user.id, lesson: { courseId: id } },
                  select: { lessonId: true, step: true, completed: true },
                }),
              ])
            : [null, []];
          data = {
            ...courses[0],
            enrolled: Boolean(enrollment),
            lessons: courses[0].lessons.map((lesson) => ({
              ...lesson,
              progress:
                progress.find((item) => item.lessonId === lesson.id) || null,
            })),
          };
        } else if (url.searchParams.get("paginated") === "1") {
          const { page, pageSize, skip } = readPagination(
            url.searchParams,
            12,
            60,
          );
          const [items, total, categories, lessonCount] = await Promise.all([
            courseCatalogItems(where, skip, pageSize, user?.id),
            db.course.count({ where }),
            db.course.findMany({
              where: { published: true, language },
              distinct: ["category"],
              select: { category: true },
              orderBy: { category: "asc" },
            }),
            db.lesson.count({ where: { published: true, course: where } }),
          ]);
          data = {
            items,
            pagination: paginationMeta(total, page, pageSize),
            facets: {
              categories: categories.map((item) => item.category),
              lessonCount,
            },
          };
        } else
          data = await db.course.findMany({
            where,
            include,
            orderBy: [{ level: "asc" }, { createdAt: "asc" }],
          });
        break;
      }
      case "vocabulary": {
        console.log("vào api list từ vựng");
        const user = await requireUser();
        if (action === "reviews" || id === "reviews") {
          data = await db.userVocabulary.findMany({
            where: { userId: user.id, dueAt: { lte: new Date() }, vocabulary: { language } },
            include: { vocabulary: true },
            orderBy: { dueAt: "asc" },
            take: 50,
          });
          break;
        }
        if (!id && url.searchParams.get("glossary") === "1") {
          data = await db.vocabulary.findMany({
            where: { language },
            select: { id: true, word: true, meaning: true, ipa: true, pinyin: true, partOfSpeech: true },
            orderBy: { word: "asc" },
          });
          break;
        }
        const query = (url.searchParams.get("q") || "").trim().slice(0, 100);
        const level = url.searchParams.get("level");
        const category = url.searchParams.get("category");
        const learnedOnly = url.searchParams.get("status") === "learned";
        const where: Prisma.VocabularyWhereInput = {
          language,
          ...(id ? { id } : {}),
          ...(level ? { level } : {}),
          ...(category ? { category } : {}),
          ...(learnedOnly ? { users: { some: { userId: user.id } } } : {}),
          ...(query
            ? {
                OR: [
                  { word: { contains: query, mode: "insensitive" } },
                  { pinyin: { contains: query, mode: "insensitive" } },
                  { meaning: { contains: query, mode: "insensitive" } },
                  { definition: { contains: query, mode: "insensitive" } },
                ],
              }
            : {}),
        };
        if (!id && url.searchParams.get("paginated") === "1") {
          const { page, pageSize, skip } = readPagination(
            url.searchParams,
            30,
            100,
          );
          const [words, total, categories, totalWords, learnedCount] =
            await Promise.all([
              db.vocabulary.findMany({
                where,
                orderBy: { word: "asc" },
                skip,
                take: pageSize,
              }),
              db.vocabulary.count({ where }),
              db.vocabulary.findMany({
                where: { language },
                distinct: ["category"],
                select: { category: true },
                orderBy: { category: "asc" },
              }),
              db.vocabulary.count({ where: { language } }),
              db.userVocabulary.count({ where: { userId: user.id, vocabulary: { language } } }),
            ]);
          const learned = await db.userVocabulary.findMany({
            where: {
              userId: user.id,
              vocabularyId: { in: words.map((word) => word.id) },
            },
          });
          data = {
            items: words.map((word) => ({
              ...word,
              review:
                learned.find((item) => item.vocabularyId === word.id) || null,
            })),
            pagination: paginationMeta(total, page, pageSize),
            facets: {
              categories: categories.map((item) => item.category),
              totalWords,
              learnedCount,
            },
          };
          break;
        }
        const words = await db.vocabulary.findMany({
          where,
          orderBy: { word: "asc" },
        });
        const learned = await db.userVocabulary.findMany({
          where: { userId: user.id, ...(id ? { vocabularyId: id } : {}) },
        });
        data = words.map((w) => ({
          ...w,
          review: learned.find((v) => v.vocabularyId === w.id) || null,
        }));
        break;
      }
      case "grammar":
        await requireUser();
        data = id
          ? await db.grammarLesson.findFirst({ where: { id, language } })
          : await db.grammarLesson.findMany({ where: { language }, orderBy: { id: "asc" } });
        break;
      case "listening":
        await requireUser();
        data = id
          ? await db.listeningLesson.findFirst({ where: { id, language } })
          : await db.listeningLesson.findMany({ where: { language } });
        break;
      case "reading":
        await requireUser();
        data = id
          ? await db.readingArticle.findFirst({ where: { id, language } })
          : await db.readingArticle.findMany({ where: { language } });
        break;
      case "writing": {
        const user = await requireUser();
        data =
          id === "submissions"
            ? await db.writingSubmission.findMany({
                where: { userId: user.id, exercise: { language } },
                include: {
                  exercise: { select: { id: true, title: true, level: true } },
                },
                orderBy: { createdAt: "desc" },
                take: 20,
              })
            : await db.writingExercise.findMany({ where: { language } });
        break;
      }
      case "speaking":
        await requireUser();
        data = (await db.speakingExercise.findMany({ where: { language }, orderBy: { id: "asc" } })).sort(speakingLibraryOrder).map(speakingMetadata);
        break;
      case "quiz":
        data = await publicQuiz(
          id || practiceQuizId(language),
          (await requireUser()).id,
        );
        break;
      case "learning-language":
        data = await learningOverview((await requireUser()).id);
        break;
      case "roadmap":
        if (id) throw new ApiError("API không tồn tại.", 404);
        data = await learningRoadmap(language, (await currentUser())?.id);
        break;
      case "pronunciation":
        if (id) throw new ApiError("API không tồn tại.", 404);
        data = await pronunciationProgress((await requireUser()).id, language);
        break;
      case "dashboard":
        data = await dashboardData((await requireUser()).id, language);
        break;
      case "lessons":
        data = await lessonData(id, (await requireUser()).id);
        break;
      case "me":
        data = await requireUser();
        break;
      case "favorites":
        data = await db.favorite.findMany({
          where: { userId: (await requireUser()).id },
          orderBy: { createdAt: "desc" },
        });
        break;
      case "notes":
        data = await db.note.findMany({
          where: { userId: (await requireUser()).id },
          orderBy: { updatedAt: "desc" },
        });
        break;
      case "reminders": {
        const user = await requireUser();
        const now = new Date();
        const today = studyDate(now);
        const profile = user.profile;
        // The signed-in app checks this endpoint every minute. Reuse the cron
        // lease and limit catch-up to the current account, even for email-only users.
        if (profile?.emailReminders && profile.emailReminderDate < today &&
            user.progress?.lastStudyDate !== today && profile.reminderTime <= reminderClock(now) &&
            (!profile.emailRetryAt || profile.emailRetryAt <= now) &&
            process.env.SMTP_HOST && process.env.SMTP_FROM) {
          after(async () => {
            const stats = await dispatchReminderEmails(new Date(), undefined, user.id);
            if (stats.sent || stats.failed) console.info("Study reminder catch-up", stats);
          });
        }
        data = { publicKey: publicKey(), enabled: !!user.profile?.notificationsEnabled, reminder: await ensureDailyReminder(user.id) ?? null };
        break;
      }
      case "notifications":
        data = await db.notification.findMany({
          where: { userId: (await requireUser()).id },
          orderBy: { createdAt: "desc" },
          take: 100,
        });
        break;
      case "ai": {
        const user = await requireUser();
        if (id === "status") data = await getAIStatus(user.id);
        else
          data = id
            ? await db.aIConversation.findFirst({
                where: { id, userId: user.id, language },
                include: { messages: { orderBy: { createdAt: "asc" } } },
              })
            : await db.aIConversation.findMany({
                where: { userId: user.id, language },
                orderBy: { updatedAt: "desc" },
                take: 30,
              });
        break;
      }
      case "leaderboard": {
        await requireUser();
        const period = url.searchParams.get("period") || "weekly";
        const days =
          { daily: 1, weekly: 7, monthly: 30, all: 36500 }[period as "daily"] ||
          7;
        const users = await db.user.findMany({
          where: { banned: false, profile: { publicLeaderboard: true } },
          select: {
            id: true,
            name: true,
            image: true,
            profile: { select: { level: true, country: true } },
            progress: { select: { xp: true } },
            dailyGoals: {
              where: {
                date: {
                  gte: studyDate(new Date(Date.now() - (days - 1) * 86400000)),
                },
              },
            },
          },
          take: 200,
        });
        data = users
          .map((u) => ({
            id: u.id,
            name: u.name,
            image: u.image,
            level: u.profile?.level,
            country: u.profile?.country,
            xp:
              period === "all"
                ? u.progress?.xp || 0
                : u.dailyGoals.reduce((s, g) => s + g.xp, 0),
          }))
          .sort((a, b) => b.xp - a.xp)
          .slice(0, 50);
        break;
      }
      case "search": {
        await requireUser();
        const q = (url.searchParams.get("q") || "").trim().slice(0, 100);
        if (q.length < (language === "zh" ? 1 : 2)) {
          data = [];
          break;
        }
        const [words, courses, lessons, grammar, reading] = await Promise.all([
          db.vocabulary.findMany({
            where: {
              language,
              OR: [
                { word: { contains: q, mode: "insensitive" } },
                { pinyin: { contains: q, mode: "insensitive" } },
                { meaning: { contains: q, mode: "insensitive" } },
              ],
            },
            take: 5,
          }),
          db.course.findMany({
            where: {
              language,
              published: true,
              title: { contains: q, mode: "insensitive" },
            },
            take: 4,
          }),
          db.lesson.findMany({
            where: {
              published: true,
              course: { published: true, language },
              title: { contains: q, mode: "insensitive" },
            },
            take: 4,
          }),
          db.grammarLesson.findMany({
            where: { language, title: { contains: q, mode: "insensitive" } },
            take: 4,
          }),
          db.readingArticle.findMany({
            where: { language, title: { contains: q, mode: "insensitive" } },
            take: 4,
          }),
        ]);
        data = [
          ...words.map((w) => ({
            id: w.id,
            title: w.word,
            subtitle: w.meaning,
            type: "Từ vựng",
            href: `/dictionary?q=${encodeURIComponent(w.word)}`,
          })),
          ...courses.map((c) => ({
            id: c.id,
            title: c.title,
            subtitle: c.level,
            type: "Khóa học",
            href: `/courses/${c.id}`,
          })),
          ...lessons.map((c) => ({
            id: c.id,
            title: c.title,
            subtitle: "Bài học",
            type: "Bài học",
            href: `/courses/${c.courseId}`,
          })),
          ...grammar.map((c) => ({
            id: c.id,
            title: c.title,
            subtitle: c.level,
            type: "Ngữ pháp",
            href: `/grammar/${c.id}`,
          })),
          ...reading.map((c) => ({
            id: c.id,
            title: c.title,
            subtitle: c.level,
            type: "Bài đọc",
            href: `/reading/${c.id}`,
          })),
        ];
        break;
      }
      case "admin":
        await requireAdmin();
        if (id === "users" && action) {
          if (path.length !== 4 || !["activity", "history"].includes(path[3]))
            throw new ApiError("API không tồn tại.", 404);
          data = path[3] === "history"
            ? await adminUserHistory(action, url.searchParams.get("before") ?? undefined)
            : await adminUserActivity(action, url.searchParams.get("date") ?? undefined);
        } else {
          data = await adminRead(id || "dashboard", url.searchParams);
        }
        break;
      default:
        throw new ApiError("API không tồn tại.", 404);
    }
    if (data === null) throw new ApiError("Không tìm thấy nội dung.", 404);
    return Response.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return errorResponse(e);
  }
}
async function mutate(request: Request, { params }: Context) {
  try {
    checkOrigin(request);
    const user = await requireUser();
    const { path } = await params;
    const [resource, id, action] = path;
    await rateLimit(`${resource === "exam-attempts" ? "exam-mutation" : "mutation"}:${user.id}`, resource === "exam-attempts" ? 240 : 100, 60);
    const raw = request.method === "DELETE" ? {} : await readJson(request);
    let data: unknown;
    switch (resource) {
      case "roadmap": {
        if (request.method !== "POST" || (id !== "start" && id !== "jump") || action) throw new ApiError("Hành động không hợp lệ.", 405);
        const { lessonId } = z.object({ lessonId: z.string().min(1).max(200).optional() }).parse(raw);
        if (id === "jump" && !lessonId) throw new ApiError("Chọn điểm đến để học vượt.", 400);
        data = await startRoadmapLesson(user.id, learningLanguage(user.profile?.targetLanguage), lessonId, id);
        break;
      }
      case "pronunciation": {
        if (request.method !== "POST" || id !== "practice" || action) throw new ApiError("Hành động không hợp lệ.", 405);
        data = await startPronunciationPractice(user.id, learningLanguage(user.profile?.targetLanguage), raw);
        break;
      }
      case "exams": {
        if (learningLanguage(user.profile?.targetLanguage) !== "en")
          throw new ApiError("Luyện đề TOEIC/IELTS chỉ dành cho lộ trình tiếng Anh. Hãy chuyển sang tiếng Anh để luyện đề.", 403);
        if (!id || action !== "start" || request.method !== "POST") throw new ApiError("Hành động không hợp lệ.", 405);
        const { mode } = z.object({ mode: examModeSchema }).parse(raw);
        data = await startExam(user.id, id, mode);
        break;
      }
      case "learning-language": {
        if (request.method !== "POST" || id) throw new ApiError("Hành động không hợp lệ.", 405);
        const value = z.object({ language: z.string() }).parse(raw);
        data = await selectLearningLanguage(user.id, value.language);
        break;
      }
      case "exam-attempts": {
        if (!id) throw new ApiError("Không tìm thấy lượt làm bài.", 404);
        if (action === "answers" && request.method === "PUT") {
          const { answers } = z.object({ answers: z.unknown() }).parse(raw);
          data = await saveExamAnswers(user.id, id, answers);
        } else if (action === "submit" && request.method === "POST") {
          data = await submitExam(user.id, id);
        } else throw new ApiError("Hành động không hợp lệ.", 405);
        break;
      }
      case "onboarding": {
        const values = onboardingSchema.parse(raw);
        data = await db.$transaction(async (tx) => {
          await tx.profile.upsert({
            where: { userId: user.id },
            create: { userId: user.id, ...values, onboardingComplete: true },
            update: { ...values, onboardingComplete: true },
          });
          return tx.learningPlan.upsert({
            where: { userId: user.id },
            create: {
              userId: user.id,
              level: values.level,
              goal: values.goal,
              weeks: [
                { week: 1, topic: "Daily routines" },
                { week: 2, topic: "Family & friends" },
                { week: 3, topic: "Work & study" },
                {
                  week: 4,
                  topic:
                    values.goal === "Du lịch"
                      ? "Travel & experiences"
                      : "Communication & confidence",
                },
              ],
            },
            update: { level: values.level, goal: values.goal },
          });
        });
        break;
      }
      case "courses": {
        if (action !== "enroll") throw new ApiError("Hành động không hợp lệ.");
        const course = await db.course.findFirst({
          where: { id, published: true },
        });
        if (!course) throw new ApiError("Không tìm thấy khóa học.", 404);
        if (
          course.premium &&
          user.role !== "ADMIN" &&
          !(
            user.subscription?.plan === "PREMIUM" &&
            user.subscription.status === "active" &&
            (!user.subscription.currentPeriodEnd ||
              user.subscription.currentPeriodEnd > new Date())
          )
        )
          throw new ApiError("Khóa học dành cho thành viên Premium.", 403);
        data = await db.courseEnrollment.upsert({
          where: { userId_courseId: { userId: user.id, courseId: id } },
          create: { userId: user.id, courseId: id },
          update: {},
        });
        break;
      }
      case "lessons": {
        if (action === "answer") {
          const values = z.object({
            questionId: z.string().min(1),
            selected: z.number().int().min(0),
          }).parse(raw);
          data = await checkLessonAnswer(id, user.id, values.questionId, values.selected);
          break;
        }
        if (action !== "progress") throw new ApiError("Hành động không hợp lệ.");
        const { step } = z
          .object({ step: z.number().int().min(0).max(5) })
          .parse(raw);
        await lessonData(id, user.id);
        data = await db.$transaction(async (tx) => {
          await lockUser(tx, user.id);
          const current = await tx.lessonProgress.findUnique({
            where: { userId_lessonId: { userId: user.id, lessonId: id } },
          });
          if (step > (current?.step || 0) + 1)
            throw new ApiError("Hãy hoàn thành bài học theo từng bước.");
          return tx.lessonProgress.upsert({
            where: { userId_lessonId: { userId: user.id, lessonId: id } },
            create: { userId: user.id, lessonId: id, step },
            update: { step: Math.max(step, current?.step || 0) },
          });
        });
        break;
      }
      case "vocabulary": {
        if (request.method === "DELETE" && id && !action) {
          data = await removeVocabulary(user.id, id);
          break;
        }
        if (id && action === "translate-example" && request.method === "POST") {
          data = await translateVocabularyExample(user.id, id);
          break;
        }
        if (id === "start") {
          const { vocabularyId } = z
            .object({ vocabularyId: z.string() })
            .parse(raw);
          data = await startVocabulary(user.id, vocabularyId);
          break;
        }
        if (id === "starter-pack") {
          data = await addStarterFlashcards(user.id, learningLanguage(user.profile?.targetLanguage));
          break;
        }
        if (id !== "review") throw new ApiError("Hành động không hợp lệ.");
        const { vocabularyId, rating } = z
          .object({
            vocabularyId: z.string(),
            rating: z.enum(["again", "hard", "good", "easy"]),
          })
          .parse(raw);
        data = await reviewVocabulary(user.id, vocabularyId, rating);
        break;
      }
      case "quiz": {
        if (id !== "submit") throw new ApiError("Hành động không hợp lệ.");
        const values = z
          .object({
            quizId: z.string(),
            answers: z
              .array(
                z.object({
                  questionId: z.string(),
                  selected: z.number().int(),
                }),
              )
              .min(1)
              .max(100),
          })
          .parse(raw);
        data = await submitQuiz(user.id, values.quizId, values.answers);
        break;
      }
      case "study": {
        if (id === "start") {
          const v = z
            .object({
              kind: z.enum(["lesson", "speaking", "reading", "listening"]),
              resourceId: z.string().max(100),
            })
            .parse(raw);
          if (v.kind === "lesson") await lessonData(v.resourceId, user.id);
          data = await db.studySession.create({
            data: { userId: user.id, ...v },
          });
        } else if (id === "finish") {
          const { sessionId } = z.object({ sessionId: z.string() }).parse(raw);
          data = await finishStudy(user.id, sessionId);
        }
        break;
      }
      case "favorites": {
        const v = z
          .object({
            type: z.enum(["word", "grammar", "lesson", "article"]),
            resourceId: z.string().max(100),
            title: z.string().max(150),
            href: z
              .string()
              .regex(
                /^\/(vocabulary|dictionary|grammar|lessons|reading|courses)(\/[^\s?#]*)?(\?[^\s]*)?$/,
              ),
          })
          .parse(raw);
        const where = {
          userId_type_resourceId: {
            userId: user.id,
            type: v.type,
            resourceId: v.resourceId,
          },
        };
        const exists = await db.favorite.findUnique({ where });
        if (exists) {
          await db.favorite.delete({ where });
          data = { saved: false };
        } else {
          await db.favorite.create({ data: { userId: user.id, ...v } });
          data = { saved: true };
        }
        break;
      }
      case "notes": {
        if (id) {
          const note = await db.note.findFirst({
            where: { id, userId: user.id },
          });
          if (!note) throw new ApiError("Ghi chú không tồn tại.", 404);
          data =
            request.method === "DELETE"
              ? await db.note.delete({ where: { id } })
              : await db.note.update({
                  where: { id },
                  data: noteSchema.parse(raw),
                });
        } else
          data = await db.note.create({
            data: { userId: user.id, ...noteSchema.parse(raw) },
          });
        break;
      }
      case "reminders":
        if (request.method !== "POST" || !id || action) throw new ApiError("Yêu cầu không hợp lệ.");
        if (!["enable", "disable", "status"].includes(id)) throw new ApiError("API không tồn tại.", 404);
        data = await manageReminder(user.id, id, raw);
        break;
      case "profile":
        data = await db.$transaction(async (tx) => {
          const { name, ...profile } = profileSchema.parse(raw);
          await tx.profile.update({
            where: { userId: user.id },
            data: profile,
          });
          return tx.user.update({
            where: { id: user.id },
            data: { name },
            select: { id: true, name: true },
          });
        });
        break;
      case "subscription": {
        if (id !== "interest") throw new ApiError("Hành động không hợp lệ.");
        const v = z
          .object({ period: z.enum(["monthly", "yearly"]) })
          .parse(raw);
        data = await db.note.create({
          data: {
            userId: user.id,
            title: "Quan tâm Study To Master Premium",
            content: `Tôi quan tâm gói ${v.period === "yearly" ? "hằng năm" : "hằng tháng"}. Chưa có giao dịch hay thanh toán.`,
            tags: ["premium", "interest"],
          },
        });
        break;
      }
      case "notifications":
        data = await db.notification.updateMany({
          where: {
            userId: user.id,
            ...(id && id !== "read-all" ? { id } : {}),
          },
          data: { read: true },
        });
        break;
      case "ai":
        if (request.method === "DELETE" && id && !action) {
          const removed = await db.aIConversation.deleteMany({
            where: { id, userId: user.id },
          });
          if (!removed.count)
            throw new ApiError("Không tìm thấy hội thoại.", 404);
          data = { deleted: true };
        } else if (id === "chat") data = await chat(user.id, raw);
        else if (id === "recommendation")
          data = await recommendLearning(user.id);
        else throw new ApiError("Hành động không hợp lệ.");
        break;
      case "writing":
        if (id !== "analyze") throw new ApiError("Hành động không hợp lệ.");
        data = await analyzeWriting(user.id, raw);
        break;
      case "glossary":
        if (id || request.method !== "POST") throw new ApiError("Hành động không hợp lệ.");
        data = await translateReadingWord(user.id, raw);
        break;
      case "speaking": {
        if (id === "translation" && request.method === "POST" && !action) {
          data = await speakingTranslation(user.id, raw);
          break;
        }
        if (id === "phonetics" && request.method === "POST" && !action) {
          data = await speakingPhonetics(user.id, raw);
          break;
        }
        if (id !== "analyze" || request.method !== "POST" || action) throw new ApiError("API không tồn tại.", 404);
        const v = z
          .object({
            expected: z.string().max(1000),
            transcript: z.string().max(1000),
          })
          .parse(raw);
        data = compareTranscript(v.expected, v.transcript);
        break;
      }
      case "admin":
        await requireAdmin();
        data = await adminWrite(id, action, raw, request.method, user.id);
        break;
      default:
        throw new ApiError("API không tồn tại.", 404);
    }
    if (resource === "profile" || resource === "admin" ||
        (resource === "reminders" && id !== "status")) invalidateReminderSchedule();
    return Response.json(data || { ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
export { mutate as POST, mutate as PUT, mutate as PATCH, mutate as DELETE };
