import { z } from "zod";

const bankCodeSchema = z.string().trim().toUpperCase().max(30)
  .regex(/^[A-Z0-9]*$/, "Mã ngân hàng/BIN chỉ gồm chữ và số (VD: 970415 hoặc ICB).");
const accountNumberSchema = z.string().trim().transform((v) => v.replace(/\s/g, ""))
  .pipe(z.string().max(19, "Số tài khoản VietQR tối đa 19 ký tự.")
    .regex(/^[A-Za-z0-9]*$/, "Số tài khoản chỉ gồm chữ và số, không có ký tự đặc biệt."));
const receiverSchema = z.object({
  bankCode: bankCodeSchema.refine((v) => v.length >= 2, "Hãy nhập mã ngân hàng/BIN."),
  accountNumber: accountNumberSchema.refine((v) => v.length >= 1, "Hãy nhập số tài khoản."),
  accountName: z.string().trim().min(1).max(150),
});
export const billingSettingsSchema = z.object({
  enabled: z.boolean(),
  bankName: z.string().trim().max(120),
  bankCode: bankCodeSchema,
  accountName: z.string().trim().max(150),
  accountNumber: accountNumberSchema,
  instructions: z.string().trim().max(1000),
  monthlyAmount: z.number().int().min(1000).max(100000000),
  yearlyAmount: z.number().int().min(1000).max(100000000),
}).superRefine((v, ctx) => {
  if (v.enabled && (!v.bankName || !receiverSchema.safeParse(v).success))
    ctx.addIssue({ code: "custom", message: "Cần có tên ngân hàng, mã ngân hàng/BIN, chủ tài khoản và số tài khoản trước khi bật thanh toán. QR sẽ tự sinh, không cần tải ảnh." });
});
export const billingPeriodSchema = z.enum(["monthly", "yearly"]);
export const transferReportSchema = z.object({ transferNote: z.string().trim().max(1000).default("") });
const bankTransactionReference = z.string().trim().min(3).max(120).transform((v) => v.toUpperCase());
const confirmedTransferSchema = z.object({
  decision: z.enum(["approve", "partial", "overpaid"]),
  bankTransactionId: bankTransactionReference,
  confirmedReceived: z.literal(true),
  receivedAmount: z.number().int().positive().max(2147483647),
  reviewNote: z.string().trim().max(1000).default(""),
});
export const paymentReviewSchema = z.discriminatedUnion("decision", [
  confirmedTransferSchema,
  z.object({ decision: z.literal("reject"), reviewNote: z.string().trim().min(5, "Hãy ghi rõ lý do từ chối.").max(1000) }),
]);
export const refundRecipientSchema = z.object({
  bankName: z.string().trim().min(2).max(120),
  accountName: z.string().trim().min(2).max(150),
  accountNumber: z.string().trim().max(40).transform((value) => value.replace(/\s/g, ""))
    .pipe(z.string().regex(/^[A-Za-z0-9]{4,32}$/, "Số tài khoản phải gồm 4–32 chữ số hoặc chữ cái.")),
  confirmedOwner: z.literal(true),
});
export const refundReviewSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("start"), confirmedRecipient: z.literal(true) }),
  z.object({ action: z.literal("request_details"), note: z.string().trim().min(5).max(1000), confirmedNotSent: z.literal(true) }),
  z.object({ action: z.literal("complete"), refundReference: bankTransactionReference,
    amount: z.number().int().positive().max(2147483647), confirmedSent: z.literal(true) }),
]);
export const refundStatusLabels = {
  awaiting_details: "Chờ thông tin nhận hoàn",
  ready: "Chờ admin chuyển hoàn",
  processing: "Đang xử lý hoàn",
  completed: "Đã hoàn tiền",
} as const;
export type TransferRefund = {
  id: string;
  amount: number;
  status: keyof typeof refundStatusLabels;
  bankName: string | null;
  accountLast4: string | null;
  reviewNote: string | null;
  refundedAt: string | null;
  createdAt: string;
};
export type AdminTransferRefund = TransferRefund & {
  accountName: string | null;
  accountNumber: string | null;
  processingBy: string | null;
  processingAt: string | null;
  refundReference: string | null;
};
export const paymentStatusLabels: Record<string, string> = {
  awaiting_transfer: "Chờ chuyển khoản", partially_paid: "Đã nhận một phần", pending_review: "Chờ admin đối soát",
  paid: "Đã xác nhận · Premium đã mở", rejected: "Chưa được xác nhận", cancelled: "Đã hủy",
};
export function billingOrderPath(orderId: string) {
  return `/billing?order=${encodeURIComponent(orderId)}`;
}
export const openTransferStatuses: string[] = ["awaiting_transfer", "partially_paid", "pending_review"];
export function isOpenTransferOrder(status: string) {
  return openTransferStatuses.includes(status);
}
export function isAwaitingTransfer(status: string) {
  return status === "awaiting_transfer" || status === "partially_paid";
}
export function remainingTransferAmount(order: { amount: number; receivedAmount: string | number | { toString(): string } | null }) {
  return Math.max(0, order.amount - Number(order.receivedAmount ?? 0));
}
export const sepayStatusLabels = {
  paid: "Đã mở hoặc gia hạn Premium",
  credited_partial: "Admin đã xác nhận khoản nhận một phần",
  refund_pending: "Đã đối soát tiền thừa, đang chờ hoàn",
  refunded: "Đã hoàn phần chuyển thừa",
  receiver_mismatch: "Ngân hàng hoặc tài khoản nhận không khớp",
  amount_mismatch: "Số tiền thực nhận không khớp với số tiền cần thanh toán",
  missing_bank_reference: "Thiếu mã giao dịch ngân hàng để đối soát khoản chuyển bổ sung",
  missing_or_ambiguous_order_code: "Thiếu mã đơn hoặc có nhiều mã đơn",
  order_not_found: "Không tìm thấy mã đơn",
  order_not_open: "Đơn đã xử lý hoặc không còn mở",
  duplicate: "Giao dịch đã được dùng để đối soát",
  account_locked: "Tài khoản học viên đang bị khóa",
  processing_error: "Hệ thống gặp lỗi khi xử lý",
} as const;
export type SepayLogStatus = keyof typeof sepayStatusLabels;
export type SepayLogEntry = {
  id: string;
  gateway: string;
  accountLast4: string | null;
  amount: string;
  bankReference: string | null;
  orderCode: string | null;
  status: SepayLogStatus;
  receivedAt: string;
};
export type BillingSettings = z.infer<typeof billingSettingsSchema>;
export type BillingConfig = BillingSettings & { automaticReconciliation: boolean };
export const defaultBillingSettings: BillingSettings = {
  enabled: false, bankName: "", bankCode: "", accountName: "", accountNumber: "", instructions: "",
  monthlyAmount: 199000, yearlyAmount: 1788000,
};
export type TransferOrder = {
  id: string; providerId: string; userId: string; amount: number; currency: string;
  receivedAmount: string | null;
  status: string; period: string | null; bankName: string | null; accountName: string | null;
  bankCode: string | null; qrCodeUrl: string | null;
  accountNumber: string | null; instructions: string | null; qrImageId: string | null;
  receiptId: string | null; transferNote: string | null; reportedAt: string | null;
  reviewedAt: string | null; reviewNote: string | null; createdAt: string; premiumUntil: string | null;
  bankTransactionId?: string | null; sepayTransactionId?: string | null; reviewedBy?: string | null;
  transfers?: { id: string; amount: number; bankTransactionId: string | null; sepayTransactionId: string | null; createdAt: string }[];
  refunds?: TransferRefund[];
  user?: { name: string | null; email: string };
};
export type BillingAccount = {
  orders: TransferOrder[];
  subscription: { plan: string; status: string; currentPeriodEnd: string | null } | null;
  automaticOrderIds: string[];
};
// Same Quick Link mechanism as luxhomes_server/payment.model.js. Never accept
// a client-provided URL, amount or transfer reference for an actual order.
export function vietQrUrl(receiver: { bankCode?: string | null; accountNumber?: string | null; accountName?: string | null }, payment?: { amount: number; reference: string }) {
  const parsed = receiverSchema.safeParse(receiver);
  if (!parsed.success) return null;
  if (payment && (!Number.isSafeInteger(payment.amount) || payment.amount <= 0 || payment.amount > 9999999999999 || !/^[A-Za-z0-9 ]{1,50}$/.test(payment.reference))) return null;
  const { bankCode, accountNumber, accountName } = parsed.data;
  // VietQR recommends SVG-first; legacy uploaded SVG files remain disallowed.
  const url = new URL(`https://img.vietqr.io/image/${bankCode}-${accountNumber}-compact.svg`);
  url.searchParams.set("accountName", accountName);
  if (payment) {
    url.searchParams.set("amount", String(payment.amount));
    url.searchParams.set("addInfo", payment.reference);
  }
  return url.toString();
}
export function addPremiumMonths(start: Date, months: number) {
  const result = new Date(start);
  const day = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate();
  result.setUTCDate(Math.min(day, lastDay));
  return result;
}
export function premiumExtension(
  subscription: { plan: string; status: string; currentPeriodEnd: Date | null } | null,
  period: "monthly" | "yearly", now = new Date(),
) {
  const active = subscription?.plan === "PREMIUM" && subscription.status === "active";
  if (active && !subscription.currentPeriodEnd) return null; // Preserve lifetime grants.
  const base = active && subscription.currentPeriodEnd! > now ? subscription.currentPeriodEnd! : now;
  return addPremiumMonths(base, period === "yearly" ? 12 : 1);
}
export function paymentImageType(bytes: Uint8Array): string | null {
  if (bytes.length >= 8 && [137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => bytes[i] === v)) return "image/png";
  if (bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return "image/jpeg";
  if (bytes.length >= 12 && String.fromCharCode(...bytes.subarray(0, 4)) === "RIFF" && String.fromCharCode(...bytes.subarray(8, 12)) === "WEBP") return "image/webp";
  return null;
}
