"use client";

import { useContext, useEffect, useMemo, useState } from "react";
import type { Vocabulary } from "@prisma/client";
import {
  Check,
  CheckCircle2,
  GripVertical,
  Headphones,
  Loader2,
  Volume2,
  PenLine,
  RotateCcw,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Card, Badge } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/utils";
import { useData } from "@/hooks/use-data";
import type { GlossaryEntry } from "@/lib/reading-glossary";
import { insertSentenceToken, tokenizeSentence, type SentenceToken } from "@/lib/sentence-order";
import { languageTextUnits, speechLanguage } from "@/lib/languages";
import type { PublicQuiz } from "@/services/content";
import { AudioButton, speak } from "./audio-player";
import { InteractiveReadingText, useOptionSpeech } from "./interactive-reading-text";
import { VocabularyExampleTranslation } from "./vocabulary-example-translation";
import { LessonCheck, LessonReaction } from "./lesson-controls";
import { useLearningLanguage } from "./language-switcher";
import { HanziStrokeOrder } from "./hanzi-stroke-order";

function deterministicShuffle<T extends { id: string }>(items: T[]) {
  if (items.length < 2) return items;
  const sorted = [...items].sort((a, b) => b.id.localeCompare(a.id));
  return sorted.every((item, index) => item.id === items[index]?.id)
    ? [...sorted.slice(1), sorted[0]]
    : sorted;
}

export function WordMatch({ words, onComplete }: { words: Vocabulary[]; onComplete?: () => void }) {
  const choices = words.slice(0, 4);
  const meanings = useMemo(
    () =>
      deterministicShuffle(
        choices.map((word) => ({ id: word.id, label: word.meaning })),
      ),
    [words],
  );
  const [wordId, setWordId] = useState("");
  const [meaningId, setMeaningId] = useState("");
  const [matched, setMatched] = useState<string[]>([]);
  const [wrong, setWrong] = useState(false);

  const react = useContext(LessonReaction);
  const language = useLearningLanguage();
  function select(word: string, meaning: string) {
    if (wrong) return;
    setWordId(word);
    setMeaningId(meaning);
    if (!word || !meaning) return;
    if (word !== meaning) {
      react("retry");
      setWrong(true);
      return;
    }
    const done = matched.length + 1 === choices.length;
    setMatched([...matched, word]);
    setWordId("");
    setMeaningId("");
    react(done ? "correct" : "pair");
    if (done) onComplete?.();
  }
  useEffect(() => {
    if (!wrong) return;
    const timeout = window.setTimeout(() => {
      setWordId("");
      setMeaningId("");
      setWrong(false);
    }, 650);
    return () => window.clearTimeout(timeout);
  }, [wrong]);

  if (!choices.length) return <p>Chưa có cặp từ trong bài này. Chọn Tiếp tục để luyện xếp câu.</p>;
  return (
    <Card className="activity-card match-activity">
      <div className="match-caption"><span>{matched.length} / {choices.length} cặp</span>
        {choices.map(word => <i key={word.id} className={matched.includes(word.id) ? "done" : ""} />)}
      </div>
      <div className={`match-board ${choices.some((word) => word.language === "zh") ? "chinese-match-board" : ""} ${wrong ? "wrong" : ""}`}>
        <div>
          {choices.map((word) => (
            <button
              key={word.id}
              aria-pressed={wordId === word.id}
              lang={speechLanguage(word.word, language)}
              className={`${wordId === word.id ? "selected" : ""} ${matched.includes(word.id) ? "matched" : ""}`}
              onClick={() => {
                speak(word.word, speechLanguage(word.word, language), 0.9);
                if (!matched.includes(word.id)) select(word.id, meaningId);
              }}
            >
              {matched.includes(word.id) ? <Check size={17} /> : <Volume2 size={17} />}
              <strong>{word.word}</strong>
              {word.pinyin && <small className="match-pinyin" lang="zh-Latn">{word.pinyin}</small>}
              <small>{word.partOfSpeech}</small>
            </button>
          ))}
        </div>
        <div>
          {meanings.map((meaning) => (
            <button
              key={meaning.id}
              disabled={matched.includes(meaning.id)}
              className={`${meaningId === meaning.id ? "selected" : ""} ${matched.includes(meaning.id) ? "matched" : ""}`}
              aria-pressed={meaningId === meaning.id}
              onClick={() => {
                if (!wordId) speak(meaning.label, "vi-VN", 0.9);
                select(wordId, meaning.id);
              }}
            >
              {matched.includes(meaning.id) && <Check size={15} />}
              <span>{meaning.label}</span>
            </button>
          ))}
        </div>
      </div>
      {choices.some((word) => word.language === "zh") && (
        <div className="hanzi-lesson-words">
          <p>Cách viết các từ trong bài</p>
          <div className="flex-row">
            {choices.filter((word) => word.language === "zh").map((word) => (
              <div key={word.id}><span lang="zh-CN">{word.word}</span><HanziStrokeOrder text={word.word} pinyin={word.pinyin} language={word.language} /></div>
            ))}
          </div>
        </div>
      )}

    </Card>
  );
}

