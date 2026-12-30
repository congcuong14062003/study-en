import test from "node:test";
import assert from "node:assert/strict";
import { dialogueTurns, dialogueCast, voiceGender } from "../src/lib/dialogue-voices";
import { providerVoice } from "../src/lib/voices";

test("keeps repeated speakers stable for inline and multiline dialogue and strips labels", () => {
  for (const separator of ["\n", " "]) {
    const turns = dialogueTurns(["Mai: Hello!", "Ben: Hi.", "Mai: How are you?"].join(separator));
    assert.deepEqual(turns.map(t => t.speaker), ["Mai", "Ben", "Mai"]);
    assert.equal(turns[0].text, "Hello!");
    const cast = dialogueCast(turns, "en-US");
    assert.equal(voiceGender(cast.Mai), "Nữ");
    assert.equal(voiceGender(cast.Ben), "Nam");
  }
});
test("two female characters use distinct female voices in all active languages", () => {
  for (const lang of ["en-US", "en-GB", "zh-CN", "ja-JP", "ko-KR", "vi-VN"]) {
    const cast = dialogueCast(dialogueTurns("Anna: Hello!\nEmma: Hello!"), lang);
    assert.notEqual(cast.Anna, cast.Emma);
    assert.equal(voiceGender(cast.Anna), "Nữ");
    assert.equal(voiceGender(cast.Emma), "Nữ");
  }
  assert.equal(providerVoice("ko-KR", "EmmaMultilingual"), "en-US-EmmaMultilingualNeural");
});
test("unknown roles can be configured without guessing gender from occupations", () => {
  const turns = dialogueTurns("Doctor: Hello.\nPatient: Hi!");
  assert.deepEqual(dialogueCast(turns, "en-US", { Doctor: "Jenny", Patient: "Aria" }), {Doctor:"Jenny", Patient:"Aria"});
});
test("does not mistake times, URLs or ordinary narration for conversations", () => {
  for (const text of ["We meet at 10:30. Then we leave.", "Visit https://example.com.", "Note: read carefully.", "This is a normal paragraph."]) {
    assert.deepEqual(dialogueTurns(text), []);
  }
});
test("respects explicit gender labels on numbered speakers", () => {
  const cast = dialogueCast(dialogueTurns("Man 1: Hello.\nWoman 2: Hi!"), "en-US");
  assert.equal(voiceGender(cast["Man 1"]), "Nam");
  assert.equal(voiceGender(cast["Woman 2"]), "Nữ");
});
