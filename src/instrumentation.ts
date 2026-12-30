export async function register() {
  if (!process.env.VERCEL && process.env.NEXT_RUNTIME === "nodejs" && process.env.STUDY_REMINDER_WORKER === "true") {
    const { startReminderWorker } = await import("./services/reminder-push");
    startReminderWorker();
  }
}
