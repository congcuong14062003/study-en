"use client";
import Link from "next/link";
import {
  ArrowRight,
  AudioLines,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronRight,
  Flame,
  GraduationCap,
  Headphones,
  LayoutDashboard,
  MessageCircle,
  Mic,
  PenLine,
  Play,
  Sparkles,
  Star,
  Target,
  Trophy,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { useData } from "@/hooks/use-data";
import { CourseCard, type CourseRecord } from "@/components/course/courses";
import { Skeleton } from "@/components/ui/card";
import { Badge } from "@/components/ui/card";
export function Landing({ languages }: { languages: string[] }) {
  const { data: courses } = useData<CourseRecord[]>("/courses");
  return (
    <>
      <Navbar />
      <main id="main-content">
        <section className="landing-hero container">
          <div className="hero-copy">
            <span className="eyebrow">
              <span className="status-dot" /> MỘT HÀNH TRÌNH MỚI, MỘT BẠN TỰ TIN
              HƠN
            </span>
            <h1>
              <span>Học tiếng Anh</span>
              <br />
              và nhiều
              <span className="hero-spark" aria-hidden="true">✦</span>
              <br />
              ngôn ngữ khác
            </h1>
            <p>
              Bạn thích tiếng Anh, tiếng Trung, tiếng Nhật hay tiếng Hàn?
              Chọn một trong {languages.length} ngôn ngữ và cùng Cú Mây luyện
              nghe, nói, đọc, viết theo lộ trình riêng.
            </p>
            <div className="hero-ctas">
              <Button size="lg" asChild>
                <Link href="/register">
                  Bắt đầu học miễn phí <ArrowRight size={19} />
                </Link>
              </Button>
              <Button size="lg" variant="outline" asChild>
                <Link href="/courses">
                  <Play size={16} /> Khám phá khóa học
                </Link>
              </Button>
            </div>
            <div className="hero-reassurance">
              <span>
                <CheckCircle2 size={15} /> Không cần thẻ tín dụng
              </span>
              <span>
                <CheckCircle2 size={15} /> Chỉ 20 phút mỗi ngày
              </span>
            </div>
            <div className="hero-proof">
              <div className="avatar-stack">
                <span>AN</span>
                <span>ML</span>
                <span>HT</span>
                <span>+Bạn</span>
              </div>
              <div>
                <span className="stars">★★★★★</span>
                <p>Một không gian học. Mọi kỹ năng bạn cần.</p>
              </div>
            </div>
          </div>
          <div className="hero-visual">
            <div className="hero-orbit" />
            <div className="preview-floating float-streak">
              <span className="icon-box orange">
                <Flame size={25} />
              </span>
              <div>
                <strong>Thói quen nhỏ, kết quả lớn</strong>
                <span>Giữ nhịp học mỗi ngày</span>
              </div>
            </div>
            <div className="dashboard-preview">
              <div className="preview-top">
                <span className="preview-dots">
                  <i />
                  <i />
                  <i />
                </span>
                <span>Không gian học tập của bạn</span>
                <BookOpen size={14} />
              </div>
              <div className="preview-body">
                <aside className="preview-sidebar">
                  <span className="brand-icon">
                    <BookOpen size={19} />
                  </span>
                  <LayoutDashboard size={20} />
                  <BookOpen size={20} />
                  <Headphones size={20} />
                  <MessageCircle size={20} />
                  <Trophy size={20} />
                </aside>
                <div className="preview-main">
                  <div className="preview-greeting">
                    <div>
                      <span>LET’S MAKE TODAY COUNT</span>
                      <h3>Chào bạn, sẵn sàng học nhé? 👋</h3>
                    </div>
                    <span className="avatar">AN</span>
                  </div>
                  <div className="preview-stats">
                    <div>
                      <Flame className="orange-text" size={20} />
                      <strong>Mỗi ngày</strong>
                      <span>Một chút tiến bộ</span>
                    </div>
                    <div>
                      <Zap className="purple-text" size={20} />
                      <strong>+20 XP</strong>
                      <span>Mỗi bài hoàn thành</span>
                    </div>
                    <div>
                      <Target className="green-text" size={20} />
                      <strong>20 phút</strong>
                      <span>Mục tiêu của bạn</span>
                    </div>
                  </div>
                  <div className="preview-lesson">
                    <div>
                      <Badge>A2 · GIAO TIẾP</Badge>
                      <h3>
                        Small talk.
                        <br />
                        Big possibilities.
                      </h3>
                      <p>Talking about daily routines</p>
                      <Link href="/courses/english-a2">
                        Khám phá bài học <ArrowRight size={15} />
                      </Link>
                    </div>
                    <span className="preview-chat">
                      <MessageCircle size={74} strokeWidth={1.2} />
                      <span>Hello!</span>
                    </span>
                  </div>
                  <div className="preview-bottom">
                    <div>
                      <strong>Thói quen tạo nên khác biệt</strong>
                      <div className="mini-bars">
                        {[35, 60, 42, 85, 67, 95, 58].map((v, i) => (
                          <div key={i}>
                            <span style={{ height: v }} />
                            <small>
                              {["T2", "T3", "T4", "T5", "T6", "T7", "CN"][i]}
                            </small>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div>
                      <span className="icon-box green">
                        <Check size={24} />
                      </span>
                      <strong>Từng bước một</strong>
                      <p>Học · Luyện tập · Ôn lại</p>
                      <Progress value={70} />
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <div className="preview-floating float-ai">
              <span className="icon-box purple">
                <Sparkles size={23} />
              </span>
              <div>
                <strong>Người bạn học AI</strong>
                <span>Luôn sẵn sàng lắng nghe bạn</span>
              </div>
              <span className="status-dot" />
            </div>
            <span className="preview-caption">
              Hành trình của riêng bạn. Tiến bộ theo cách của bạn.
            </span>
          </div>
        </section>
        <section className="feature-strip">
          <div className="container">
            {[
              [BookOpen, "Nội dung có hệ thống", "Từ A1 đến C2"],
              [Mic, "Học để dùng được", "6 kỹ năng toàn diện"],
              [Sparkles, "Đồng hành cùng AI", "Phản hồi đúng lúc"],
              [Target, "Vừa với lịch của bạn", "10–60 phút mỗi ngày"],
            ].map(([Icon, t, d]) => {
              const I = Icon as typeof BookOpen;
              return (
                <div key={String(t)}>
                  <I size={24} />
                  <div>
                    <strong>{String(t)}</strong>
                    <span>{String(d)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
        <section className="container landing-section">
          <div className="section-heading centered">
            <span className="eyebrow">HỌC ĐÚNG CÁCH, TIẾN BỘ MỖI NGÀY</span>
            <h2>Một nơi cho mọi kỹ năng.</h2>
            <p>
              Không học những phần rời rạc. Kết nối kiến thức để sử dụng tiếng
              Anh tự nhiên.
            </p>
          </div>
          <div className="skills-feature-grid">
            {[
              [
                BookOpen,
                "Từ vựng & ngữ pháp",
                "Xây nền tảng vững với ví dụ thực tế và ôn tập ngắt quãng.",
                "vocabulary",
                "blue",
              ],
              [
                Headphones,
                "Nghe & phát âm",
                "Lắng nghe, đọc theo và làm quen với nhịp điệu của ngôn ngữ bạn chọn.",
                "listening",
                "orange",
              ],
              [
                MessageCircle,
                "Nói & giao tiếp",
                "Luyện tình huống đời thường, từ quán cà phê đến buổi phỏng vấn.",
                "speaking",
                "purple",
              ],
              [
                PenLine,
                "Đọc & viết",
                "Hiểu ý tưởng mới và diễn đạt câu chuyện theo cách của bạn.",
                "reading",
                "green",
              ],
            ].map(([Icon, t, d, p, c]) => {
              const I = Icon as typeof BookOpen;
              return (
                <Link
                  className="skill-feature card"
                  href={`/${p}`}
                  key={String(p)}
                >
                  <span className={`icon-box ${c}`}>
                    <I size={25} />
                  </span>
                  <h3>{String(t)}</h3>
                  <p>{String(d)}</p>
                  <span className="text-link">
                    Bắt đầu khám phá <ArrowRight size={16} />
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
        <section className="roadmap-section">
          <div className="container roadmap-layout">
            <div>
              <span className="eyebrow">KHÔNG CẦN BIẾT BẮT ĐẦU TỪ ĐÂU</span>
              <h2>
                Một lộ trình.
                <br />
                Dành riêng cho bạn.
              </h2>
              <p>
                Bắt đầu từ trình độ hiện tại, hướng tới điều bạn muốn làm được.
                Chúng tôi giúp bạn đi từng bước.
              </p>
              <Button asChild>
                <Link href="/register">
                  Tìm lộ trình của tôi <ArrowRight size={17} />
                </Link>
              </Button>
            </div>
            <div className="roadmap-steps">
              {[
                [
                  "01",
                  "Hiểu điểm xuất phát",
                  "Kiểm tra từ vựng, ngữ pháp, đọc và nghe.",
                ],
                [
                  "02",
                  "Xây thói quen vừa sức",
                  "Chọn mục tiêu và thời gian học mỗi ngày.",
                ],
                [
                  "03",
                  "Thấy mình tiến bộ",
                  "Luyện tập, nhận phản hồi và theo dõi từng cột mốc.",
                ],
              ].map(([n, t, d]) => (
                <div key={n}>
                  <span>{n}</span>
                  <div>
                    <h3>{t}</h3>
                    <p>{d}</p>
                  </div>
                  <CheckCircle2 size={22} />
                </div>
              ))}
            </div>
          </div>
        </section>
        <section className="container landing-section">
          <div className="section-heading">
            <div>
              <span className="eyebrow">BẮT ĐẦU TỪ ĐIỀU BẠN CẦN</span>
              <h2>Khóa học cho bước tiếp theo</h2>
            </div>
            <Link className="text-link" href="/courses">
              Tất cả khóa học <ArrowRight size={17} />
            </Link>
          </div>
          <div className="course-grid">
            {courses
              ? courses
                  .slice(0, 3)
                  .map((course) => (
                    <CourseCard key={course.id} course={course} />
                  ))
              : [0, 1, 2].map((i) => (
                  <Skeleton key={i} style={{ height: 330 }} />
                ))}
          </div>
        </section>
        <section className="container ai-landing card">
          <div className="ai-landing-copy">
            <Badge>
              <Sparkles size={13} /> MEET YOUR AI TUTOR
            </Badge>
            <h2>
              Bớt ngại sai.
              <br />
              Thêm tự tin nói.
            </h2>
            <p>
              Một người bạn kiên nhẫn để luyện hội thoại, sửa câu và giải thích
              bằng tiếng Việt. Chọn tình huống, bắt đầu câu chuyện.
            </p>
            <Button asChild>
              <Link href="/ai-tutor">
                Gặp AI Tutor <ArrowRight size={18} />
              </Link>
            </Button>
          </div>
          <div className="chat-preview">
            <div className="chat-preview-head">
              <span className="icon-box purple">
                <Sparkles />
              </span>
              <div>
                <strong>Study To Master AI</strong>
                <span>Coffee shop · Beginner</span>
              </div>
            </div>
            <div className="sample-bubble">
              Hi there! What would you like to order today? ☕
            </div>
            <div className="sample-bubble user">I want a coffee, please.</div>
            <div className="sample-bubble">
              <strong>A natural way to say it</strong>
              <p>“I’d like a coffee, please.”</p>
              <small>
                “I’d like” giúp lời đề nghị nhẹ nhàng và lịch sự hơn.
              </small>
            </div>
            <span className="muted text-xs">Ví dụ hội thoại minh họa</span>
          </div>
        </section>
        <section className="container landing-section faq-section">
          <div className="section-heading centered">
            <span className="eyebrow">MỌI ĐIỀU BẠN MUỐN BIẾT</span>
            <h2>Bắt đầu thật đơn giản</h2>
          </div>
          {[
            [
              "Tôi có thể học những ngôn ngữ nào?",
              `Study To Master hiện hỗ trợ ${languages.length} ngôn ngữ gồm ${languages.map((name) => name.replace(/^Tiếng /, "tiếng ")).join(", ")}.`,
            ],
            [
              "Study To Master có môn Toán chưa?",
              "Hiện bạn có thể học ngoại ngữ. Toán là một trong những môn Study To Master dự kiến bổ sung trong tương lai.",
            ],
            [
              "Tôi mất gốc tiếng Anh, có học được không?",
              "Có. Bài kiểm tra đầu vào sẽ xác định điểm xuất phát. Khóa A1 hướng dẫn từ những câu chào hỏi và tình huống quen thuộc.",
            ],
            [
              "Tôi cần dành bao nhiêu thời gian mỗi ngày?",
              "Bạn có thể chọn từ 10 đến 60 phút. Bắt đầu với 20 phút mỗi ngày và điều chỉnh trong phần Cài đặt.",
            ],
            [
              "Tiến độ có được lưu khi tôi đổi thiết bị không?",
              "Có. Đăng nhập cùng tài khoản để xem lại khóa học, tiến độ, ghi chú và lịch ôn tập của bạn.",
            ],
            [
              "Tôi có thể học miễn phí những gì?",
              "Bạn có thể học các khóa cơ bản, từ vựng, ngữ pháp và ôn flashcard. Tính năng AI yêu cầu hệ thống được cấu hình dịch vụ AI.",
            ],
          ].map(([q, a]) => (
            <details key={q}>
              <summary>
                {q}
                <ChevronRight size={19} />
              </summary>
              <p>{a}</p>
            </details>
          ))}
        </section>
        <section className="container final-cta">
          <span className="eyebrow">YOUR NEXT CHAPTER STARTS HERE</span>
          <h2>
            Ngày tốt nhất để bắt đầu?
            <br />
            <span>Chính là hôm nay.</span>
          </h2>
          <p>Cho bản thân 20 phút. Mở ra nhiều cơ hội hơn.</p>
          <Button size="lg" asChild>
            <Link href="/register">
              Tạo tài khoản miễn phí <ArrowRight size={18} />
            </Link>
          </Button>
        </section>
      </main>
      <Footer />
    </>
  );
}
