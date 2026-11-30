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

export type AdminUserActivity = {
  date: string;
  user: { id: string; name: string | null; email: string; image: string | null; createdAt: string };
  summary: { seconds: number; xp: number };
  truncated: boolean;
  events: { id: string; at: string; kind: string; title: string; detail: string }[];
};
