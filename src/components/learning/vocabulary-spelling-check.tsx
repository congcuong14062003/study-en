"use client";

import { useId, useState, type FormEvent } from "react";
import { PencilLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

function normalizeSpelling(value: string) {
  return value
    .normalize("NFC")
    .trim()
    .replace(/\s+/g, " ")
    .replace(/[‘’]/g, "'")
    .toLowerCase();
}

function SpellingForm({ word }: { word: string }) {
  const inputId = useId();
  const [answer, setAnswer] = useState("");
  const [correct, setCorrect] = useState<boolean | null>(null);

  function checkAnswer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const spelling = normalizeSpelling(answer);
    if (spelling) setCorrect(spelling === normalizeSpelling(word));
  }

  return (
    <form className="spelling-check-form" onSubmit={checkAnswer}>
      <div className="field">
        <label htmlFor={inputId}>Nhập từ hoặc cụm từ tiếng Anh</label>
        <input
          className="input"
          id={inputId}
          lang="en"
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
          aria-invalid={correct === false || undefined}
          value={answer}
          onChange={(event) => {
            setAnswer(event.target.value);
            setCorrect(null);
          }}
        />
      </div>
      <Button type="submit" disabled={!answer.trim()}>
        Kiểm tra
      </Button>
      <div role="status" aria-atomic="true">
        {correct === true && <p className="success-message">Chính xác!</p>}
        {correct === false && (
          <p className="error-message">
            Chưa đúng. Cách viết đúng là <strong lang="en">{word}</strong>.
          </p>
        )}
      </div>
    </form>
  );
}

export function VocabularySpellingCheck({ word, meaning }: { word: string; meaning: string }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm" className="vocabulary-spelling-trigger">
          <PencilLine size={15} aria-hidden="true" /> Kiểm tra chính tả
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>Kiểm tra chính tả</DialogTitle>
        <DialogDescription>
          Gõ từ tiếng Anh ứng với nghĩa <strong>{meaning}</strong>.
        </DialogDescription>
        <SpellingForm key={word} word={word} />
      </DialogContent>
    </Dialog>
  );
}
