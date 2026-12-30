# EnglishMaster

MVP học tiếng Anh cho người Việt, chạy bằng **Next.js 16, React 19, TypeScript strict, Tailwind CSS 4, các primitive shadcn/Radix, Prisma và PostgreSQL thật**. Mã nguồn được chia theo component, service và API; không dùng localStorage làm cơ sở dữ liệu học tập.

## Nhắc học cùng Cú Mây

Lần đầu vào khu vực học sau khi đăng nhập trên trình duyệt hỗ trợ Web Push, Cú Mây hỏi người học có muốn bật thông báo. Chọn **Bật thông báo** để cấp quyền hoặc **Để sau** để bỏ qua. Trong **Cài đặt → Thói quen học tập**, có thể bật lại, thay đổi giờ nhắc và tắt thông báo trên thiết bị. Nếu đã chặn quyền, hãy cho phép thông báo trong cài đặt trang web của trình duyệt trước. Trên máy dùng chung, tắt thông báo thiết bị trước khi đăng xuất vì đăng ký này vẫn hoạt động sau khi thoát tài khoản.

Khi triển khai lần đầu, chạy `pnpm db:migrate`, tạo cặp khóa bằng `node scripts/init-reminders.mjs` nếu chưa có, đặt `VAPID_SUBJECT` thành địa chỉ liên hệ dạng `mailto:` và giữ khóa trong môi trường máy chủ. Chạy trên HTTPS hoặc localhost. Docker Compose bật `STUDY_REMINDER_WORKER=true` cho máy chủ Node chạy liên tục. Mỗi 30 giây máy chủ local kiểm tra thiết bị đến giờ, bỏ qua người đã học. Migration `20261230000000_push_reminder_retry` thêm lease và thử lại push sau 5 rồi 10 phút, tối đa 3 lần/ngày; chỉ ghi ngày gửi khi đã gửi thành công hoặc lời nhắc đã được đọc. Worker này luôn tắt trên Vercel. Khi mở web, người học vẫn thấy lời nhắc trong ứng dụng dù chưa đăng ký Web Push.

### Email nhắc học

Trong phần Thói quen học tập, chọn **Nhận email nhắc học từ Cú Mây** và lưu. Email mặc định tắt, sử dụng cùng giờ Việt Nam với Web Push và có thể bật độc lập. Máy chủ dùng SMTP hiện có và nhúng ảnh PNG trong thư. Đặt `NEXTAUTH_URL` thành địa chỉ công khai khi triển khai để các liên kết học và tắt email hoạt động ngoài máy chủ.

Áp dụng migration `20261229000001_email_reminder_retry` sau migration email. Docker dùng bộ hẹn giờ khi có `SMTP_HOST` và `SMTP_FROM`. Sau khi SMTP chấp nhận thư, hệ thống ghi ngày gửi. Lỗi tạm thời được thử lại sau 5 rồi 10 phút, tối đa 3 lần trong ngày. Lỗi SMTP 5xx dừng đến ngày tiếp theo. Lệnh `pnpm exec tsx scripts/integration-email-reminders.ts` dùng PostgreSQL cục bộ và dựng thư trong bộ nhớ.

### Lịch production trên Vercel Hobby

Lịch chính là Neon Function `reminderclock`, với Function Trigger `study-reminders-minute` (`* * * * *`, đường dẫn `/tick`). Bộ hẹn giờ này không kết nối Postgres, nên vẫn chạy khi database ngủ. Nó gọi endpoint đã xác thực trên Vercel mỗi phút. Endpoint dùng Next Data Cache bền vững để lưu thời điểm cần nhắc tiếp theo, không đọc database khi chưa đến hạn. Đổi giờ/bật tắt email hoặc thiết bị, cập nhật admin và xác thực email làm hết hạn cache ngay. Khi đến hạn, server kiểm tra lại cài đặt, việc học trong ngày và trạng thái từng kênh rồi gửi; sau đó tính lần đánh thức tiếp theo. Giờ người học là UTC+7. Mục tiêu là xử lý trong phút đã chọn, không cam kết giao email/Web Push chính xác từng giây vì có cold start, retry và độ trễ của nhà cung cấp.

Khi tab học đang hiển thị, ứng dụng kiểm tra mỗi phút và sau khi lưu cài đặt. Nếu email của tài khoản đang đăng nhập đã đến hạn, máy chủ gửi bù với cùng cơ chế chống trùng của lịch tự động. GitHub Actions là lịch dự phòng mỗi 15 phút; gọi sớm chỉ đọc cache, không đánh thức Neon. Cache miss, deploy hoặc thay đổi cài đặt vẫn có thể cần đọc database. Không dùng cache trong bộ nhớ của một instance làm nguồn lịch.

