import { timingSafeEqual } from "node:crypto";
import { dispatchReminderEmails } from "@/services/reminder-email";
import { dispatchReminders, publicKey } from "@/services/reminder-push";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const expected = Buffer.from(`Bearer ${secret}`);
  const supplied = Buffer.from(request.headers.get("authorization") ?? "");
  if (!secret || supplied.length !== expected.length || !timingSafeEqual(supplied, expected))
    return new Response(null, { status: 401 });

  const now = new Date();
  const smtp = !!(process.env.SMTP_HOST && process.env.SMTP_FROM);
  const [email, push] = await Promise.allSettled([
    smtp ? dispatchReminderEmails(now) : null,
    publicKey() ? dispatchReminders(now).then(() => "done") : "disabled",
  ]);
  const report = {
    email: email.status === "fulfilled" ? email.value ?? "missing SMTP configuration" : "error",
    push: push.status === "fulfilled" ? push.value : "error",
  };
  console.info("Study reminder run", report);
  const ok = smtp && email.status === "fulfilled" && !email.value?.failed && push.status === "fulfilled";
  return Response.json(report, { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
