import { db } from "@/lib/db";
import { ApiError } from "@/lib/security";
import { activityDateRange, vietnamDayRange, type AdminUserActivity } from "@/lib/admin-activity";

// Called only after the admin API has checked requireAdmin().
export async function adminUserActivity(userId: string, selectedDate?: string): Promise<AdminUserActivity> {
  const range = selectedDate === undefined ? vietnamDayRange() : activityDateRange(selectedDate);
  if (!range) throw new ApiError("Ngày không hợp lệ. Dùng định dạng YYYY-MM-DD.");
  const { date, start, end } = range;
  const today = { gte: start, lt: end };
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, email: true, image: true, createdAt: true },
  });
  if (!user) throw new ApiError("Không tìm thấy học viên.", 404);
  if (date < vietnamDayRange(user.createdAt).date || date > vietnamDayRange().date)
    throw new ApiError("Chọn ngày từ lúc tạo tài khoản đến hôm nay.");
  const limit = 200;
  const [goal, sessions, lessons, reviews, quizzes, writings, exams, conversations] = await Promise.all([
    db.dailyGoal.findUnique({ where: { userId_date: { userId, date } }, select: { seconds: true, xp: true } }),
    db.studySession.findMany({
      where: { userId, OR: [{ startedAt: today }, { endedAt: today }], kind: { in: ["lesson", "reading", "listening", "speaking"] } },
      orderBy: { startedAt: "desc" }, take: limit + 1,
      select: { id: true, kind: true, resourceId: true, startedAt: true, endedAt: true, seconds: true },
    }),
    db.lessonProgress.findMany({
      where: { userId, completedAt: today, completed: true },
      orderBy: { completedAt: "desc" }, take: limit + 1,
      select: { id: true, completedAt: true, lesson: { select: { title: true } } },
    }),
    db.vocabularyReview.findMany({
      where: { userId, reviewedAt: today }, orderBy: { reviewedAt: "desc" }, take: limit + 1,
      select: { id: true, reviewedAt: true, rating: true, vocabulary: { select: { word: true, meaning: true } } },
    }),
    db.quizAttempt.findMany({
      where: { userId, createdAt: today }, orderBy: { createdAt: "desc" }, take: limit + 1,
      select: { id: true, createdAt: true, score: true, total: true, quiz: { select: { title: true } } },
    }),
    db.writingSubmission.findMany({
      where: { userId, createdAt: today }, orderBy: { createdAt: "desc" }, take: limit + 1,
      select: { id: true, createdAt: true, exercise: { select: { title: true } } },
    }),
    db.examAttempt.findMany({
      where: { userId, OR: [{ startedAt: today }, { submittedAt: today }] },
      orderBy: { updatedAt: "desc" }, take: limit + 1,
      select: { id: true, startedAt: true, submittedAt: true, score: true, total: true, paper: { select: { title: true } } },
    }),
    db.aIConversation.findMany({
      where: { userId, messages: { some: { role: "user", createdAt: today } } },
      orderBy: { updatedAt: "desc" }, take: limit + 1,
      select: { id: true, title: true, messages: {
        where: { role: "user", createdAt: today }, orderBy: { createdAt: "desc" }, take: 1,
        select: { createdAt: true },
      }, _count: { select: { messages: { where: { role: "user", createdAt: today } } } } },
    }),
  ]);
  const ids = (kind: string) => sessions.filter((s) => s.kind === kind).map((s) => s.resourceId);
  const [lessonTitles, readingTitles, listeningTitles, speakingTitles] = await Promise.all([
    db.lesson.findMany({ where: { id: { in: ids("lesson") } }, select: { id: true, title: true } }),
    db.readingArticle.findMany({ where: { id: { in: ids("reading") } }, select: { id: true, title: true } }),
    db.listeningLesson.findMany({ where: { id: { in: ids("listening") } }, select: { id: true, title: true } }),
    db.speakingExercise.findMany({ where: { id: { in: ids("speaking") } }, select: { id: true, title: true } }),
  ]);
  const titles = {
    lesson: new Map(lessonTitles.map((r) => [r.id, r.title])),
    reading: new Map(readingTitles.map((r) => [r.id, r.title])),
    listening: new Map(listeningTitles.map((r) => [r.id, r.title])),
    speaking: new Map(speakingTitles.map((r) => [r.id, r.title])),
  };
  const labels: Record<string, string> = { lesson: "Bài học", reading: "Đọc", listening: "Nghe", speaking: "Nói" };
  const ratings: Record<string, string> = { again: "Học lại", hard: "Khó", good: "Tốt", easy: "Dễ" };
  const events: AdminUserActivity["events"] = [];
  const add = (id: string, at: Date, kind: string, title: string, detail: string) => {
    events.push({ id, at: at.toISOString(), kind, title, detail });
  };
  for (const s of sessions) add(`session-${s.id}`, s.startedAt < start ? s.endedAt! : s.startedAt, labels[s.kind],
    titles[s.kind as keyof typeof titles].get(s.resourceId) || "Nội dung không còn tồn tại",
    s.endedAt ? `Đã kết thúc phiên · ${s.seconds} giây được ghi nhận` : "Đã mở phiên học · chưa ghi nhận kết thúc");
  for (const l of lessons) add(`lesson-${l.id}`, l.completedAt!, "Hoàn thành bài học", l.lesson.title, "Đã hoàn thành");
  for (const r of reviews) add(`review-${r.id}`, r.reviewedAt, "Ôn từ vựng", r.vocabulary.word,
    `${r.vocabulary.meaning} · ${ratings[r.rating] || r.rating}`);
  for (const q of quizzes) add(`quiz-${q.id}`, q.createdAt, "Bài kiểm tra", q.quiz.title, `Đúng ${q.score}/${q.total} câu`);
  for (const w of writings) add(`writing-${w.id}`, w.createdAt, "Luyện viết", w.exercise.title, "Đã nộp bài viết");
  for (const e of exams) {
    if (e.startedAt >= start && e.startedAt < end) add(`exam-start-${e.id}`, e.startedAt, "Luyện đề", e.paper.title, "Bắt đầu làm đề");
    if (e.submittedAt && e.submittedAt >= start && e.submittedAt < end)
      add(`exam-submit-${e.id}`, e.submittedAt, "Luyện đề", e.paper.title, `Đã nộp · ${e.score ?? 0}/${e.total} câu đúng`);
  }
  for (const c of conversations) add(`ai-${c.id}`, c.messages[0].createdAt, "Luyện cùng AI", c.title || "Hội thoại AI",
    `${c._count.messages} tin nhắn của học viên trong ngày`);
  events.sort((a, b) => b.at.localeCompare(a.at));
  return {
    date, user: { ...user, createdAt: user.createdAt.toISOString() },
    summary: { seconds: goal?.seconds ?? 0, xp: goal?.xp ?? 0 },
    truncated: events.length > 300 || [sessions, lessons, reviews, quizzes, writings, exams, conversations].some((rows) => rows.length > limit),
    events: events.slice(0, 300),
  };
}
