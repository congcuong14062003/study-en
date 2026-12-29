import { timingSafeEqual } from "node:crypto";
import { access } from "node:fs/promises";
import { createMailTransport } from "@/lib/mail";
import { reminderEmail } from "@/lib/reminder-email";
import { studyDate } from "@/services/learning";
import { dispatchReminderEmails } from "@/services/reminder-email";
import { dispatchReminders, publicKey } from "@/services/reminder-push";

export const runtime = "nodejs";
export const maxDuration = 60;

function authorized(request: Request) {
  const secret = process.env.CRON_SECRET;
  const expected = Buffer.from(`Bearer ${secret}`);
  const supplied = Buffer.from(request.headers.get("authorization") ?? "");
  return !!secret && supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

// Manual diagnostics never query recipients, claim deliveries or send messages.
export async function POST(request: Request) {
  if (!authorized(request)) return new Response(null, { status: 401 });
  const [smtp, image] = await Promise.allSettled([
    Promise.resolve().then(() => createMailTransport().transport.verify()),
    access(reminderEmail({ date: studyDate(), language: "en", minutes: 20, streak: 0 }).attachments[0].path),
  ]);
  const report = {
    dryRun: true, smtp: smtp.status, image: image.status, pushConfigured: !!publicKey(),
    smtpError: smtp.status === "rejected" ? smtp.reason?.code ?? "configuration" : undefined,
  };
  console.info("Study reminder diagnostics", report);
  return Response.json(report, { status: smtp.status === "fulfilled" && image.status === "fulfilled" ? 200 : 503 });
}

export async function GET(request: Request) {
  if (!authorized(request)) return new Response(null, { status: 401 });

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
