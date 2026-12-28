"use client";
import { AudioButton } from "./audio-player";
import { speechLanguage } from "@/lib/languages";
import { PronunciationCheck } from "./pronunciation-check";
import { useLearningLanguage } from "./language-switcher";

/** A separate example control; never place it inside the flashcard flip button. */
export function VocabularyExampleAudio({ example }: { example: string }) {
  const language = useLearningLanguage();
  if (!example.trim()) return null;
  return <div className="vocabulary-example-controls">
    <AudioButton text={example} lang={speechLanguage(example, language)} label="Nghe câu ví dụ" />
    <PronunciationCheck text={example} language={language} example />
  </div>;
}
