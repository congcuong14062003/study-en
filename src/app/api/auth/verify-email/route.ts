import { verifyEmail } from "@/services/email-verification";
import { invalidateReminderSchedule } from "@/services/reminder-schedule";

export async function POST(request: Request) {
  const response = await verifyEmail(request);
  if (response.ok) invalidateReminderSchedule();
  return response;
}
