"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  BriefcaseBusiness,
  Check,
  CheckCircle2,
  Clock,
  Flag,
  GraduationCap,
  Headphones,
  Laptop,
  Layers,
  Loader2,
  LockKeyhole,
  MessageCircle,
  Mic2,
  PenLine,
  Plane,
  Presentation,
  Sparkles,
  Star,
  Trophy,
} from "lucide-react";
import { toast } from "sonner";
import { Card, Badge } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { PageHeading } from "@/components/dashboard/dashboard";
import { useData } from "@/hooks/use-data";
import { api } from "@/lib/utils";
import {
  LoadingSkeleton,
  ErrorState,
  EmptyState,
} from "@/components/ui/states";
import { MotionGrid, MotionItem } from "@/components/ui/motion";
import { Pagination } from "@/components/ui/pagination";
import type { PaginatedResponse } from "@/lib/pagination";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useLearningLanguage } from "@/components/learning/language-switcher";
import { learningLanguages } from "@/lib/languages";
import { LanguageHub } from "./language-hub";
import { LearningRoadmap } from "./learning-roadmap";
import { CourseJumpGate } from "./course-jump-gate";
export type CourseRecord = {
  id: string;
  language: string;
  title: string;
  description: string;
  level: string;
  category: string;
  duration: string;
  rating: number;
  instructor: string;
  outcomes: string[];
  color: string;
  icon: string;
  premium: boolean;
  thumbnail?: string | null;
  enrolled?: boolean;
  lessonCount?: number;
  completedLessonCount?: number;
  lessons: {
    id: string;
    title: string;
    description: string;
    order: number;
    progress?: { step: number; completed: boolean } | null;
  }[];
  _count: {
    enrollments: number;
  };
};
type CoursePage = PaginatedResponse<
  CourseRecord,
  {
    categories: string[];
    lessonCount: number;
  }
>;

