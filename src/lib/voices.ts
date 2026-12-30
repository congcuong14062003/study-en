import clips from "./quiz-voice.json";

const names: Record<string, string[]> = {
  "en-US": ["Jenny", "Ana", "Aria", "Guy"],
  "en-GB": ["Sonia", "Hollie", "Ryan", "Oliver"],
  "zh-CN": ["Xiaoxiao", "Xiaoyi", "Yunxi"],
  "ko-KR": ["SunHi", "EmmaMultilingual", "InJoon", "AndrewMultilingual"],
  "ja-JP": ["Nanami", "EmmaMultilingual", "Keita", "AndrewMultilingual"],
  "vi-VN": ["HoaiMy", "EmmaMultilingual", "NamMinh", "AndrewMultilingual"],
  "fr-FR": ["Denise", "Henri"], "de-DE": ["Katja", "Conrad"],
  "es-ES": ["Elvira", "Alvaro"], "it-IT": ["Elsa", "Diego"],
  "pt-BR": ["Francisca", "Antonio"], "ru-RU": ["Svetlana", "Dmitry"],
  "th-TH": ["Premwadee", "Niwat"], "id-ID": ["Gadis", "Ardi"],
};
export function voicesFor(lang: string) {
  return Object.hasOwn(names, lang) ? [...new Set([...names[lang], "EmmaMultilingual", "AndrewMultilingual"])] : [];
}
export function providerVoice(lang: string, voice: string) {
  return (voice.endsWith("Multilingual") ? "en-US" : lang) + "-" + voice + "Neural";
}
export function quizClip(text: string, lang: string, voice: string) {
  if (lang !== "en-US" || voice !== "Quiz") return;
  const key = text.trim().toLowerCase().replace(/[.?]$/, "");
  if (Object.hasOwn(clips, key)) return "/quiz-voice/" + clips[key as keyof typeof clips] + ".mp3";
}
