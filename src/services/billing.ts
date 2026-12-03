import { randomBytes } from "node:crypto";
import { premiumSalesOpen } from "@/lib/premium-sales";
import { db } from "@/lib/db";
import { ApiError } from "@/lib/security";
import { lockUser } from "./learning";
import { billingOrderPath, billingPeriodSchema, billingSettingsSchema, defaultBillingSettings, isAwaitingTransfer, isOpenTransferOrder, openTransferStatuses, paymentReviewSchema, paymentStatusLabels, premiumExtension, remainingTransferAmount, transferReportSchema, vietQrUrl } from "@/lib/billing";
import { paginationMeta, readPagination } from "@/lib/pagination";
import { sendBillingReviewEmail, sendPremiumActivatedEmail, sendPremiumPaymentAdminEmail } from "@/lib/billing-email";
import { sepayConfig, sepayOrderReference, type SepayTransaction } from "@/lib/sepay";
import { Prisma, type Payment } from "@prisma/client";

const method = "bank_transfer";
const refundSelect = {
  id: true, amount: true, status: true, bankName: true, accountLast4: true,
  reviewNote: true, refundedAt: true, createdAt: true,
} satisfies Prisma.PaymentRefundSelect;
// Do not return image bytes or internal bank reconciliation references to learners.
const orderSelect = {
  id: true, providerId: true, userId: true, amount: true, receivedAmount: true, currency: true, status: true,
  period: true, bankName: true, bankCode: true, qrCodeUrl: true, accountName: true, accountNumber: true, instructions: true,
  qrImageId: true, receiptId: true, transferNote: true, reportedAt: true, reviewedAt: true,
  reviewNote: true, createdAt: true, premiumUntil: true,
  refunds: { orderBy: { createdAt: "desc" }, select: refundSelect },
} satisfies Prisma.PaymentSelect;
const settingsSelect = {
  enabled: true, bankName: true, bankCode: true, accountName: true, accountNumber: true, instructions: true,
  monthlyAmount: true, yearlyAmount: true,
} satisfies Prisma.BankTransferSettingsSelect;

export async function readBillingSettings() {
  const settings = await db.bankTransferSettings.findUnique({ where: { id: "bank-transfer" }, select: settingsSelect }) || defaultBillingSettings;
  const enabled = premiumSalesOpen() && settings.enabled;
  const sepay = sepayConfig();
  return { ...settings, enabled, automaticReconciliation: enabled && isSepayReceiver(settings, sepay) };
}