export function CourseTimeline({ course }: { course: CourseRecord }) {
  const units = Array.from(
    { length: Math.ceil(course.lessons.length / 6) },
    (_, index) => course.lessons.slice(index * 6, index * 6 + 6),
  );
  const activeIndex = course.lessons.findIndex((lesson) => !lesson.progress?.completed);
  const completedCount = course.lessons.filter((l) => l.progress?.completed).length;
  const currentUnit = activeIndex < 0 ? units.length - 1 : Math.floor(activeIndex / 6);
  return (
    <div className="course-path">
      <div className="journey-progress">
        <span className="journey-trophy"><Trophy size={26} /></span>
        <div><strong>{completedCount === course.lessons.length && completedCount > 0 ? "Bạn đã chinh phục khóa học!" : "Mỗi bài học là một bước tiến"}</strong>
          <p>{completedCount}/{course.lessons.length} bài hoàn thành · {units.length} chặng học</p>
          <progress max={Math.max(1, course.lessons.length)} value={completedCount} aria-label="Tiến độ khóa học" /></div>
      </div>
      {units.map((lessons, unitIndex) => (
        <details className="path-unit journey-unit" key={`${course.id}-${unitIndex}`} open={unitIndex === currentUnit}>
          <summary className="path-unit-heading">
            <div>
              <span>CHẶNG {unitIndex + 1}</span>
              <h2>{lessons[0].title}</h2>
              <p>{lessons.length} bài học · {unitIndex === currentUnit ? "Chặng hiện tại" : "Mở để xem các bài học"}</p>
            </div>
            <Badge className="green">
              <Trophy size={12} />{" "}
              {lessons.filter((lesson) => lesson.progress?.completed).length}/
              {lessons.length}
            </Badge>
          </summary>
          <div className="path-track">
            {lessons.map((lesson, localIndex) => {
              const globalIndex = unitIndex * 6 + localIndex;
              const completed = Boolean(lesson.progress?.completed);
              const active = course.enrolled && globalIndex === activeIndex;
              const icons = [BookOpen, Headphones, Mic2, PenLine, Sparkles, Star];
              const NodeIcon = icons[localIndex % icons.length];
              const node = (
                <>
                  {active && <span className="path-start">{lesson.progress?.step ? "HỌC TIẾP" : "BẮT ĐẦU"}</span>}
                  <span className="path-node-icon">
                    {completed ? (
                      <Check size={24} />
                    ) : course.enrolled ? (
                      <NodeIcon size={25} />
                    ) : (
                      <LockKeyhole size={20} />
                    )}
                  </span>
                  <span className="path-node-copy">
                    <small>
                      BÀI {lesson.order} ·{" "}
                      {completed ? "ĐÃ XONG" : active ? "HỌC TIẾP" : course.enrolled ? "SẴN SÀNG" : "THAM GIA ĐỂ HỌC"}
                    </small>
                    <strong>{lesson.title}</strong>
                    <span>{lesson.description}</span>
                  </span>
                </>
              );
              return course.enrolled ? (
                <Link
                  href={`/lessons/${lesson.id}`}
                  className={`path-node bend-${localIndex % 3} ${completed ? "completed" : ""} ${active ? "active" : ""}`}
                  aria-label={`Bài ${lesson.order}: ${lesson.title}. ${completed ? "Đã hoàn thành" : active ? "Học tiếp" : "Chưa hoàn thành"}`}
                  key={lesson.id}
                >
                  {node}
                </Link>
              ) : (
                <div
                  className={`path-node bend-${localIndex % 3} locked`}
                  key={lesson.id}
                >
                  {node}
                </div>
              );
            })}
          </div>
          <div className="path-finish">
            <span>
              <Flag size={18} />
            </span>
            <div>
              <strong>Hoàn thành chặng</strong>
              <p>Hoàn thành {lessons.length} bài để chinh phục cột mốc này.</p>
            </div>
          </div>
        </details>
      ))}
    </div>
  );
}
export function CourseCard({ course }: { course: CourseRecord }) {
  const total = course.lessonCount ?? course.lessons.length;
  const completed = course.completedLessonCount ?? course.lessons.filter((l) => l.progress?.completed).length;
  const icons = {
    briefcase: BriefcaseBusiness,
    messages: MessageCircle,
    plane: Plane,
    laptop: Laptop,
    mic: Mic2,
    presentation: Presentation,
    trophy: Trophy,
    sparkles: Sparkles,
    headphones: Headphones,
    book: BookOpen,
  };
  const Icon = icons[course.icon as keyof typeof icons] || BookOpen;
  return (
    <Link href={`/courses/${course.id}`} className="course-card card">
      <div className={`course-cover ${course.color}`}>
        <Badge>
          {course.level} · {course.category.toUpperCase()}
        </Badge>
        {course.thumbnail ? (
          <img
            className="course-thumbnail"
            src={course.thumbnail}
            alt={course.title}
            loading="lazy"
          />
        ) : (
          <Icon size={80} strokeWidth={1} />
        )}
        <span className="cover-type">
          {course.level === "A1"
            ? "Start somewhere."
            : course.level === "A2"
              ? "Say a little more."
              : "Make it happen."}
        </span>
      </div>
      <div className="course-card-body">
        <div className="course-meta">
          <span>
            {total} bài học · {course.duration}
          </span>
          <span className="flex-row">
            <Star size={11} /> {course.rating}
          </span>
        </div>
        <h3>{course.title}</h3>
        <p>{course.description.slice(0, 112)}…</p>
        {course.enrolled && <div className="course-card-progress"><span>{completed}/{total} bài hoàn thành</span>
          <progress max={Math.max(1, total)} value={completed} aria-label={`Tiến độ ${course.title}`} /></div>}
        <span className="text-link">
          {course.enrolled ? completed === total ? "Ôn lại kiến thức" : "Tiếp tục hành trình" : "Khám phá khóa học"} <ArrowRight size={15} />
        </span>
      </div>
    </Link>
  );
}
export function Courses({ id, userId }: { id?: string; userId?: string }) {
  const language = useLearningLanguage();
  const [view, setView] = useState<"roadmap" | "catalog">("roadmap");
  if (id || (language !== "en" && language !== "zh")) return <CourseCatalog id={id} userId={userId} />;
  return <>
    <div className="journey-view-tabs" role="group" aria-label="Cách xem khóa học">
      <button type="button" aria-pressed={view === "roadmap"} onClick={() => setView("roadmap")}><Flag size={16} /> Lộ trình liên tục</button>
      <button type="button" aria-pressed={view === "catalog"} onClick={() => setView("catalog")}><BookOpen size={16} /> Thư viện khóa học</button>
    </div>
    {view === "roadmap" ? <LearningRoadmap signedIn={Boolean(userId)} withLanguages /> : <CourseCatalog userId={userId} />}
  </>;
}
function CourseCatalog({ id, userId }: { id?: string; userId?: string }) {
  const language = useLearningLanguage();
  const [q, setQ] = useState(""),
    [level, setLevel] = useState("all"),
    [category, setCategory] = useState("all"),
    [busy, setBusy] = useState(false);
  const [page, setPage] = useState(1),
    [pageSize, setPageSize] = useState(12);
  const [pageQuery, setPageQuery] = useState("");
  const debouncedQuery = useDebouncedValue(q, 300);
  const requestPage = pageQuery === debouncedQuery ? page : 1;
  const listPath = useMemo(() => {
    const params = new URLSearchParams({
      paginated: "1",
      page: String(requestPage),
      pageSize: String(pageSize),
    });
    if (debouncedQuery.trim()) params.set("q", debouncedQuery.trim());
    if (level !== "all") params.set("level", level);
    if (category !== "all") params.set("category", category);
    return `/courses?${params}`;
  }, [category, debouncedQuery, level, pageSize, requestPage]);
  const { data, loading, error, refresh } = useData<CoursePage | CourseRecord>(
    id ? `/courses/${id}` : listPath,
  );
  const router = useRouter();
  if (loading && !data) return <LoadingSkeleton />;
  if (error || !data)
    return (
      <ErrorState
        message={error || "Không tìm thấy khóa học"}
        retry={refresh}
      />
    );
  if (id && !("items" in data)) {
    const c = data;
    async function enroll() {
      if (!userId) {
        router.push(
          `/login?callbackUrl=${encodeURIComponent(`/courses/${id}`)}`,
        );
        return;
      }
      setBusy(true);
      try {
        await api(`/courses/${id}/enroll`, { method: "POST", body: "{}" });
        toast.success("Đã tham gia khóa học. Cùng bắt đầu nhé!");
        router.push(
          `/lessons/${c.lessons.find((lesson) => !lesson.progress?.completed)?.id || c.lessons[0]?.id}`,
        );
      } catch (e) {
        toast.error((e as Error).message);
      } finally {
        setBusy(false);
      }
    }
    return (
      <>
        <Link className="back-link" href="/courses">
          <ArrowLeft size={15} /> Tất cả khóa học
        </Link>
        <CourseJumpGate courseId={c.id} signedIn={Boolean(userId)} />
        <div className="course-detail-layout">
          <div>
            <Card className={`content-header course-detail-hero ${c.color}`}>
              <Badge>
                {c.level} · {c.category}
              </Badge>
              <h1>{c.title}</h1>
              <p>{c.description}</p>
              <div className="course-detail-meta">
                <span>
                  <Layers size={15} />
                  {c.lessons.length} bài học
                </span>
                <span>
                  <Clock size={15} />
                  {c.duration}
                </span>
                <span>
                  <Star size={15} />
                  {c.rating} · Nội dung mẫu
                </span>
              </div>
            </Card>
            <Card className="section-card">
              <h2>Bạn sẽ làm được gì?</h2>
              <ul className="list-clean">
                {c.outcomes.map((o) => (
                  <li key={o}>
                    <CheckCircle2 size={17} />
                    {o}
                  </li>
                ))}
              </ul>
            </Card>
            <CourseTimeline course={c} />
          </div>
          <aside>
            <Card className="section-card course-enroll-card">
              <span className="icon-box purple">
                <GraduationCap size={30} />
              </span>
              <h2>{c.premium ? "Khóa học Premium" : "Miễn phí để bắt đầu"}</h2>
              <p>Học theo nhịp của bạn, quay lại bất cứ lúc nào.</p>
              <Button
                className="w-full mt-4"
                disabled={busy || !c.lessons.length}
                onClick={enroll}
              >
                {busy ? (
                  <Loader2 size={17} className="spin" />
                ) : c.enrolled ? (
                  "Tiếp tục học"
                ) : (
                  "Tham gia khóa học"
                )}
                <ArrowRight size={16} />
              </Button>
              <hr className="divider" />
              <ul className="list-clean">
                <li><CheckCircle2 size={16} />Bài học theo chủ đề, chia chặng vừa sức</li>
                <li>
                  <CheckCircle2 size={16} />
                  Kéo thả từ và sắp xếp câu
                </li>
                <li>
                  <CheckCircle2 size={16} />
                  Lưu tiến độ tự động
                </li>
              </ul>
              <hr className="divider" />
              <p>Biên soạn bởi</p>
              <strong>{c.instructor}</strong>
            </Card>
          </aside>
        </div>
      </>
    );
  }
  if (!("items" in data))
    return (
      <ErrorState
        message="Dữ liệu khóa học không đúng định dạng."
        retry={refresh}
      />
    );
  const courses = data.items;
  return (
    <>
      <PageHeading
        title="Hôm nay, bạn muốn khám phá điều gì?"
        description="Chọn ngôn ngữ, tìm chủ đề yêu thích và bắt đầu hành trình của riêng bạn."
      >
        <Badge>
          <BookOpen size={12} /> {data.pagination.total} khóa học ·{" "}
          {data.facets.lessonCount} bài học
        </Badge>
      </PageHeading>
      <LanguageHub signedIn={Boolean(userId)} />
      <div className="course-banner learning-journey-banner">
        <div>
          <span className="eyebrow">{learningLanguages[language].native} · HÀNH TRÌNH CỦA BẠN</span>
          <h2>
            {language === "zh" ? <>Chinh phục tiếng Trung<br />theo từng cấp độ HSK.</> : <>Mở cánh cửa mới<br />với {learningLanguages[language].name.toLowerCase()}.</>}
          </h2>
          <p>{learningLanguages[language].description}</p>
        </div>
        <GraduationCap size={95} strokeWidth={1} />
      </div>
      <div className="course-levels" aria-label="Chọn cấp độ">
        {["all", ...learningLanguages[language].levels].map((value) => <button type="button" key={value}
          aria-pressed={level === value} className={level === value ? "active" : ""}
          onClick={() => { setLevel(value); setPage(1); }}>{value === "all" ? "Tất cả cấp độ" : value}</button>)}
      </div>
      <div className="toolbar">
        <input
          className="input"
          aria-label="Tìm khóa học"
          placeholder="Tìm khóa học bạn quan tâm…"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
          }}
        />
        <select
          aria-label="Lọc trình độ"
          value={level}
          onChange={(e) => {
            setLevel(e.target.value);
            setPage(1);
          }}
        >
          <option value="all">Tất cả trình độ</option>
          {learningLanguages[language].levels.map((l) => (
            <option key={l}>{l}</option>
          ))}
        </select>
        <select
          aria-label="Lọc danh mục khóa học"
          value={category}
          onChange={(e) => {
            setCategory(e.target.value);
            setPage(1);
          }}
        >
          <option value="all">Tất cả chủ đề</option>
          {data.facets.categories.map((value) => (
            <option key={value}>{value}</option>
          ))}
        </select>
      </div>
      <div aria-busy={loading} className={loading ? "course-results updating" : "course-results"}>
      {loading && <p role="status" className="field-help">Đang tìm hành trình phù hợp…</p>}
      {courses.length ? (
        <>
          <MotionGrid className="course-grid">
            {courses.map((course) => (
              <MotionItem className="motion-card-shell" key={course.id}>
                <CourseCard course={course} />
              </MotionItem>
            ))}
          </MotionGrid>
          <Pagination
            meta={data.pagination}
            pageSizes={[6, 12, 24]}
            onPageChange={(value) => {
              setPage(value);
              setPageQuery(debouncedQuery);
            }}
            onPageSizeChange={(value) => {
              setPageSize(value);
              setPage(1);
              setPageQuery(debouncedQuery);
            }}
          />
        </>
      ) : (
        <EmptyState
          title="Chưa có khóa học phù hợp"
          description={data.facets.categories.length ? "Thử một từ khóa hoặc trình độ khác nhé." : `Khóa học ${learningLanguages[language].name.toLowerCase()} đang được bổ sung. Bạn có thể chọn ngôn ngữ khác hoặc luyện giao tiếp cùng AI Tutor.`}
        />
      )}
      </div>
    </>
  );
}
