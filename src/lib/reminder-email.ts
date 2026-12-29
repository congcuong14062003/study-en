import type { MascotPose } from "@/components/course/journey-mascot";
import { learningLanguage, learningLanguages } from "./languages";
import { appUrl } from "./mail";
import path from "node:path";

type Scene = [MascotPose, string, string];
const scenes: Scene[] = [
  ["read", "Mây đọc đến trang của bạn rồi", "Mây đang giữ chỗ bằng một chiếc lông vũ. Học xong một bài cho Mây xin lại nhé, bên cánh trái hơi thoáng rồi."],
  ["think", "Đố bạn, 5 phút đủ làm gì?", "Đủ để chọn một bộ phim? Chắc là chưa. Đủ để học vài từ mới? Mây đã mở sách sẵn rồi!"],
  ["wink", "Kèo này chỉ mất một bài", "Bạn lo phần học, Mây lo phần vỗ cánh ăn mừng. Mây đã khởi động cả hai cánh rồi đấy."],
  ["sleepy", "Cú đêm cũng phải ngáp", "Mây vừa ngáp một cái dài bằng ba từ mới. Mình học thử ba từ trước khi cái ngáp tiếp theo tới nhé?"],
  ["surprised", "Ủa, ai để quên một bài học ở đây?", "Tang vật gồm vài từ mới và một câu nghe rất quen. Mây cần bạn vào nhận diện giúp!"],
  ["wave", "A lô, tổ cú gọi bạn!", "Tín hiệu tốt, sách đã mở, trà còn ấm. Đầu dây bên kia học cùng Mây một bài được không?"],
  ["encourage", "Hôm nay mình học một chút thôi", "Nếu hôm nay hơi bận, mình bắt đầu bằng một câu nhé. Mây hứa không hỏi thêm câu khó nhất là “Tối nay ăn gì?”"],
  ["celebrate", "Đội cổ vũ đã có mặt", "Đội hình gồm một chú cú, hai chiếc cánh và tinh thần của cả sân vận động. Bạn vào học là Mây bắt đầu cổ vũ!"],
];

type Context = { date: string; language: string; lastStudyDate?: string | null; streak: number; minutes: number };
export function reminderEmail({ date, language, lastStudyDate, streak, minutes }: Context) {
  const day = Date.parse(date) / 86400000;
  const gap = lastStudyDate ? day - Date.parse(lastStudyDate) / 86400000 : 0;
  const active = gap === 1 && streak > 0;
  const [pose, subject, copy]: Scene = active && streak % 7 === 0
    ? ["celebrate", `${streak} ngày rồi! Mây sắp hết pháo giấy`, "May quá, vẫn còn hai cánh để vỗ. Mình học thêm một bài để nối dài chuỗi nhé!"]
    : gap === 2 ? ["wave", "Mây vẫn giữ chỗ cho bạn", "Hôm qua mình nghỉ một nhịp. Hôm nay mở sách lại nhé? Mây đã phủi bụi rồi, dù thật ra chẳng có hạt nào."]
    : gap === 7 ? ["surprised", "Một tuần rồi, Mây có tin vui!", "Sách vẫn ở đây, bài cũ vẫn ở đây và Mây vẫn chưa biết pha cà phê. Mình ôn một câu cho tỉnh ngủ nhé!"]
    : scenes[day % scenes.length];
  const course = learningLanguages[learningLanguage(language)].name;
  const goal = active ? `Chuỗi ${streak} ngày · Hôm nay mình chinh phục ngày thứ ${streak + 1}!` : `Mục tiêu hôm nay · ${minutes} phút`;
  const href = appUrl("/courses");
  const settings = appUrl("/settings#email-reminders");
  const cid = "owl-" + pose + "@studytomaster";
  const html = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;background:#f4f1fc;font-family:Arial,sans-serif;color:#302450">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:white;border-radius:24px;overflow:hidden">
<tr><td align="center" style="padding:26px 20px 18px;background:#ece6ff">
<strong style="font-size:17px;color:#5840b2">Study To Master</strong>
<img src="cid:${cid}" alt="Cú Mây" width="162" height="171" style="display:block;margin:12px auto">
<strong style="font-size:14px;color:#56428c">${course} &nbsp;·&nbsp; ${goal}</strong></td></tr>
<tr><td align="center" style="padding:24px 28px 34px">
<h1 style="font-size:25px;line-height:1.3;margin:0">${subject}</h1>
<p style="font-size:17px;line-height:1.6;margin:16px 0 26px;color:#514767">${copy}</p>
<a href="${href}" style="display:inline-block;background:#6044c6;color:#fff;border-radius:14px;padding:15px 28px;text-decoration:none;font-weight:bold">Học cùng Mây</a>
</td></tr></table>
<p style="font-size:13px;line-height:1.6;color:#716688">Bạn đã bật email nhắc học của Cú Mây.<br><a style="color:#5840b2" href="${settings}">Đổi giờ hoặc tắt email nhắc học</a></p>
</td></tr></table></body></html>`;
  return {
    subject: "🦉 " + subject, html,
    text: [subject, course + " · " + goal, copy, "Học cùng Mây " + href, "Đổi giờ hoặc tắt email " + settings].join("\n\n"),
    attachments: [{ filename: pose + ".png", path: path.join(process.cwd(), "public/brand/owl-may", pose + ".png"), cid }],
  };
}
