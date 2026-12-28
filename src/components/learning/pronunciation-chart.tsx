"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, ArrowRight, Check, ChevronRight, Headphones, Loader2, Mic2, Play, Route, Sparkles, Trophy } from "lucide-react";
import { useData } from "@/hooks/use-data";
import { api } from "@/lib/utils";
import { pronunciationGroups, pronunciationLocale, type PronunciationGroup, type PronunciationSound } from "@/lib/pronunciation-curriculum";
import type { PublicQuiz } from "@/services/content";
import type { QuizResult } from "@/components/quiz/quiz-player";
import { useLearningLanguage } from "./language-switcher";
import { AudioButton, speak } from "./audio-player";
import { PronunciationCheck } from "./pronunciation-check";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { ErrorState, LoadingSkeleton } from "@/components/ui/states";
import { PageHeading } from "@/components/dashboard/dashboard";

type PronunciationProgress = { language: string; completedSoundIds: string[] };
export function PronunciationChart() {
  const language = useLearningLanguage();
  const groups = pronunciationGroups.filter((group) => group.language === language);
  const { data, loading, error, refresh } = useData<PronunciationProgress>(groups.length ? "/pronunciation" : null);
  const [selected, setSelected] = useState<PronunciationSound | null>(null);
  const [practice, setPractice] = useState<PublicQuiz | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [practiceError, setPracticeError] = useState("");
  const completed = new Set(data?.completedSoundIds || []);
  const locale = pronunciationLocale(language);
  async function start(group: PronunciationGroup) {
    if (busy) return;
    const first = group.sounds.findIndex((sound) => !completed.has(sound.id));
    const batch = first < 0 ? 0 : Math.floor(first / 5);
    setBusy(group.id); setPracticeError("");
    try {
      const quiz = await api<PublicQuiz>("/pronunciation/practice", { method: "POST", body: JSON.stringify({ groupId: group.id, batch }) });
      setSelected(null); setPractice(quiz);
    } catch (reason) { setPracticeError((reason as Error).message); }
    finally { setBusy(null); }
  }
  if (!groups.length) return <Card className="empty-state"><Mic2 size={38} /><h2>Bảng phát âm đang được bổ sung</h2><p>Hiện có bảng Pinyin tiếng Trung và IPA tiếng Anh. Bạn vẫn có thể luyện hội thoại ở ngôn ngữ đang chọn.</p><Button asChild><Link href="/speaking">Mở luyện nói</Link></Button></Card>;
  if (loading && !data) return <LoadingSkeleton />;
  if (error || !data) return <ErrorState message={error || "Chưa tải được tiến độ phát âm."} retry={refresh} />;
  if (practice) return <PronunciationPractice key={practice.id} quiz={practice} locale={locale} onClose={() => { setPractice(null); refresh(); }} onCompleted={refresh} />;
  const total = groups.reduce((sum, group) => sum + group.sounds.length, 0);
  const nextGroup = groups.find((group) => group.sounds.some((sound) => !completed.has(sound.id))) || groups[0];
  return <>
    <PageHeading title={language === "zh" ? "Đọc Pinyin, tự tin nói tiếng Trung" : "Làm quen từng âm tiếng Anh"}
      description={language === "zh" ? "Từ thanh điệu đến âm đầu và âm cuối. Nghe từ mẫu, tìm hiểu khẩu hình rồi luyện phân biệt." : "Khám phá 44 âm IPA qua từ mẫu, cách đặt lưỡi và bài luyện ngắn theo từng nhóm."} />
    <div className="phonetics-layout">
      <div className="phonetics-main">
        <section className={`phonetics-hero ${language === "zh" ? "chinese" : ""}`}><span className="phonetics-hero-icon"><Headphones size={40} /></span><div><span className="eyebrow">NGHE RÕ · HIỂU ÂM · LUYỆN ĐỀU</span><h2>{language === "zh" ? "Một âm tiết, nhiều điều để khám phá" : "Bắt đầu từ những âm nhỏ nhất"}</h2><p>{language === "zh" ? "4 thanh chính + thanh nhẹ · 21 thanh mẫu · 36 vận mẫu · y và w" : "12 nguyên âm đơn · 8 nguyên âm đôi · 24 phụ âm"}</p></div><Button onClick={() => void start(nextGroup)} disabled={Boolean(busy)}>{busy ? <Loader2 className="spin" size={17} /> : <Play size={17} />} {completed.size ? "Tiếp tục luyện âm" : "Bắt đầu luyện âm"}</Button></section>
        <nav className="phonetics-group-nav" aria-label="Nhóm phát âm">{groups.map((group) => <a key={group.id} href={`#${group.id}`}>{group.title.split(" · ")[0]}</a>)}</nav>
        {practiceError && <p role="alert" className="notice">{practiceError}</p>}
        {groups.map((group) => {
          const done = group.sounds.filter((sound) => completed.has(sound.id)).length;
          return <section className="phonetics-group" id={group.id} key={group.id}>
            <div className="phonetics-group-heading"><span /><h2>{group.title}</h2><span /></div><p className="phonetics-group-description">{group.description}</p>
            <div className={`phonetics-grid ${group.id === "zh-tones" ? "tone-grid" : ""}`}>
              {group.sounds.map((sound, index) => <button key={sound.id} type="button" className={`phonetics-tile ${completed.has(sound.id) ? "mastered" : ""}`}
                onClick={() => { setSelected(sound); speak(sound.example, locale, 0.8); }} aria-label={`${language === "en" ? "Âm" : group.id === "zh-tones" ? "Thanh" : "Âm"} ${sound.symbol}. Ví dụ ${sound.example}. ${completed.has(sound.id) ? "Đã trả lời đúng" : "Nghe và tìm hiểu"}`}>
                {completed.has(sound.id) && <Check className="phonetics-tile-check" size={14} />}
                <strong lang={language === "en" ? "en-fonipa" : "zh-Latn"}>{sound.symbol}</strong><small>{group.id === "zh-tones" ? index === 4 ? "thanh nhẹ" : `thanh ${index + 1}` : language === "zh" ? `${sound.example} · ${sound.reading}` : sound.example}</small>
                {sound.contour ? <svg className="tone-contour" viewBox="0 0 60 48" aria-hidden="true"><path d={sound.contour} /></svg> : <span className="phonetics-tile-progress" />}
              </button>)}
            </div>
            <div className="phonetics-group-footer"><small>{done}/{group.sounds.length} âm đã trả lời đúng</small><button type="button" className="text-link" onClick={() => void start(group)} disabled={Boolean(busy)}>{busy === group.id ? <Loader2 className="spin" size={15} /> : <Sparkles size={15} />}{done === group.sounds.length ? "Ôn lại nhóm âm" : "Luyện nhóm âm này"}<ChevronRight size={15} /></button></div>
          </section>;
        })}
        <p className="phonetics-footnote">{language === "en" ? "Phiên âm dùng mẫu Anh–Anh truyền thống; một số âm có biến thể theo vùng và người nói. Nút nghe đọc cả từ mẫu, không tổng hợp âm vị riêng lẻ." : "Nghe bằng giọng tiếng Trung phổ thông trên thiết bị. Thanh nhẹ và biến điệu trong câu có thể khác cách đọc từng âm tiết riêng."} Giọng đọc phụ thuộc trình duyệt và các giọng đã cài.</p>
        <p className="phonetics-sources">Tài liệu đối chiếu: {language === "en" ? <><a href="https://www.internationalphoneticassociation.org/content/chart" target="_blank" rel="noreferrer">International Phonetic Association</a> · <a href="https://elc.polyu.edu.hk/CiLL/ipa.aspx" target="_blank" rel="noreferrer">PolyU · IPA tiếng Anh</a></> : <a href="https://www.cheng-tsui.com/sites/default/files/huanying_1_textbook_1.pdf" target="_blank" rel="noreferrer">Cheng & Tsui · Cấu trúc âm tiết Pinyin</a>}</p>
      </div>
      <aside className="phonetics-sidebar"><Card className="phonetics-progress-card"><span className="roadmap-trophy"><Trophy size={34} /></span><h2>Âm quen, lời tự tin</h2><strong>{completed.size}<small> / {total}</small></strong><progress value={completed.size} max={total} aria-label="Số âm đã trả lời đúng" /><p>Tiến độ được lưu theo tài khoản khi bạn trả lời đúng bài luyện. Bấm nghe mẫu chưa được tính là hoàn thành.</p></Card><Card className="phonetics-howto"><h3>Một nhịp học nhỏ</h3><ol><li>Chạm một ô để nghe từ mẫu.</li><li>Đọc gợi ý khẩu hình và nghe chậm.</li><li>Làm bài luyện để nhận biết âm.</li></ol><p className="field-help">Kết quả bài luyện đánh giá nhận biết âm, không phải điểm phát âm từ bản thu.</p></Card><Link href="/study-plan" className="phonetics-roadmap-link"><RouteIcon />Trở về hành trình học<ArrowRight size={16} /></Link></aside>
    </div>
    <Dialog open={Boolean(selected)} onOpenChange={(open) => { if (!open) setSelected(null); }}><DialogContent className="phonetics-sound-dialog"><DialogTitle>{selected ? `${language === "en" ? "Âm IPA" : "Pinyin"} · ${selected.symbol}` : "Khám phá âm"}</DialogTitle><DialogDescription>Nghe từ ví dụ và luyện cách đặt môi, lưỡi.</DialogDescription>{selected && <><div className="phonetics-sound-example"><strong>{selected.example}</strong><span lang={language === "en" ? "en-fonipa" : "zh-Latn"}>{selected.reading}</span><small>{selected.meaning}</small></div><p className="phonetics-sound-hint">{selected.hint}</p><AudioButton text={selected.example} lang={locale} label="Nghe từ mẫu" /><div className="mt-4"><PronunciationCheck text={selected.example} language={language} /></div><p className="field-help">Thu âm là tùy chọn. Đối chiếu lời nhận dạng không xác nhận từng âm vị hay thanh điệu đã chuẩn.</p></>}</DialogContent></Dialog>
  </>;
}
function RouteIcon() { return <Route size={20} />; }