function isSepayReceiver(
  receiver: { bankCode: string | null; accountNumber: string | null },
  config: ReturnType<typeof sepayConfig>,
) {
  return Boolean(config && receiver.bankCode === config.bankCode && receiver.accountNumber === config.accountNumber);
}
export async function saveBillingSettings(adminId: string, raw: unknown) {
  const data = billingSettingsSchema.parse(raw);
  return db.bankTransferSettings.upsert({
    where: { id: "bank-transfer" }, create: { id: "bank-transfer", ...data, updatedBy: adminId },
    update: { ...data, updatedBy: adminId }, select: settingsSelect,
  });
}
export async function billingAccount(userId: string) {
  const [orders, subscription] = await Promise.all([
    db.payment.findMany({ where: { userId, method }, select: orderSelect, orderBy: { createdAt: "desc" }, take: 100 }),
    db.subscription.findUnique({ where: { userId }, select: { plan: true, status: true, currentPeriodEnd: true } }),
  ]);
  const sepay = sepayConfig();
  const automaticOrderIds = orders.filter((order) => isSepayReceiver(order, sepay)).map((order) => order.id);
  return { orders, subscription, automaticOrderIds };
}
export function billingOrder(userId: string, id: string) {
  return db.payment.findFirst({ where: { id, userId, method }, select: orderSelect });
}
export async function createTransferOrder(userId: string, raw: unknown) {
  if (!premiumSalesOpen()) throw new ApiError("Đăng ký Premium đang tạm dừng.", 409);
  const period = billingPeriodSchema.parse(raw);
  return db.$transaction(async (tx) => {
    await lockUser(tx, userId);
    const existing = await tx.payment.findFirst({ where: { userId, method, status: { in: openTransferStatuses } }, select: orderSelect });
    if (existing) return existing; // Repeated clicks must not create duplicate orders.
    const settings = await tx.bankTransferSettings.findUnique({ where: { id: "bank-transfer" } });
    if (!settings?.enabled)
      throw new ApiError("Chuyển khoản Premium chưa được mở. Vui lòng quay lại sau.", 409);
    if (!settings.bankName || !vietQrUrl(settings))
      throw new ApiError("Quản trị viên cần cập nhật mã ngân hàng/BIN và thông tin nhận tiền để tự sinh QR.", 409);
    const sub = await tx.subscription.findUnique({ where: { userId } });
    if (sub?.plan === "PREMIUM" && sub.status === "active" && !sub.currentPeriodEnd)
      throw new ApiError("Bạn đã có Premium không giới hạn thời hạn, không cần mua thêm.", 409);
    const providerId = `EM${randomBytes(6).toString("hex").toUpperCase()}`;
    const amount = period === "yearly" ? settings.yearlyAmount : settings.monthlyAmount;
    const qrCodeUrl = vietQrUrl(settings, { amount, reference: providerId });
    if (!qrCodeUrl) throw new ApiError("Thông tin tạo QR của gói chưa hợp lệ.", 409);
    return tx.payment.create({ data: {
      userId, method, providerId, amount,
      period, currency: "VND", status: "awaiting_transfer",
      bankName: settings.bankName, bankCode: settings.bankCode, qrCodeUrl,
      accountName: settings.accountName, accountNumber: settings.accountNumber,
      instructions: settings.instructions,
    }, select: orderSelect });
  });
}
export async function changeTransferOrder(userId: string, id: string, action: "report" | "cancel", raw: unknown) {
  const data = action === "report" ? transferReportSchema.parse(raw) : null;
  const outcome = await db.$transaction(async (tx) => {
    await lockUser(tx, userId);
    const order = await tx.payment.findFirst({ where: { id, userId, method }, select: orderSelect });
    if (!order) throw new ApiError("Không tìm thấy đơn thanh toán.", 404);
    if (action === "report" && order.status === "pending_review") return { order, email: null };
    if (action === "cancel" && order.status === "cancelled") return { order, email: null };
    if (action === "cancel" && (order.status === "partially_paid" || Number(order.receivedAmount) > 0))
      throw new ApiError("Đơn đã nhận một phần tiền. Hãy liên hệ quản trị viên nếu cần hỗ trợ.", 409);
    if (!isAwaitingTransfer(order.status) && !(action === "report" && order.status === "rejected"))
      throw new ApiError("Không thể thay đổi đơn đã gửi đối soát hoặc đã được xử lý.", 409);
    if (order.status === "rejected" && await tx.payment.findFirst({ where: { userId, method, status: { in: openTransferStatuses } }, select: { id: true } }))
      throw new ApiError("Bạn có đơn khác đang mở. Hãy liên hệ admin với mã đơn cũ để đối soát, không chuyển thêm tiền.", 409);
    const result = await tx.payment.update({ where: { id }, data: action === "report"
      ? { status: "pending_review", reportedAt: new Date(), transferNote: data!.transferNote }
      : { status: "cancelled" }, select: orderSelect });
    if (action === "report") {
      const admins = await tx.user.findMany({ where: { role: "ADMIN", banned: false }, select: { id: true } });
      await tx.notification.createMany({ data: admins.map((admin) => ({
        userId: admin.id, type: "payment", title: "Có đơn Premium chờ đối soát",
        body: `${order.providerId} · Cần đối soát ${remainingTransferAmount(order).toLocaleString("vi-VN")} VND. Hãy kiểm tra tiền thực nhận trước khi duyệt.`, href: "/admin/subscriptions",
      })) });
      const learner = await tx.user.findUnique({ where: { id: userId }, select: { name: true, email: true } });
      return {
        order: result,
        email: learner
          ? {
              orderId: order.id,
              providerId: order.providerId,
              amount: remainingTransferAmount(order),
              learnerName: learner.name,
              learnerEmail: learner.email,
              reportedAt: result.reportedAt || new Date(),
            }
          : null,
      };
    }
    return { order: result, email: null };
  });
  if (outcome.email) {
    try {
      await sendBillingReviewEmail(outcome.email);
    } catch (error) {
      console.error(
        "Không gửi được email đơn Premium chờ đối soát:",
        error instanceof Error ? error.message : "Unknown error",
      );
    }
  }
  return outcome.order;
}
export async function attachTransferReceipt(userId: string, id: string, image: { data: Uint8Array<ArrayBuffer>; contentType: string }) {
  return db.$transaction(async (tx) => {
    await lockUser(tx, userId);
    const order = await tx.payment.findFirst({ where: { id, userId, method } });
    if (!order) throw new ApiError("Không tìm thấy đơn thanh toán.", 404);
    if (!isAwaitingTransfer(order.status) && order.status !== "rejected") throw new ApiError("Chỉ tải biên lai trước khi gửi yêu cầu đối soát.", 409);
    const receipt = await tx.paymentImage.create({ data: { kind: "receipt", ...image } });
    const result = await tx.payment.update({ where: { id }, data: { receiptId: receipt.id }, select: orderSelect });
    if (order.receiptId) await tx.paymentImage.delete({ where: { id: order.receiptId } });
    return result;
  });
}
export async function adminBilling(search: URLSearchParams) {
  const status = search.get("status");
  const q = (search.get("q") || "").trim().slice(0, 100);
  const where: Prisma.PaymentWhereInput = { method,
    ...(status && Object.hasOwn(paymentStatusLabels, status) ? { status } : {}),
    ...(status === "refund_pending" ? { refunds: { some: { status: { not: "completed" } } } } : {}),
    ...(q ? { OR: [
      { providerId: { contains: q, mode: "insensitive" } },
      { user: { email: { contains: q, mode: "insensitive" } } },
    ] } : {}),
  };
  const { page, pageSize, skip } = readPagination(search, 20, 50);
  const [settings, orders, total, pendingCount] = await Promise.all([
    readBillingSettings(),
    db.payment.findMany({ where, select: {
      ...orderSelect, bankTransactionId: true, sepayTransactionId: true, reviewedBy: true,
      user: { select: { name: true, email: true } },
      transfers: { orderBy: { createdAt: "asc" }, select: { id: true, amount: true, bankTransactionId: true, sepayTransactionId: true, createdAt: true } },
      refunds: { orderBy: { createdAt: "desc" }, select: {
        ...refundSelect, accountName: true, accountNumber: true, processingBy: true, processingAt: true, refundReference: true,
      } },
    }, orderBy: { createdAt: "desc" }, skip, take: pageSize }),
    db.payment.count({ where }), db.payment.count({ where: { method, status: "pending_review" } }),
  ]);
  return { settings, orders, pagination: paginationMeta(total, page, pageSize), pendingCount };
}