function tokenize(sentence: string): SentenceToken[] {
  return tokenizeSentence(sentence);
}

function normalize(tokens: SentenceToken[]) {
  return tokens
    .map((token) => token.value)
    .join(" ")
    .replace(/\s+([.,!?;:])/g, "$1")
    .trim()
    .toLowerCase();
}

export function SentenceBuilder({ sentence, onComplete }: { sentence: string; onComplete?: () => void }) {
  const language = useLearningLanguage();
  const react = useContext(LessonReaction);
  function pronounce(value: string) {
    if (/[\p{L}\p{N}]/u.test(value)) speak(value, speechLanguage(value, language), 0.9);
  }
  const target = useMemo(() => tokenize(sentence), [sentence]);
  const initialBank = useMemo(() => deterministicShuffle(target), [target]);
  const [bank, setBank] = useState<SentenceToken[]>(initialBank);
  const [answer, setAnswer] = useState<SentenceToken[]>([]);
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  const [result, setResult] = useState<"correct" | "wrong" | null>(null);

  useEffect(() => {
    setBank(initialBank);
    setAnswer([]);
    setResult(null);
    setDropIndex(null);
  }, [initialBank]);

  function place(id: string, targetIndex: number) {
    const token = bank.find(item => item.id === id);
    if (token) pronounce(token.value);
    react(null);
    const next = insertSentenceToken(bank, answer, id, targetIndex);
    setBank(next.bank);
    setAnswer(next.answer);
    setResult(null);
  }

  function remove(token: SentenceToken) {
    react(null);
    setAnswer((current) => current.filter((item) => item.id !== token.id));
    setBank((current) => [...current, token]);
    setResult(null);
  }

  function insertionIndex(event: React.DragEvent<HTMLDivElement>) {
    const tokens = event.currentTarget.querySelectorAll<HTMLElement>("[data-answer-index]");
    for (const element of tokens) {
      const index = Number(element.dataset.answerIndex);
      const rect = element.getBoundingClientRect();
      if (event.clientY < rect.top ||
          (event.clientY <= rect.bottom && event.clientX < rect.left + rect.width / 2))
        return index;
    }
    return answer.length;
  }

  function dropOnAnswer(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault();
    const id = event.dataTransfer.getData("text/plain");
    place(id, insertionIndex(event));
    setDropIndex(null);
  }

  function dropOnBank(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault();
    const id = event.dataTransfer.getData("text/plain");
    const token = answer.find((item) => item.id === id);
    if (token) remove(token);
    setDropIndex(null);
  }

  function reset() {
    react(null);
    setBank(initialBank);
    setAnswer([]);
    setResult(null);
    setDropIndex(null);
  }

  return (
    <Card className="activity-card sentence-activity">
      <div
        className={`sentence-dropzone ${result || ""} ${dropIndex !== null ? "drag-over" : ""}`}
        onDragOver={(event) => {
          event.preventDefault();
          event.dataTransfer.dropEffect = "move";
          const index = insertionIndex(event);
          setDropIndex((current) => current === index ? current : index);
        }}
        onDragLeave={(event) => {
          const rect = event.currentTarget.getBoundingClientRect();
          if (event.clientX < rect.left || event.clientX > rect.right ||
              event.clientY < rect.top || event.clientY > rect.bottom)
            setDropIndex(null);
        }}
        onDrop={dropOnAnswer}
      >
        {answer.length ? (
          answer.map((token, index) => (
            <button
              type="button"
              data-answer-index={index}
              className={`${dropIndex === index ? "insert-before" : ""} ${dropIndex === answer.length && index === answer.length - 1 ? "insert-after" : ""}`}
              draggable
              onDragStart={(event) => {
                event.dataTransfer.setData("text/plain", token.id);
                event.dataTransfer.effectAllowed = "move";
              }}
              onDragEnd={() => setDropIndex(null)}
              onClick={() => { pronounce(token.value); remove(token); }}
              onKeyDown={(event) => {
                if (event.key === "ArrowLeft" && index > 0) {
                  event.preventDefault();
                  place(token.id, index - 1);
                } else if (event.key === "ArrowRight" && index < answer.length - 1) {
                  event.preventDefault();
                  place(token.id, index + 2);
                }
              }}
              aria-label={`${token.value}. Bấm để bỏ khỏi câu; dùng phím mũi tên trái, phải để đổi vị trí`}
              key={token.id}
            >
              {token.value}
              <X size={12} />
            </button>
          ))
        ) : (
          <span>Thả từ vào đây hoặc bấm các từ bên dưới</span>
        )}
      </div>
      <div
        className="sentence-bank"
        onDragOver={(event) => event.preventDefault()}
        onDrop={dropOnBank}
      >
        {bank.map((token) => (
          <button
            type="button"
            draggable
            onDragStart={(event) => {
              event.dataTransfer.setData("text/plain", token.id);
              event.dataTransfer.effectAllowed = "move";
            }}
            onDragEnd={() => setDropIndex(null)}
            onClick={() => place(token.id, answer.length)}
            key={token.id}
          >
            <GripVertical size={13} />
            {token.value}
          </button>
        ))}
      </div>
      <div className="activity-actions">
        <Button variant="outline" onClick={reset}>
          <RotateCcw size={15} /> Làm lại
        </Button>
        {result !== "correct" && <LessonCheck disabled={bank.length > 0 || !answer.length} onCheck={() => {
          const correct = normalize(answer) === normalize(target);
          setResult(correct ? "correct" : "wrong");
          react(correct ? "correct" : "retry");
          if (correct) {
            speak(sentence, speechLanguage(sentence, language), 0.9);
            onComplete?.();
          }
        }} />}
      </div>
      {result === "correct" && (
        <div className="activity-success">
          <CheckCircle2 size={18} /> Chính xác! “{sentence}”
        </div>
      )}
      {result === "wrong" && (
        <div className="activity-feedback error">
          <X size={18} /> Chưa đúng thứ tự. Kéo từ để đổi chỗ, hoặc bấm để đưa
          từ về kho rồi thử lại nhé.
        </div>
      )}
    </Card>
  );
}

