export type PronunciationSound = { id: string; symbol: string; example: string; reading: string; meaning: string; hint: string; focus?: string; contour?: string };
export type PronunciationGroup = { id: string; language: "en" | "zh"; title: string; description: string; sounds: PronunciationSound[] };
type SoundRow = [symbol: string, example: string, reading: string, meaning: string, hint: string, focus?: string];
// Stable row positions form persisted question IDs. Append new rows; keep existing positions.
function group(id: string, language: "en" | "zh", title: string, description: string, rows: SoundRow[]): PronunciationGroup {
  return { id, language, title, description, sounds: rows.map(([symbol, example, reading, meaning, hint, focus], index) => ({ id: `${id}-${index + 1}`, symbol, example, reading, meaning, hint, focus })) };
}
export const pronunciationGroups: PronunciationGroup[] = [
  group("zh-tones", "zh", "Thanh điệu", "Bốn thanh chính và thanh nhẹ. Đường nét minh họa cao độ, không phải bản đo giọng nói.", [
    ["mā", "妈", "mā", "mẹ", "Thanh 1: giữ giọng cao và đều."],
    ["má", "麻", "má", "cây gai; tê", "Thanh 2: đi từ vừa lên cao."],
    ["mǎ", "马", "mǎ", "ngựa", "Thanh 3: xuống thấp rồi lên khi đọc riêng; trong lời nói thường chỉ đọc phần thấp."],
    ["mà", "骂", "mà", "mắng", "Thanh 4: từ cao hạ nhanh xuống thấp."],
    ["ma", "吗", "ma", "trợ từ nghi vấn", "Thanh nhẹ: ngắn, nhẹ; cao độ phụ thuộc âm tiết đứng trước."],
  ]),
  group("zh-initials", "zh", "Âm đầu · Thanh mẫu", "21 thanh mẫu. Nhóm b/p, d/t, g/k khác nhau chủ yếu ở mức bật hơi; y và w được tách thành nhóm quy tắc viết.", [
    ["b", "八", "bā", "tám", "Khép hai môi rồi mở nhẹ, không bật hơi mạnh."],
    ["p", "怕", "pà", "sợ", "Khép hai môi rồi bật hơi; dùng một mảnh giấy để cảm nhận luồng khí."],
    ["m", "妈", "mā", "mẹ", "Khép môi và để hơi đi qua mũi."],
    ["f", "发", "fā", "phát; gửi", "Răng trên chạm nhẹ môi dưới, thổi hơi liên tục."],
    ["d", "搭", "dā", "ghép; đi nhờ", "Đầu lưỡi gần lợi trên, nhả âm ít bật hơi."],
    ["t", "他", "tā", "anh ấy", "Vị trí như d nhưng bật hơi rõ hơn."],
    ["n", "拿", "ná", "cầm; lấy", "Đầu lưỡi chạm lợi trên, hơi đi qua mũi."],
    ["l", "拉", "lā", "kéo", "Đầu lưỡi chạm lợi trên, để hơi đi hai bên lưỡi."],
    ["g", "哥", "gē", "anh trai", "Phần sau lưỡi nâng gần ngạc mềm, nhả nhẹ."],
    ["k", "科", "kē", "môn; khoa", "Vị trí như g với luồng hơi bật mạnh hơn."],
    ["h", "喝", "hē", "uống", "Tạo hơi xát ở phía sau miệng, không ép cổ họng."],
    ["j", "鸡", "jī", "gà", "Mặt lưỡi nâng gần ngạc cứng, nhả nhẹ, ít bật hơi."],
    ["q", "七", "qī", "bảy", "Vị trí gần j nhưng bật hơi rõ."],
    ["x", "西", "xī", "phía tây", "Giữ đầu lưỡi gần răng dưới, tạo luồng hơi xát nhẹ."],
    ["zh", "知", "zhī", "biết", "Đầu lưỡi nâng về sau lợi trên; nhả âm ít bật hơi."],
    ["ch", "吃", "chī", "ăn", "Vị trí gần zh nhưng có bật hơi."],
    ["sh", "诗", "shī", "thơ", "Nâng đầu lưỡi hơi về sau, kéo luồng hơi xát."],
    ["r", "日", "rì", "ngày; mặt trời", "Đầu lưỡi nâng về sau, có rung thanh quản; tránh đọc như r tiếng Việt."],
    ["z", "字", "zì", "chữ", "Đầu lưỡi gần mặt sau răng trên, nhả âm gọn."],
    ["c", "次", "cì", "lần", "Vị trí như z nhưng bật hơi rõ."],
    ["s", "丝", "sī", "sợi tơ", "Đầu lưỡi ở phía trước, giữ luồng hơi xát liên tục."],
  ]),
  group("zh-spelling", "zh", "Quy tắc viết · y và w", "y và w là ký hiệu viết khi âm tiết bắt đầu bằng một số vận mẫu, không tính thêm vào 21 thanh mẫu.", [
    ["y", "一", "yī", "một", "Âm i đứng riêng viết yi; ü đứng riêng viết yu, giữ âm ü dù bỏ hai chấm."],
    ["w", "五", "wǔ", "năm", "Âm u đứng riêng viết wu; các tổ hợp như ua, uo viết thành wa, wo."],
  ]),
  group("zh-finals", "zh", "Âm cuối · Vận mẫu", "36 dạng vận mẫu thường học. iu, ui, un là dạng viết rút gọn của iou, uei, uen sau thanh mẫu.", [
    ["a", "八", "bā", "tám", "Mở miệng tự nhiên, lưỡi thấp."],
    ["o", "波", "bō", "sóng", "Tròn môi, chú ý chuyển động môi khi đứng sau b, p, m, f."],
    ["e", "喝", "hē", "uống", "Miệng hơi mở, lưỡi ở phía sau, không tròn môi."],
    ["i", "米", "mǐ", "gạo", "Môi dẹt, lưỡi cao phía trước; i sau z/c/s và zh/ch/sh/r có cách đọc khác."],
    ["u", "书", "shū", "sách", "Tròn môi, lưỡi cao phía sau."],
    ["ü", "女", "nǚ", "nữ", "Giữ lưỡi như i và tròn môi như u."],
    ["ai", "爱", "ài", "yêu", "Chuyển mượt từ a sang i."],
    ["ei", "北", "běi", "bắc", "Chuyển từ e về i, không tách hai âm tiết."],
    ["ui", "水", "shuǐ", "nước", "Dạng rút gọn uei: giữ chuyển động u → ei."],
    ["ao", "好", "hǎo", "tốt", "Chuyển từ a rộng sang âm tròn môi."],
    ["ou", "口", "kǒu", "miệng", "Chuyển từ o sang u trong một âm tiết."],
    ["iu", "六", "liù", "sáu", "Dạng rút gọn iou; vẫn có chuyển động từ i qua o tới u."],
    ["ie", "写", "xiě", "viết", "Bắt đầu bằng i rồi mở dần miệng."],
    ["üe", "月", "yuè", "mặt trăng; tháng", "Giữ âm ü ở đầu; trong yue, hai chấm được lược khi viết."],
    ["er", "二", "èr", "hai", "Âm có tính uốn lưỡi, không thêm một âm r tách rời."],
    ["an", "山", "shān", "núi", "Kết thúc bằng n, đầu lưỡi chạm lợi trên."],
    ["en", "人", "rén", "người", "Kết thúc ở n, tránh chuyển thành ng."],
    ["in", "心", "xīn", "tim", "Giữ i rồi đóng về n ở đầu lưỡi."],
    ["un", "轮", "lún", "bánh xe", "Ở đây un rút gọn từ uen; khác un viết sau j, q, x."],
    ["ün", "云", "yún", "mây", "Lưỡi như i, tròn môi, kết thúc n; viết yun khi đứng riêng."],
    ["ang", "忙", "máng", "bận", "Kết thúc bằng ng ở phía sau lưỡi."],
    ["eng", "风", "fēng", "gió", "Để hơi qua mũi ở âm cuối ng, không thêm g bật ra."],
    ["ing", "星", "xīng", "ngôi sao", "Phân biệt với in bằng vị trí kết thúc phía sau lưỡi."],
    ["ong", "中", "zhōng", "giữa", "Tròn môi và kết thúc bằng ng."],
    ["ia", "家", "jiā", "nhà", "Chuyển i → a trong cùng một âm tiết."],
    ["iao", "小", "xiǎo", "nhỏ", "Chuyển từ i sang ao, không tách thành hai âm tiết."],
    ["ian", "天", "tiān", "trời; ngày", "Sau i, phần nguyên âm mở gần e hơn a đọc riêng; kết thúc n."],
    ["iang", "香", "xiāng", "thơm", "Bắt đầu bằng i, mở a rồi kết thúc ng."],
    ["iong", "熊", "xióng", "gấu", "Giữ môi tròn và lưỡi phía trước ở phần đầu, kết thúc ng."],
    ["ua", "花", "huā", "hoa", "Tròn môi ở u rồi mở sang a."],
    ["uo", "国", "guó", "quốc gia", "Chuyển u → o, giữ một âm tiết."],
    ["uai", "快", "kuài", "nhanh", "Chuyển từ u qua a tới i."],
    ["uan", "关", "guān", "đóng", "u → a, kết thúc bằng n ở đầu lưỡi."],
    ["uang", "光", "guāng", "ánh sáng", "u → a, kết thúc bằng ng phía sau lưỡi."],
    ["ueng", "翁", "wēng", "ông lão", "Khi đứng riêng viết weng; kết thúc bằng ng."],
    ["üan", "元", "yuán", "đơn vị; đồng nhân dân tệ", "Bắt đầu bằng ü, phần giữa gần e, kết thúc n; viết yuan khi đứng riêng."],
  ]),
  group("en-short-vowels", "en", "Nguyên âm ngắn", "Bộ IPA tham khảo theo giọng Anh–Anh. Chạm vào từng âm để nghe một từ chứa âm đó.", [
    ["ɪ", "ship", "/ʃɪp/", "con tàu", "Thả lỏng môi và lưỡi; ngắn hơn /iː/.", "i"],
    ["e", "bed", "/bed/", "giường", "Mở miệng vừa, lưỡi ở phía trước.", "e"],
    ["æ", "cat", "/kæt/", "mèo", "Hạ hàm, mở miệng rộng hơn /e/.", "a"],
    ["ʌ", "cup", "/kʌp/", "cốc", "Miệng thả lỏng, âm ngắn ở vùng giữa miệng.", "u"],
    ["ɒ", "hot", "/hɒt/", "nóng", "Mở miệng và tròn môi nhẹ trong giọng Anh–Anh.", "o"],
    ["ʊ", "book", "/bʊk/", "sách", "Tròn môi nhẹ, âm ngắn và thả lỏng.", "oo"],
    ["ə", "about", "/əˈbaʊt/", "về; khoảng", "Schwa rất nhẹ ở âm tiết không nhấn; ví dụ chữ a đầu từ.", "a đầu từ"],
  ]),
  group("en-long-vowels", "en", "Nguyên âm dài", "Giữ âm rõ và đều; độ dài thực tế còn phụ thuộc các âm xung quanh.", [
    ["iː", "sheep", "/ʃiːp/", "cừu", "Lưỡi cao phía trước, môi dẹt nhẹ.", "ee"],
    ["ɑː", "car", "/kɑː/", "xe hơi", "Hạ hàm và đưa lưỡi về sau; mẫu Anh–Anh không đọc r cuối từ.", "ar"],
    ["ɔː", "door", "/dɔː/", "cửa", "Tròn môi, giữ âm ở phía sau miệng.", "oor"],
    ["uː", "food", "/fuːd/", "thức ăn", "Lưỡi cao phía sau, môi tròn.", "oo"],
    ["ɜː", "bird", "/bɜːd/", "chim", "Âm giữa miệng, môi thả lỏng; ví dụ theo giọng Anh–Anh.", "ir"],
  ]),
  group("en-diphthongs", "en", "Nguyên âm đôi", "Trượt từ vị trí đầu sang vị trí cuối trong cùng một âm tiết.", [
    ["eɪ", "day", "/deɪ/", "ngày", "Từ e chuyển dần về ɪ.", "ay"],
    ["aɪ", "five", "/faɪv/", "năm", "Bắt đầu mở, rồi nâng lưỡi về ɪ.", "i"],
    ["ɔɪ", "boy", "/bɔɪ/", "cậu bé", "Từ âm tròn môi phía sau chuyển về ɪ.", "oy"],
    ["əʊ", "go", "/ɡəʊ/", "đi", "Mẫu Anh–Anh: từ âm giữa miệng chuyển sang ʊ.", "o"],
    ["aʊ", "cow", "/kaʊ/", "bò", "Từ miệng mở chuyển dần sang tròn môi.", "ow"],
    ["ɪə", "near", "/nɪə/", "gần", "Mẫu Anh–Anh truyền thống: từ ɪ về ə; giọng thực tế có thể khác.", "ear"],
    ["eə", "hair", "/heə/", "tóc", "Mẫu Anh–Anh truyền thống: từ e về ə.", "air"],
    ["ʊə", "cure", "/kjʊə/", "chữa trị", "Mẫu truyền thống /ʊə/; nhiều người nói hiện dùng /ɔː/ ở từ này.", "ure"],
  ]),
  group("en-consonants", "en", "Phụ âm", "24 phụ âm thường dùng. Chú ý vị trí lưỡi, luồng hơi và rung thanh quản.", [
    ["p", "pen", "/pen/", "bút", "Khép hai môi, nhả hơi; không rung thanh quản.", "p"],
    ["b", "book", "/bʊk/", "sách", "Khép hai môi rồi nhả, có rung thanh quản.", "b"],
    ["t", "tea", "/tiː/", "trà", "Đầu lưỡi chạm lợi trên rồi nhả; không rung.", "t"],
    ["d", "day", "/deɪ/", "ngày", "Vị trí gần /t/ nhưng có rung thanh quản.", "d"],
    ["k", "key", "/kiː/", "chìa khóa", "Phần sau lưỡi nâng lên ngạc mềm rồi nhả.", "k"],
    ["ɡ", "go", "/ɡəʊ/", "đi", "Vị trí gần /k/ nhưng có rung thanh quản.", "g"],
    ["f", "fish", "/fɪʃ/", "cá", "Răng trên chạm môi dưới, thổi hơi; không rung.", "f"],
    ["v", "van", "/væn/", "xe tải nhỏ", "Vị trí gần /f/ nhưng có rung thanh quản.", "v"],
    ["θ", "think", "/θɪŋk/", "nghĩ", "Đầu lưỡi chạm nhẹ giữa hai hàm răng, thổi hơi không rung.", "th"],
    ["ð", "this", "/ðɪs/", "này", "Vị trí gần /θ/ nhưng có rung thanh quản.", "th"],
    ["s", "sun", "/sʌn/", "mặt trời", "Đưa hơi qua khe hẹp gần lợi, không rung.", "s"],
    ["z", "zoo", "/zuː/", "vườn thú", "Vị trí gần /s/ nhưng có rung thanh quản.", "z"],
    ["ʃ", "ship", "/ʃɪp/", "con tàu", "Môi hơi tròn, luồng hơi xát sau lợi trên.", "sh"],
    ["ʒ", "vision", "/ˈvɪʒən/", "tầm nhìn", "Vị trí gần /ʃ/ nhưng rung thanh quản.", "s"],
    ["h", "home", "/həʊm/", "nhà", "Thở hơi nhẹ qua miệng, không siết cổ.", "h"],
    ["tʃ", "chair", "/tʃeə/", "ghế", "Chặn hơi rồi nhả sang /ʃ/ trong một phụ âm.", "ch"],
    ["dʒ", "job", "/dʒɒb/", "công việc", "Gần /tʃ/ nhưng có rung thanh quản.", "j"],
    ["m", "moon", "/muːn/", "mặt trăng", "Khép môi, cho hơi qua mũi.", "m"],
    ["n", "nose", "/nəʊz/", "mũi", "Đầu lưỡi chạm lợi trên, cho hơi qua mũi.", "n"],
    ["ŋ", "sing", "/sɪŋ/", "hát", "Kết thúc ở phía sau lưỡi, không thêm một âm g bật ra.", "ng"],
    ["l", "leg", "/leɡ/", "chân", "Đầu lưỡi chạm lợi trên, hơi đi hai bên lưỡi.", "l"],
    ["r", "red", "/red/", "đỏ", "Không rung đầu lưỡi; ký hiệu r là cách ghi rộng thường gặp cho âm /ɹ/.", "r"],
    ["j", "yes", "/jes/", "vâng", "Bắt đầu với lưỡi cao phía trước rồi chuyển nhanh sang nguyên âm.", "y"],
    ["w", "we", "/wiː/", "chúng tôi", "Tròn môi rồi mở nhanh sang nguyên âm kế tiếp.", "w"],
  ]),
];

