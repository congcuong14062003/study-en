"use client";
import { useEffect, useRef, useState } from "react";
import { Pause, Play, RotateCcw, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { speechLanguage } from "@/lib/languages";
import { useLearningLanguage } from "./language-switcher";

import { useSyncExternalStore } from "react";
import { speak, stopSpeech, chooseVoice, selectedVoice } from "@/lib/read-aloud";
import { voicesFor } from "@/lib/voices";
import { dialogueCast, dialogueTurns, voiceGender } from "@/lib/dialogue-voices";
export { speak };

function DialogueVoices({text, lang, cast, onChange}: {
  text: string; lang: string; cast: Record<string, string>;
  onChange: (cast: Record<string, string>) => void;
}) {
  const assigned = dialogueCast(dialogueTurns(text), lang, cast);
  return <span className="dialogue-voices" role="group" aria-label="Giọng từng nhân vật">
    <small>Mỗi nhân vật một giọng. Chọn giọng nam hoặc nữ phù hợp nội dung.</small>
    {Object.entries(assigned).map(([speaker, voice]) => <label key={speaker}>
      <span>{speaker}</span>
      <select aria-label={"Giọng của " + speaker} value={voice} onChange={e => onChange({...cast, [speaker]:e.target.value})}>
        {voicesFor(lang).map(name => <option key={name} value={name}
          disabled={Object.entries(assigned).some(([person, value]) => person !== speaker && value === name)}>
          {voiceGender(name)} · {name}
        </option>)}
      </select>
    </label>)}
  </span>;
}

function subscribe(update: () => void) {
  window.addEventListener("study-voice", update);
  return () => window.removeEventListener("study-voice", update);
}
export function VoiceSelect({lang}: {lang: string}) {
  const voice = useSyncExternalStore(subscribe, () => selectedVoice(lang), () => "");
  return <select className="audio-voice-select" aria-label={"Chọn giọng đọc " + lang}
    value={voice} onChange={event => chooseVoice(lang, event.target.value)}>
    {lang === "en-US" && <option value="Quiz">Quiz · Aria</option>}
    {voicesFor(lang).map(name => <option key={name}>{name}</option>)}
  </select>;
}
export function AudioButton({
  text,
  lang,
  label,
}: {
  text: string;
  lang?: string;
  label?: string;
}) {
  const language = useLearningLanguage();
  lang = lang || speechLanguage(text, language);

  const [rate, setRate] = useState(1);
  const [cast, setCast] = useState<Record<string, string>>({});
  const dialogue = dialogueTurns(text).length > 0;
  return (
    <span className="audio-button">
      <Button
        variant="ghost"
        size={label ? "sm" : "icon"}
        onClick={() => speak(text, lang, rate, undefined, undefined, cast)}
        aria-label={label || `Nghe phát âm ${text}`}
      >
        <Volume2 size={18} />
        {label}
      </Button>
      {!dialogue && <VoiceSelect lang={lang} />}
      <select
        className="audio-rate-select"
        value={rate}
        onChange={(event) => setRate(Number(event.target.value))}
        aria-label="Chọn tốc độ đọc"
        title="Chọn tốc độ đọc"
      >
        <option value={0.75}>Chậm</option>
        <option value={1}>Thường</option>
        <option value={1.25}>Nhanh</option>
      </select>
      {dialogue && <DialogueVoices text={text} lang={lang} cast={cast} onChange={value => { stopSpeech(); setCast(value); }} />}
    </span>
  );
}
export function MediaAudioPlayer({
  text,
  translation,
  title,
  audioUrl,
}: {
  text: string;
  translation?: string;
  title?: string;
  audioUrl?: string | null;
}) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [transcript, setTranscript] = useState(false),
    [translated, setTranslated] = useState(false);
  if (!audioUrl || dialogueTurns(text).length > 0)
    return <AudioPlayer text={text} translation={translation} title={title} />;
  return (
    <div className="audio-player">
      <div className="audio-player-title">
        <span className="icon-box orange">
          <Volume2 size={23} />
        </span>
        <div>
          <h3>{title || "Nghe và luyện tập"}</h3>
          <p>Bản thu âm</p>
        </div>
        <select
          aria-label="Tốc độ bản thu"
          defaultValue="1"
          onChange={(e) => {
            if (audio.current)
              audio.current.playbackRate = Number(e.target.value);
          }}
        >
          {[0.5, 0.75, 1, 1.25, 1.5].map((s) => (
            <option key={s} value={s}>
              {s}×
            </option>
          ))}
        </select>
      </div>
      <audio
        className="w-full mt-4"
        ref={audio}
        controls
        src={audioUrl}
        preload="metadata"
        onError={() =>
          toast.error(
            "Không thể tải bản thu. Hãy kiểm tra URL âm thanh hoặc xem transcript.",
          )
        }
      />
      <div className="audio-controls mt-4">
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            if (audio.current) {
              audio.current.currentTime = 0;
              void audio.current
                .play()
                .catch(() => toast.error("Chưa thể phát bản thu."));
            }
          }}
        >
          <RotateCcw size={15} /> Nghe lại
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => setTranscript(!transcript)}
        >
          {transcript ? "Ẩn transcript" : "Xem transcript"}
        </Button>
        {translation && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setTranslated(!translated)}
          >
            {translated ? "Ẩn bản dịch" : "Bản dịch"}
          </Button>
        )}
      </div>
      {transcript && (
        <div className="transcript">
          <h4>Transcript</h4>
          <p>{text}</p>
        </div>
      )}
      {translated && (
        <div className="transcript">
          <h4>Bản dịch tiếng Việt</h4>
          <p>{translation}</p>
        </div>
      )}
    </div>
  );
}
export function AudioPlayer({
  text,
  translation,
  title = "Lắng nghe và khám phá",
}: {
  text: string;
  translation?: string;
  title?: string;
}) {
  const [playing, setPlaying] = useState(false),
    [paused, setPaused] = useState(false),
    [speed, setSpeed] = useState(1),
    [transcript, setTranscript] = useState(false),
    [translated, setTranslated] = useState(false);
  const language = useLearningLanguage();
  const lang = speechLanguage(text, language);
  const [cast, setCast] = useState<Record<string, string>>({});
  const dialogue = dialogueTurns(text).length > 0;

  const current = useRef<ReturnType<typeof speak> | null>(null);
  useEffect(() => () => current.current?.stop(), [text, lang]);
  function replay() {
    current.current?.stop();
    setPlaying(false);
    setPaused(false);
  }
  function play() {
    if (playing) {
      current.current?.pause();
      setPlaying(false);
      setPaused(true);
      return;
    }
    if (paused) current.current?.resume();
    else current.current = speak(text, lang, speed, undefined, () => {
      setPlaying(false);
      setPaused(false);
    }, cast);
    setPlaying(true);
    setPaused(false);
  }
  return (
    <div className="audio-player">
      <div className="audio-player-title">
        <span className="icon-box orange">
          <Volume2 size={23} />
        </span>
        <div>
          <h3>{title}</h3>
          <p>{dialogue ? "Hội thoại · Mỗi nhân vật một giọng" : "Giọng AI"} · {lang}</p>
        </div>
        <div className="audio-player-settings">
          {!dialogue && <VoiceSelect lang={lang} />}
          <select
            aria-label="Tốc độ nghe"
            value={speed}
            onChange={(e) => {
              setSpeed(Number(e.target.value));
              replay();
            }}
          >
            {[0.5, 0.75, 1, 1.25, 1.5].map((s) => (
              <option key={s} value={s}>
                {s}×
              </option>
            ))}
          </select>
        </div>
      </div>
      {dialogue && <DialogueVoices text={text} lang={lang} cast={cast} onChange={value => { replay(); setCast(value); }} />}
      <div
        className={`audio-wave ${playing ? "playing" : ""}`}
        aria-hidden="true"
      >
        {Array.from({ length: 48 }, (_, i) => (
          <i
            key={i}
            style={{
              height: 10 + (Math.sin(i * 2.3) + 1) * 19,
              animationDelay: `${i * 0.06}s`,
            }}
          />
        ))}
      </div>
      <div className="audio-controls">
        <Button
          variant="ghost"
          size="icon"
          onClick={replay}
          aria-label="Về đầu bản nghe"
        >
          <RotateCcw size={18} />
        </Button>
        <Button
          size="icon"
          onClick={play}
          aria-label={playing ? "Tạm dừng" : "Phát bản nghe"}
        >
          {playing ? <Pause size={20} /> : <Play size={20} />}
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => setTranscript(!transcript)}
        >
          {transcript ? "Ẩn transcript" : "Xem transcript"}
        </Button>
        {translation && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setTranslated(!translated)}
          >
            {translated ? "Ẩn bản dịch" : "Bản dịch"}
          </Button>
        )}
      </div>
      {transcript && (
        <div className="transcript">
          <h4>Transcript</h4>
          <p>{text}</p>
        </div>
      )}
      {translated && (
        <div className="transcript">
          <h4>Bản dịch tiếng Việt</h4>
          <p>{translation}</p>
        </div>
      )}
    </div>
  );
}