async function activatePremium(
  tx: Prisma.TransactionClient,
  order: Payment,
  user: { role: string; name: string | null; email: string; subscription: { plan: string; status: string; currentPeriodEnd: Date | null } | null },
  reconciliation: TransferReferences & Pick<Payment, "reviewedBy" | "reviewNote">,
  receivedAmount: number,
  now: Date,
  refundAmount?: number,
) {
  const period = billingPeriodSchema.parse(order.period);
  const end = premiumExtension(user.subscription, period, now);
  const renewed = user.subscription?.plan === "PREMIUM";
  const payment = await tx.payment.update({ where: { id: order.id }, data: {
    ...reconciliation, receivedAmount, status: "paid", reviewedAt: now, premiumUntil: end,
  }, select: orderSelect });
  await tx.subscription.upsert({ where: { userId: order.userId },
    create: { userId: order.userId, plan: "PREMIUM", status: "active", currentPeriodEnd: end },
    update: { plan: "PREMIUM", status: "active", currentPeriodEnd: end },
  });
  if (user.role !== "ADMIN") await tx.user.update({ where: { id: order.userId }, data: { role: "PREMIUM" } });
  await tx.notification.create({ data: { userId: order.userId, type: "payment", title: renewed ? "Premium đã được gia hạn!" : "Premium đã được kích hoạt!",
    body: `Đã xác nhận thanh toán ${order.providerId}. ${end ? `Gói có hiệu lực đến ${end.toLocaleDateString("vi-VN")}.` : "Gói không giới hạn thời hạn."}`, href: billingOrderPath(order.id) } });
  return {
    payment,
    email: {
      orderId: order.id,
      providerId: order.providerId,
      period,
      renewed,
      amount: receivedAmount,
      refundAmount,
      learnerName: user.name,
      learnerEmail: user.email,
      premiumUntil: end,
    },
  };
}

