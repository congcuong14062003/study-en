import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { ApiError, checkOrigin, errorResponse, rateLimit, readJson } from "@/lib/security";
import { providerVoice, voicesFor } from "@/lib/voices";

export async function POST(request: Request) {
  try {
    checkOrigin(request);
    const user = await requireUser();
    const { text, lang, voice } = z.object({
      text: z.string().trim().min(1).max(4000),
      lang: z.string(), voice: z.string(),
    }).parse(await readJson(request));
    if (!voicesFor(lang).includes(voice)) throw new ApiError("Giọng không hợp lệ.");
    await rateLimit("read:" + user.id, 90, 60);
    const url = process.env.SPEECH_URL || "http://127.0.0.1:8097/";
    const response = await fetch(url, {
      method: "POST", headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(28000),
      body: JSON.stringify({ text, voice: providerVoice(lang, voice) }),
    }).catch(() => null);
    if (!response?.ok || !response.headers.get("content-type")?.startsWith("audio/mpeg"))
      throw new ApiError("Chưa tải được giọng đọc. Vui lòng thử lại.", 503);
    return new Response(response.body, { headers: {
      "Content-Type": "audio/mpeg", "Cache-Control": "private, no-store",
    } });
  } catch (error) { return errorResponse(error); }
}
