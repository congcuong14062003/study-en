type Entry = [word: string, meaning: string, example: string, translation: string];
type Topic = {
  title: string;
  structure: string;
  note: string;
  gap: [answer: string, ...alternatives: string[]];
  entries: [Entry, Entry, Entry, Entry];
};

export const starterTopics: Record<"ja" | "ko", Topic[]> = {
  ja: [
    {
      title: "Lần đầu gặp mặt",
      structure: "わたしは + tên + です",
      note: "Trợ từ は sau chủ đề được đọc là wa. Đặt です sau tên để giới thiệu lịch sự.",
      gap: ["です", "ます", "を", "に"],
      entries: [
        ["わたし", "tôi", "わたしはアンです。", "Tôi là An."],
        ["こんにちは", "xin chào", "こんにちは、アンさん。", "Chào bạn An."],
        ["がくせい", "học sinh, sinh viên", "わたしはがくせいです。", "Tôi là sinh viên."],
        ["せんせい", "giáo viên", "たなかさんはせんせいです。", "Anh Tanaka là giáo viên."],
      ],
    },
    {
      title: "Gọi món ở quán",
      structure: "Món muốn gọi + をください",
      note: "Dùng を trước ください để yêu cầu một món. Trợ từ を được đọc là o.",
      gap: ["ください", "です", "います", "でした"],
      entries: [
        ["おちゃ", "trà", "おちゃをください。", "Cho tôi trà."],
        ["みず", "nước", "みずをのみます。", "Tôi uống nước."],
        ["パン", "bánh mì", "パンをたべます。", "Tôi ăn bánh mì."],
        ["コーヒー", "cà phê", "コーヒーをください。", "Cho tôi cà phê."],
      ],
    },
    {
      title: "Hỏi đường",
      structure: "Địa điểm + はどこですか",
      note: "どこ nghĩa là ở đâu. Thêm か cuối câu để hỏi một cách lịch sự.",
      gap: ["どこ", "だれ", "いつ", "いくら"],
      entries: [
        ["えき", "nhà ga", "えきはどこですか。", "Nhà ga ở đâu?"],
        ["ここ", "ở đây", "えきはここです。", "Nhà ga ở đây."],
        ["ホテル", "khách sạn", "ホテルはあそこです。", "Khách sạn ở đằng kia."],
        ["こうえん", "công viên", "こうえんにいきます。", "Tôi đi đến công viên."],
      ],
    },
    {
      title: "Một ngày của tôi",
      structure: "Giờ + に + động từ",
      note: "Dùng に sau một mốc giờ cụ thể. Với các từ như まいにち (mỗi ngày), thường bỏ に.",
      gap: ["に", "を", "が", "で"],
      entries: [
        ["おきます", "thức dậy", "しちじにおきます。", "Tôi thức dậy lúc bảy giờ."],
        ["あさ", "buổi sáng", "あさ、パンをたべます。", "Buổi sáng tôi ăn bánh mì."],
        ["まいにち", "mỗi ngày", "まいにちべんきょうします。", "Tôi học mỗi ngày."],
        ["ねます", "đi ngủ", "じゅうじにねます。", "Tôi đi ngủ lúc mười giờ."],
      ],
    },
  ],
  ko: [
    {
      title: "Lần đầu gặp mặt",
      structure: "저는 + tên + 입니다",
      note: "저 là cách xưng tôi lịch sự. Viết liền 입니다 với tên hoặc danh từ đứng trước.",
      gap: ["입니다", "에서", "에게", "까지"],
      entries: [
        ["저", "tôi", "저는 유나입니다.", "Tôi là Yuna."],
        ["안녕하세요", "xin chào", "안녕하세요, 유나 씨.", "Chào bạn Yuna."],
        ["학생", "học sinh, sinh viên", "저는 학생입니다.", "Tôi là sinh viên."],
        ["선생님", "giáo viên", "민수 씨는 선생님입니다.", "Anh Minsu là giáo viên."],
      ],
    },
    {
      title: "Gọi món ở quán",
      structure: "Món muốn gọi + 을/를 주세요",
      note: "Dùng 을 sau âm tiết có phụ âm cuối, 를 sau âm tiết kết thúc bằng nguyên âm.",
      gap: ["을", "를", "는", "가"],
      entries: [
        ["물", "nước", "물을 주세요.", "Cho tôi nước."],
        ["차", "trà", "차를 마셔요.", "Tôi uống trà."],
        ["빵", "bánh mì", "빵을 먹어요.", "Tôi ăn bánh mì."],
        ["커피", "cà phê", "커피를 주세요.", "Cho tôi cà phê."],
      ],
    },
    {
      title: "Hỏi đường",
      structure: "Địa điểm + 은/는 어디에 있어요?",
      note: "어디 nghĩa là ở đâu. Dùng 은 sau 역 vì âm tiết này có phụ âm cuối.",
      gap: ["어디", "누구", "언제", "얼마"],
      entries: [
        ["역", "nhà ga", "역은 어디에 있어요?", "Nhà ga ở đâu?"],
        ["여기", "ở đây", "역은 여기에 있어요.", "Nhà ga ở đây."],
        ["호텔", "khách sạn", "호텔은 저기에 있어요.", "Khách sạn ở đằng kia."],
        ["공원", "công viên", "공원에 가요.", "Tôi đi đến công viên."],
      ],
    },
    {
      title: "Một ngày của tôi",
      structure: "Giờ + 에 + động từ",
      note: "에 đứng sau mốc thời gian cụ thể. Viết 에 liền với 시 khi nói giờ.",
      gap: ["에", "를", "가", "에서"],
      entries: [
        ["일어나요", "thức dậy", "일곱 시에 일어나요.", "Tôi thức dậy lúc bảy giờ."],
        ["아침", "buổi sáng", "아침에 빵을 먹어요.", "Buổi sáng tôi ăn bánh mì."],
        ["매일", "mỗi ngày", "매일 공부해요.", "Tôi học mỗi ngày."],
        ["자요", "đi ngủ", "열 시에 자요.", "Tôi đi ngủ lúc mười giờ."],
      ],
    },
  ],
};
