export function vietnamDayRange(now = new Date()) {
  const date = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  const start = new Date(`${date}T00:00:00+07:00`);
  return { date, start, end: new Date(start.getTime() + 86400000) };
}

export function activityDateRange(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const start = new Date(`${date}T00:00:00+07:00`);
  if (!Number.isFinite(start.getTime()) || vietnamDayRange(start).date !== date) return null;
  return { date, start, end: new Date(start.getTime() + 86400000) };
}

export type AdminUserHistory = {
  user: AdminUserActivity["user"];
  today: string;
  days: { date: string; seconds: number; xp: number }[];
  hasOlder: boolean;
  nextBefore: string | null;
};

export type AdminUserActivity = {
  date: string;
  user: { id: string; name: string | null; email: string; image: string | null; createdAt: string };
  summary: { seconds: number; xp: number };
  truncated: boolean;
  events: { id: string; at: string; kind: string; title: string; detail: string }[];
};
