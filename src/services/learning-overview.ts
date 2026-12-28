import { db } from "@/lib/db";
import { learningLanguageCodes } from "@/lib/languages";

export async function learningOverview(userId: string) {
  const [courses, completed, enrollments] = await Promise.all([
    db.course.findMany({ where: { published: true }, select: {
      language: true, _count: { select: { lessons: { where: { published: true } } } },
    } }),
    db.lessonProgress.findMany({ where: { userId, completed: true, lesson: { published: true, course: { published: true } } },
      select: { lesson: { select: { course: { select: { language: true } } } } } }),
    db.courseEnrollment.findMany({ where: { userId, course: { published: true } }, orderBy: { createdAt: "desc" },
      select: { courseId: true, course: { select: { language: true } } } }),
  ]);
  return learningLanguageCodes.map((language) => {
    const catalog = courses.filter((course) => course.language === language);
    const enrollment = enrollments.find((row) => row.course.language === language);
    return { language, courses: catalog.length, lessons: catalog.reduce((sum, course) => sum + course._count.lessons, 0),
      completed: completed.filter((row) => row.lesson.course.language === language).length, enrolled: Boolean(enrollment),
      resumeHref: enrollment ? `/courses/${enrollment.courseId}` : "/courses" };
  });
}
export type LearningOverview = Awaited<ReturnType<typeof learningOverview>>;
