"use client";
import { createContext, useContext, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { api } from "@/lib/utils";
import { DEFAULT_LEARNING_LANGUAGE, learningLanguages, type LearningLanguage } from "@/lib/languages";
const Context = createContext<LearningLanguage>(DEFAULT_LEARNING_LANGUAGE);
export const LearningLanguageProvider = Context.Provider;
export function useLearningLanguage() {
  return useContext(Context);
}
export function useLanguageSelection() {
  const language = useLearningLanguage();
  const [busy, setBusy] = useState(false);
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  async function change(value: LearningLanguage, destination: "resume" | "catalog" = "resume") {
    if (value === language || busy || pending) return;
    setBusy(true);
    try {
      const result = await api<{ resumeHref: string }>("/learning-language", {
        method: "POST", body: JSON.stringify({ language: value }),
      });
      startTransition(() => {
        router.push(destination === "catalog" ? "/courses" : value === "en" || value === "zh" ? "/study-plan" : result.resumeHref);
        router.refresh();
      });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return { language, busy: busy || pending, change };
}
export function LanguageSwitcher() {
  const { language, busy, change } = useLanguageSelection();
  return (
    <label className="learning-language-picker">
      <span className="sr-only">Chọn ngôn ngữ học</span>
      <select
        aria-label="Chọn ngôn ngữ học"
        value={language}
        disabled={busy}
        onChange={(e) => void change(e.target.value as LearningLanguage)}
      >
        {Object.entries(learningLanguages).map(([code, item]) => (
          <option value={code} key={code}>{item.name}</option>
        ))}
      </select>
      {busy && <small role="status">Đang chuyển…</small>}
    </label>
  );
}
