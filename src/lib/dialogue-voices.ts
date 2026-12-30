import { voicesFor } from "./voices";

export type DialogueTurn = { speaker: string; text: string };
export function dialogueTurns(text: string): DialogueTurn[] {
  const labels = [...text.matchAll(/(?:^|(?<=[\n.!?。！？]))[ \t]*([\p{L}][\p{L}\p{M}\p{N} ()/-]{0,30})[:：][ \t]*/gmu)];
  if (labels.length < 2 || text.slice(0, labels[0].index).trim()) return [];
  const turns = labels.map((match, i) => ({
    speaker: match[1].trim(),
    text: text.slice(match.index! + match[0].length, labels[i + 1]?.index ?? text.length).trim(),
  }));
  return new Set(turns.map(t => t.speaker)).size > 1 && turns.every(t => t.text) ? turns : [];
}

// Editorial defaults for recurring fictional characters. Unspecified roles
// remain editable instead of inferring gender from occupations.
const characters: Record<string, "female" | "male"> = {
  mai: "female", lan: "female", anna: "female", emma: "female",
  ben: "male", tom: "male", minh: "male",
  woman: "female", man: "male", girl: "female", boy: "male",
  nữ: "female", nam: "male",
};
const female = new Set(["Jenny", "Ana", "Aria", "Sonia", "Hollie", "Xiaoxiao", "Xiaoyi", "SunHi", "Nanami", "HoaiMy", "EmmaMultilingual", "Denise", "Katja", "Elvira", "Elsa", "Francisca", "Svetlana", "Premwadee", "Gadis"]);
export function voiceGender(name: string) { return female.has(name) ? "Nữ" : "Nam"; }
export function dialogueCast(turns: DialogueTurn[], lang: string, overrides: Record<string, string> = {}) {
  const voices = voicesFor(lang);
  const used = new Set<string>();
  return Object.fromEntries([...new Set(turns.map(t => t.speaker))].map(speaker => {
    const known = characters[speaker.toLowerCase()] ||
      (/\((female|nữ)\)|^(woman|female|girl|nữ)(\s|$)|^(女士|女性)/i.test(speaker) ? "female" :
        /\((male|nam)\)|^(man|male|boy|nam)(\s|$)|^(男士|男性)/i.test(speaker) ? "male" : undefined);
    const preferred = voices.filter(v => !known || (voiceGender(v) === "Nữ") === (known === "female"));
    const override = overrides[speaker];
    const voice = override && voices.includes(override) ? override :
      preferred.find(v => !used.has(v)) || voices.find(v => !used.has(v)) || voices[0];
    used.add(voice);
    return [speaker, voice];
  }));
}
