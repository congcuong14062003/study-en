CREATE TABLE "PaymentRefund" (
    "id" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "transferId" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'awaiting_details',
    "bankName" TEXT,
    "accountName" TEXT,
    "accountNumber" TEXT,
    "accountLast4" TEXT,
    "reviewNote" TEXT,
    "processingBy" TEXT,
    "processingAt" TIMESTAMP(3),
    "refundReference" TEXT,
    "refundedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PaymentRefund_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PaymentRefund_amount_check" CHECK ("amount" > 0),
    CONSTRAINT "PaymentRefund_status_check" CHECK ("status" IN ('awaiting_details', 'ready', 'processing', 'completed'))
);

CREATE UNIQUE INDEX "PaymentRefund_transferId_key" ON "PaymentRefund"("transferId");
CREATE UNIQUE INDEX "PaymentRefund_refundReference_key" ON "PaymentRefund"("refundReference");
CREATE INDEX "PaymentRefund_paymentId_createdAt_idx" ON "PaymentRefund"("paymentId", "createdAt");
CREATE INDEX "PaymentRefund_status_createdAt_idx" ON "PaymentRefund"("status", "createdAt");
ALTER TABLE "PaymentRefund" ADD CONSTRAINT "PaymentRefund_paymentId_fkey"
    FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PaymentRefund" ADD CONSTRAINT "PaymentRefund_transferId_fkey"
    FOREIGN KEY ("transferId") REFERENCES "PaymentTransfer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
