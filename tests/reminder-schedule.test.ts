import assert from "node:assert/strict";
import test from "node:test";
import { nextReminderRun, runWhenReminderDue, type ReminderClockProfile } from "../src/lib/reminder-schedule";
import { handleClock } from "../functions/reminder-clock";

const now = new Date("2026-12-30T12:59:00Z"); // 19:59 Vietnam
const due = Date.parse("2026-12-30T13:00:00Z");
const profile: ReminderClockProfile = {
  reminderTime: "20:00", lastStudyDate: null, emailEnabled: true,
  emailReminderDate: "", emailRetryAt: null, devices: [],
};

test("schedule follows the selected Vietnam minute, including midnight", () => {
  assert.equal(nextReminderRun([profile], now), due);
  assert.equal(nextReminderRun([{ ...profile, reminderTime: "00:00" }], now), Date.parse("2026-12-29T17:00:00Z"));
  assert.equal(nextReminderRun([{ ...profile, reminderTime: "00:00", emailReminderDate: "2026-12-30" }], now), Date.parse("2026-12-30T17:00:00Z"));
});

test("completed, studied, disabled recipients don't cause minute polling", () => {
  assert.equal(nextReminderRun([], now), null);
  assert.equal(nextReminderRun([{ ...profile, emailEnabled: false }], now), null);
  assert.equal(nextReminderRun([{ ...profile, lastStudyDate: "2026-12-30" }], now), due + 86400000);
  assert.equal(nextReminderRun([{ ...profile, emailReminderDate: "2026-12-30" }], now), due + 86400000);
});

test("email and push retain independent leases, retries and completion", () => {
  const retry = new Date(due + 5 * 60000);
  assert.equal(nextReminderRun([{ ...profile, emailRetryAt: retry }], now), +retry);
  assert.equal(nextReminderRun([{ ...profile, emailEnabled: false,
    devices: [{ sentDate: "", retryAt: retry }, { sentDate: "2026-12-30", retryAt: null }] }], now), +retry);
  assert.equal(nextReminderRun([{ ...profile, emailRetryAt: new Date("2026-12-30T17:00:00Z") }], now), due + 86400000);
});

test("updating the cached schedule permits a reminder in the next minute", async () => {
  let next = due + 3600000;
  let calls = 0;
  const run = (date: Date) => runWhenReminderDue(date, async () => next, async () => ++calls, () => {});
  assert.equal((await run(now)).skipped, true);
  next = due;
  assert.equal((await run(new Date(due - 1))).skipped, true);
  assert.equal((await run(new Date(due))).skipped, false);
  assert.equal(calls, 1);
});

test("a full day of minute ticks loads the schedule twice for one delivery; late calls catch up", async () => {
  let cache: number | null | undefined;
  let loads = 0;
  let sent = false;
  let sends = 0;
  const get = async () => {
    if (cache === undefined) { loads++; cache = sent ? due + 86400000 : due; }
    return cache;
  };
  for (let minute = 0; minute < 24 * 60; minute++) {
    const date = new Date(Date.parse("2026-12-29T17:00:00Z") + minute * 60000);
    await runWhenReminderDue(date, get, async () => { sent = true; sends++; }, () => { cache = undefined; });
  }
  assert.equal(sends, 1);
  assert.equal(loads, 2);
  let caughtUp = false;
  await runWhenReminderDue(new Date(due + 60000), async () => due, async () => { caughtUp = true; }, () => {});
  assert(caughtUp);
});

function triggerRequest(id = "tick-1") {
  return new Request("https://clock.example/tick", { method: "POST", headers: {
    "content-type": "application/json", "x-neon-trigger-invocation-id": id,
  }, body: JSON.stringify({ version: 1, invocation_id: id,
    trigger: { type: "schedule", id: "trigger-1", name: "study-reminders-minute" },
    data: { scheduled_at: "2026-12-30T13:00:00Z" },
  }) });
}

test("clock rejects unauthenticated calls and only forwards to the fixed endpoint", async () => {
  let calls = 0;
  const fetcher: typeof fetch = async (url, init) => {
    calls++;
    assert.equal(url, "https://www.studytomaster.site/api/cron/reminders");
    assert.equal(new Headers(init?.headers).get("authorization"), "Bearer server-secret");
    assert.equal(init?.redirect, "manual");
    return new Response(null, { status: 200 });
  };
  const dependencies = { secret: "server-secret", fetch: fetcher };
  assert.equal((await handleClock(new Request("https://clock.example/tick", { method: "POST" }), dependencies)).status, 401);
  assert.equal(calls, 0);
  assert.equal((await handleClock(triggerRequest(), dependencies)).status, 204);
  assert.equal(calls, 1);
});

test("clock requests a retry if the reminder endpoint is unavailable", async () => {
  const response = await handleClock(triggerRequest(), { secret: "server-secret",
    fetch: async () => new Response(null, { status: 503 }),
  });
  assert.equal(response.status, 503);
  assert.equal(response.headers.get("retry-after"), "60");
});
