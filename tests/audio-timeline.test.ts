import test from "node:test";
import assert from "node:assert/strict";
import { dialogueWav, seekPosition } from "../src/lib/audio-timeline";

test("dialogue WAV preserves turn order and adds a short silence on a seekable timeline", async () => {
  const track = (samples: number[]) => ({sampleRate:10, getChannelData: () => new Float32Array(samples)});
  const blob = dialogueWav([track([1, -.5]), track([.25, -1])], .2);
  const bytes = new DataView(await blob.arrayBuffer());
  assert.equal(bytes.byteLength, 44 + 6 * 2);
  assert.equal(bytes.getUint32(24, true), 10);
  assert.deepEqual(Array.from({length:6}, (_, i) => bytes.getInt16(44+i*2,true)),
    [32767, -16384, 0, 0, 8192, -32768]);
  assert.equal(seekPosition(-10,25),0);
  assert.equal(seekPosition(80,25),25);
  assert.equal(seekPosition(13.5,25),13.5);
});

test("speed and seeking retain audio, position and pause state without another TTS request", async () => {
  const { speak } = await import("../src/lib/read-aloud");
  const originals = Object.fromEntries(["Audio","window","fetch"].map(key => [key,Object.getOwnPropertyDescriptor(globalThis,key)]));
  let audio: FakeAudio;
  let requests=0;
  class FakeAudio {
    src=""; currentTime=0; duration=25; playbackRate=1; ended=false;
    onloadedmetadata?: () => void; onplaying?: () => void;
    onpause?: () => void; onended?: () => void;
    plays=0;
    constructor() { audio=this; }
    play() { this.plays++; this.onplaying?.(); return Promise.resolve(); }
    pause() { this.onpause?.(); }
    removeAttribute() { this.src=""; }
    load() { if(this.src.startsWith("blob:")) this.onloadedmetadata?.(); }
  }
  let control: ReturnType<typeof speak> | undefined;
  try {
    Object.defineProperty(globalThis,"Audio",{configurable:true,value:FakeAudio});
    Object.defineProperty(globalThis,"window",{configurable:true,value:{}});
    Object.defineProperty(globalThis,"fetch",{configurable:true,value:async () => {
      requests++; return {ok:true, blob: async () => new Blob(["sample"],{type:"audio/mpeg"})};
    }});
    control=speak("Testing timeline controls.", "en-US",1,"Aria");
    await new Promise(resolve=>setImmediate(resolve));
    const source=audio!.src;
    audio!.currentTime=13;
    control.setRate(1.5);
    assert.equal(audio!.playbackRate,1.5);
    assert.equal(audio!.currentTime,13);
    assert.equal(audio!.src,source);
    control.skip(-10);
    assert.equal(audio!.currentTime,3);
    control.pause();
    const plays=audio!.plays;
    control.seek(19);
    control.setRate(.75);
    assert.equal(audio!.plays,plays);
    assert.equal(audio!.currentTime,19);
    audio!.ended=true;
    audio!.onended?.();
    assert.equal(control.active,true);
    control.seek(2);
    audio!.ended=false;
    control.resume();
    assert.equal(audio!.currentTime,2);
    assert.equal(requests,1);
    control.stop();
    control.setRate(2);
    assert.equal(audio!.playbackRate,.75);
  } finally {
    control?.stop();
    for(const [key,value] of Object.entries(originals)) {
      if(value) Object.defineProperty(globalThis,key,value);
      else Reflect.deleteProperty(globalThis,key);
    }
  }
});
