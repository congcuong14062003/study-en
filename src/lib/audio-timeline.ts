export type AudioTrack = { sampleRate: number; getChannelData(channel: number): Float32Array };

/** Join decoded speech as mono PCM so every browser can seek one continuous file. */
export function dialogueWav(tracks: AudioTrack[], pauseSeconds = .15) {
  if (!tracks.length) throw new Error("Empty audio");
  const sampleRate = tracks[0].sampleRate;
  if (tracks.some(t => t.sampleRate !== sampleRate)) throw new Error("Mismatched sample rates");
  const gap = Math.round(sampleRate * pauseSeconds);
  const length = tracks.reduce((n, t) => n + t.getChannelData(0).length, 0) + gap * (tracks.length - 1);
  const buffer = new ArrayBuffer(44 + length * 2);
  const view = new DataView(buffer);
  const ascii = (offset: number, text: string) => [...text].forEach((c, i) => view.setUint8(offset + i, c.charCodeAt(0)));
  ascii(0, "RIFF"); view.setUint32(4, 36 + length * 2, true);
  ascii(8, "WAVE"); ascii(12, "fmt "); view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true); view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  ascii(36, "data"); view.setUint32(40, length * 2, true);
  let offset = 44;
  tracks.forEach((track, i) => {
    for (const sample of track.getChannelData(0)) {
      const bounded = Math.max(-1, Math.min(1, sample));
      view.setInt16(offset, Math.round(bounded * (bounded < 0 ? 32768 : 32767)), true);
      offset += 2;
    }
    if (i + 1 < tracks.length) offset += gap * 2;
  });
  return new Blob([buffer], { type: "audio/wav" });
}

export function seekPosition(seconds: number, duration: number) {
  return Math.max(0, Math.min(Number.isFinite(seconds) ? seconds : 0, duration));
}
