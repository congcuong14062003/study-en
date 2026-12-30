import { parseTriggerDelivery } from "@neon/functions/triggers";

type Dependencies = { secret: string; fetch: typeof fetch };

// This clock never opens DATABASE_URL. Empty ticks use Vercel's persistent cache.
export async function handleClock(request: Request, dependencies: Dependencies) {
  const url = new URL(request.url);
  if (url.pathname === "/health" && request.method === "GET") {
    return Response.json({ ok: true, databaseAccess: false });
  }
  if (url.pathname !== "/tick" || request.method !== "POST") return new Response(null, { status: 404 });
  const parsed = await parseTriggerDelivery(request);
  if (!parsed.ok) return new Response(null, { status: parsed.error === "invalid_body" ? 400 : 401 });
  if (parsed.invocation.type !== "schedule" || parsed.invocation.trigger.name !== "study-reminders-minute") {
    return new Response(null, { status: 400 });
  }
  if (!dependencies.secret) return new Response("Scheduler is not configured", { status: 503 });
  try {
    const response = await dependencies.fetch("https://www.studytomaster.site/api/cron/reminders", {
      headers: { authorization: `Bearer ${dependencies.secret}` },
      redirect: "manual", signal: AbortSignal.timeout(55000), cache: "no-store",
    });
    // Never log recipient details, mail bodies or credentials.
    console.info("Reminder clock", { scheduledAt: parsed.invocation.data.scheduledAt, status: response.status });
    await response.arrayBuffer();
    return new Response(null, { status: response.ok ? 204 : 503, headers: { "Retry-After": "60" } });
  } catch {
    return new Response("Reminder endpoint unavailable", { status: 503, headers: { "Retry-After": "60" } });
  }
}

export default {
  fetch(request: Request) {
    return handleClock(request, { secret: process.env.REMINDER_SCHEDULER_SECRET || "", fetch });
  },
};
