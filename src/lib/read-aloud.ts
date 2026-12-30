import { toast } from "sonner";
import { speechLanguage } from "./languages";
import { quizClip, voicesFor } from "./voices";

const preferences = new Map<string, string>();
export function selectedVoice(lang: string) {
  const fallback = lang === "en-US" ? "Quiz" : voicesFor(lang)[0];
  if (typeof window === "undefined") return fallback;
  let stored = preferences.get(lang);
  try { stored ??= localStorage.getItem("voice:" + lang) ?? undefined; } catch {}
  return stored && voicesFor(lang).includes(stored) ? stored : fallback;
}
export function chooseVoice(lang: string, voice: string) {
  stopSpeech();
  preferences.set(lang, voice);
  try { localStorage.setItem("voice:" + lang, voice); } catch {}
  window.dispatchEvent(new Event("study-voice"));
}

const cache = new Map<string, Blob>();
let player: HTMLAudioElement | undefined;
let active: AbortController | undefined;
export function stopSpeech() {
  active?.abort();
}

export function speak(text: string, lang: string = speechLanguage(text), rate = 1,
  voice = selectedVoice(lang), finish?: () => void) {
  stopSpeech();
  const controller = new AbortController();
  active = controller;
  const { signal } = controller;
  const audio = player ??= new Audio();
  const original = quizClip(text, lang, voice);
  const body = JSON.stringify({text, lang, voice: voice === "Quiz" ? "Aria" : voice});
  let url = "";
  let paused = false;
  let ready = false;
  signal.onabort = () => {
    audio.onended = null;
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
    if (url) URL.revokeObjectURL(url);
    active = undefined;
    finish?.();
  };
  function failed() {
    if (signal.aborted) return;
    controller.abort();
    toast.error("Chưa phát được âm thanh. Kiểm tra kết nối và chạm để nghe lại.");
  }
  async function start() {
    let blob = cache.get(body);
    if (!original && !blob) {
      // Unlock the same audio element during the tap, before waiting for the MP3.
      audio.src = "data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQIAAAAAAA==";
      void audio.play().catch(() => {});
      const response = await fetch("/api/speech/read", {
        method: "POST", headers: { "Content-Type": "application/json" }, body, signal,
      });
      if (!response.ok) throw new Error("speech unavailable");
      blob = await response.blob();
      if (signal.aborted) return;
      if (blob.size < 500000) {
        if (cache.size >= 48) cache.delete(cache.keys().next().value!);
        cache.set(body, blob);
      }
    }
    url = original || URL.createObjectURL(blob!);
    audio.src = url;
    audio.playbackRate = rate;
    audio.onended = () => { if (audio.ended) controller.abort(); };
    ready = true;
    if (!paused) await audio.play().catch(() => { if (!paused) failed(); });
  }
  void start().catch(failed);
  return {
    stop: () => controller.abort(),
    pause() { paused = true; if (!signal.aborted) audio.pause(); },
    resume() {
      paused = false;
      if (ready && !signal.aborted) void audio.play().catch(failed);
    }
  };
}
