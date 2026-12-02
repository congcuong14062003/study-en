import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import type { Prisma } from "@prisma/client";
import { db } from "../src/lib/db";
import { adminUserHistory } from "../src/services/admin-user-history";
import { vietnamDayRange } from "../src/lib/admin-activity";

function fixture(t: TestContext, days: { date: string; seconds: number; xp: number }[], missing = false) {
  let query: Prisma.Sql | undefined;
  const originalUser = db.user.findUnique;
  const originalQuery = db.$queryRaw;
  db.user.findUnique = (async () => missing ? null : ({
    id: "learner", name: "Test", email: "test@example.com", image: null, createdAt: new Date("2026-01-01Z"),
  })) as unknown as typeof db.user.findUnique;
  db.$queryRaw = (async (sql: Prisma.Sql) => { query = sql; return days; }) as typeof db.$queryRaw;
  t.after(() => { db.user.findUnique = originalUser; db.$queryRaw = originalQuery; });
  return () => query;
}

test("empty learning history contains no invented registration-day visit", async (t) => {
  fixture(t, []);
  const history = await adminUserHistory("learner");
  assert.deepEqual(history.days, []);
  assert.equal(history.hasOlder, false);
  assert.equal(history.nextBefore, null);
  assert.equal(history.today, vietnamDayRange().date);
});

test("history uses a cursor to make all older days accessible without loading all events", async (t) => {
  const rows = Array.from({ length: 31 }, (_, i) => ({ date: `2026-01-${String(31 - i).padStart(2, "0")}`, seconds: i, xp: i }));
  const capturedQuery = fixture(t, rows);
  const history = await adminUserHistory("learner", "2026-02-01");
  assert.equal(history.days.length, 30);
  assert.equal(history.hasOlder, true);
  assert.equal(history.nextBefore, "2026-01-02");
  const sql = capturedQuery()!;
  assert.ok(sql.values.includes("2026-02-01"));
  assert.ok(sql.values.includes("learner"));
  assert.ok(sql.values.includes("2026-01-01"));
  assert.ok(sql.values.includes(vietnamDayRange().date));
  assert.match(sql.text, /ORDER BY a.day DESC LIMIT 31/);
});

test("invalid history cursors are rejected before querying the database", async (t) => {
  const capturedQuery = fixture(t, []);
  for (const before of ["2026-02-30", "2026-01-01' OR 1=1 --", ""]) {
    await assert.rejects(() => adminUserHistory("learner", before), (error: unknown) => (error as { status: number }).status === 400);
  }
  assert.equal(capturedQuery(), undefined);
});

test("missing users do not expose any learning history", async (t) => {
  const capturedQuery = fixture(t, [], true);
  await assert.rejects(() => adminUserHistory("missing"), (error: unknown) => (error as { status: number }).status === 404);
  assert.equal(capturedQuery(), undefined);
});
