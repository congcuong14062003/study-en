import { VoiceSelect } from "@/components/learning/audio-player";
import { useLearningLanguage } from "@/components/learning/language-switcher";
import { learningLanguages } from "@/lib/languages";
import { BookOpen, Sparkles, Star } from "lucide-react";
import { JourneyMascot, type MascotPose } from "@/components/course/journey-mascot";

type Scene = { pose: MascotPose; title: string; message: string; tone: "violet" | "mint" | "peach" };
const scenes: Record<string, Scene> = {
  dashboard: { pose: "wave", title: "Một ngày mới, một điều hay!", message: "Mây đã sẵn sàng. Hôm nay mình cùng khám phá gì nào?", tone: "violet" },
  "study-plan": { pose: "encourage", title: "Từng bước nhỏ, tiến thật xa", message: "Cứ theo nhịp của bạn. Mây đồng hành trên từng chặng nhé!", tone: "mint" },
  courses: { pose: "read", title: "Chuyến phiêu lưu tri thức bắt đầu!", message: "Chọn một bài học, mang theo chút tò mò. Phần cổ vũ cứ để Mây!", tone: "mint" },
  pronunciation: { pose: "wink", title: "Thử một âm, thêm tự tin", message: "Nghe thật kỹ rồi đọc cùng Mây. Chậm một chút cũng được mà!", tone: "peach" },
  vocabulary: { pose: "read", title: "Bỏ túi thêm vài từ mới nhé!", message: "Mỗi từ là một người bạn. Gặp lại thường xuyên là nhớ ngay thôi!", tone: "violet" },
  flashcards: { pose: "think", title: "Đố bạn còn nhớ từ này?", message: "Nhớ thì giỏi, quên thì ôn. Mây ở đây cùng bạn luyện trí nhớ!", tone: "peach" },
  dictionary: { pose: "read", title: "Từ nào khó, có Mây đây!", message: "Tra một từ mới, khám phá thêm một cách nói hay.", tone: "violet" },
  grammar: { pose: "think", title: "Cùng Mây gỡ rối câu chữ", message: "Một ví dụ dễ hiểu có thể mở ra cả một cấu trúc mới đấy!", tone: "mint" },
  listening: { pose: "surprised", title: "Tai tinh rồi, nghe thôi nào!", message: "Chưa nghe kịp? Nghe lại nhé. Mỗi lần nghe là một lần tiến bộ.", tone: "mint" },
  speaking: { pose: "encourage", title: "Cứ nói đi, Mây nghe này!", message: "Không cần hoàn hảo ngay. Tự tin bắt đầu bằng lần thử đầu tiên.", tone: "peach" },
  reading: { pose: "read", title: "Mở trang sách, mở một thế giới", message: "Đọc từng đoạn nhỏ, khám phá từng ý hay cùng Mây nhé.", tone: "violet" },
  writing: { pose: "think", title: "Ý tưởng của bạn đáng được viết ra", message: "Bắt đầu với một câu thôi. Rồi câu tiếp theo sẽ đến!", tone: "peach" },
  exams: { pose: "encourage", title: "Bình tĩnh nào, bạn làm được!", message: "Đọc kỹ, thở đều và làm từng câu. Mây cổ vũ bạn hết mình!", tone: "mint" },
  quiz: { pose: "think", title: "Một thử thách nhỏ cho hôm nay", message: "Vận dụng điều vừa học nhé. Mỗi lần thử đều giúp bạn hiểu thêm.", tone: "peach" },
  "ai-tutor": { pose: "wave", title: "Mang sự tò mò của bạn đến đây", message: "Hỏi một câu, tập một đoạn hội thoại. Cùng học theo cách của bạn!", tone: "violet" },
  leaderboard: { pose: "celebrate", title: "Cổ vũ cho mọi nỗ lực!", message: "Thêm một chút cố gắng hôm nay. Mây tự hào vì bạn đã có mặt!", tone: "peach" },
  favorites: { pose: "wink", title: "Góc nhỏ cất những điều hay", message: "Những bài bạn yêu thích đang chờ. Ghé ôn lại cùng Mây nhé!", tone: "peach" },
  notes: { pose: "read", title: "Ghi một chút, nhớ lâu hơn", message: "Cất lại những điều bạn vừa hiểu. Mây gọi đây là kho báu tri thức!", tone: "violet" },
  calendar: { pose: "wave", title: "Hẹn bạn một chút mỗi ngày", message: "Dành một khoảng nhỏ cho việc học. Mây giữ chỗ cho bạn rồi!", tone: "mint" },
  analytics: { pose: "celebrate", title: "Nhìn xem bạn đã tiến xa thế nào", message: "Mỗi lần học đều có ý nghĩa. Cùng Mây nhìn lại hành trình nhé!", tone: "mint" },
  achievements: { pose: "celebrate", title: "Một tràng vỗ cánh cho bạn!", message: "Những nỗ lực nhỏ đã thành cột mốc đáng nhớ. Giỏi lắm!", tone: "peach" },
  profile: { pose: "wink", title: "Góc riêng của một người ham học", message: "Hành trình này mang dấu ấn của bạn. Mây rất vui được đồng hành!", tone: "violet" },
  notifications: { pose: "wave", title: "Có lời nhắn dành cho bạn này!", message: "Ghé xem những cập nhật mới và lời nhắc học từ Mây nhé.", tone: "mint" },
  settings: { pose: "think", title: "Học thoải mái theo cách của bạn", message: "Chỉnh một chút cho thật vừa ý. Có nhịp học hợp mình là thích nhất!", tone: "violet" },
  billing: { pose: "encourage", title: "Thêm động lực cho hành trình", message: "Chọn cách học phù hợp với mục tiêu của bạn nhé.", tone: "peach" },
  onboarding: { pose: "wave", title: "Chào bạn, mình là Cú Mây!", message: "Kể Mây nghe mục tiêu của bạn. Mình cùng bắt đầu hành trình nhé!", tone: "mint" },
  "placement-test": { pose: "encourage", title: "Tìm điểm bắt đầu vừa sức", message: "Cứ trả lời theo những gì bạn biết. Mây luôn cổ vũ bạn!", tone: "violet" },
};

export function WorkspaceCompanion({ pathname }: { pathname: string }) {
  const language = useLearningLanguage();
  const scene = scenes[pathname.split("/")[1]] ?? scenes.dashboard;
  return (
    <aside className={`workspace-companion companion-${scene.tone}`} aria-label="Cú Mây đồng hành">
      <div className="companion-copy">
        <span className="companion-eyebrow"><Sparkles size={13} aria-hidden="true" /> CÙNG CÚ MÂY HỌC MỖI NGÀY</span>
        <strong>{scene.title}</strong>
        <p>{scene.message}</p>
        {/^\/(pronunciation|ai-tutor|reading|settings|quiz)(\/|$)/.test(pathname) &&
          <label className="lesson-voices" style={{justifyContent:"start"}}>Giọng AI <VoiceSelect lang={pathname === "/pronunciation" && language === "en" ? "en-GB" : learningLanguages[language].speech} /></label>}
      </div>
      <div className="companion-scene" aria-hidden="true">
        <span className="companion-orbit" />
        <Star className="companion-star" size={20} />
        <span className="companion-dot" />
        <JourneyMascot pose={scene.pose} decorative />
        <BookOpen className="companion-book" size={19} />
      </div>
    </aside>
  );
}

export function SidebarCompanion() {
  return <div className="sidebar-companion"><JourneyMascot pose="wink" decorative /><div><strong>Cú Mây ở đây!</strong><span>Mỗi ngày một chút tiến bộ.</span></div></div>;
}