1. Tạo khóa riêng bằng `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Lưu cùng giá trị `CRON_SECRET` ở Vercel Production và GitHub → Settings → Secrets and variables → Actions → Secrets. Giữ `STUDY_REMINDER_WORKER` tắt trên Vercel.
2. Deploy nhánh mặc định với cấu hình mới. Kiểm tra địa chỉ trong `.github/workflows/reminders.yml` đúng domain production, không chuyển hướng. Đặt repository variable `REMINDERS_ENABLED=true` trong Actions → Variables để bật lịch. Kiểm tra hạn mức Actions trước khi bật cho kho riêng tư.
3. Đặt secret server-only `REMINDER_SCHEDULER_SECRET` giống nhau ở Vercel Production và Neon Function; giữ `CRON_SECRET` riêng cho GitHub dự phòng. Source ở `functions/reminder-clock.ts`, đóng gói bằng `node scripts/bundle-reminder-clock.mjs` rồi ZIP tệp `index.mjs` ở gốc archive. Deploy function vào branch production, tạo trigger ở trạng thái tắt, xác minh `/health` và việc request công khai không gọi được `/tick`, rồi bật trigger sau khi web đã deploy. Xem cấu hình ở `functions/reminder-clock.json`. Thay source cần deploy lại Function; push Git không tự deploy Function.
4. Workflow Study reminders gọi `GET /api/cron/reminders` với Bearer token mỗi 15 phút theo lịch dự phòng, có thể trễ khi GitHub bận. Chạy thủ công dùng POST để kiểm tra SMTP và ảnh, không gửi thư hoặc Web Push. Xem số thư SMTP chấp nhận và số lỗi trong kết quả hoặc tìm `Study reminder run` trong Vercel Logs và `Reminder clock` trong Neon Function logs. Kết quả `skipped: true` là lượt cache chưa đến hạn, không truy vấn database. Mã 401 báo thiếu hoặc sai khóa, 503 báo lỗi xử lý. Kiểm tra local bằng `pnpm exec tsx scripts/integration-reminder-clock.ts` (hàm gửi giả lập, không gửi thật).

## Chạy ngay trên máy hiện tại

Yêu cầu Node.js 22.13+ hoặc 24, pnpm 11 và PostgreSQL chạy thường trực ở `localhost:5432`.

```powershell
pnpm install
Copy-Item .env.example .env
```

Tạo database `englishmaster`, cập nhật mật khẩu trong `DATABASE_URL`, sau đó chạy:

```powershell
pnpm db:generate
pnpm db:migrate
pnpm db:seed
pnpm dev
```

Mở **http://localhost:3000**. Dùng đúng origin này để khớp cấu hình chống CSRF. Nếu đổi cổng/hostname, cập nhật `NEXTAUTH_URL` rồi khởi động lại.

Tài khoản demo cục bộ:

| Vai trò  | Email                    | Mật khẩu mặc định trong chế độ local |
| -------- | ------------------------ | ------------------------------------ |
| Học viên | `demo@englishmaster.vn`  | `LearnEnglish!2026`                  |
| Quản trị | `admin@englishmaster.vn` | `LearnEnglish!2026`                  |

Mật khẩu seed lấy từ `DEMO_PASSWORD`. Không đưa tài khoản demo lên môi trường công khai. Seed không ghi đè mật khẩu tài khoản đã tồn tại. Các số liệu của tài khoản demo là lịch sử mẫu; tài khoản đăng ký mới bắt đầu từ 0. Dịch vụ PostgreSQL trên Windows được cấu hình Automatic nên không cần mở thêm terminal database mỗi lần chạy dự án.

## Những luồng đã triển khai

- Landing, đăng nhập email/mật khẩu, đăng ký có validation, ghi nhớ đăng nhập, OAuth tùy cấu hình, khôi phục mật khẩu qua SMTP.
- Onboarding mục tiêu/trình độ/thời gian, bài kiểm tra đầu vào 30 câu và kết quả CEFR ước tính theo 4 kỹ năng.
- Dashboard, đăng ký khóa học, bài học 6 phần, lưu từng bước, nộp quiz và giải thích đáp án.
- Từ vựng, phát âm, từ điển nội bộ, flashcard lật bằng click/Space, phím 1–4 và lịch ôn SM-2 điều chỉnh.
- Ngữ pháp, nghe bằng TTS hoặc URL bản thu, đọc có tra từ, ghi âm/nhận dạng lời nói, viết và lưu bản nháp.
- AI Tutor theo tình huống và CEFR, nhập bằng giọng nói, sửa lỗi có giải thích tiếng Việt, cụm từ gợi ý, lịch sử/xóa hội thoại và hạn mức theo gói.
- AI Writing chấm 5 tiêu chí, lưu lịch sử phản hồi và bản viết lại; AI Learning Recommendation phân tích quiz, điểm kỹ năng, tiến độ và lịch ôn.
- XP, streak theo múi giờ Việt Nam, huy hiệu, bảng xếp hạng tự nguyện, lịch học, heatmap, thống kê và gợi ý theo điểm kỹ năng.
- Yêu thích, ghi chú CRUD, hồ sơ/cài đặt, dark/light/system, nhắc học trong ứng dụng khi mở dashboard sau giờ đã chọn.
- Admin RBAC, tìm kiếm/lọc bảng, CRUD khóa học/bài học/từ vựng/ngữ pháp/bài nghe/bài đọc/câu hỏi, xuất bản/bản nháp, khóa/xóa học viên, cấp/thu hồi Premium thủ công.
- Upload ảnh bìa PNG/JPEG/WebP, thư viện bài viết, bảng giá và lưu sự quan tâm Premium. Không tạo giao dịch thanh toán giả.

Seed có **16 khóa học, 96 bài học, 1.000 mục từ, 72 chủ điểm ngữ pháp, 21 bài nghe, 21 bài đọc và 132 câu hỏi**.

## Cấu trúc và API

```text
src/app/                  App Router, trang công khai, workspace, API
src/components/           UI, layout, dashboard, course, learning, quiz, AI, admin
src/hooks/                Tải dữ liệu và quản lý trạng thái
src/lib/                  Auth, Prisma, Zod, bảo vệ request
src/services/             XP, quiz, SRS, thời gian học, phân quyền, AI, CMS
src/types/                Kiểu session và Web Speech
prisma/                   Schema, migration, nội dung và seed
scripts/                  Kiểm thử tích hợp và tạo admin
tests/                    Các bất biến của thuật toán và nội dung
docs/ARCHITECTURE.md       Kiến trúc, routes, components và thiết kế dữ liệu
```

Các API chính: `/api/auth/register`, `/api/courses`, `/api/courses/:id/enroll`, `/api/lessons/:id`, `/api/lessons/:id/progress`, `/api/quiz/:id`, `/api/quiz/submit`, `/api/vocabulary`, `/api/vocabulary/review`, `/api/dashboard`, `/api/notes`, `/api/favorites`, `/api/ai/status`, `/api/ai/chat`, `/api/ai/recommendation`, `/api/writing/analyze`, `/api/writing/submissions`, `/api/speaking/analyze`, `/api/admin/:module`.

Mutation dùng JSON và kiểm tra `Origin`; upload dùng multipart. API riêng của NextAuth sử dụng CSRF token của NextAuth. Đáp án quiz không được gửi trước khi nộp. Server kiểm tra enrollment và Premium hiện hành, tính điểm và ghi XP trong transaction khóa theo người dùng. Nộp đồng thời không cộng trùng XP; kết thúc phiên học lặp lại không cộng trùng thời gian; các khoảng thời gian chồng nhau được gộp.

## Kiểm tra

```powershell
pnpm typecheck
pnpm test
pnpm test:integration
pnpm build
```

Kiểm thử tích hợp yêu cầu database đã seed và server đang chạy tại `NEXTAUTH_URL` (hoặc `TEST_BASE_URL`). Nó tạo tài khoản có email `@example.test`, kiểm tra API rồi xóa dữ liệu đó. Bao gồm đăng ký, đăng nhập, RBAC, CSRF, placement, enrollment, tiến độ, nộp quiz đồng thời, SRS, quyền sở hữu ghi chú, lưu yêu thích, thời gian học, đăng nhập lại, admin CRUD và thu hồi session.

Kết quả xác minh ngày 08/09/2026 với Node 24: 11/11 kiểm thử logic đạt, gồm hợp đồng Structured Outputs; bộ kiểm thử tích hợp đạt; build production Webpack và kiểm tra TypeScript đạt. Migration PostgreSQL đã đồng bộ.

Chưa thực hiện kiểm thử tương tác bằng trình duyệt trong phiên xây dựng này. Micro, voice recognition, TTS, OAuth, email và AI cần được kiểm tra trên trình duyệt và tài khoản dịch vụ thực trước khi phát hành.

## Cấu hình dịch vụ

Sao chép các khóa cần thiết từ `.env.example`; không đưa secret vào frontend hoặc Git.

- **Google/Facebook:** client ID và secret. Callback: `/api/auth/callback/google` hoặc `/api/auth/callback/facebook`. Nút đăng nhập chỉ xuất hiện khi cấu hình đủ.
- **AI:** mặc định dùng Groq Free. Điền `GROQ_API_KEY`, giữ `AI_PROVIDER=groq` và tùy chọn `AI_MODEL` (mặc định `openai/gpt-oss-120b`) trong `.env`, sau đó khởi động lại `pnpm dev`. Request chỉ chạy phía server qua Responses API; hội thoại, bài viết và gợi ý đều dùng JSON Schema strict rồi kiểm tra lại bằng Zod trước khi lưu. Có thể chuyển lại OpenAI bằng `AI_PROVIDER=openai`, `OPENAI_API_KEY` và `AI_MODEL=gpt-4.1-mini`.
- Gói Free có 20 lượt chat, 5 lượt chấm Writing và 3 lượt tạo lộ trình trong cửa sổ 24 giờ. Premium không có hạn mức sản phẩm theo ngày; mọi gói vẫn có giới hạn ngắn hạn để ngăn gửi lặp ngoài ý muốn. Lịch sử được lưu trong PostgreSQL của dự án; nội dung gửi để phân tích được truyền tới nhà cung cấp AI đã cấu hình.
- **Email:** `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`. Token reset được băm SHA-256, hết hạn sau 30 phút, chỉ dùng một lần; đổi mật khẩu làm mất hiệu lực session cũ.
- **Proxy:** chỉ bật `TRUST_PROXY=true` khi reverse proxy do bạn quản lý **ghi đè** `X-Real-IP`. Khi đó có thêm giới hạn theo IP ngoài giới hạn tài khoản và ngưỡng bảo vệ tổng. Môi trường công khai nên có rate limiting tại proxy.

Tạo quản trị viên cho môi trường riêng bằng `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME` và `pnpm admin:create`. Mật khẩu không được ghi ra terminal.

## Luyện đề TOEIC / IELTS

Mục **Luyện đề TOEIC / IELTS** tại `/exams` có 6 bộ đề rút gọn, 72 câu do EnglishMaster biên soạn, ở ba mức cơ bản / trung cấp / nâng cao. TOEIC mẫu có hoàn thành câu, đọc và nghe tổng hợp bằng giọng trình duyệt; IELTS mẫu tập trung Academic Reading với trắc nghiệm, True/False/Not Given và trả lời ngắn có giới hạn số từ. Kết quả là số câu đúng và phần trăm chính xác; không chuyển đổi tuyến tính thành điểm TOEIC hoặc band IELTS chính thức.

Sau khi cập nhật code, dừng dev server nếu Prisma engine đang bị khóa trên Windows rồi chạy:

```powershell
pnpm db:generate
pnpm db:migrate
pnpm db:seed:exams
pnpm dev
```

`ExamPaper` lưu đề; `ExamAttempt` lưu bài làm, đáp án, thời điểm bắt đầu/hết hạn/nộp bài và bản sao nội dung đề. Chế độ ôn tập đếm thời gian trôi qua từ khi bắt đầu, gồm cả thời gian rời trang; chế độ kiểm tra dùng hạn nộp do server đặt. Tải lại trang hoặc đổi đồng hồ máy không reset thời hạn server. Đáp án tự lưu khi thay đổi; bản nháp chưa gửi còn được giữ trên thiết bị để gửi lại sau khi có kết nối, nếu bài chưa hết hạn. Khi hết hạn, UI khóa và tự gửi yêu cầu nộp. Nếu trình duyệt đã đóng hoặc mất mạng, bài vẫn hết hạn theo server; lần truy cập tiếp theo sẽ chốt kết quả từ đáp án đã lưu tại thời hạn, không nhận đáp án gửi muộn. Không cần cron cho từng bài.

Chấm điểm và giải thích chỉ được trả sau khi nộp. Gửi lại yêu cầu nộp không tạo thêm bài hoặc thay đổi điểm. Đề chỉnh sửa sau đó không làm thay đổi lịch sử đã lưu. Có thể bổ sung đề trong `prisma/exam-content.ts`; `pnpm db:seed:exams` chỉ đồng bộ bộ đề. Lệnh thủ công `pnpm db:sync-content` cũng seed các bộ đề này qua `prisma/seed.ts`; deploy không chạy seed.

Kiểm tra: `pnpm typecheck`, `pnpm test`. Sau khi migrate/seed, chạy `pnpm test:exams:integration` để kiểm tra với PostgreSQL local thật; script tạo một tài khoản tạm, kiểm tra lưu/tiếp tục bài, bắt đầu đồng thời, tự nộp quá hạn, chặn đáp án muộn và lịch sử, rồi xóa đúng tài khoản tạm cùng bài làm thử. Script từ chối database không ở localhost.

Khi `pnpm dev` đang chạy ở `http://localhost:3000`, chạy thêm `pnpm test:exams:http` để kiểm tra route HTTP thật (bao gồm export `PUT`), lưu/đọc lại đáp án và nộp bài có chấm điểm/giải thích. Script dùng phiên đăng nhập của tài khoản test tạm riêng, không dùng tài khoản học viên; chỉ chấp nhận máy chủ và database local, rồi xóa dữ liệu test. Có thể đặt `EXAM_TEST_BASE_URL` nếu dev server chạy ở cổng local khác.

