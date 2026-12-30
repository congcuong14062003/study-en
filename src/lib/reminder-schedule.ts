const DAY = 86_400_000;

export type ReminderClockProfile = {
  reminderTime: string;
  lastStudyDate: string | null;
  emailEnabled: boolean;
  emailReminderDate: string;
  emailRetryAt: Date | null;
  devices: { sentDate: string; retryAt: Date | null }[];
};

// Vietnam has a fixed UTC+7 offset (no DST). No recipient data leaves the server.
export function nextReminderRun(profiles: ReminderClockProfile[], now: Date): number | null {
  const today = new Date(+now + 7 * 3_600_000).toISOString().slice(0, 10);
  const midnight = Date.parse(today + "T00:00:00+07:00");
  let next = Infinity;
  for (const profile of profiles) {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(profile.reminderTime)) continue;
    const [hour, minute] = profile.reminderTime.split(":").map(Number);
    const scheduled = midnight + (hour * 60 + minute) * 60_000;
    const tomorrow = scheduled + DAY;
    const studied = profile.lastStudyDate === today;
    if (profile.emailEnabled) {
      next = Math.min(next, tomorrow);
      if (!studied && profile.emailReminderDate < today) {
        const retryAt = profile.emailRetryAt ? +profile.emailRetryAt : 0;
        // A midnight retry marker means delivery is exhausted for this day.
        if (retryAt < midnight + DAY) next = Math.min(next, Math.max(scheduled, retryAt));
      }
    }
    for (const device of profile.devices) {
      next = Math.min(next, tomorrow);
      if (!studied && device.sentDate !== today) {
        const retryAt = device.retryAt ? +device.retryAt : 0;
        if (retryAt < midnight + DAY) next = Math.min(next, Math.max(scheduled, retryAt));
      }
    }
  }
  return Number.isFinite(next) ? next : null;
}

export async function runWhenReminderDue<T>(
  now: Date,
  getNextRun: () => Promise<number | null>,
  dispatch: () => Promise<T>,
  invalidate: () => void,
) {
  const next = await getNextRun();
  if (next === null || +now < next) return { skipped: true as const, nextRunAt: next };
  // Expire before dispatch too: an exception must never leave a completed lease cached.
  invalidate();
  try {
    return { skipped: false as const, result: await dispatch() };
  } finally {
    invalidate();
  }
}
