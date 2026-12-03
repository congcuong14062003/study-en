import { Prisma } from "@prisma/client";
import type { SepayLogStatus } from "@/lib/billing";
import { db } from "@/lib/db";
import { paginationMeta, readPagination } from "@/lib/pagination";
import { sepayOrderReference, type SepayTransaction } from "@/lib/sepay";

export async function recordSepayTransaction(transaction: SepayTransaction, result: SepayLogStatus) {
  const id = String(transaction.id);
  let status = result;
  let orderCode = sepayOrderReference(transaction);

  // A retry can arrive after the order was paid but before the log was written.
  if (status === "duplicate") {
    const paidOrder = await db.payment.findUnique({
      where: { sepayTransactionId: id },
      select: { providerId: true, status: true },
    });
    if (paidOrder?.status === "paid") {
      status = "paid";
      orderCode = paidOrder.providerId;
    }
  }

  // Keep one row per SePay transaction without overwriting credits confirmed by the app or an admin.
  await db.$executeRaw`
    INSERT INTO "SepayTransactionLog" ("id", "gateway", "accountLast4", "amount", "bankReference", "orderCode", "status")
    VALUES (${id}, ${transaction.gateway}, ${transaction.accountNumber.slice(-4)}, ${new Prisma.Decimal(transaction.transferAmount)},
            ${transaction.referenceCode || null}, ${orderCode}, ${status})
    ON CONFLICT ("id") DO UPDATE SET "status" = EXCLUDED."status", "orderCode" = EXCLUDED."orderCode"
    WHERE "SepayTransactionLog"."status" NOT IN ('paid', 'credited_partial', 'refund_pending', 'refunded')
      AND EXCLUDED."status" <> 'processing_error'
  `;
}

export async function adminSepayTransactions(search: URLSearchParams) {
  const filter = search.get("status");
  const q = (search.get("q") || "").trim().slice(0, 120);
  const where: Prisma.SepayTransactionLogWhereInput = {
    ...(filter === "paid" || filter === "credited_partial" || filter === "refund_pending" || filter === "refunded" ? { status: filter }
      : filter === "failed" ? { status: { notIn: ["paid", "credited_partial", "refund_pending", "refunded"] } } : {}),
    ...(q ? { OR: [
      { id: { equals: q } },
      { orderCode: { contains: q, mode: "insensitive" } },
      { bankReference: { contains: q, mode: "insensitive" } },
    ] } : {}),
  };
  const { page, pageSize, skip } = readPagination(search, 20, 50);
  const [items, total] = await Promise.all([
    db.sepayTransactionLog.findMany({ where, orderBy: [{ receivedAt: "desc" }, { id: "desc" }], skip, take: pageSize }),
    db.sepayTransactionLog.count({ where }),
  ]);
  return { items, pagination: paginationMeta(total, page, pageSize) };
}
