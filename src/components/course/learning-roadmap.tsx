"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, BookOpen, Check, ChevronDown, Crown, FastForward, Flag, Globe2, Headphones, Loader2, LockKeyhole, Mic2, Route, Sparkles, Star, Target, Trophy } from "lucide-react";
import { toast } from "sonner";
import { useData } from "@/hooks/use-data";
import { api } from "@/lib/utils";
import { learningLanguages } from "@/lib/languages";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { lessonPoints, type LearningRoadmap as Roadmap } from "@/lib/learning-roadmap";
import { useLearningLanguage } from "@/components/learning/language-switcher";
import { PageHeading } from "@/components/dashboard/dashboard";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ErrorState, LoadingSkeleton } from "@/components/ui/states";
import { LanguageHub } from "./language-hub";
import { JourneyMascot, JourneyChest, type MascotPose } from "./journey-mascot";
import { courseJumpDestination } from "@/lib/roadmap-course-jump";

const companionScenes: { pose: MascotPose; caption: string }[] = [
  { pose: "read", caption: "Mỗi ngày một chút!" },
  { pose: "encourage", caption: "Mây luôn cổ vũ bạn!" },
  { pose: "think", caption: "Cùng tìm câu trả lời nhé!" },
  { pose: "wink", caption: "Bạn làm được mà!" },
  { pose: "surprised", caption: "Ồ, thêm một điều mới!" },
  { pose: "celebrate", caption: "Tiến bộ từng ngày!" },
  { pose: "sleepy", caption: "Nghỉ một chút rồi học tiếp nhé!" },
  { pose: "wave", caption: "Cùng Mây khám phá tiếp nào!" },
];