function PronunciationPractice({ quiz, locale, onClose, onCompleted }: { quiz: PublicQuiz; locale: string; onClose: () => void; onCompleted: () => void }) {
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [index, setIndex] = useState(0);
  const [result, setResult] = useState<QuizResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const question = quiz.questions[index];
  async function submit() {
    if (busy || Object.keys(answers).length !== quiz.questions.length) return;
    setBusy(true); setError("");
    try { const result = await api<QuizResult>("/quiz/submit", { method: "POST", body: JSON.stringify({ quizId: quiz.id, answers: quiz.questions.map((question) => ({ questionId: question.id, selected: answers[question.id] })) }) }); setResult(result); onCompleted(); }
    catch (reason) { setError((reason as Error).message); }
    finally { setBusy(false); }
  }
  return <div className="phonetics-practice"><button type="button" className="back-link" onClick={onClose} disabled={busy}><ArrowLeft size={16} /> Về bảng phát âm</button><PageHeading title={quiz.title} description="Nghe từ mẫu, nhìn câu hỏi và chọn ký hiệu phù hợp." />
    {result ? <Card className="phonetics-result"><Trophy size={48} /><h2>{result.score === result.total ? "Bạn nhận biết rất tốt!" : "Mỗi lần nghe, rõ thêm một chút"}</h2><p>{result.score}/{result.total} câu đúng · +{result.xp} XP</p><p>Các âm trả lời đúng đã được lưu vào bảng tiến độ.</p><div className="phonetics-answer-review">{result.results.map((answer) => <div key={answer.questionId}><strong>{answer.correct ? "✓" : "↻"} {answer.options[answer.correctAnswer]}</strong><p>{answer.explanation}</p></div>)}</div><Button onClick={onClose}>Tiếp tục khám phá âm <ArrowRight size={16} /></Button></Card> : <Card className="phonetics-question"><span className="eyebrow">CÂU {index + 1} / {quiz.questions.length}</span><progress max={quiz.questions.length} value={Object.keys(answers).length} aria-label="Số câu đã trả lời" /><div className="phonetics-question-audio">{question.audioText && <AudioButton text={question.audioText} lang={locale} label="Nghe từ mẫu" />}</div><h2>{question.prompt}</h2><div className="phonetics-options">{question.options.map((option, optionIndex) => <button type="button" key={option} aria-pressed={answers[question.id] === optionIndex} className={answers[question.id] === optionIndex ? "selected" : ""} onClick={() => setAnswers((current) => ({ ...current, [question.id]: optionIndex }))}>{option}{answers[question.id] === optionIndex && <Check size={18} />}</button>)}</div>{error && <p role="alert" className="notice">{error}</p>}<div className="phonetics-practice-actions"><Button variant="outline" disabled={index === 0 || busy} onClick={() => setIndex(index - 1)}>Câu trước</Button>{index < quiz.questions.length - 1 ? <Button disabled={answers[question.id] === undefined} onClick={() => setIndex(index + 1)}>Tiếp tục <ArrowRight size={16} /></Button> : <Button onClick={() => void submit()} disabled={busy || Object.keys(answers).length !== quiz.questions.length}>{busy && <Loader2 className="spin" size={16} />}Kiểm tra kết quả</Button>}</div></Card>}
  </div>;
}
