import { toast } from "sonner";
import { speechLanguage } from "./languages";
import { quizClip, voicesFor } from "./voices";
import { dialogueCast, dialogueTurns } from "./dialogue-voices";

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
  voice = selectedVoice(lang), finish?: () => void, castOverrides?: Record<string, string>) {
  stopSpeech();
  const controller = new AbortController();
  active = controller;
  const { signal } = controller;
  const audio = player ??= new Audio();
  const turns = dialogueTurns(text);
  const cast = dialogueCast(turns, lang, castOverrides);
  const parts = turns.length ? turns.map(t => ({ text: t.text, voice: cast[t.speaker] })) :
    [{ text, voice }];
  let part = 0;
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
  async function load(index: number) {
    const {text, voice} = parts[index];
    const original = quizClip(text, lang, voice);
    if (original) return original;
    const body = JSON.stringify({text, lang, voice: voice === "Quiz" ? "Aria" : voice});
    let blob = cache.get(body);
    if (!blob) {
      const response = await fetch("/api/speech/read", {
        method: "POST", headers: { "Content-Type": "application/json" }, body, signal,
      });
      if (!response.ok) throw new Error("speech unavailable");
      blob = await response.blob();
      if (signal.aborted) throw new Error("cancelled");
      if (blob.size < 500000) {
        if (cache.size >= 48) cache.delete(cache.keys().next().value!);
        cache.set(body, blob);
      }
    }
    return blob;
  }
  // Unlock once during the tap. Reuse this element across all speaking turns.
  audio.src = "data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQIAAAAAAA==";
  void audio.play().catch(() => {});
  const pending = load(0);
  // Attach rejection immediately if a prefetch fails while a turn is playing.
  const prefetch = (index: number) => load(index).then(value => ({value}), () => ({value: undefined}));
  let next: ReturnType<typeof prefetch> | undefined;
  async function start() {
    ready = false;
    const source = part === 0 ? await pending : (await next)?.value;
    if (signal.aborted) return;
    if (!source) throw new Error("speech unavailable");
    if (url.startsWith("blob:")) URL.revokeObjectURL(url);
    url = typeof source === "string" ? source : URL.createObjectURL(source);
    audio.src = url;
    audio.playbackRate = rate;
    next = part + 1 < parts.length ? prefetch(part + 1) : undefined;
    audio.onended = () => {
      if (!audio.ended || signal.aborted) return;
      if (++part < parts.length) void start().catch(failed);
      else controller.abort();
    };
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
