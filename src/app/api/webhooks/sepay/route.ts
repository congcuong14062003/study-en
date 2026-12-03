import { after } from "next/server";
import { ApiError, errorResponse, readJson } from "@/lib/security";
import { hasSepayAuthorization, sepayConfig, sepayTransactionSchema } from "@/lib/sepay";
import { reconcileSepayTransfer, notifyPremiumActivated } from "@/services/billing";
import { recordSepayTransaction } from "@/services/sepay-transactions";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const config = sepayConfig();
    if (!config) throw new ApiError("Webhook SePay chưa được cấu hình.", 503);
    if (!hasSepayAuthorization(request, config.apiKey)) {
      throw new ApiError("Webhook SePay không được xác thực.", 401);
    }

    const transaction = sepayTransactionSchema.parse(await readJson(request));
    const outcome = await reconcileSepayTransfer(transaction, config).catch(async (error: unknown) => {
      if (transaction.transferType === "in") {
        try {
          await recordSepayTransaction(transaction, "processing_error");
        } catch {
          console.error("Không lưu được trạng thái lỗi của giao dịch SePay", transaction.id);
        }
      }
      throw error;
    });
    if (outcome.status === "paid") after(() => notifyPremiumActivated(outcome.email));
    if (outcome.status !== "outgoing") await recordSepayTransaction(transaction, outcome.status);

    return Response.json({ success: true, status: outcome.status });
  } catch (error) {
    return errorResponse(error);
  }
}
