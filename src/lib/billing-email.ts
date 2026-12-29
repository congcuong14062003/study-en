import { createMailTransport, appUrl } from "./mail";
import { billingOrderPath } from "@/lib/billing";

function billingAdminEmail() {
  return process.env.BILLING_ADMIN_EMAIL?.trim() || "studytomaster.site@gmail.com";
}


export async function sendBillingReviewEmail(input: {
  orderId: string;
  providerId: string;
  amount: number;
  learnerName: string | null;
  learnerEmail: string;
  reportedAt: Date;
}) {
  const { transport, from } = createMailTransport();
  await transport.sendMail({
    from,
    to: billingAdminEmail(),
    subject: `Study To Master: đơn Premium chờ duyệt ${input.providerId}`,
    text: [
      "Có học viên báo đã chuyển khoản cho đơn Premium.",
      `Mã đơn: ${input.providerId}`,
      `Số tiền: ${input.amount.toLocaleString("vi-VN")} VND`,
      `Học viên: ${input.learnerName || "Chưa có tên"} (${input.learnerEmail})`,
      `Thời gian báo: ${input.reportedAt.toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}`,
      `Mở trang đối soát: ${appUrl("/admin/subscriptions")}`,
      `Mã đơn nội bộ: ${input.orderId}`,
      "Hãy kiểm tra tiền thực nhận trong tài khoản ngân hàng trước khi duyệt. Email này không xác nhận giao dịch đã thành công.",
    ].join("\n"),
  });
}

type PremiumPaymentEmail = {
  orderId: string;
  providerId: string;
  period: "monthly" | "yearly";
  renewed: boolean;
  amount: number;
  refundAmount?: number;
  learnerName: string | null;
  learnerEmail: string;
  premiumUntil: Date | null;
};

function premiumPaymentDetails(input: PremiumPaymentEmail) {
  return [
    `Mã đơn: ${input.providerId}`,
    `Gói: Premium ${input.period === "yearly" ? "12 tháng" : "1 tháng"}`,
    `Số tiền thực nhận: ${input.amount.toLocaleString("vi-VN")} VND`,
    ...(input.refundAmount ? [`Phần chuyển thừa cần hoàn: ${input.refundAmount.toLocaleString("vi-VN")} VND`] : []),
    input.premiumUntil
      ? `Gói có hiệu lực đến ${input.premiumUntil.toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}.`
      : "Gói Premium không giới hạn thời hạn.",
  ];
}

export async function sendPremiumActivatedEmail(input: PremiumPaymentEmail) {
  const { transport, from } = createMailTransport();
  await transport.sendMail({
    from,
    to: input.learnerEmail,
    subject: `StudyToMaster: ${input.renewed ? "Gia hạn" : "Đăng ký"} Premium thành công · ${input.providerId}`,
    text: [
      `Xin chào ${input.learnerName || "bạn"},`,
      "Khoản thanh toán Premium của bạn đã được xác nhận.",
      ...premiumPaymentDetails(input),
      ...(input.refundAmount ? ["Mở chi tiết giao dịch bên dưới để nhập thông tin tài khoản nhận hoàn."] : []),
      `Xem chi tiết giao dịch: ${appUrl(billingOrderPath(input.orderId))}`,
      "Cảm ơn bạn đã đồng hành cùng StudyToMaster.",
    ].join("\n\n"),
  });
}

export async function sendPremiumPaymentAdminEmail(input: PremiumPaymentEmail) {
  const { transport, from } = createMailTransport();
  await transport.sendMail({
    from,
    to: billingAdminEmail(),
    subject: `StudyToMaster: Đã nhận thanh toán Premium · ${input.providerId}`,
    text: [
      `Đã xác nhận giao dịch ${input.renewed ? "gia hạn" : "đăng ký"} Premium.`,
      `Học viên: ${input.learnerName || "Chưa có tên"} (${input.learnerEmail})`,
      ...premiumPaymentDetails(input),
      `Mở trang đối soát: ${appUrl("/admin/subscriptions")}`,
    ].join("\n"),
  });
}