## Premium bằng chuyển khoản QR và SePay

Migration `20261016010000_bank_transfer_premium` bổ sung cấu hình ngân hàng và mở rộng bảng `Payment` cho đơn chuyển khoản. Migration `20261019000000_generated_vietqr` bổ sung mã ngân hàng và URL QR tự sinh theo từng đơn, không xóa ảnh/đơn cũ. Chạy `pnpm db:migrate`, `pnpm db:generate`, rồi khởi động lại `pnpm dev` (dừng server trước khi generate nếu Windows đang khóa DLL). Migration không tự bật thu tiền hoặc tạo tài khoản nhận tiền mẫu.

1. Admin vào **Gói thành viên** (`/admin/subscriptions`), nhập tên ngân hàng, mã ngân hàng/BIN VietQR (VD: `970415` hoặc `ICB` cho Vietinbank), tên chủ tài khoản và số tài khoản. Điền đủ thông tin sẽ tự hiện QR xem trước tài khoản nhận, không cần upload ảnh. Nhập giá 1 tháng/12 tháng và thông tin hỗ trợ, bật đăng ký rồi lưu. Mã ngân hàng là BIN hoặc mã viết tắt VietQR, không phải tên chi nhánh. QR xem trước chưa có số tiền/mã đơn và chưa áp dụng cho học viên cho đến khi lưu. Luôn quét thử để kiểm tra tài khoản thực; hệ thống không tự tra cứu/xác thực chủ tài khoản ngân hàng.
2. Học viên vào **Gói học & thanh toán** (`/billing`) hoặc từ `/pricing`, tạo đơn. Server chốt giá, tài khoản, mã ngân hàng, mã đơn `EM…` rồi tạo URL VietQR có `amount`, `addInfo` và `accountName`; client không được quyết định số tiền hoặc URL. QR được điền sẵn số tiền và mã đơn, học viên vẫn phải kiểm tra trên ứng dụng ngân hàng trước khi xác nhận. Mỗi người chỉ có một đơn đang mở. Giá, ngân hàng và URL QR được chụp lại theo đơn; sửa cấu hình không đổi đơn cũ. Đơn tạo trước khi chuyển sang VietQR vẫn dùng đúng ảnh QR cũ, không tự thay tài khoản nhận bằng cấu hình mới.
3. Khi giao dịch được xác nhận và học viên vẫn ở trong không gian học tập, hệ thống tự mở chi tiết đơn trong tab Lịch sử giao dịch. Nếu đã cấu hình SMTP, học viên nhận email có link mở lại đơn và admin nhận thông báo tại `BILLING_ADMIN_EMAIL`. Nếu giao dịch chưa được xác nhận, học viên có thể tải biên lai và gửi yêu cầu đối soát. Biên lai chỉ người sở hữu và admin được xem.
4. Admin kiểm tra sao kê rồi nhập mã giao dịch ngân hàng. Nếu chuyển thiếu, chọn **Đã nhận một phần**, nhập số tiền của lần chuyển đó và xác nhận. Học viên nhận thông báo trong web và thấy số tiền còn thiếu cùng QR mới trên cùng đơn hàng. Nếu đã nhận đủ, admin chọn **Đã nhận đủ tiền** để duyệt. Migration `20261203000003_payment_transfers` tạo bảng ghi riêng từng khoản đã xác nhận và chống dùng lại mã giao dịch.
5. Gói mới bắt đầu khi được duyệt; gia hạn cộng 1 hoặc 12 tháng lịch từ ngày hết hạn còn hiệu lực. Gói đã hết hạn bắt đầu lại từ lúc duyệt; gói cấp trọn đời không bị rút ngắn. Các chức năng Premium kiểm tra `Subscription.currentPeriodEnd`, không chỉ vai trò `PREMIUM`. Học viên thấy trạng thái và thông báo khi mở gói; không tự gia hạn / tự trừ tiền. Đơn bị từ chối có lý do và được gửi yêu cầu đối soát lại; không chuyển tiền lại chỉ vì bị từ chối.
6. Nếu chuyển thừa, admin chọn **Chuyển thừa · Yêu cầu tài khoản nhận hoàn** và nhập khoản thực nhận cùng mã giao dịch trên sao kê. Hệ thống tính phần chênh lệch và ghi nhận phần giá gói. Học viên mở **Lịch sử giao dịch** để nhập tài khoản đã dùng thanh toán. Admin dùng bộ lọc **Chờ hoàn khoản chuyển thừa**, kiểm tra người nhận, chọn **Bắt đầu xử lý**, chuyển đúng phần thừa qua ứng dụng ngân hàng và ghi mã giao dịch hoàn. Người học xem trạng thái và số tài khoản đã che bớt; sau khi hoàn, hệ thống xóa họ tên và số tài khoản đầy đủ khỏi yêu cầu. Migration `20261203000004_payment_refunds` tạo bảng lưu các khoản hoàn.

