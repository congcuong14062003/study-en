BEGIN;
ALTER TABLE "Lesson" ADD COLUMN IF NOT EXISTS "part" INTEGER NOT NULL DEFAULT 1;
CREATE UNIQUE INDEX IF NOT EXISTS "Lesson_courseId_order_part_key" ON "Lesson" ("courseId", "order", "part");
DROP INDEX IF EXISTS "Lesson_courseId_order_key";
COMMIT;
