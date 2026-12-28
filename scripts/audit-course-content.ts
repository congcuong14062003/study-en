import * as content from "../prisma/content";
import { extraCourses, extraLessons } from "../prisma/expanded-content";
import { c2Courses, c2Lessons } from "../prisma/c2-content";
import { legacyLearningPathLessons } from "../prisma/path-content";
import { lessonContentKey } from "../src/lib/lesson-content";

const courses = [...content.courses, ...extraCourses, ...c2Courses];
const lessons = [...content.lessons, ...extraLessons, ...c2Lessons];
console.log(`English source: ${courses.length} courses, ${lessons.length} authored lessons.`);
console.log(`Legacy filler lessons retired on content sync: ${legacyLearningPathLessons(courses, lessons).length}.`);
for (const course of courses) {
  const rows = lessons.filter((l) => l.courseId === course.id);
  const seen = new Map<string, string>();
  for (const row of rows) {
    const key = lessonContentKey(row);
    if (seen.has(key)) console.log(`IDENTICAL: ${course.id}: ${seen.get(key)} / ${row.id}`);
    seen.set(key, row.id);
  }
  for (const field of ["listeningId", "readingId", "grammarId"] as const) {
    const refs = rows.map((row) => row[field]).filter(Boolean);
    const repeated = refs.length - new Set(refs).size;
    if (repeated) console.log(`REUSED MATERIAL: ${course.id}: ${field} reused ${repeated} times; needs editorial review.`);
  }
}
