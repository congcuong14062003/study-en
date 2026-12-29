import type { PrismaClient } from "@prisma/client";

// Tailored reviews for the legacy points that shared a whole quiz.
// Only replace an unchanged duplicate. Keep the original questions for past attempts.
const reviews: Record<string, [string, string, string, string][]> = {
  "business-b1-path-5": [
    ["The report is due on Friday. Friday is the ____.", "deadline", "commute", "benefit"],
    ["I work from home, so I no longer ____ to the office.", "commute", "achieve", "approve"],
    ["A new market gives us an ____ to grow.", "opportunity", "attachment", "agenda"],
  ],
  "business-b1-path-6": [
    ["Could you give me some ____ on my presentation?", "feedback", "commute", "expense"],
    ["The team worked together to ____ its goal.", "achieve", "attach", "postpone"],
    ["One ____ of working remotely is saving time on travel.", "benefit", "deadline", "risk"],
  ],
  "daily-conversation-a2-4": [
    ["I have a dental ____ at ten tomorrow.", "appointment", "suitcase", "platform"],
    ["I am busy at four. Can we ____ our meeting to five?", "move", "arrive", "miss"],
    ["Which reply confirms a plan for Friday?", "Friday works for me.", "I missed the train.", "Can we meet on Monday instead?"],
  ],
  "english-a2-path-5": [
    ["The bus was so ____ that we had to stand.", "crowded", "empty", "quietly"],
    ["Please put your ____ in the overhead bin.", "luggage", "route", "arrival"],
    ["Our train ends its journey in Rome. What is its final destination?", "Rome", "The ticket office", "The restaurant car"],
  ],
  "presentations-b2-4": [
    ["Which phrase invites questions from the audience?", "What would you like me to clarify?", "That concludes our discussion.", "Please hold all questions."],
    ["Someone asks a question you cannot answer accurately. What should you say?", "Let me verify that and follow up.", "The exact figure must be fifty.", "That cannot matter to anyone."],
    ["Which response checks that you understood the question?", "Are you asking about the total cost?", "Thank you for attending.", "The next slide shows sales."],
  ],
  "pronunciation-a1-1": [
    ["Từ nào bắt đầu bằng âm /f/?", "friendly", "listen", "repeat"],
    ["Trong từ listen, chữ nào không được phát âm?", "t", "l", "s"],
    ["Từ nào có âm cuối /t/?", "repeat", "friendly", "listen"],
  ],
  "pronunciation-a1-path-5": [
    ["Từ nào có hai âm tiết và trọng âm ở âm tiết thứ hai?", "repeat", "teacher", "friendly"],
    ["Which word rhymes with meet?", "seat", "sit", "set"],
    ["Which word starts with the same sound as clear?", "class", "city", "chair"],
  ],
  "travel-a2-path-5": [
    ["I booked a room online. I have a ____.", "reservation", "departure", "border"],
    ["I prefer an ____ seat so I can get up easily.", "aisle", "airport", "arrival"],
    ["Where might an officer ask you to declare goods?", "At customs", "At a bus stop", "At a hotel pool"],
  ],
  "workplace-b1-1": [
    ["The invoice is in the email ____. Please download it.", "attachment", "greeting", "signature"],
    ["Which subject line is most specific?", "Budget review meeting, 3 May", "Hello again", "Some things"],
    ["Could you ____ whether you received my email?", "confirm", "attach", "commute"],
  ],
  "workplace-b1-path-5": [
    ["A task that needs attention before all others is a ____.", "priority", "benefit", "summary"],
    ["The director must ____ the budget before we spend it.", "approve", "commute", "translate"],
    ["Which phrase politely requests a document?", "Could you send the draft, please?", "I sent the draft yesterday.", "The draft looks great."],
  ],
};

export async function separateReviews(db: PrismaClient) {
  const lessons = await db.lesson.findMany({ where: { part: 1, published: true, course: { language: "en" } }, include: { course: { select: { level: true } } } });
  const key = (ids: string[]) => [...ids].sort().join("|");
  for (const lesson of lessons) {
    const items = reviews[lesson.id];
    if (!items || !lessons.some(other => other.id !== lesson.id && key(other.questionIds) === key(lesson.questionIds))) continue;
    const questions = items.map(([prompt, answer, b, c], index) => {
      const options = [b, c];
      const correctAnswer = (lesson.order + index) % 3;
      options.splice(correctAnswer, 0, answer);
      return { id: lesson.id + "-review-" + index, prompt, options, correctAnswer,
        language: "en", level: lesson.course.level, skill: "vocabulary", explanation: prompt.includes("____") ? prompt.replace("____", answer) : answer };
    });
    const questionIds = questions.map(q => q.id);
    await db.$transaction([
      db.question.createMany({ data: questions, skipDuplicates: true }),
      db.lesson.update({ where: { id: lesson.id }, data: { questionIds } }),
      db.quiz.update({ where: { id: "quiz-" + lesson.id }, data: { questionIds } }),
    ]);
  }
}
