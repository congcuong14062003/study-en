CREATE TABLE IF NOT EXISTS "ReminderDevice" (
  "endpoint" TEXT PRIMARY KEY,
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "auth" TEXT NOT NULL,
  "p256dh" TEXT NOT NULL,
  "sentDate" TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS "ReminderDevice_userId_idx" ON "ReminderDevice"("userId");
