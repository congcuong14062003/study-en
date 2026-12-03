import { Prisma } from "@prisma/client";
import { billingOrderPath, refundRecipientSchema, refundReviewSchema } from "@/lib/billing";
import { db } from "@/lib/db";
import { ApiError } from "@/lib/security";
import { lockUser } from "./learning";

export async function saveRefundRecipient(userId: string, orderId: string, refundId: string, raw: unknown) {
  const { bankName, accountName, accountNumber } = refundRecipientSchema.parse(raw);
  return db.$transaction(async (tx) => {
    await lockUser(tx, userId);
    const refund = await tx.paymentRefund.findFirst({
      where: { id: refundId, paymentId: orderId, payment: { userId, method: "bank_transfer" } },
      select: { status: true, amount: true, payment: { select: { providerId: true } } },
    });
    if (!refund) throw new ApiError("Không tìm thấy khoản hoàn tiền.", 404);
    if (refund.status !== "awaiting_details") throw new ApiError("Thông tin nhận tiền đã được gửi. Hãy liên hệ admin nếu cần sửa.", 409);

    const updated = await tx.paymentRefund.update({ where: { id: refundId }, data: {
      bankName, accountName, accountNumber, accountLast4: accountNumber.slice(-4),
      status: "ready", reviewNote: null,
    }, select: { id: true, status: true } });
    const admins = await tx.user.findMany({ where: { role: "ADMIN", banned: false }, select: { id: true } });
    if (admins.length) {
      await tx.notification.createMany({ data: admins.map((admin) => ({
        userId: admin.id, type: "payment", title: "Có khoản chuyển thừa chờ hoàn",
        body: `Đơn ${refund.payment.providerId} đã có thông tin nhận hoàn ${refund.amount.toLocaleString("vi-VN")} VND.`,
        href: "/admin/subscriptions?refunds=1",
      })) });
    }
    return updated;
  });
}

export async function reviewPaymentRefund(adminId: string, refundId: string, raw: unknown) {
  const decision = refundReviewSchema.parse(raw);
  const target = await db.paymentRefund.findFirst({
    where: { id: refundId, payment: { method: "bank_transfer" } },
    select: { payment: { select: { userId: true } } },
  });
  if (!target) throw new ApiError("Không tìm thấy khoản hoàn tiền.", 404);
  const { userId } = target.payment;
  if (userId === adminId) throw new ApiError("Không được xử lý khoản hoàn của chính mình.", 403);
  return db.$transaction(async (tx) => {
    await lockUser(tx, userId);
    const admin = await tx.user.findUnique({ where: { id: adminId }, select: { role: true, banned: true } });
    if (admin?.role !== "ADMIN" || admin.banned) throw new ApiError("Bạn không có quyền xử lý khoản hoàn.", 403);
    const refund = await tx.paymentRefund.findUnique({
      where: { id: refundId },
      include: { payment: { select: { providerId: true } }, transfer: { select: { bankTransactionId: true, sepayTransactionId: true } } },
    });
    if (!refund) throw new ApiError("Không tìm thấy khoản hoàn tiền.", 404);
    const select = { id: true, status: true } as const;
    const assigned = refund.processingBy === adminId;
    const isProcessing = refund.status === "processing";
    const isReady = refund.status === "ready";
    if (decision.action === "start") {
      if (isProcessing && assigned) return { id: refund.id, status: refund.status };
      if (!isReady || !refund.accountNumber || !refund.accountName || !refund.bankName)
        throw new ApiError("Khoản hoàn chưa sẵn sàng hoặc đang có admin xử lý.", 409);
      return tx.paymentRefund.update({ where: { id: refund.id }, data: {
        status: "processing", processingBy: adminId, processingAt: new Date(),
      }, select });
    }
    if (decision.action === "request_details") {
      if (!isReady && !(isProcessing && assigned))
        throw new ApiError("Khoản hoàn hiện không thể yêu cầu nhập lại thông tin.", 409);
      const updated = await tx.paymentRefund.update({ where: { id: refund.id }, data: {
        status: "awaiting_details", bankName: null, accountName: null, accountNumber: null, accountLast4: null,
        processingBy: null, processingAt: null, reviewNote: decision.note,
      }, select });
      await tx.notification.create({ data: {
        userId, type: "payment", title: "Cần kiểm tra lại tài khoản nhận hoàn tiền",
        body: `Đơn ${refund.payment.providerId}. Mở chi tiết đơn để xem yêu cầu và cập nhật thông tin.`,
        href: billingOrderPath(refund.paymentId),
      } });
      return updated;
    }
    if (decision.amount !== refund.amount) throw new ApiError("Số tiền thực chuyển phải đúng bằng khoản cần hoàn.", 409);
    if (refund.status === "completed" && refund.refundReference === decision.refundReference && assigned)
      return { id: refund.id, status: refund.status };
    if (!isProcessing || !assigned) throw new ApiError("Chỉ admin đang xử lý mới có thể xác nhận chuyển hoàn.", 409);
    if (decision.refundReference === refund.transfer.bankTransactionId)
      throw new ApiError("Hãy nhập mã của giao dịch chuyển tiền hoàn lại cho học viên.", 409);
    const updated = await tx.paymentRefund.update({ where: { id: refund.id }, data: {
      status: "completed", refundReference: decision.refundReference, refundedAt: new Date(),
      accountName: null, accountNumber: null, reviewNote: null,
    }, select }).catch((error: unknown) => {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")
        throw new ApiError("Mã giao dịch hoàn này đã được sử dụng.", 409);
      throw error;
    });
    if (refund.transfer.sepayTransactionId) {
      await tx.sepayTransactionLog.updateMany({
        where: { id: refund.transfer.sepayTransactionId, status: "refund_pending" }, data: { status: "refunded" },
      });
    }
    await tx.notification.create({ data: {
      userId, type: "payment", title: "Đã hoàn khoản chuyển thừa",
      body: `Đã hoàn ${refund.amount.toLocaleString("vi-VN")} VND cho đơn ${refund.payment.providerId}.`,
      href: billingOrderPath(refund.paymentId),
    } });
    return updated;
  });
}