const contours = ["M4 9 L56 9", "M4 36 L56 7", "M4 17 Q26 52 56 15", "M4 7 L56 42", "M20 25 L40 25"];
pronunciationGroups[0].sounds.forEach((sound, index) => { sound.contour = contours[index]; });
export function pronunciationLocale(language: string) { return language === "zh" ? "zh-CN" : "en-GB"; }
export function pronunciationBatch(group: PronunciationGroup, batch: number) {
  return group.sounds.slice(batch * 5, batch * 5 + 5);
}
export function buildPronunciationQuiz(groupId: string, batch: number) {
  const group = pronunciationGroups.find((item) => item.id === groupId);
  if (!group || !Number.isInteger(batch) || batch < 0 || !pronunciationBatch(group, batch).length) return null;
  const id = `pronunciation-${group.id}-${batch + 1}`;
  const questions = pronunciationBatch(group, batch).map((sound, index) => {
    const others = group.sounds.filter((item) => item.id !== sound.id).slice(0, 3);
    const choices = [sound, ...others];
    const shift = (batch + index + 1) % choices.length;
    const options = [...choices.slice(shift), ...choices.slice(0, shift)].map((item) => item.symbol);
    return { id: `phoneme-${sound.id}`, language: group.language, skill: "listening", level: group.language === "zh" ? "Nhập môn" : "A1",
      prompt: group.language === "en" ? `Trong từ “${sound.example}”, phần chữ “${sound.focus}” ứng với âm nào?` : `Nghe “${sound.example}” và chọn ${group.id === "zh-tones" ? "Pinyin có thanh điệu đúng" : group.id === "zh-initials" || group.id === "zh-spelling" ? "âm đầu hoặc ký hiệu viết đầu âm tiết" : "vận mẫu"}.`,
      options, correctAnswer: options.indexOf(sound.symbol), explanation: `${sound.example} · ${sound.reading} · ${sound.meaning}. ${sound.hint}`, audioText: sound.example, passage: null };
  });
  return { id, title: `${group.title} · Bài ${batch + 1}`, kind: "pronunciation", language: group.language, questionIds: questions.map((question) => question.id), questions };
}