export async function notifyPremiumActivated(email: Parameters<typeof sendPremiumActivatedEmail>[0]) {
  const [learner, admin] = await Promise.allSettled([
    sendPremiumActivatedEmail(email),
    sendPremiumPaymentAdminEmail(email),
  ]);
  for (const [recipient, result] of [["học viên", learner], ["admin", admin]] as const) {
    if (result.status === "rejected") {
      console.error(`Không gửi được email xác nhận Premium cho ${recipient}:`, result.reason instanceof Error ? result.reason.message : "Unknown error");
    }
  }
}

type TransferReferences = Pick<Payment, "bankTransactionId" | "sepayTransactionId">;

async function transferWasUsed(client: Pick<Prisma.TransactionClient, "payment" | "paymentTransfer">, references: TransferReferences) {
  const matches = [];
  if (references.bankTransactionId) matches.push({ bankTransactionId: references.bankTransactionId });
  if (references.sepayTransactionId) matches.push({ sepayTransactionId: references.sepayTransactionId });
  const where = { OR: matches };
  // Orders paid before the transfer ledger already reserve their references on Payment.
  return Boolean(
    await client.payment.findFirst({ where, select: { id: true } }) ||
    await client.paymentTransfer.findFirst({ where, select: { id: true } }),
  );
}

export async function reconcileSepayTransfer(
  transaction: SepayTransaction,
  config: NonNullable<ReturnType<typeof sepayConfig>>,
) {
  if (transaction.transferType !== "in") return { status: "outgoing" } as const;
  if (transaction.gateway !== config.gateway || transaction.accountNumber !== config.accountNumber) {
    return { status: "receiver_mismatch" } as const;
  }
  const providerId = sepayOrderReference(transaction);
  if (!providerId) return { status: "missing_or_ambiguous_order_code" } as const;

  const sepayTransactionId = String(transaction.id);
  const bankTransactionId = transaction.referenceCode || null;
  const references = { bankTransactionId, sepayTransactionId };
  try {
    return await db.$transaction(async (tx) => {
      const target = await tx.payment.findUnique({ where: { providerId }, select: { userId: true } });
      if (!target) return { status: "order_not_found" } as const;
      await lockUser(tx, target.userId);
      if (await transferWasUsed(tx, references)) {
        return { status: "duplicate" } as const;
      }
      const order = await tx.payment.findUnique({ where: { providerId } });
      if (!order || order.method !== method || order.currency !== "VND" || !isOpenTransferOrder(order.status)) {
        return { status: "order_not_open" } as const;
      }
      if (!isSepayReceiver(order, config)) return { status: "receiver_mismatch" } as const;
      if (transaction.transferAmount !== remainingTransferAmount(order)) return { status: "amount_mismatch" } as const;
      const hasPartialPayment = Number(order.receivedAmount) > 0;
      // Match by bank reference when an earlier manual credit has no known SePay ID.
      if (hasPartialPayment && !bankTransactionId && await tx.paymentTransfer.findFirst({
        where: { paymentId: order.id, sepayTransactionId: null }, select: { id: true },
      })) {
        return { status: "missing_bank_reference" } as const;
      }
      const user = await tx.user.findUniqueOrThrow({ where: { id: order.userId }, include: { subscription: true } });
      if (user.banned) return { status: "account_locked" } as const;

      await tx.paymentTransfer.create({ data: { paymentId: order.id, amount: transaction.transferAmount, ...references } });
      const { email } = await activatePremium(tx, order, user, {
        ...references, reviewedBy: null,
        reviewNote: hasPartialPayment ? "Đã đối soát khoản chuyển còn lại qua SePay." : "Đã đối soát tự động qua SePay.",
      }, order.amount, new Date());
      return { status: "paid", email } as const;
    });
  } catch (error) {
    // Two orders can be locked independently. The unique indexes arbitrate concurrent use of the same transfer.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002" &&
        await transferWasUsed(db, references)) {
      return { status: "duplicate" } as const;
    }
    throw error;
  }
}