export function LearningRoadmap({ signedIn, withLanguages = false }: { signedIn: boolean; withLanguages?: boolean }) {
  const language = useLearningLanguage();
  const { data, loading, error, refresh } = useData<Roadmap>("/roadmap");
  const [pointId, setPointId] = useState<string | null>(null);
  const [chosenStage, setChosenStage] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const router = useRouter();
  const restoredLesson = useRef<string | null>(null);
  const [returnedPoint, setReturnedPoint] = useState<string | null>(null);
  useEffect(() => {
    if (!data || loading) return;
    const lessonId = new URLSearchParams(window.location.search).get("lesson");
    if (!lessonId || restoredLesson.current === lessonId) return;
    for (const stage of data.stages) {
      for (const unit of stage.units) {
        const group = lessonPoints(unit.nodes).find(items => items.some(item => item.id === lessonId));
        if (!group) continue;
        const target = document.getElementById(`roadmap-point-${group[0].id}`);
        if (!target) return;
        setChosenStage(stage.id);
        setReturnedPoint(group[0].id);
        // Wait for the selected-stage styles and the route's scroll reset to settle.
        let frame = requestAnimationFrame(() => { frame = requestAnimationFrame(() => {
          restoredLesson.current = lessonId;
          target.scrollIntoView({ block: "center", behavior: "instant" });
          target.querySelector<HTMLButtonElement>(".roadmap-node")?.focus({ preventScroll: true });
        }); });
        return () => cancelAnimationFrame(frame);
      }
    }
  }, [data, loading]);
  async function start(lessonId?: string, mode: "start" | "jump" = "start") {
    if (busy) return;
    if (!signedIn) { router.push("/login?callbackUrl=%2Fstudy-plan"); return; }
    setBusy(lessonId || "next");
    try {
      const result = await api<{ href: string }>(`/roadmap/${mode}`, { method: "POST", body: JSON.stringify({ lessonId }) });
      if (lessonId) {
        const returnUrl = new URL(window.location.href);
        returnUrl.searchParams.set("lesson", lessonId);
        window.history.replaceState(window.history.state, "", returnUrl);
      }
      router.push(result.href);
    } catch (reason) { toast.error((reason as Error).message); refresh(); }
    finally { setBusy(null); }
  }
  if (loading && !data) return <LoadingSkeleton />;
  if (error || !data) return <ErrorState message={error || "Chưa thể tải lộ trình."} retry={refresh} />;
  const point = pointId ? data.stages.flatMap(stage => stage.units.flatMap(unit => lessonPoints(unit.nodes)))
    .find(group => group[0].id === pointId) : null;
  const selected = chosenStage || data.activeStageId;
  const availableStages = data.stages.filter((stage) => stage.total > 0);
  const currentStage = data.stages.find((stage) => stage.id === data.activeStageId);
  return <>
    <PageHeading title={`Từng bước giỏi ${learningLanguages[language].name.replace("Tiếng", "tiếng")}`}
      description="Mỗi điểm gồm 4 bài. Chọn một điểm để học tiếp hoặc ôn lại từng bài." />
    {withLanguages && <details className="roadmap-language-selector"><summary><Globe2 size={18} /><strong>{learningLanguages[language].name}</strong><span>Đổi ngôn ngữ học</span><ChevronDown size={16} /></summary><LanguageHub signedIn={signedIn} /></details>}
    <nav className="roadmap-levels" aria-label="Các cấp độ của lộ trình">
      {data.stages.map((stage) => <a key={stage.id} href={`#roadmap-${stage.id}`} className={selected === stage.id ? "selected" : ""}
        aria-current={selected === stage.id ? "step" : undefined} onClick={() => setChosenStage(stage.id)}>
        {stage.total > 0 && stage.completed === stage.total ? <Check size={14} /> : stage.total > 0 && stage.skipped === stage.total ? <FastForward size={14} /> : <span className={`roadmap-level-dot ${stage.color}`} />}{stage.label}
      </a>)}
    </nav>
    {!data.total ? <Card className="empty-state"><Route size={38} /><h2>Hành trình đang được chuẩn bị</h2><p>Chưa có bài học xuất bản cho ngôn ngữ này. Bạn có thể luyện cùng AI Tutor hoặc chọn một ngôn ngữ khác.</p><Button asChild><Link href="/ai-tutor">Luyện cùng AI Tutor</Link></Button></Card> :
    <div className="roadmap-layout">
      <div className="roadmap-main">
        {data.stages.map((stage, stageIndex) => {
          return <section id={`roadmap-${stage.id}`} key={stage.id} className={`roadmap-stage ${stage.color} expanded ${selected === stage.id ? "selected-stage" : ""}`}>
          <button type="button" className="roadmap-stage-heading" aria-expanded={true} aria-controls={`stage-body-${stage.id}`} onClick={() => setChosenStage(stage.id)}>
            <span className="roadmap-stage-number">{stage.total && stage.completed === stage.total ? <Check size={22} /> : stageIndex + 1}</span>
            <span><small>{stage.label} · {stage.total ? `${stage.completed}/${stage.total} bài hoàn thành${stage.skipped ? ` · ${stage.skipped} bài học vượt` : ""}` : "Đang bổ sung"}</small><strong>{stage.title}</strong><span>{stage.description}</span></span>
            <ChevronDown size={20} className="roadmap-chevron" />
          </button>
          <div id={`stage-body-${stage.id}`} className="roadmap-stage-body">
            {!stage.total && <p className="roadmap-coming-soon">Chặng này sẽ mở khi có bài học được xuất bản. Các chặng hiện có vẫn lưu đầy đủ tiến độ của bạn.</p>}
            {stage.units.map((unit, unitIndex) => {
              const points = lessonPoints(unit.nodes);
              const courseStart = unit.part === 1;
              const jump = courseStart ? courseJumpDestination(data, unit.courseId) : null;
              const sceneOffset = (stageIndex + unitIndex) * 2;
              return <div className="roadmap-unit" key={unit.id}>
              <div className="roadmap-unit-title"><span>{courseStart ? "KHÓA HỌC" : `CHẶNG ${unitIndex + 1}`}</span><h2>{unit.title}{unit.part > 1 ? ` · Phần ${unit.part}` : ""}</h2><Link href={`/courses/${unit.courseId}`}>Chi tiết khóa học <ArrowRight size={12} /></Link></div>
              {courseStart && <div className={`roadmap-course-gate ${jump ? "can-jump" : ""}`}>{jump ? <button type="button" disabled={Boolean(busy)} onClick={() => void start(jump.node.id, "jump")} aria-label={`${jump.label}: ${unit.title}`}><span className="course-gate-label">HỌC VƯỢT</span><span className="course-gate-disc"><FastForward size={27} fill="currentColor" /></span><small>{jump.label}</small></button> : <div className="course-gate-ready"><Flag size={19} /><span>{unit.nodes[0]?.state === "premium" ? "Khóa học Premium" : "Khóa học đã mở · Sẵn sàng ôn tập"}</span></div>}</div>}
              <details className="roadmap-guide"><summary><BookOpen size={16} /> Hướng dẫn chặng học <ChevronDown size={14} /></summary><p>Học từ mới, xếp câu, nghe mẫu, luyện nói và đọc hiểu trước khi hoàn thành thử thách cuối bài.</p><ul>{points.map(([node]) => <li key={node.id}>{node.description}</li>)}</ul><Link href={`/courses/${unit.courseId}`}>Xem thông tin khóa học <ArrowRight size={14} /></Link></details>
              <ol className="roadmap-track" aria-label={unit.title}>
                <JourneyTrail count={points.length} />
                {points.map((group, index) => {
                  const node = group.find(item => item.state === "current") ?? group.find(item => item.state !== "completed") ?? group[0];
                  const title = group[0].title;
                  const done = group.filter(item => item.state === "completed").length;
                  const canOpen = done > 0 || node.state === "current" || node.state === "skipped";
                  const Icon = node.state === "completed" ? Check : node.state === "skipped" ? FastForward : node.state === "premium" ? Crown : index === points.length - 1 ? Trophy : [BookOpen, Headphones, Mic2, Sparkles, Star][index % 5];
                  const label = node.state === "completed" ? "Đã hoàn thành · Ôn lại" : node.state === "skipped" ? "Đã học vượt · Ôn lại" : node.state === "current" ? node.unlockedByCheckpoint ? "Đã mở bằng học vượt" : "Bài tiếp theo" : node.state === "premium" ? "Cần Premium" : "Học bài trước hoặc chọn Học vượt ở đầu khóa";
                  const scene = companionScenes[(sceneOffset + (index === 4 ? 1 : 0)) % companionScenes.length];
                  return <li id={`roadmap-point-${group[0].id}`} key={group[0].id} className={`roadmap-stop ${node.state} ${returnedPoint === group[0].id ? "returned-point" : ""}`} style={{ "--roadmap-bend": `${[0, -58, -83, -26, 55, 80][index % 6]}px` } as React.CSSProperties} aria-current={node.state === "current" ? "step" : undefined}>
                    <div className="roadmap-stop-orbit">{node.state === "current" && <span className="roadmap-start-label">{done ? "HỌC TIẾP" : "BẮT ĐẦU"}</span>}
                      <button type="button" className="roadmap-node" disabled={Boolean(busy) || !canOpen} onClick={() => setPointId(group[0].id)} aria-label={`${title} · ${done}/${group.length} bài hoàn thành. ${label}`} title={label}>
                        {busy === node.id ? <Loader2 className="spin" size={26} /> : <Icon size={28} strokeWidth={3} />}
                        {node.state === "locked" && <span className="roadmap-node-lock"><LockKeyhole size={10} /></span>}
                      </button>
                    </div>
                    <div className="roadmap-stop-copy"><strong>{title}</strong>
                      <div className="point-meter" aria-hidden="true">
                        {group.map(item => <i key={item.id} className={item.state} />)}<b>{done}/{group.length}</b>
                      </div>
                    </div>
                    {(index === 1 || index === 4) && <div className={`roadmap-companion ${index === 1 ? "right" : "left"}`}><JourneyMascot decorative pose={node.state === "completed" ? "celebrate" : scene.pose} /><span>{node.state === "completed" ? "Giỏi lắm, bạn đã làm được!" : scene.caption}</span></div>}
                  </li>;
                })}
              </ol>
              <div className="roadmap-unit-finish"><span className="journey-chest"><JourneyChest /></span><span>{unit.nodes.every((node) => node.state === "completed") ? "Đã chinh phục chặng này!" : "Từng bài nhỏ, một bước tiến lớn."}</span></div>
            </div>; })}
          </div>
        </section>; })}
      </div>
      <aside className="roadmap-sidebar">
        <Card className="roadmap-mascot-card"><JourneyMascot pose={data.completed > 0 ? "celebrate" : "wave"} /><div><span>BẠN ĐỒNG HÀNH CỦA BẠN</span><h2>Chào bạn, mình là Cú Mây!</h2><p>Cùng mình khám phá một điều mới mỗi ngày nhé.</p></div></Card>
        <Card className="roadmap-next-card"><span className="eyebrow"><Target size={15} /> BƯỚC TIẾP THEO</span><h2>{data.current ? data.current.title : data.completed + data.skipped === data.total ? "Bạn đã đi hết hành trình!" : "Khám phá thêm bài học"}</h2><p>{data.current ? data.current.description : "Ôn lại những bài đã học hoặc khám phá thêm nội dung trong thư viện."}</p>
          {data.current && <Button className="w-full" disabled={Boolean(busy)} onClick={() => void start(data.current!.id)}>{busy ? <Loader2 size={17} className="spin" /> : <Star size={17} />} {signedIn ? "Tiếp tục hành trình" : "Đăng nhập để bắt đầu"}</Button>}
        </Card>
        <Card className="roadmap-stat-card"><span className="roadmap-trophy"><Trophy size={34} /></span><h3>Mỗi bước đều đáng tự hào</h3><strong>{data.completed}<small> / {data.total} bài đã học</small></strong>{data.skipped > 0 && <p className="roadmap-skipped-count"><FastForward size={14} /> {data.skipped} bài đã học vượt</p>}<progress max={Math.max(1, data.total)} value={data.completed + data.skipped} aria-label="Tiến độ lộ trình, gồm các bài đã học vượt" /><p>{availableStages.length} cấp độ có nội dung · {currentStage?.label || learningLanguages[language].name}</p></Card>
        {(language === "en" || language === "zh") && <Link href="/pronunciation" className="roadmap-pronunciation-card"><span className="icon-box"><Mic2 size={25} /></span><strong>{language === "zh" ? "Pinyin & thanh điệu" : "Khám phá 44 âm IPA"}</strong><span>{language === "zh" ? "Nghe, phân biệt thanh và ghép âm." : "Nghe mẫu và luyện từng nhóm âm."}</span><b>Mở bảng phát âm <ArrowRight size={16} /></b></Link>}
        {language === "zh" && <p className="field-help">Các chặng HSK hiện là bộ luyện từ vựng và câu ví dụ, không thay thế giáo trình hay kỳ thi HSK đầy đủ.</p>}
      </aside>
    </div>}
    <Dialog open={Boolean(point)} onOpenChange={open => { if (!open) setPointId(null); }}>
      {point && <DialogContent className="point-dialog">
        <JourneyMascot pose={point.every(item => item.state === "completed") ? "celebrate" : "read"} decorative />
        <DialogTitle>{point[0].title}</DialogTitle>
        <DialogDescription>{point[0].courseTitle} · Đã học {point.filter(item => item.state === "completed").length}/{point.length} bài</DialogDescription>
        {point.map((item, index) => {
          const Icon = [BookOpen, Headphones, Sparkles, Trophy][index] || Star;
          const locked = item.state === "locked" || item.state === "premium";
          return <button key={item.id} type="button" className={`point-lesson ${item.state}`} disabled={Boolean(busy) || locked}
            onClick={() => void start(item.id)}>
            <Icon size={22} />
            <span><small>Bài {index + 1} · {item.state === "completed" ? "Ôn lại" : item.state === "skipped" ? "Đã học vượt" : locked ? "Chưa mở" : "Học ngay"}</small>
              <strong>{index === 0 ? "Khám phá chủ đề" : item.title.split(" · ")[0]}</strong>
            </span>
            {busy === item.id ? <Loader2 className="spin" /> : locked ? <LockKeyhole size={16} /> : item.state === "completed" ? <Check /> : <ArrowRight />}
          </button>;
        })}
      </DialogContent>}
    </Dialog>
  </>;
}

function JourneyTrail({ count }: { count: number }) {
  const bends = [0, -58, -83, -26, 55, 80];
  let path = "M200 65";
  for (let index = 1; index < count; index++) {
    const previous = 200 + bends[(index - 1) % bends.length], next = 200 + bends[index % bends.length];
    const y = 65 + index * 150;
    path += ` C${previous} ${y - 70} ${next} ${y - 80} ${next} ${y}`;
  }
  return <li className="journey-trail-decoration" aria-hidden="true"><svg viewBox={`0 0 400 ${count * 150}`} preserveAspectRatio="none"><path className="trail-shadow" d={path} /><path className="trail-stitches" d={path} /></svg></li>;
}
