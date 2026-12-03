CREATE TABLE "PaymentTransfer" (
    "id" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "bankTransactionId" TEXT,
    "sepayTransactionId" TEXT,
    "confirmedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PaymentTransfer_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PaymentTransfer_amount_check" CHECK ("amount" > 0),
    CONSTRAINT "PaymentTransfer_reference_check" CHECK ("bankTransactionId" IS NOT NULL OR "sepayTransactionId" IS NOT NULL)
);

CREATE UNIQUE INDEX "PaymentTransfer_bankTransactionId_key" ON "PaymentTransfer"("bankTransactionId");
CREATE UNIQUE INDEX "PaymentTransfer_sepayTransactionId_key" ON "PaymentTransfer"("sepayTransactionId");
CREATE INDEX "PaymentTransfer_paymentId_createdAt_idx" ON "PaymentTransfer"("paymentId", "createdAt");
ALTER TABLE "PaymentTransfer" ADD CONSTRAINT "PaymentTransfer_paymentId_fkey"
    FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
