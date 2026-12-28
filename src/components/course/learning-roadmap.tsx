"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, BookOpen, Check, ChevronDown, Crown, FastForward, Flag, Globe2, Headphones, Loader2, LockKeyhole, Mic2, Route, Sparkles, Star, Target, Trophy } from "lucide-react";
import { toast } from "sonner";
import { useData } from "@/hooks/use-data";
import { api } from "@/lib/utils";
import { learningLanguages } from "@/lib/languages";
import type { LearningRoadmap as Roadmap } from "@/lib/learning-roadmap";
import { useLearningLanguage } from "@/components/learning/language-switcher";
import { PageHeading } from "@/components/dashboard/dashboard";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ErrorState, LoadingSkeleton } from "@/components/ui/states";
import { LanguageHub } from "./language-hub";
import { RoadmapCheckpointDialog, type CheckpointDestination } from "./roadmap-checkpoint-dialog";

export function LearningRoadmap({ signedIn, withLanguages = false }: { signedIn: boolean; withLanguages?: boolean }) {
  const language = useLearningLanguage();
  const { data, loading, error, refresh } = useData<Roadmap>("/roadmap");
  const [chosenStage, setChosenStage] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [checkpoint, setCheckpoint] = useState<CheckpointDestination | null>(null);
  const router = useRouter();
  function requestCheckpoint(target: CheckpointDestination) {
    if (!signedIn) { router.push("/login?callbackUrl=%2Fstudy-plan"); return; }
    setCheckpoint(target);
  }
  async function start(lessonId?: string) {
    if (busy) return;
    if (!signedIn) { router.push("/login?callbackUrl=%2Fstudy-plan"); return; }
    setBusy(lessonId || "next");
    try {
      const result = await api<{ href: string }>("/roadmap/start", { method: "POST", body: JSON.stringify({ lessonId }) });
      router.push(result.href);
    } catch (reason) { toast.error((reason as Error).message); refresh(); }
    finally { setBusy(null); }
  }
  if (loading && !data) return <LoadingSkeleton />;
  if (error || !data) return <ErrorState message={error || "Chưa thể tải lộ trình."} retry={refresh} />;
  const selected = chosenStage || data.activeStageId;
  const availableStages = data.stages.filter((stage) => stage.total > 0);
  const currentStage = data.stages.find((stage) => stage.id === data.activeStageId);
  return <>
    <PageHeading title={`Từng bước giỏi ${learningLanguages[language].name.replace("Tiếng", "tiếng")}`}
      description="Học từng bước từ nền tảng đến nâng cao, hoặc kiểm tra học vượt để bắt đầu ở chặng phù hợp." />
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
          const stageTarget = stage.units.flatMap((unit) => unit.nodes).find((node) => node.state !== "premium");
          return <section id={`roadmap-${stage.id}`} key={stage.id} className={`roadmap-stage ${stage.color} ${selected === stage.id ? "expanded" : ""}`}>
          <button type="button" className="roadmap-stage-heading" aria-expanded={selected === stage.id} aria-controls={`stage-body-${stage.id}`} onClick={() => setChosenStage(selected === stage.id ? "closed" : stage.id)}>
            <span className="roadmap-stage-number">{stage.total && stage.completed === stage.total ? <Check size={22} /> : stageIndex + 1}</span>
            <span><small>{stage.label} · {stage.total ? `${stage.completed}/${stage.total} bài hoàn thành${stage.skipped ? ` · ${stage.skipped} bài học vượt` : ""}` : "Đang bổ sung"}</small><strong>{stage.title}</strong><span>{stage.description}</span></span>
            <ChevronDown size={20} className="roadmap-chevron" />
          </button>
          {selected === stage.id && <div id={`stage-body-${stage.id}`} className="roadmap-stage-body">
            {!stage.total && <p className="roadmap-coming-soon">Chặng này sẽ mở khi có bài học được xuất bản. Các chặng hiện có vẫn lưu đầy đủ tiến độ của bạn.</p>}
            <CheckpointOffer target={stageTarget} disabled={Boolean(busy)} onRequest={requestCheckpoint} />
            {stage.units.map((unit, unitIndex) => <div className="roadmap-unit" key={unit.id}>
              <div className="roadmap-unit-title"><span>CHẶNG {unitIndex + 1}</span><h2>{unit.title}{unit.part > 1 ? ` · Phần ${unit.part}` : ""}</h2></div>
              {unit.nodes[0]?.id !== stageTarget?.id && <CheckpointOffer target={unit.nodes[0]} disabled={Boolean(busy)} onRequest={requestCheckpoint} />}
              <details className="roadmap-guide"><summary><BookOpen size={16} /> Hướng dẫn chặng học <ChevronDown size={14} /></summary><p>Học từ mới, xếp câu, nghe mẫu, luyện nói và đọc hiểu trước khi hoàn thành thử thách cuối bài.</p><ul>{unit.nodes.map((node) => <li key={node.id}>{node.description}</li>)}</ul><Link href={`/courses/${unit.courseId}`}>Xem thông tin khóa học <ArrowRight size={14} /></Link></details>
              <ol className="roadmap-track" aria-label={unit.title}>
                {unit.nodes.map((node, index) => {
                  const Icon = node.state === "completed" ? Check : node.state === "skipped" ? FastForward : node.state === "premium" ? Crown : node.state === "locked" ? LockKeyhole : index === unit.nodes.length - 1 ? Trophy : [Star, BookOpen, Headphones, Mic2, Sparkles][index % 5];
                  const label = node.state === "completed" ? "Đã hoàn thành · Ôn lại" : node.state === "skipped" ? "Đã học vượt · Ôn lại" : node.state === "current" ? node.unlockedByCheckpoint ? "Đã mở bằng kiểm tra học vượt" : "Bài tiếp theo" : node.state === "premium" ? "Cần Premium" : "Học bài trước hoặc kiểm tra học vượt ở đầu chặng";
                  return <li key={node.id} className={`roadmap-stop ${node.state}`} style={{ "--roadmap-bend": `${[0, -42, -68, -22, 38, 65][index % 6]}px` } as React.CSSProperties} aria-current={node.state === "current" ? "step" : undefined}>
                    <div className="roadmap-stop-orbit">{node.state === "current" && <span className="roadmap-start-label">BẮT ĐẦU</span>}
                      <button type="button" className="roadmap-node" disabled={Boolean(busy) || node.state === "locked" || node.state === "premium"} onClick={() => void start(node.id)} aria-label={`Bài ${node.position}: ${node.title}. ${label}`} title={label}>
                        {busy === node.id ? <Loader2 className="spin" size={26} /> : <Icon size={28} strokeWidth={3} />}
                      </button>
                    </div>
                    <div className="roadmap-stop-copy"><small>BÀI {node.position} · {label}</small><strong>{node.title}</strong><span>{node.description}</span></div>
                  </li>;
                })}
              </ol>
              <div className="roadmap-unit-finish"><Flag size={18} /><span>{unit.nodes.every((node) => node.state === "completed") ? "Đã chinh phục chặng này!" : "Từng bài nhỏ, một bước tiến lớn."}</span></div>
            </div>)}
          </div>}
        </section>; })}
      </div>
      <aside className="roadmap-sidebar">
        <Card className="roadmap-next-card"><span className="eyebrow"><Target size={15} /> BƯỚC TIẾP THEO</span><h2>{data.current ? data.current.title : data.completed + data.skipped === data.total ? "Bạn đã đi hết hành trình!" : "Khám phá thêm bài học"}</h2><p>{data.current ? data.current.description : "Ôn lại những bài đã học hoặc khám phá thêm nội dung trong thư viện."}</p>
          {data.current && <Button className="w-full" disabled={Boolean(busy)} onClick={() => void start(data.current!.id)}>{busy ? <Loader2 size={17} className="spin" /> : <Star size={17} />} {signedIn ? "Tiếp tục hành trình" : "Đăng nhập để bắt đầu"}</Button>}
        </Card>
        <Card className="roadmap-stat-card"><span className="roadmap-trophy"><Trophy size={34} /></span><h3>Mỗi bước đều đáng tự hào</h3><strong>{data.completed}<small> / {data.total} bài đã học</small></strong>{data.skipped > 0 && <p className="roadmap-skipped-count"><FastForward size={14} /> {data.skipped} bài đã học vượt</p>}<progress max={Math.max(1, data.total)} value={data.completed + data.skipped} aria-label="Tiến độ lộ trình, gồm các bài đã học vượt" /><p>{availableStages.length} cấp độ có nội dung · {currentStage?.label || learningLanguages[language].name}</p></Card>
        {(language === "en" || language === "zh") && <Link href="/pronunciation" className="roadmap-pronunciation-card"><span className="icon-box"><Mic2 size={25} /></span><strong>{language === "zh" ? "Pinyin & thanh điệu" : "Khám phá 44 âm IPA"}</strong><span>{language === "zh" ? "Nghe, phân biệt thanh và ghép âm." : "Nghe mẫu và luyện từng nhóm âm."}</span><b>Mở bảng phát âm <ArrowRight size={16} /></b></Link>}
        {language === "zh" && <p className="field-help">Các chặng HSK hiện là bộ luyện từ vựng và câu ví dụ, không thay thế giáo trình hay kỳ thi HSK đầy đủ.</p>}
      </aside>
    </div>}
    {checkpoint && <RoadmapCheckpointDialog key={checkpoint.id} target={checkpoint} onClose={() => setCheckpoint(null)} onUnlocked={refresh} onStart={start} />}
  </>;
}

function CheckpointOffer({ target, disabled, onRequest }: { target?: { id: string; title: string; state: string }; disabled: boolean; onRequest: (target: CheckpointDestination) => void }) {
  if (!target || target.state !== "locked") return null;
  return <div className="roadmap-checkpoint-offer"><span className="checkpoint-offer-icon"><FastForward size={22} /></span><div><strong>Đã sẵn sàng cho chặng này?</strong><p>Kiểm tra kiến thức, đạt 80% để mở chặng mới.</p></div><Button variant="outline" size="sm" disabled={disabled} onClick={() => onRequest(target)}><FastForward size={15} /> Học vượt tới đây</Button></div>;
}
