import { Suspense } from "react";
import nextDynamic from "next/dynamic";
import { notFound, redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { AppShell } from "@/components/layout/app-shell";
import { Dashboard } from "@/components/dashboard/dashboard";
import { Courses } from "@/components/course/courses";
import { LearningRoadmap } from "@/components/course/learning-roadmap";
import { PronunciationChart } from "@/components/learning/pronunciation-chart";
import { VocabularyPage, Flashcards } from "@/components/learning/vocabulary";
import { ContentLibrary } from "@/components/learning/content-library";
import { QuizPage } from "@/components/quiz/quiz-player";
import { Dictionary } from "@/components/learning/dictionary";
import { Onboarding } from "@/components/account/onboarding";
import {
  Notes,
  Favorites,
  Notifications,
} from "@/components/account/collections";
import {
  ProgressPages,
  Leaderboard,
} from "@/components/account/progress-pages";
import { ProfileSettings } from "@/components/account/profile-settings";
import { LoadingSkeleton } from "@/components/ui/states";
import { learningLanguage, practiceQuizId } from "@/lib/languages";
import { premiumSalesOpen } from "@/lib/premium-sales";
import { billingOrderPath } from "@/lib/billing";
const ExamHub = nextDynamic(
  () => import("@/components/exams/exam-hub").then((m) => m.ExamHub),
  { loading: () => <LoadingSkeleton /> },
);
const BillingPage = nextDynamic(
  () => import("@/components/billing/billing").then((m) => m.BillingPage),
  { loading: () => <LoadingSkeleton /> },
);
const AdminBilling = nextDynamic(
  () => import("@/components/billing/admin-billing").then((m) => m.AdminBilling),
  { loading: () => <LoadingSkeleton /> },
);
export const dynamic = "force-dynamic";
const LessonPlayer = nextDynamic(
  () =>
    import("@/components/learning/lesson-player").then((m) => m.LessonPlayer),
  { loading: () => <LoadingSkeleton /> },
);
const Speaking = nextDynamic(
  () => import("@/components/learning/speaking").then((m) => m.Speaking),
  { loading: () => <LoadingSkeleton /> },
);
const Writing = nextDynamic(
  () => import("@/components/learning/writing").then((m) => m.Writing),
  { loading: () => <LoadingSkeleton /> },
);
const AIChat = nextDynamic(
  () => import("@/components/ai/ai-chat").then((m) => m.AIChat),
  { loading: () => <LoadingSkeleton /> },
);
const AdminDashboard = nextDynamic(
  () =>
    import("@/components/admin/admin-dashboard").then((m) => m.AdminDashboard),
  { loading: () => <LoadingSkeleton /> },
);
const routeTitles: Record<string, string> = {
  dashboard: "Tổng quan",
  courses: "Khóa học",
  vocabulary: "Từ vựng",
  flashcards: "Ôn flashcard",
  grammar: "Ngữ pháp",
  listening: "Luyện nghe",
  speaking: "Luyện nói",
  pronunciation: "Phát âm & Pinyin",
  reading: "Luyện đọc",
  writing: "Luyện viết",
  "ai-tutor": "AI Tutor",
  dictionary: "Từ điển",
  favorites: "Đã lưu",
  notes: "Ghi chú",
  calendar: "Lịch học",
  achievements: "Thành tích",
  leaderboard: "Bảng xếp hạng",
  "study-plan": "Lộ trình học",
  analytics: "Thống kê",
  notifications: "Thông báo",
  profile: "Hồ sơ",
  settings: "Cài đặt",
  onboarding: "Làm quen với bạn",
  "placement-test": "Kiểm tra trình độ",
  quiz: "Luyện tập",
  exams: "Luyện đề TOEIC / IELTS",
  billing: "Gói học & thanh toán",
  lessons: "Bài học",
  admin: "Quản trị",
};
type Props = {
  params: Promise<{
    section: string;
    slug?: string[];
  }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};
export async function generateMetadata({ params }: Props) {
  const { section } = await params;
  return { title: routeTitles[section] || "Không tìm thấy" };
}
export default async function Page({ params, searchParams }: Props) {
  const { section, slug } = await params;
  const query = await searchParams;
  const linkedOrderId = section === "billing" && typeof query.order === "string" && /^[a-zA-Z0-9_-]{1,80}$/.test(query.order)
    ? query.order
    : undefined;
  const id = slug?.[0];
  if (!(section in routeTitles) || (slug && slug.length > 1)) notFound();
  if (
    id &&
    ![
      "courses",
      "grammar",
      "listening",
      "reading",
      "lessons",
      "admin",
      "exams",
    ].includes(section)
  )
    notFound();
  if (
    section === "admin" &&
    id &&
    ![
      "users",
      "courses",
      "lessons",
      "vocabulary",
      "grammar",
      "listening",
      "reading",
      "questions",
      "subscriptions",
      "reports",
      "settings",
    ].includes(id)
  )
    notFound();
  const user = await currentUser();
  if (["exams", "placement-test"].includes(section) && learningLanguage(user?.profile?.targetLanguage) !== "en")
    redirect("/courses");
  if (!user && section !== "courses") {
    const callbackUrl = linkedOrderId ? billingOrderPath(linkedOrderId) : `/${section}${id ? `/${id}` : ""}`;
    redirect(`/login?callbackUrl=${encodeURIComponent(callbackUrl)}`);
  }
  if (user && section === "dashboard" && learningLanguage(user.profile?.targetLanguage) === "en" && !user.profile?.onboardingComplete)
    redirect("/onboarding");
  if (user && section === "dashboard" && learningLanguage(user.profile?.targetLanguage) === "en" && !user.profile?.placementComplete)
    redirect("/placement-test");
  if (section === "admin" && user?.role !== "ADMIN") redirect("/forbidden");
  let content: React.ReactNode;
  switch (section) {
    case "dashboard":
      content = <Dashboard />;
      break;
    case "courses":
      content = <Courses id={id} userId={user?.id} />;
      break;
    case "vocabulary":
      content = <VocabularyPage />;
      break;
    case "flashcards":
      content = <Flashcards />;
      break;
    case "grammar":
    case "listening":
    case "reading":
      content = <ContentLibrary kind={section} id={id} />;
      break;
    case "lessons":
      if (!id) notFound();
      content = <LessonPlayer id={id} key={id} />;
      break;
    case "quiz":
      content = (
        <QuizPage
          quizId={practiceQuizId(learningLanguage(user?.profile?.targetLanguage), ["vocabulary", "grammar", "reading", "listening"].includes(String(query.type)) ? String(query.type) : "vocabulary")}
        />
      );
      break;
    case "exams":
      content = <ExamHub attemptId={id} key={id || "catalog"} />;
      break;
    case "billing":
      content = <BillingPage key={linkedOrderId ?? "billing"} linkedOrderId={linkedOrderId} />;
      break;
    case "placement-test":
      content = <QuizPage quizId="placement" />;
      break;
    case "onboarding":
      content = <Onboarding />;
      break;
    case "speaking":
      content = <Speaking />;
      break;
    case "pronunciation":
      content = <PronunciationChart />;
      break;
    case "writing":
      content = <Writing />;
      break;
    case "dictionary":
      content = <Dictionary />;
      break;
    case "ai-tutor":
      content = <AIChat />;
      break;
    case "favorites":
      content = <Favorites />;
      break;
    case "notes":
      content = <Notes />;
      break;
    case "notifications":
      content = <Notifications />;
      break;
    case "analytics":
    case "calendar":
    case "achievements":
      content = <ProgressPages section={section} />;
      break;
    case "study-plan":
      content = <LearningRoadmap signedIn={Boolean(user)} withLanguages />;
      break;
    case "leaderboard":
      content = <Leaderboard userId={user!.id} />;
      break;
    case "profile":
    case "settings":
      content = <ProfileSettings settings={section === "settings"} />;
      break;
    case "admin":
      content = id === "subscriptions"
        ? <AdminBilling key={query.refunds === "1" ? "refunds" : "orders"} adminId={user!.id} showRefunds={query.refunds === "1"} />
        : <AdminDashboard section={id} />;
      break;
    default:
      notFound();
  }
  return (
    <AppShell
      premiumSalesOpen={premiumSalesOpen()}
      key={`${user?.id || "guest"}:${user?.profile?.targetLanguage || "en"}`}
      user={
        user
          ? {
              id: user.id,
              name: user.name,
              image: user.image,
              email: user.email,
              role: user.role,
              targetLanguage: user.profile?.targetLanguage || "en",
              premiumActive: user.subscription?.plan === "PREMIUM" && user.subscription.status === "active" && (!user.subscription.currentPeriodEnd || user.subscription.currentPeriodEnd > new Date()),
              profile: user.profile ? { level: user.profile.level } : null,
            }
          : null
      }
    >
      <Suspense fallback={<LoadingSkeleton />}>{content}</Suspense>
    </AppShell>
  );
}