export async function reviewTransferOrder(adminId: string, id: string, raw: unknown) {
  const decision = paymentReviewSchema.parse(raw);
  const target = await db.payment.findFirst({ where: { id, method }, select: { userId: true } });
  if (!target) throw new ApiError("Không tìm thấy đơn thanh toán.", 404);
  if (target.userId === adminId) throw new ApiError("Không được duyệt đơn của chính mình.", 403);
  const outcome = await db.$transaction(async (tx) => {
    await lockUser(tx, target.userId);
    const admin = await tx.user.findUnique({ where: { id: adminId } });
    if (admin?.role !== "ADMIN" || admin.banned) throw new ApiError("Bạn không có quyền đối soát.", 403);
    const order = await tx.payment.findUniqueOrThrow({ where: { id } });
    if (order.status === "paid" && decision.decision === "approve") {
      if (order.bankTransactionId !== decision.bankTransactionId) throw new ApiError("Đơn đã được xác nhận bằng mã giao dịch khác.", 409);
      return { payment: await tx.payment.findUniqueOrThrow({ where: { id }, select: orderSelect }), email: null };
    }
    const canRecordPayment = order.status === "partially_paid" && decision.decision !== "reject";
    const canStartPartial = order.status === "awaiting_transfer" && decision.decision === "partial";
    const canRecordOverpayment = decision.decision === "overpaid" && (order.status === "paid" || isOpenTransferOrder(order.status));
    if (order.status !== "pending_review" && !canRecordPayment && !canStartPartial && !canRecordOverpayment)
      throw new ApiError("Đơn hiện không ở trạng thái có thể đối soát.", 409);
    const remaining = order.status === "paid" ? 0 : remainingTransferAmount(order);
    if (decision.decision === "approve" && decision.receivedAmount !== remaining)
      throw new ApiError("Số tiền của giao dịch phải khớp với số tiền còn lại của đơn.", 409);
    if (decision.decision === "partial" && decision.receivedAmount >= remaining)
      throw new ApiError("Khoản nhận một phần phải nhỏ hơn số tiền còn lại của đơn. Nếu đã nhận đủ, hãy chọn Đã nhận đủ tiền.", 409);
    if (decision.decision === "overpaid" && decision.receivedAmount <= remaining)
      throw new ApiError("Số tiền của giao dịch phải lớn hơn số tiền còn lại để ghi nhận khoản hoàn.", 409);
    const now = new Date();
    if (decision.decision === "reject") {
      const hasPartialPayment = Number(order.receivedAmount) > 0;
      const result = await tx.payment.update({ where: { id }, data: {
        status: hasPartialPayment ? "partially_paid" : "rejected", reviewedAt: now, reviewedBy: adminId, reviewNote: decision.reviewNote,
      }, select: orderSelect });
      await tx.notification.create({ data: {
        userId: order.userId, type: "payment",
        title: hasPartialPayment ? "Khoản chuyển bổ sung cần kiểm tra lại" : "Đơn Premium cần kiểm tra lại",
        body: `${order.providerId}: ${decision.reviewNote}`, href: billingOrderPath(order.id),
      } });
      return { payment: result, email: null };
    }
    const loggedTransfer = await tx.sepayTransactionLog.findFirst({
      where: {
        orderCode: order.providerId, bankReference: decision.bankTransactionId,
        amount: decision.receivedAmount,
        status: decision.decision === "overpaid" ? { in: ["amount_mismatch", "order_not_open"] } : "amount_mismatch",
      },
      select: { id: true },
    });
    const references = { bankTransactionId: decision.bankTransactionId, sepayTransactionId: loggedTransfer?.id ?? null };
    if (await transferWasUsed(tx, references))
      throw new ApiError("Giao dịch này đã được ghi nhận.", 409);
    const user = await tx.user.findUniqueOrThrow({ where: { id: order.userId }, include: { subscription: true } });
    if (user.banned && order.status !== "paid") throw new ApiError("Tài khoản này đang bị khóa. Hãy kiểm tra trước khi mở gói.", 409);
    const transfer = await tx.paymentTransfer.create({
      data: {
        paymentId: order.id, amount: decision.receivedAmount, ...references, confirmedBy: adminId,
      },
      select: { id: true },
    }).catch((error: unknown) => {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")
        throw new ApiError("Giao dịch này đã được ghi nhận.", 409);
      throw error;
    });
    if (loggedTransfer) {
      await tx.sepayTransactionLog.update({
        where: { id: loggedTransfer.id },
        data: { status: decision.decision === "overpaid" ? "refund_pending" : decision.decision === "partial" ? "credited_partial" : "paid" },
      });
    }
    if (decision.decision === "overpaid") {
      const refundAmount = decision.receivedAmount - remaining;
      const receivedAmount = Number(order.receivedAmount ?? (order.status === "paid" ? order.amount : 0)) + decision.receivedAmount;
      await tx.paymentRefund.create({ data: { paymentId: order.id, transferId: transfer.id, amount: refundAmount } });
      await tx.notification.create({ data: {
        userId: order.userId, type: "payment", title: "Bổ sung tài khoản để nhận hoàn tiền",
        body: `Đơn ${order.providerId} có ${refundAmount.toLocaleString("vi-VN")} VND cần hoàn. Mở chi tiết giao dịch để nhập tài khoản nhận tiền.`,
        href: billingOrderPath(order.id),
      } });
      if (order.status === "paid") {
        const payment = await tx.payment.update({ where: { id }, data: { receivedAmount }, select: orderSelect });
        return { payment, email: null };
      }
      return activatePremium(tx, order, user, {
        ...references, reviewedBy: adminId, reviewNote: decision.reviewNote,
      }, receivedAmount, now, refundAmount);
    }
    if (decision.decision === "partial") {
      const due = remaining - decision.receivedAmount;
      const payment = await tx.payment.update({ where: { id }, data: {
        status: "partially_paid", receivedAmount: order.amount - due,
        qrCodeUrl: vietQrUrl(order, { amount: due, reference: order.providerId }),
        reviewedBy: adminId, reviewedAt: now, reviewNote: decision.reviewNote,
      }, select: orderSelect });
      await tx.notification.create({ data: {
        userId: order.userId, type: "payment", title: "Đơn Premium đã nhận một phần tiền",
        body: `Đơn ${order.providerId} còn ${due.toLocaleString("vi-VN")} VND. Mở chi tiết đơn để thanh toán phần còn lại.`,
        href: billingOrderPath(order.id),
      } });
      return { payment, email: null };
    }
    return activatePremium(tx, order, user, {
      ...references, reviewedBy: adminId, reviewNote: decision.reviewNote,
    }, order.amount, now);
  });
  if (outcome.email) await notifyPremiumActivated(outcome.email);
  return outcome.payment;
}