QR mới dùng Quick Link `https://img.vietqr.io/image/<BANK_CODE>-<ACCOUNT_NO>-compact.svg` tương tự logic tham khảo từ `luxhomes_server/src/models/payment.model.js`, không gọi API Generate và không cần upload ảnh. Dùng SVG theo khuyến nghị hiện tại của [VietQR](https://www.vietqr.io/qr-dong) và [thông báo chuyển đổi](https://www.vietqr.io/thong-bao-cap-nhat). Khi hiển thị ảnh, trình duyệt gửi mã ngân hàng, số tài khoản, tên người nhận, cùng số tiền và mã đơn (đối với QR đơn) tới VietQR; không gửi email học viên, mật khẩu, OTP hoặc ảnh biên lai. QR xem trước được cập nhật sau khi nhập ổn định để tránh gửi request mỗi phím bấm. Nếu dịch vụ tạo ảnh lỗi, UI báo rõ và vẫn có thông tin để đối chiếu/chuyển khoản thủ công; không coi việc tải được ảnh là đã thanh toán hoặc xác thực chủ tài khoản.

Chỉ biên lai và ảnh QR của các đơn cũ còn lưu trong `PaymentImage` (PostgreSQL), không ghi vào filesystem tạm của Vercel. Ảnh cũ được giữ để lịch sử không bị đổi. Cần theo dõi dung lượng database và chuyển biên lai sang object storage khi tăng quy mô. Thông tin ngân hàng/giá/đơn tiền là dữ liệu vận hành, không nằm trong seed và không bị seed ghi đè. Cấu hình thông tin nhận tiền riêng trên production sau khi deploy; dữ liệu local không tự đồng bộ lên Vercel. Cấu hình cũ cần bổ sung mã ngân hàng/BIN rồi lưu trước khi tạo đơn mới.

**Bật SePay trên Vercel Production**

1. Kết nối tài khoản nhận tiền trong SePay Live. Tạo webhook cho tài khoản đó, chọn sự kiện **Có tiền vào**, định dạng **JSON**, xác thực **API Key** và bật gửi lại khi máy chủ trả lỗi. URL webhook là `https://www.studytomaster.site/api/webhooks/sepay`. Để hệ thống đọc mã `EM…` từ nội dung chuyển khoản, tắt lọc theo tiền tố và tắt **Bỏ qua giao dịch không có mã thanh toán**. [Hướng dẫn webhook SePay](https://docs.sepay.vn/tich-hop-webhooks.html).
2. Đặt `SEPAY_WEBHOOK_API_KEY` trong Vercel với cùng khóa đã lưu trong webhook. Đặt `SEPAY_BANK_CODE` và `SEPAY_ACCOUNT_NUMBER` đúng theo cấu hình Premium trong admin, giữ số 0 ở đầu nếu có. Đặt `SEPAY_BANK_GATEWAY` theo giá trị `gateway` của ngân hàng trong payload SePay. Redeploy Production để áp dụng biến và migration. `PREMIUM_SALES_ENABLED=true` và công tắc bật thanh toán trong admin vẫn điều khiển việc nhận đơn mới.
3. Webhook chỉ mở hoặc gia hạn Premium khi tài khoản nhận, mã đơn và số tiền còn thiếu đều khớp. Các khoản thiếu hoặc thừa xuất hiện trong nhật ký SePay để admin đối soát. Nếu khoản bổ sung thiếu mã giao dịch ngân hàng và có khoản trước đó chưa được liên kết với ID SePay, admin xác nhận khoản bổ sung bằng sao kê. Webhook gửi lại không cộng tiền hay thời hạn lần nữa. Khi thử với SePay Test Mode, dùng URL, khóa và database thử nghiệm riêng.

Kiểm thử: `pnpm test`, `pnpm typecheck`; khi dev server và PostgreSQL local đang chạy, `pnpm test:billing:http`. Unit test kiểm tra URL VietQR, encoding, số tiền/mã đơn do server quyết định, bảo vệ giá trị đầu vào và việc lưu snapshot. HTTP test dùng tài khoản/đơn tạm, kiểm tra quyền, QR cũ, URL QR mới, ảnh biên lai riêng tư, upload biên lai giả, xác nhận giao dịch, duyệt lặp/đồng thời, gia hạn và từ chối/hủy; dọn đúng dữ liệu test. Không dùng phiên học viên thật, không đổi cấu hình ngân hàng/giá thật và từ chối chạy vào host/database không phải local. Các integration test không gửi request tới VietQR với thông tin tài khoản thật.

## Học tiếng Anh và tiếng Trung

Ở thanh trên cùng của khu học tập, chọn **Tiếng Anh / Tiếng Trung**. Hệ thống lưu lựa chọn vào `Profile.targetLanguage` (`en` / `zh`), đăng ký khóa nhập môn khả dụng nếu chưa có, rồi mở bài chưa hoàn thành gần nhất của ngôn ngữ đó. Chuyển lại sẽ tiếp tục đúng bài/bước cũ; không xóa tiến độ, flashcard hoặc bài viết của ngôn ngữ còn lại. `Profile.language` vẫn là tùy chọn ngôn ngữ giao diện, không phải ngôn ngữ học.

Khóa học/bản đồ, từ vựng, flashcard, ngữ pháp, nghe, nói, đọc, viết, bài luyện tập, tìm kiếm và hội thoại AI được lọc theo ngôn ngữ học. Tiến độ bài, từ đang học, lịch ôn và điểm kỹ năng được xem riêng theo ngôn ngữ; XP, chuỗi ngày, thời gian học, mục tiêu ngày và gói Premium dùng chung tài khoản. Kiểm tra CEFR, điều chỉnh lộ trình tiếng Anh và bộ đề TOEIC/IELTS vẫn là nội dung **tiếng Anh**, có thông báo rõ khi truy cập từ chế độ tiếng Trung.

Bộ tiếng Trung dùng **chữ giản thể + Pinyin + nghĩa tiếng Việt**. Ngoài khóa nhập môn 6 bài, có **10 khóa mới × 4 bài**, tổng **11 khóa, 46 bài, 184 câu hỏi**: nhịp sống mỗi ngày, gọi món, mua sắm, hỏi đường, du lịch/khách sạn, giao tiếp bạn bè, sức khỏe/hỗ trợ, học tập/công việc, kể chuyện/trải nghiệm, ý kiến/dự định. Tám khóa mới ở mức Cơ bản, hai khóa cuối ở mức Trung cấp; hiện tất cả khóa Trung này dùng được với Free. Mỗi bài có bốn từ/cụm từ, đoạn đọc bốn câu kèm dịch Việt, nghe TTS, xếp câu, ngữ pháp, bài nói, đề viết và quiz giải thích. Pinyin của đoạn mới tạo bằng `pinyin-pro` cục bộ khi seed, giữ thanh gốc và được ghi rõ là tự động; không gọi AI trả phí. Đây là các bài ngắn tự biên soạn, không phải giáo trình HSK chính thức hoặc chứng nhận trình độ. Nội dung sức khỏe chỉ dùng để luyện ngôn ngữ, không phải hướng dẫn điều trị.

Thư viện có bộ **3.000 từ** cộng đồng cùng các từ khóa học; số từ mới thực nhập phụ thuộc các từ đã có. Khóa mở rộng tìm từ theo `word`, dùng lại đúng ID và không ghi đè nghĩa/câu ví dụ đã được chỉnh sửa, giữ flashcard và lịch ôn. ID bài/câu hỏi cố định; không ghi bảng tiến độ hay tự đăng ký khóa mới cho người học. Các khóa được seed theo transaction từng khóa, chạy lại không nhân bản; các bộ luyện tập kỹ năng tiếng Trung được mở rộng theo. `pnpm db:seed:chinese` đồng bộ riêng nội dung Trung; `pnpm db:seed` và lệnh thủ công `pnpm db:sync-content` cũng bao gồm các khóa mới. Không cần migration riêng cho đợt bổ sung này.

Quản trị viên có thể chọn `language` khi tạo/sửa nội dung và nhập Pinyin; nội dung gắn vào bài học phải cùng ngôn ngữ với khóa học. Từ vựng vẫn giữ ràng buộc `word` duy nhất toàn hệ thống để tương thích các bộ nhập hiện tại; nếu mở rộng các ngôn ngữ có cách viết trùng nhau, cần nâng cấp khóa này và các script nhập dữ liệu.

Lần đầu cập nhật trên máy local:

```powershell
# Dừng pnpm dev trước db:generate nếu Windows đang khóa Prisma DLL.
pnpm db:migrate
pnpm db:generate
pnpm db:seed:chinese
pnpm dev
```

Lệnh seed tiếng Trung có thể chạy lại, không tạo tài khoản demo hoặc xóa dữ liệu học viên. Gói 3.000 từ dùng insert-only/skip-duplicates, không ghi đè nghĩa hoặc bản dịch câu đã được chỉnh sửa. `pnpm db:seed` và lệnh thủ công `pnpm db:sync-content` cũng đồng bộ bộ nội dung này sau migration; không cần copy tài khoản/progress từ local lên production. Dữ liệu đã được commit trong `prisma/data/chinese-vocabulary-3000.json`, deploy không cần tải nguồn ngoài hoặc gọi AI. Muốn tái tạo artifact từ các phiên bản nguồn cố định, chạy `pnpm vocabulary:build:chinese` (chỉ tạo file, không nhập DB).

Nút **Nghe câu ví dụ** có ở thẻ từ vựng, từ điển, chi tiết từ trong bài đọc và mặt sau flashcard của cả tiếng Anh lẫn tiếng Trung, tách khỏi nút nghe từ đơn. Có chọn giọng và tốc độ; chế độ Quiz ưu tiên 80 bản thu gốc, còn lại đọc bằng Aria. Docker Compose chạy dịch vụ `speech` (edge-tts), gửi văn bản cần đọc tới Microsoft. Khi chạy web riêng, đặt `SPEECH_URL` tới dịch vụ này trong mạng riêng (mặc định `http://127.0.0.1:8097/`). Không công khai cổng dịch vụ. Giọng được lưu theo ngôn ngữ trong trình duyệt. Chấm nói là độ khớp lời nhận dạng, không phải điểm thanh điệu/phát âm. Chấm viết, hội thoại và tra từ tự động ngoài thư viện cần dịch vụ AI đã cấu hình, dùng chung hạn mức tài khoản.

Trong **Luyện nói** và bước **Nói** của bài học, phiên âm hiển thị ngay dưới câu mẫu: Trung dùng Pinyin có dấu (ưu tiên bản lưu đúng đoạn; thiếu thì chuyển cục bộ), Anh dùng IPA tham khảo theo giọng Mỹ. Năm câu nói tiếng Anh mặc định có IPA đi kèm không cần AI; câu khác gọi `POST /api/speaking/phonetics` qua dịch vụ AI đã cấu hình, tối đa 1.000 ký tự nguồn và 2.200 token đầu ra. Chỉ gửi câu mẫu, không gửi bản ghi giọng nói. API yêu cầu đăng nhập/Origin hợp lệ, kiểm tra JSON/IPA, có thử lại khi lỗi; cache trong tiến trình tối đa 200 câu/7 ngày và gộp yêu cầu đồng thời. Tạo IPA mới giới hạn 12 lượt/phút/người và 100 lượt/phút toàn hệ thống, không trừ vào lượt chat. Cache không bền vững qua cold start/deploy; IPA AI có thể sai và giọng TTS được chọn có thể khác giọng Mỹ tham khảo. Không sửa schema hoặc lưu đè nội dung học.

Ngay dưới phiên âm có **Nghĩa tiếng Việt** của toàn bộ câu/đoạn mẫu. Năm câu nói Anh mặc định có bản dịch sẵn; các đoạn Trung ưu tiên bản dịch khớp chính xác trong bài nghe/bài đọc/câu ví dụ, không lấy nghĩa từ vựng ghép thành bản dịch và không dùng bản dịch của cả đoạn để gán cho một câu con. Thiếu dữ liệu thì `POST /api/speaking/translation` dịch bằng AI (tối đa 1.000 ký tự nguồn/1.800 token đầu ra, 20 lượt tạo/phút/người và 100 lượt/phút toàn hệ thống); có nhãn AI, cache tiến trình 200 câu/7 ngày, gộp yêu cầu và nút thử lại khi lỗi. Không ghi DB hoặc trừ vào lượt chat; đổi bài hủy nhận kết quả cũ để không hiện nhầm bản dịch.

**Kiểm tra phát âm từ / câu ví dụ** mở hộp thoại nghe mẫu → chủ động cho phép micro → đọc → dừng và đối chiếu. Dùng Web Speech Recognition (`en-US` / `zh-CN`) cùng MediaRecorder, không cần thêm API key hay migration. Chỉ tính độ khớp bản nhận dạng cuối, nêu từ/chữ còn thiếu hoặc khác mẫu; không giả lập điểm âm vị, ngữ điệu hoặc thanh điệu. Khớp 100% vẫn không chứng nhận phát âm chuẩn. Bản thu nghe lại chỉ giữ bằng Blob URL trong lần mở hộp thoại; ứng dụng không tải âm thanh hoặc transcript lên server, không đổi XP/lịch ôn. Tuy nhiên dịch vụ nhận dạng của trình duyệt có thể gửi âm thanh tới máy chủ của họ và cần mạng; UI thông báo trước khi bắt đầu. Thu tối đa 45 giây; đóng hộp thoại/đổi nội dung dừng micro và hủy nhận dạng, kể cả khi quyền micro được cấp muộn. Không hỗ trợ nhận dạng thì chỉ thu và nghe lại; lỗi quyền/mạng hoặc không có lời nhận dạng cuối không được coi là điểm phát âm 0.

Gói 3.000 từ ghép danh sách/Pinyin từ Complete HSK Vocabulary, nghĩa Việt từ CVDICT qua bản lưu thaoshibe và câu ví dụ từ hsk-sentences-audio. Chỉ nhận mục khớp Pinyin **cả thanh điệu**, có câu ví dụ chứa đúng token từ; dữ liệu cộng đồng vẫn có thể còn lỗi và chưa được hiệu đính thủ công toàn bộ. Câu mới chưa có sẵn bản dịch Việt: UI dùng luồng dịch AI khi mở thẻ nếu đã cấu hình, rồi lưu kết quả để lần sau không dịch lại. Không tự dịch hàng loạt hoặc lấy nghĩa từ ghép giả thành bản dịch câu. Xem `ATTRIBUTION.md` và `/data/chinese-vocabulary-attribution.json` để biết nguồn, phiên bản cố định và giấy phép CC BY-SA 4.0.

Các nút **Xem Bính âm / Cách viết chữ Hán / Luyện viết nét** có cho cả từ vựng và câu ví dụ tiếng Trung ở thẻ từ, flashcard, từ điển và chi tiết từ trong bài đọc. Công cụ của từ ở ngoài nút lật flashcard; công cụ câu ví dụ xuất hiện sau khi lật. Bính âm ưu tiên bản lưu của từ; câu chưa có bản lưu dùng `pinyin-pro@3.29.5` chạy cục bộ, giữ thanh gốc, không gọi AI/API dịch và không tự lưu đè vào DB. Cách đọc tự động theo ngữ cảnh có thể còn sai với tên riêng/từ đa âm; không thay thế bài học thanh điệu.

Trong hộp thoại, chọn từng chữ rồi **Viết mẫu / Nét trước / Nét tiếp** hoặc chuyển **Tự viết**. Hanzi Writer `3.7.3` nhận chuột/bút/chạm, đối chiếu hình nét, thứ tự và hướng đi; viết sai được thử lại, hai lần sai có gợi ý. Không tự tính đúng sau nhiều lần sai. Có **Gợi ý nét tiếp / Viết lại / Chữ tiếp**, số nét khớp và số lần thử sai; kết quả và các chữ đã viết xong chỉ giữ trong lần mở hiện tại, không phải điểm thư pháp/chứng chỉ. Câu ví dụ được tách từng chữ theo thứ tự, giữ các chữ lặp, bỏ dấu câu khỏi phần luyện viết. Không đổi tiến độ, lịch ôn hay XP; phím tắt chấm flashcard tạm ngừng trong hộp thoại và không chiếm phím của các nút công cụ. Đóng hoặc đổi chữ dừng phiên viết và dọn pointer listeners. Hoạt động trên desktop/mobile và tôn trọng cài đặt giảm chuyển động.

Dữ liệu nét chữ được tải trực tiếp từ jsDelivr, gói `hanzi-writer-data@2.0.1`, chỉ khi mở và chỉ cho chữ đang chọn; không cần API key, không gọi AI hoặc sửa schema/seed. Tải lần đầu cần Internet; cache trong phiên trình duyệt tối đa 100 chữ. Không gửi cookie hoặc referrer đến CDN; CDN nhận địa chỉ IP của trình duyệt như các tài nguyên ngoài khác. Chữ thiếu dữ liệu/mất mạng có thông báo và nút thử lại, không dựng nét giả. Nguồn và giấy phép Arphic được dẫn ngay trong hộp thoại và `ATTRIBUTION.md`.

Kiểm thử: `pnpm test`, `pnpm typecheck`, `pnpm test:languages:http` (cần server + DB localhost đang chạy). Có thể đặt `LANGUAGES_TEST_BASE_URL=http://localhost:3101` để chạy với server kiểm thử riêng. HTTP test chỉ tạo/xóa đúng tài khoản tạm, không gọi AI trả phí hoặc thay đổi người học thật; kiểm tra chọn ngôn ngữ, thư viện/flashcard/hội thoại riêng, tiếp tục bài và giữ nguyên CEFR tiếng Anh.

`pnpm test:chinese:courses:http` kiểm tra riêng 10 khóa mới: Free đăng ký học được, đủ nội dung tham chiếu, không lộ đáp án trước khi nộp, lưu bước/tiếp tục bài và hoàn thành quiz. Cũng chỉ dùng server/DB localhost và dọn tài khoản tạm sau khi chạy.

## Roadmap liên tục và bảng phát âm

Bản đồ hiển thị liên tục các cấp độ với đường đi uốn lượn, icon hoạt động và linh vật **Cú Mây — cú tím đeo khăn xanh**. Mây là SVG riêng của website, có 8 biểu cảm: vẫy chào, đọc sách, ăn mừng, suy nghĩ, nháy mắt, cổ vũ, nghỉ ngơi và ngạc nhiên. Biểu cảm thay đổi theo chặng học và tiến độ; chuyển động tôn trọng thiết lập giảm chuyển động. Bộ hình SVG và PNG nền trong suốt dùng chung cho web/fanpage nằm tại `public/brand/owl-may/`, xem tại `/brand/owl-may/index.html`. Chạy `pnpm exec tsx scripts/export-mascot.ts` để xuất lại từ component gốc khi cập nhật thiết kế (dùng Sharp đi kèm Next.js).

Nút học vượt nằm ngay đầu từng khóa trên bản đồ và trang chi tiết khóa: khóa đang học cho kiểm tra để chuyển sang khóa kế tiếp; khóa phía trước cho kiểm tra để bắt đầu tại khóa đó. Ở khóa cuối, nút ghi rõ **Học vượt tới bài cuối**. Các trạng thái hoàn thành, học vượt, bài hiện tại và quyền Premium vẫn lấy từ máy chủ.

**Khóa học → Lộ trình liên tục** và **Lộ trình của tôi** dùng chung bản đồ bài học: tiếng Anh chia A1–C2; tiếng Trung chia nhập môn, giao tiếp cơ bản/trung cấp và các bộ luyện HSK 1–5. Chỉ bài đã xuất bản mới được tính vào tiến độ; chặng chưa có nội dung hiện trạng thái đang bổ sung. Roadmap nối các khóa theo thứ tự, lưu nguyên ID/tiến độ bài cũ, cho ôn lại bài đã xong và tự đăng ký khóa chứa bài kế tiếp. Bài Premium không chặn các bài miễn phí phía sau. Thư viện khóa học vẫn có tab riêng để khám phá độc lập.

Chỉnh cấp độ, tiêu đề chặng và thứ tự ưu tiên khóa trong `src/lib/learning-roadmap.ts`. `GET /api/roadmap` trả bản đồ theo ngôn ngữ đang chọn (khách có thể xem bản tiếng Anh); `POST /api/roadmap/start` yêu cầu đăng nhập và kiểm tra lại bài đang mở ở phía server trước khi đăng ký khóa. Hoàn thành bài học rồi chọn **Tiếp tục hành trình** để chuyển qua ranh giới khóa học.

**Học vượt tới đây** nằm ở đầu cấp độ/chặng chưa mở. `POST /api/roadmap/checkpoint` tạo bài kiểm tra từ 3–10 câu thuộc phần trước điểm đến, xoay vòng giữa các nhóm cấp độ/kỹ năng hiện có. Câu hỏi được sao lưu cố định để đề không đổi giữa lúc làm. Đúng ít nhất **80%** mới mở điểm đến; không tự đánh dấu các bài bỏ qua là đã hoàn thành, không cộng XP cho học vượt và không sửa trình độ đầu vào. Các bài trước đó có nhãn **Đã học vượt · Ôn lại** và vẫn học lại được. Kết quả đạt lưu trong lượt làm quiz theo tài khoản/ngôn ngữ; lần kiểm tra không đạt không thay đổi điểm tiếp tục học. Quyền Premium và trạng thái xuất bản vẫn được kiểm tra ở máy chủ. Không cần migration mới.

**Phát âm** (`/pronunciation`) có 44 âm IPA theo mẫu Anh–Anh truyền thống; **Pinyin & thanh điệu** có 4 thanh chính + thanh nhẹ, 21 thanh mẫu, 36 vận mẫu và nhóm y/w. Cấu hình âm, ví dụ, khẩu hình và bài luyện nằm trong `src/lib/pronunciation-curriculum.ts`. Nút nghe đọc **từ ví dụ**, phụ thuộc giọng TTS có trên thiết bị; đây không phải bản ghi âm vị riêng lẻ. Bài luyện chia tối đa 5 câu, dùng hệ thống quiz/XP hiện có; chỉ câu trả lời đúng mới được lưu vào tiến độ theo tài khoản/ngôn ngữ. Nghe mẫu không tự đánh dấu đã học. Bài luyện được tạo từ cấu hình khi bắt đầu, không cần migration hay chạy lại seed cho bảng âm. Việc ghi âm đối chiếu là tùy chọn và không chứng nhận phát âm/âm vị/thanh điệu chuẩn.

Chạy `pnpm test:roadmap:http` với server ở `http://localhost:3001`, hoặc đặt `ROADMAP_TEST_BASE_URL`. Script chỉ chạy với server/DB localhost, tạo rồi dọn đúng tài khoản kiểm thử; kiểm tra mở khóa, chuyển khóa, lưu kết quả âm, tách ngôn ngữ và không cộng XP lặp.

## Luyện nói theo chủ đề và hội thoại giọng nói

Thư viện thêm 60 câu tiếng Anh và 160 câu tiếng Trung ngắn từ nội dung khóa học, chia 10 chủ đề, có nghĩa Việt; tiếng Trung có Pinyin. Chọn **Luyện nói → Câu mẫu theo chủ đề**, lọc chủ đề/tìm câu rồi nghe và luyện. Danh sách hiển thị 12 câu mỗi trang; các bài cũ vẫn được giữ. Đồng bộ local bằng `pnpm db:seed:speaking`; lệnh thủ công `pnpm db:sync-content` cũng đồng bộ bộ câu này. Không cần migration, không xóa tiến độ học.

Trong **Luyện nói → Hội thoại với AI**, chọn tình huống, bấm micro, nói tối đa 28 giây rồi xem lại lời nhận dạng. Bấm **Dùng lời nói này**, sửa nếu cần rồi gửi. Có thể bật **AI tự đọc câu trả lời** hoặc nghe từng phản hồi. Hội thoại dùng cấu hình Groq và hạn mức chat hiện có; nhận dạng giọng nói phụ thuộc trình duyệt/mạng (khuyên dùng Chrome/Edge). Bản thu chỉ giữ tạm trên thiết bị; trình duyệt có thể gửi âm thanh tới dịch vụ nhận dạng của họ. Groq chỉ nhận văn bản, góp ý ngữ pháp/cách dùng từ, không chấm âm vị hay thanh điệu.

### Bật chấm phát âm thật bằng Azure Speech (tùy chọn)

1. Trong Azure Portal, tạo **Speech resource** thuộc Azure AI services, chọn subscription và region có hỗ trợ Speech. Vào **Keys and Endpoint** để lấy key và region của chính resource đó. Kiểm tra mức phí/quota của subscription trước khi bật.
2. Thêm vào `.env` local (không commit, không gửi key qua chat):

   ```dotenv
   AZURE_SPEECH_KEY=your-speech-resource-key
   AZURE_SPEECH_REGION=southeastasia
   ```

   Region trên chỉ là ví dụ: thay đúng mã region trong resource. Không dùng endpoint URL làm region. Trên Vercel, thêm hai biến ở Project Settings → Environment Variables cho môi trường cần dùng, rồi redeploy. Không đặt tiền tố `NEXT_PUBLIC_`.
3. Khởi động lại server local. Vào một câu mẫu hoặc câu sửa trong hội thoại, bấm **Luyện phát âm câu này** → nghe mẫu → **Thu âm đọc lại** → dừng → nghe lại → **Chấm phát âm**. Chỉ lần bấm chấm mới gửi WAV/câu mẫu qua server tới Azure; ứng dụng không lưu bản thu trong DB. Tham khảo chính sách xử lý dữ liệu Azure của tổ chức trước khi sử dụng.
4. API `/api/speech/assessment` hỗ trợ `en-US` và `zh-CN`, WAV PCM16 mono 16 kHz, dưới 30 giây (micro tự dừng sau 28 giây). Kết quả gồm độ chính xác, trôi chảy, đọc đủ, điểm phát âm và từ/âm cần luyện. Không có điểm thanh điệu tiếng Trung riêng; điểm tự động không thay thế giáo viên. Khi chưa có key, chỉ hiển thị thông báo chưa cấu hình, không trả điểm giả.

Để bảo vệ chi phí, mỗi tài khoản (kể cả Premium) tối đa 20 **yêu cầu** chấm âm thanh trong cửa sổ 24 giờ, 8/phút; toàn hệ thống 100/phút. Yêu cầu đã gửi nhưng Azure lỗi vẫn tính lượt. Đây là hạn mức riêng với chat Groq, không phải cam kết Azure miễn phí. Audio thật chưa được kiểm thử khi chưa có credentials; bộ test sử dụng dữ liệu âm thanh tổng hợp và phản hồi Azure giả lập, không gọi dịch vụ trả phí.

Tài liệu chính thức: [Azure short-audio REST / pronunciation assessment](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/rest-speech-to-text-short), [ngôn ngữ được hỗ trợ](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/language-support?tabs=pronunciation-assessment).

## Triển khai

```powershell
pnpm build
pnpm start
```

Hoặc dùng Dockerfile đi kèm và PostgreSQL được quản lý riêng. Cung cấp `DATABASE_URL`, `NEXTAUTH_URL` và `NEXTAUTH_SECRET` ở runtime; chạy `prisma migrate deploy` trước khi phục vụ người dùng. Thư mục `public/uploads` cần volume bền vững khi chạy một instance. Chuyển upload sang object storage trước khi chạy nhiều instance.

Trên Vercel, kết nối repository Git và chọn đúng **Production Branch** trong Project Settings. Chỉ khi commit được **push** lên nhánh đó, Vercel mới tự chạy build/deploy production; commit trên máy chưa kích hoạt Vercel. `vercel.json` dùng `pnpm run vercel-build`: tạo Prisma Client, chạy migration còn thiếu rồi build ứng dụng. Deploy không chạy seed hoặc nhập từ vựng. Khi chủ động cập nhật nội dung học, chạy riêng `pnpm db:sync-content` với `DATABASE_URL` của database cần cập nhật; lệnh này đọc `.env` nếu có, chạy seed `--content-only` và nhập hai gói SQL. Không chạy lệnh này để chuyển database vì có thể ghi đè nội dung biên tập. Preview từ chối đồng bộ nội dung. Hai tệp SQL chỉ chèn từ chưa tồn tại (`ON CONFLICT ("word") DO NOTHING`), không sửa tiến độ học. Gói bổ sung được nguồn Openjam gắn nhãn C2; đây là nhãn của nguồn, chưa được hiệu đính thủ công từng từ. Nếu bước nào lỗi, build dừng. Bước migration tự động chỉ chạy khi `VERCEL_ENV=production`; Preview không ghi vào database. Nguồn và giấy phép dữ liệu từ vựng ở `ATTRIBUTION.md`.

Trong Vercel, đặt `DATABASE_URL` trỏ đến PostgreSQL production ở phạm vi **Production**. Nếu dùng Neon, lấy URL pooled cho ứng dụng và đặt URL direct vào `DIRECT_URL` để migration dùng kết nối trực tiếp. `DIRECT_URL` là tùy chọn, không đặt cũng vẫn dùng `DATABASE_URL`. Cấu hình thêm cùng `NEXTAUTH_SECRET`, `AI_PROVIDER=groq`, `GROQ_API_KEY` và `AI_MODEL=openai/gpt-oss-120b`. Để gửi email xác thực và thông báo thanh toán, cấu hình `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`. Đặt `BILLING_ADMIN_EMAIL` để đổi địa chỉ nhận thông báo (mặc định `studytomaster.site@gmail.com`). `NEXTAUTH_URL` có thể là domain production đầy đủ. Nếu bỏ trống, build tự dùng `VERCEL_URL` của deployment. Không tạo biến Vercel với giá trị rỗng cho secret bắt buộc. Nếu dùng Preview, hãy dùng database Preview riêng và triển khai migration cho nó trước khi thử tính năng mới, không dùng chung `DATABASE_URL` production. Không đặt `DEMO_PASSWORD` trên production.

Đây là đồng bộ **cấu trúc và nội dung học được lưu trong Git**, không sao chép toàn bộ database cục bộ lên production. Tài khoản, tiến độ, flashcard và bài làm của người dùng trên production được giữ lại. Migration production nên tương thích ngược với phiên bản đang chạy, vì database được cập nhật trước khi bản deploy mới hoạt động. Sao lưu database trước khi triển khai migration có thể thay đổi dữ liệu hiện có.

Nếu database production đã có bảng được tạo thủ công hoặc bằng `prisma db push` mà chưa có lịch sử `_prisma_migrations`, cần baseline migration trước khi bật tự động triển khai; không chạy migration khởi tạo đè lên các bảng đang có.

Các thiết lập trong repository không tự kết nối dự án với Vercel hoặc tạo PostgreSQL; cần hoàn tất các bước đó trong tài khoản Vercel trước lần deploy đầu tiên.

## Phạm vi MVP và phần cần hoàn thiện trước khi mở thương mại

- Premium hỗ trợ VietQR, đối soát tự động qua webhook SePay và ghi nhận hoàn khoản chuyển thừa sau khi admin chuyển trả qua ngân hàng.
- Speaking có đối chiếu lời nhận dạng và tích hợp Azure Speech tùy chọn để chấm âm thanh khi đọc lại câu mẫu; cần cấu hình key/region và kiểm thử dịch vụ thật trước khi mở cho học viên. Hội thoại Groq chỉ sửa văn bản, chưa đánh giá phát âm trực tiếp trong cuộc nói chuyện tự do hoặc chấm thanh điệu tiếng Trung riêng.
- UI hiện bằng tiếng Việt. Nội dung học tiếng Anh có bản dịch; chưa có bản dịch toàn bộ giao diện sang tiếng Anh.
- Luyện đề TOEIC/IELTS hiện là các bộ đề rút gọn, chưa phải đề thi đủ độ dài hoặc đủ bốn kỹ năng. Chấm tự động câu chọn đáp án và trả lời ngắn; chưa chấm Writing/Speaking theo thang điểm chứng chỉ trong khu luyện đề.
- Gợi ý học hiện dựa trên điểm kỹ năng đã lưu; chưa dùng mô hình AI để tối ưu lộ trình. CEFR là ước tính tham khảo, không phải chứng chỉ.
- Từ điển dùng thư viện nội bộ đã seed; không tra mọi từ bên ngoài. History tra từ và theme chỉ là tùy chọn trên thiết bị.
- Nhắc học là thông báo trong ứng dụng, chưa có push/email chạy nền. Bài viết AI được lưu nhưng chưa có màn hình lịch sử bài viết riêng.
- Các khóa và nội dung là bộ khởi đầu, chưa phải giáo trình đầy đủ mọi trình độ. Chưa kiểm thử tải, vận hành nhiều instance, email/OAuth/AI thật hoặc thanh toán.

Tài liệu tham chiếu: [NextAuth](https://next-auth.js.org/configuration/options), [Groq Responses API](https://console.groq.com/docs/responses-api), [Groq Structured Outputs](https://console.groq.com/docs/structured-outputs).
