import { db } from "@/lib/db";
import type { Prisma } from "@prisma/client";

/** Catalog payloads do not contain every lesson's title, description or content. */
export async function courseCatalogItems(where: Prisma.CourseWhereInput, skip: number, take: number, userId?: string) {
  const items = await db.course.findMany({ where, skip, take,
    orderBy: [{ level: "asc" }, { createdAt: "asc" }],
    include: { _count: { select: { enrollments: true, lessons: { where: { published: true } } } } },
  });
  const courseIds = items.map((c) => c.id);
  const [enrollments, completed] = userId ? await Promise.all([
    db.courseEnrollment.findMany({ where: { userId, courseId: { in: courseIds } }, select: { courseId: true } }),
    db.lessonProgress.findMany({ where: { userId, completed: true, lesson: { published: true, courseId: { in: courseIds } } },
      select: { lesson: { select: { courseId: true } } } }),
  ]) : [[], []];
  const enrolled = new Set(enrollments.map((e) => e.courseId));
  const counts = new Map<string, number>();
  for (const progress of completed) counts.set(progress.lesson.courseId, (counts.get(progress.lesson.courseId) || 0) + 1);
  return items.map((course) => ({ ...course, lessons: [], lessonCount: course._count.lessons,
    completedLessonCount: counts.get(course.id) || 0, enrolled: enrolled.has(course.id) }));
}
