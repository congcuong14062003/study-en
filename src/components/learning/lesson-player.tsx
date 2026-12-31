"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { stopSpeech } from "@/lib/read-aloud";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  X,
  FileText,
  GripVertical,
  Headphones,
  Loader2,
  Mic,
  NotebookPen,
  PenLine,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { useData } from "@/hooks/use-data";
import { api } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { JourneyMascot, type MascotPose } from "@/components/course/journey-mascot";
import { learningLanguage, learningLanguages } from "@/lib/languages";
import { LearningLanguageProvider } from "./language-switcher";
import { CheckSlot, LessonReaction, type Reaction } from "./lesson-controls";
import { LoadingSkeleton, ErrorState } from "@/components/ui/states";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { ReadingContent } from "./content-library";
import { VoiceSelect, MediaAudioPlayer } from "./audio-player";
import { SpeakingRecorder } from "./speaking";
import { hasListeningGap, ListeningCloze, MiniWriting, ReadingQuestion, SentenceBuilder, WordMatch } from "./lesson-activities";
import { QuizPlayer } from "@/components/quiz/quiz-player";
import { FavoriteButton } from "./favorite-button";
import type { LessonData } from "@/services/content";
function ReviewedMaterial({ previous, extra, children }: { previous?: string | null; extra?: string; children: React.ReactNode }) {
  return previous || extra ? <details className="reviewed-material">
    <summary>{previous ? `Ôn lại nội dung đã học · ${previous}` : extra}</summary>
    {children}
  </details> : <>{children}</>;
}
export function LessonPlayer({ id }: { id: string }) {
  const router = useRouter();
  const { data, loading, error, refresh } = useData<LessonData>(
    `/lessons/${id}`,
  );
  const [activity, setStep] = useState(0),
    [maxStep, setMaxStep] = useState(0),
    [activityDone, setActivityDone] = useState<Record<number, boolean>>({}),
    [busy, setBusy] = useState(false),
    [note, setNote] = useState(false),
    [noteBusy, setNoteBusy] = useState(false),
    [finished, setFinished] = useState(false);
  const drill = (data?.lesson.part ?? 1) > 1;
  const step = drill ? 5 : activity;
  const [reaction, react] = useState<Reaction>(null);
  const [slot, setSlot] = useState<HTMLDivElement | null>(null);
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    react(null);
    window.scrollTo({ top: 0, behavior: "instant" });
    return () => stopSpeech();
  }, [step]);
  const session = useRef<string | null>(null);
  useEffect(() => {
    if (data) {
      setStep(Math.min(data.progress?.step || 0, 5));
      setMaxStep(Math.min(data.progress?.step || 0, 5));
      setFinished(Boolean(data.progress?.completed));
      setActivityDone({});
    }
  }, [data]);
  useEffect(() => {
    if (!data) return;
    let active = true;
    api<{
      id: string;
    }>("/study/start", {
      method: "POST",
      body: JSON.stringify({ kind: "lesson", resourceId: id }),
    })
      .then((s) => {
        if (active) session.current = s.id;
        else
          void api("/study/finish", {
            method: "POST",
            body: JSON.stringify({ sessionId: s.id }),
            keepalive: true,
          });
      })
      .catch(() => {});
    const pagehide = () => {
      if (session.current) {
        void api("/study/finish", {
          method: "POST",
          body: JSON.stringify({ sessionId: session.current }),
          keepalive: true,
        }).catch(() => {});
        session.current = null;
      }
    };
    window.addEventListener("pagehide", pagehide);
    return () => {
      active = false;
      pagehide();
      window.removeEventListener("pagehide", pagehide);
    };
  }, [id, Boolean(data)]);
  async function next() {
    if (step < maxStep || finished) {
      setStep(step + 1);
      return;
    }
    setBusy(true);
    try {
      await api(`/lessons/${id}/progress`, {
        method: "POST",
        body: JSON.stringify({ step: step + 1 }),
      });
      setStep(step + 1);
      setMaxStep(Math.max(maxStep, step + 1));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function saveNote(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setNoteBusy(true);
    try {
      await api("/notes", {
        method: "POST",
        body: JSON.stringify({
          title: f.get("title"),
          content: f.get("content"),
          tags: ["lesson"],
          resourceId: id,
        }),
      });
      toast.success("Đã lưu ghi chú của bạn");
      setNote(false);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setNoteBusy(false);
    }
  }
  if (loading) return <LoadingSkeleton />;
  if (error || !data)
    return <ErrorState message={error || "Không có bài học"} retry={refresh} />;
  const steps = [
    { label: "Ghép từ", icon: Sparkles },
    { label: "Xếp câu", icon: GripVertical },
    { label: "Nghe", icon: Headphones },
    { label: "Nói", icon: Mic },
    { label: "Đọc & viết", icon: BookOpen },
    { label: "Thử thách", icon: PenLine },
  ];
  async function continueRoadmap() {
    if (busy) return;
    setBusy(true);
    try {
      const result = await api<{ href: string }>("/roadmap/start", { method: "POST", body: "{}" });
      router.push(result.href);
    } catch (reason) { toast.error((reason as Error).message); }
    finally { setBusy(false); }
  }
  const sentence =
    data.grammar?.examples[0] ||
    data.words[0]?.example ||
    (data.lesson.course.language === "zh" ? "我每天学习中文。" : "I practise English every day.");
  const listenWord = data.words.find(hasListeningGap);
  const readingQuestion = data.quiz.questions.find((question) => question.skill === "reading");
  const skippable = step === 2 || step === 4;
  const canAdvance = finished || step < maxStep || (
    step === 0 ? !data.words.length || Boolean(activityDone[0]) :
    step === 1 ? Boolean(activityDone[1]) :
    step === 2 ? !listenWord || Boolean(activityDone[2]) :
    step === 4 ? !readingQuestion || Boolean(activityDone[4]) : true
  );
  const language = learningLanguage(data.lesson.course.language);
  const point = data.lesson.course.lessons.filter(item => item.order === data.lesson.order);
  const part = data.lesson.part;
  const checkInFooter = !canAdvance && [1, 2, 4].includes(step);
  const poses: MascotPose[] = ["wave", "think", "wink", "encourage", "read", "think"];
  const prompts = [
    "Ghép từ với nghĩa tương ứng",
    "Sắp xếp các từ thành câu",
    listenWord ? "Điền vào chỗ trống" : "Nghe và đọc theo",
    "Đọc to câu mẫu",
    "Đọc và trả lời câu hỏi",
    drill ? data.lesson.title.split(" · ")[0] : "Thử thách cuối bài",
  ];
  const tips = [
    "Chạm vào từ để nghe, rồi chọn nghĩa tiếng Việt.",
    "Chọn từng từ để nghe. Kéo thả để đổi vị trí.",
    listenWord ? "Nghe câu rồi chọn hoặc gõ từ còn thiếu." : "Thử nghe lần đầu mà chưa xem lời thoại nhé!",
    "Nghe Mây đọc mẫu rồi đến lượt bạn nhé!",
    "Chạm vào từ để nghe cách đọc và xem nghĩa.",
    drill ? data.lesson.description : "Cùng Mây ôn lại những gì vừa học nhé!",
  ];
  const pose = reaction === "correct" ? "celebrate" : reaction === "retry" ? "surprised" : reaction === "pair" ? "encourage" : poses[step];
  const tip = reaction === "correct" ? "Tuyệt lắm! Bạn làm được rồi!" : reaction === "retry" ? "Gần đúng rồi, mình thử lại nhé!" : reaction === "pair" ? "Đúng rồi! Tìm cặp tiếp theo nào!" : tips[step];
  return (
    <LearningLanguageProvider value={language}>
    <LessonReaction.Provider value={react}>
    <CheckSlot.Provider value={checkInFooter ? slot : null}>
      <header className="lesson-bar">
        <Link className="lesson-close" href={`/study-plan?lesson=${encodeURIComponent(id)}`} aria-label="Thoát về bài vừa học trên lộ trình"><X size={23} /></Link>
        <div className="lesson-meter" role="progressbar" aria-label="Vị trí trong điểm học" aria-valuemin={1} aria-valuemax={point.length}
          aria-valuenow={part}>
          {point.map(item => <span key={item.id} className={item.part < part || (finished && item.part === part) ? "filled" : item.part === part ? "now" : ""} />)}
        </div>
        <span className="lesson-count">Bài {part}/{point.length}</span>
        <FavoriteButton type="lesson" id={id} title={data.lesson.title} href={`/lessons/${id}`} />
        <Button variant="ghost" size="icon" aria-label="Ghi chú" title="Ghi chú" onClick={() => setNote(true)}>
          <NotebookPen size={19} />
        </Button>
      </header>
      <div className="lesson-stage">
        <details className="lesson-menu" ref={menu}>
          <summary><span>{learningLanguages[language].name} · Điểm {data.lesson.order}</span>
            <strong>{point[0]?.title}</strong><ChevronDown size={16} /></summary>
          <div>
            <Link href={`/courses/${data.lesson.courseId}`}>{data.lesson.course.title}</Link>
            <p>{data.lesson.description}</p>
            {!drill && <nav aria-label="Các phần bài học">
              {steps.map(({ label, icon: Icon }, i) => (
                <button key={label} disabled={busy || i > maxStep} aria-current={i === step ? "step" : undefined}
                  onClick={() => { setStep(i); if (menu.current) menu.current.open = false; }}>
                  {finished || i < maxStep ? <Check size={16} /> : <Icon size={16} />}{label}
                </button>
              ))}
            </nav>}
          </div>
        </details>
        <div className="lesson-voices">Giọng AI <VoiceSelect lang={learningLanguages[language].speech} /> <span>Việt</span><VoiceSelect lang="vi-VN" /></div>
        <div className={`lesson-coach ${reaction || ""}`}>
          <JourneyMascot key={pose} pose={pose} />
          <div><h1>{prompts[step]}</h1><p role="status">{tip}</p></div>
        </div>
      <div className="lesson-tasks" key={step}>
        {step === 0 && (
          <div className="content-narrow">
            <WordMatch words={data.words} onComplete={() => setActivityDone((current) => ({ ...current, 0: true }))} />
            {data.grammar && (
              <details className="lesson-hint"><summary><FileText size={16} /> Cấu trúc trong bài · {data.grammar.title}<ChevronDown size={16} /></summary>
              <Card className="grammar-bridge">
                <div>
                  <p>{data.grammar.description}</p>
                </div>
                <div className="grammar-bridge-formula">
                  {data.grammar.structure.slice(0, 2).map((item) => (
                    <code key={item}>{item}</code>
                  ))}
                </div>
              </Card></details>
            )}
          </div>
        )}
        {step === 1 && (
          <div className="content-narrow">
            <SentenceBuilder sentence={sentence} onComplete={() => setActivityDone((current) => ({ ...current, 1: true }))} />
          </div>
        )}
        {step === 2 && (
          <div className="content-narrow">
            {listenWord && (
              <ListeningCloze word={listenWord} words={data.words} onComplete={() => setActivityDone((current) => ({ ...current, 2: true }))} />
            )}
            {data.listening ? (
              <ReviewedMaterial previous={data.reviewedMaterial.listening} extra={listenWord ? "Nghe thêm · " + data.listening.title : undefined}>
              <Card className="section-card lesson-skill-card">
                <div className="skill-tip">
                  <Headphones size={18} />
                  <span>
                    Nghe lần đầu không xem lời thoại. Lần hai mở transcript và
                    đọc theo.
                  </span>
                </div>
                <MediaAudioPlayer
                  audioUrl={data.listening.audioUrl}
                  text={data.listening.transcript}
                  translation={data.listening.translation}
                  title={data.listening.title}
                />
                {data.listening.pinyin && <p className="pinyin-support" lang="zh-Latn">Pinyin: {data.listening.pinyin}</p>}
              </Card>
              </ReviewedMaterial>
            ) : !listenWord && (
              <Card className="activity-card activity-empty">
                <Headphones size={35} />
                <h2>Bài này chưa có đoạn nghe riêng</h2>
                <p>Bạn có thể để phần này lại và chuyển sang luyện nói.</p>
              </Card>
            )}
          </div>
        )}
        {step === 3 && (
          <div className="content-narrow">
            <SpeakingRecorder key={sentence} text={sentence} language={data.lesson.course.language} />
            {data.lesson.course.language === "zh" && data.grammar?.notes && <p className="pinyin-support">{data.grammar.notes}</p>}
          </div>
        )}
        {step === 4 && (
          <div className="content-narrow">
            {data.reading && (
              <ReviewedMaterial previous={data.reviewedMaterial.reading}>
                <h2 className="mb-4">{data.reading.title}</h2>
                <ReadingContent article={data.reading} />
              </ReviewedMaterial>
            )}
            {readingQuestion && (
              <ReadingQuestion lessonId={id} question={readingQuestion} onComplete={() => setActivityDone((current) => ({ ...current, 4: true }))} />
            )}
            <MiniWriting
              lessonId={id}
              prompt={`Viết 2–3 câu liên quan đến “${data.lesson.title}”.`}
              suggestedWords={data.words.slice(0, 4).map((word) => word.word)}
            />
          </div>
        )}
        {step === 5 && (
          <div className="content-narrow">
            <QuizPlayer
              quiz={data.quiz}
              returnHref="/study-plan"
              onComplete={async (result) => {
                setFinished(result.passed || Boolean(data.progress?.completed));
                react(result.passed ? "correct" : "retry");
                if (session.current) {
                  await api("/study/finish", {
                    method: "POST",
                    body: JSON.stringify({ sessionId: session.current }),
                  }).catch(() => {});
                  session.current = null;
                }
              }}
            />
          </div>
        )}
      </div>
      </div>
      <footer className={`lesson-dock ${reaction || ""}`}><div>
        {drill ? <Button variant="outline" asChild><Link href="/study-plan"><ArrowLeft size={15} /> Lộ trình</Link></Button> : <Button
          variant="outline"
          disabled={busy || step === 0}
          aria-label="Phần trước"
          onClick={() => setStep(step - 1)}
        >
          <ArrowLeft size={15} /> <span>Phần trước</span>
        </Button>}
        <span>
          {finished ? "Đã hoàn thành bài học" : drill ? data.lesson.title.split(" · ")[0] : `${step + 1}/6 · ${steps[step].label}`}
        </span>
        {step < 5 ? (
          <div className="lesson-next-actions">
            {skippable && (
              <Button variant="ghost" onClick={next} disabled={busy}>
                {step === 2 ? "Không nghe được" : "Để sau"}
              </Button>
            )}
            {checkInFooter ? <div className="lesson-check-slot" ref={setSlot} /> : <Button onClick={next} disabled={busy || !canAdvance}>
              {busy ? (
                <Loader2 className="spin" size={16} />
              ) : step === 3 ? (
                "Đã luyện xong"
              ) : (
                "Tiếp tục"
              )}
              <ArrowRight size={16} />
            </Button>}
          </div>
        ) : finished ? (
          <Button disabled={busy} onClick={() => void continueRoadmap()}>
            {busy ? <Loader2 className="spin" size={16} /> : <>Tiếp tục hành trình <ArrowRight size={16} /></>}
          </Button>
        ) : drill ? null : (
          <Button variant="secondary" asChild>
            <Link href="/study-plan">Về bản đồ học</Link>
          </Button>
        )}
      </div></footer>
      <Dialog open={note} onOpenChange={setNote}>
        <DialogContent>
          <DialogTitle>Lưu một điều đáng nhớ</DialogTitle>
          <DialogDescription>
            Ghi chú này sẽ được lưu trong Góc của bạn.
          </DialogDescription>
          <form onSubmit={saveNote}>
            <div className="field">
              <label htmlFor="note-title">Tiêu đề</label>
              <input
                id="note-title"
                className="input"
                name="title"
                defaultValue={data.lesson.title}
                required
                maxLength={120}
              />
            </div>
            <div className="field">
              <label htmlFor="note-content">Nội dung</label>
              <textarea
                id="note-content"
                name="content"
                required
                maxLength={12000}
                placeholder="Một cấu trúc mới, một ví dụ hay…"
              />
            </div>
            <Button type="submit" disabled={noteBusy}>
              {noteBusy ? "Đang lưu…" : "Lưu ghi chú"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </CheckSlot.Provider>
    </LessonReaction.Provider>
    </LearningLanguageProvider>
  );
}