function wordPattern(word: string) {
  if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(word)) return new RegExp(word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "u");
  return new RegExp(`\\b${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
}
export function hasListeningGap(word: Vocabulary) {
  return wordPattern(word.word).test(word.example);
}
export function ListeningCloze({ word, words, onComplete }: { word: Vocabulary; words: Vocabulary[]; onComplete?: () => void }) {
  const [answer, setAnswer] = useState("");
  const [result, setResult] = useState<"correct" | "wrong" | null>(null);
  const react = useContext(LessonReaction);
  const language = useLearningLanguage();
  const locale = speechLanguage(word.example, language);
  const match = word.example.match(wordPattern(word.word))!;
  const start = match.index!;
  const choices = deterministicShuffle([word, ...words.filter(item => item.id !== word.id).slice(0, 3)]);
  function update(value: string) {
    setAnswer(value);
    setResult(null);
    react(null);
  }
  function check() {
    if (!answer.trim()) return;
    const correct = answer.trim().toLocaleLowerCase(locale) === word.word.toLocaleLowerCase(locale);
    setResult(correct ? "correct" : "wrong");
    react(correct ? "correct" : "retry");
    if (correct) onComplete?.();
  }
  return (
    <Card className="activity-card listen-cloze">
      <div className="listen-cloze-audio">
        <AudioButton text={word.example} lang={locale} label="Nghe câu" />
        <Button variant="outline" size="sm" onClick={() => speak(word.example, locale, 0.75)}>Nghe chậm</Button>
      </div>
      <form onSubmit={(event) => { event.preventDefault(); check(); }} className="lesson-gaps" lang={locale}>
        {word.example.slice(0, start)}
        <input value={answer} onChange={event => update(event.target.value)} aria-label="Từ còn thiếu trong câu nghe"
          autoComplete="off" autoCapitalize="off" spellCheck={false} size={Math.max(6, answer.length)} />
        {word.example.slice(start + match[0].length)}
      </form>
      <div className="sentence-bank">
        {choices.map(item => <button type="button" key={item.id} lang={locale}
          aria-pressed={answer === item.word} onClick={() => {
            speak(item.word, locale, 0.9);
            update(item.word);
          }}><Volume2 size={15} />{item.word}</button>)}
      </div>
      {result !== "correct" && <LessonCheck disabled={!answer.trim()} onCheck={check} />}
      {result === "correct" && <div className="activity-success"><CheckCircle2 size={18} /> Chính xác! {word.example}<small><VocabularyExampleTranslation word={word} /></small></div>}
      {result === "wrong" && <div className="activity-feedback error"><X size={18} /> Chưa đúng, nghe lại và thử thêm lần nữa nhé.</div>}
    </Card>
  );
}

type LessonQuestion = PublicQuiz["questions"][number];
export function ReadingQuestion({ lessonId, question, onComplete }: { lessonId: string; question: LessonQuestion; onComplete?: () => void }) {
  const { data: vocabulary, loading: vocabularyLoading } = useData<GlossaryEntry[]>("/vocabulary?glossary=1");
  const react = useContext(LessonReaction);
  const [selected, setSelected] = useState<number | null>(null);
  const speakOption = useOptionSpeech();
  const [result, setResult] = useState<{ correct: boolean; correctAnswer: number; explanation: string } | null>(null);
  const [busy, setBusy] = useState(false);
  async function check() {
    if (selected === null || busy) return;
    setBusy(true);
    try {
      const response = await api<{ correct: boolean; correctAnswer: number; explanation: string }>(`/lessons/${lessonId}/answer`, {
        method: "POST",
        body: JSON.stringify({ questionId: question.id, selected }),
      });
      setResult(response);
      react(response.correct ? "correct" : "retry");
      if (response.correct) onComplete?.();
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card className="activity-card reading-check">
      <div className="activity-heading">
        <span className="icon-box green"><CheckCircle2 size={21} /></span>
        <div><Badge className="green">5 · ĐỌC HIỂU</Badge><h2><InteractiveReadingText text={question.prompt} vocabulary={vocabulary || []} vocabularyReady={!vocabularyLoading} /></h2><p>Rê chuột hoặc chạm vào từ để nghe phát âm và xem nghĩa, rồi chọn đáp án.</p></div>
      </div>
      {question.passage && <p className="reading-check-passage"><InteractiveReadingText text={question.passage} vocabulary={vocabulary || []} vocabularyReady={!vocabularyLoading} /></p>}
      <div className="quiz-options">
        {question.options.map((option, index) => (
          <button
            type="button"
            key={index}
            className={`quiz-option ${selected === index ? "selected" : ""}`}
            disabled={busy}
            onClick={(event) => { speakOption(event, option); setSelected(index); setResult(null); react(null); }}
            aria-pressed={selected === index}
          >
            <span className="quiz-option-label">{String.fromCharCode(65 + index)}</span>
            <span className="quiz-option-text"><InteractiveReadingText text={option} vocabulary={vocabulary || []} vocabularyReady={!vocabularyLoading} insideButton /></span>
          </button>
        ))}
      </div>
      {!result?.correct && <LessonCheck disabled={selected === null} busy={busy} onCheck={check} />}
      {result && (
        <div className={result.correct ? "activity-success" : "activity-feedback error"} role="status">
          {result.correct ? <CheckCircle2 size={18} /> : <X size={18} />}
          <span>{result.correct ? "Chính xác!" : `Chưa đúng. Đáp án: ${question.options[result.correctAnswer]}.`} {result.explanation}</span>
        </div>
      )}
    </Card>
  );
}

export function MiniWriting({
  lessonId,
  prompt,
  suggestedWords,
}: {
  lessonId: string;
  prompt: string;
  suggestedWords: string[];
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const language = useLearningLanguage();
  const chinese = language === "zh";
  const wordCount = languageTextUnits(text);

  async function save() {
    setBusy(true);
    try {
      await api("/notes", {
        method: "POST",
        body: JSON.stringify({
          title: "Bài viết ngắn trong bài học",
          content: `${prompt}\n\n${text}`,
          tags: ["lesson", "writing"],
          resourceId: lessonId,
        }),
      });
      toast.success("Đã lưu bài viết vào Ghi chú");
    } catch (caught) {
      toast.error((caught as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="activity-card mini-writing">
      <div className="activity-heading">
        <span className="icon-box green">
          <PenLine size={21} />
        </span>
        <div>
          <Badge className="green">VIẾT NGẮN</Badge>
          <h2>{prompt}</h2>
          <p>
            Dùng ít nhất một từ gợi ý. Không cần hoàn hảo, chỉ cần diễn đạt được
            ý.
          </p>
        </div>
      </div>
      <div className="writing-word-bank">
        {suggestedWords.map((word) => (
          <button
            onClick={() => {
              speak(word, speechLanguage(word, language), 0.9);
              setText(current => chinese || language === "ja" ? current + word : current.trimEnd() + (current.trim() ? " " : "") + word + " ");
            }}
            key={word}
          >
            + {word}
          </button>
        ))}
      </div>
      <textarea
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder={chinese ? "Viết câu bằng chữ Hán giản thể…" : "Viết câu trả lời của bạn…"}
        maxLength={1200}
      />
      <div className="activity-actions">
        <span>{wordCount} {chinese ? "chữ Hán · mục tiêu 10+" : "từ · mục tiêu 20+"}</span>
        <Button disabled={busy || wordCount < 3} onClick={save}>
          {busy ? (
            <Loader2 size={15} className="spin" />
          ) : (
            <PenLine size={15} />
          )}{" "}
          Lưu bài viết
        </Button>
      </div>
    </Card>
  );
}
