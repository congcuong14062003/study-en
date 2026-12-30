import { toast } from "sonner";
import { speechLanguage } from "./languages";
import { quizClip, voicesFor } from "./voices";
import { dialogueCast, dialogueTurns } from "./dialogue-voices";
import { dialogueWav, seekPosition } from "./audio-timeline";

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

export type PlaybackProgress = {
  position: number; duration: number;
  status: "loading" | "playing" | "paused" | "ended" | "stopped";
};
export function speak(text: string, lang: string = speechLanguage(text), rate = 1,
  voice = selectedVoice(lang), finish?: () => void, castOverrides?: Record<string, string>,
  progress?: (state: PlaybackProgress) => void) {
  stopSpeech();
  const controller = new AbortController();
  active = controller;
  const { signal } = controller;
  const audio = player ??= new Audio();
  const turns = dialogueTurns(text);
  const cast = dialogueCast(turns, lang, castOverrides);
  const parts = turns.length ? turns.map(t => ({ text: t.text, voice: cast[t.speaker] })) : [{ text, voice }];
  let url = "";
  let paused = false;
  let ready = false;
  let wantedPosition = 0;
  let speed = rate;
  let status: PlaybackProgress["status"] = "loading";
  const duration = () => ready && Number.isFinite(audio.duration) ? audio.duration : 0;
  const notify = () => progress?.({ position: ready ? audio.currentTime : 0, duration: duration(), status });
  signal.onabort = () => {
    audio.onended = audio.onerror = audio.ontimeupdate = audio.onloadedmetadata = audio.onplaying = audio.onpause = null;
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
    if (url.startsWith("blob:")) URL.revokeObjectURL(url);
    if (active === controller) active = undefined;
    ready = false;
    status = "stopped";
    notify();
    finish?.();
  };
  function failed() {
    if (signal.aborted) return;
    controller.abort();
    toast.error("Chưa phát được âm thanh. Kiểm tra kết nối và chạm để nghe lại.");
  }
  async function load(index: number): Promise<Blob> {
    const {text, voice} = parts[index];
    const original = quizClip(text, lang, voice);
    const body = JSON.stringify({text, lang, voice: voice === "Quiz" ? "Aria" : voice});
    let blob = cache.get(original || body);
    if (!blob) {
      const response = original ? await fetch(original, {signal}) : await fetch("/api/speech/read", {
        method: "POST", headers: { "Content-Type": "application/json" }, body, signal,
      });
      if (!response.ok) throw new Error("speech unavailable");
      blob = await response.blob();
      if (signal.aborted) throw new Error("cancelled");
      if (blob.size < 500000) {
        if (cache.size >= 48) cache.delete(cache.keys().next().value!);
        cache.set(original || body, blob);
      }
    }
    return blob;
  }
  // Unlock the element during the tap, before preparing the complete timeline.
  audio.src = "data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQIAAAAAAA==";
  void audio.play().catch(() => {});
  const context = turns.length ? new AudioContext() : undefined;
  notify();
  async function prepare() {
    let blob: Blob;
    if (!context) blob = await load(0);
    else {
      try {
        const tracks: AudioBuffer[] = new Array(parts.length);
        let cursor = 0;
        // Bound requests and decoding so longer conversations do not flood the service.
        await Promise.all(Array.from({length: Math.min(3, parts.length)}, async () => {
          while (cursor < parts.length) {
            const index = cursor++;
            const item = await load(index);
            if (signal.aborted) return;
            tracks[index] = await context.decodeAudioData(await item.arrayBuffer());
          }
        }));
        if (signal.aborted) return;
        blob = dialogueWav(tracks);
      } finally { await context.close(); }
    }
    if (signal.aborted) return;
    url = URL.createObjectURL(blob);
    audio.onloadedmetadata = () => {
      ready = true;
      audio.currentTime = seekPosition(wantedPosition, duration());
      audio.playbackRate = speed;
      status = paused ? "paused" : "playing";
      notify();
    };
    audio.ontimeupdate = notify;
    audio.onplaying = () => { status = "playing"; notify(); };
    audio.onpause = () => { if (!audio.ended && ready) { status = "paused"; notify(); } };
    audio.onended = () => { status = "ended"; paused = true; notify(); finish?.(); };
    audio.onerror = failed;
    audio.src = url;
    audio.playbackRate = speed;
    audio.load();
    if (!paused) await audio.play().catch(() => { if (!paused) failed(); });
  }
  void prepare().catch(failed);
  return {
    get active() { return !signal.aborted; },
    stop: () => controller.abort(),
    pause() { paused = true; if (!signal.aborted) { audio.pause(); if (ready) status = "paused"; notify(); } },
    resume() {
      paused = false;
      if (ready && !signal.aborted) {
        if (audio.ended) audio.currentTime = 0;
        void audio.play().catch(failed);
      }
    },
    setRate(value: number) {
      if (signal.aborted || !Number.isFinite(value) || value <= 0) return;
      speed = value;
      if (ready) audio.playbackRate = speed;
    },
    seek(seconds: number) {
      if (signal.aborted) return;
      wantedPosition = seconds;
      if (ready) {
        audio.currentTime = seekPosition(seconds, duration());
        if (status === "ended") status = "paused";
        notify();
      }
    },
    skip(seconds: number) {
      if (!signal.aborted && ready) {
        this.seek(audio.currentTime + seconds);
      }
    },
  };
}
