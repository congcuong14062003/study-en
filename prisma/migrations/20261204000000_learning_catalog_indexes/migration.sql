CREATE INDEX "Course_language_published_level_createdAt_idx" ON "Course"("language", "published", "level", "createdAt");
CREATE INDEX "CourseEnrollment_userId_createdAt_idx" ON "CourseEnrollment"("userId", "createdAt");
CREATE INDEX "Lesson_courseId_published_order_idx" ON "Lesson"("courseId", "published", "order");
CREATE INDEX "LessonProgress_userId_completed_idx" ON "LessonProgress"("userId", "completed");
