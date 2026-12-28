"use client";
import { useState } from "react";
import { ArrowRight, FastForward, Loader2, ShieldCheck } from "lucide-react";
import { api } from "@/lib/utils";
import { ROADMAP_CHECKPOINT_PASS_PERCENT } from "@/lib/roadmap-checkpoint";
import type { PublicQuiz } from "@/services/content";
import { QuizPlayer, type QuizResult } from "@/components/quiz/quiz-player";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

export type CheckpointDestination = { id: string; title: string };
export function RoadmapCheckpointDialog({ target, onClose, onUnlocked, onStart }: {
  target: CheckpointDestination; onClose: () => void; onUnlocked: () => void; onStart: (lessonId: string) => Promise<void>;
}) {
  const [quiz, setQuiz] = useState<PublicQuiz | null>(null);
  const [result, setResult] = useState<QuizResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function begin() {
    if (busy) return;
    setBusy(true); setError("");
    try { setQuiz(await api<PublicQuiz>("/roadmap/checkpoint", { method: "POST", body: JSON.stringify({ lessonId: target.id }) })); }
    catch (reason) { setError((reason as Error).message); }
    finally { setBusy(false); }
  }
  async function enter() {
    setBusy(true);
    try { await onStart(target.id); } finally { setBusy(false); }
  }
  return <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose(); }}><DialogContent className="roadmap-checkpoint-dialog">
    <DialogTitle><FastForward size={23} /> Học vượt tới chặng mới</DialogTitle>
    <DialogDescription>Điểm đến: {target.title}</DialogDescription>
    {!quiz ? <div className="roadmap-checkpoint-intro"><span className="checkpoint-hero-icon"><FastForward size={42} /></span><h2>Bạn đã biết phần kiến thức này?</h2><p>Làm bài kiểm tra ngắn để bắt đầu từ một điểm phù hợp hơn.</p><ul><li>Tối đa 10 câu từ các bài trước điểm đến, gồm những kỹ năng đang có trong thư viện.</li><li>Đạt từ <strong>{ROADMAP_CHECKPOINT_PASS_PERCENT}%</strong> để mở chặng đã chọn.</li><li>Bài bỏ qua sẽ ghi “đã học vượt”. Tiến độ bài đã học và trình độ đầu vào được giữ nguyên.</li><li>Chưa đạt? Bạn vẫn có thể học bình thường hoặc thử lại.</li></ul>{error && <p className="notice" role="alert">{error}</p>}<Button className="w-full" onClick={() => void begin()} disabled={busy}>{busy ? <Loader2 size={17} className="spin" /> : <FastForward size={17} />} Bắt đầu kiểm tra</Button></div> : <>
      <p className="checkpoint-pass-rule">Cần đúng ít nhất {ROADMAP_CHECKPOINT_PASS_PERCENT}% để học vượt. Bài kiểm tra này không cộng XP cho các bài bỏ qua.</p>
      {result?.passed && <div className="checkpoint-success" role="status"><ShieldCheck size={26} /><div><strong>Chặng mới đã được mở!</strong><p>Các bài trước đó vẫn có thể quay lại ôn tập bất cứ lúc nào.</p></div><Button onClick={() => void enter()} disabled={busy}>{busy ? <Loader2 size={16} className="spin" /> : <>Bắt đầu chặng mới <ArrowRight size={16} /></>}</Button></div>}
      <QuizPlayer quiz={quiz} returnHref="/study-plan" onReturn={onClose} onComplete={(result) => { setResult(result); if (result.passed) onUnlocked(); }} />
    </>}
  </DialogContent></Dialog>;
}
