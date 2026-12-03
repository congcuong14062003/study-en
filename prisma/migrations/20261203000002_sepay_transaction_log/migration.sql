CREATE TABLE "SepayTransactionLog" (
    "id" TEXT NOT NULL,
    "gateway" TEXT NOT NULL,
    "accountLast4" TEXT,
    "amount" DECIMAL(16, 0) NOT NULL,
    "bankReference" TEXT,
    "orderCode" TEXT,
    "status" TEXT NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SepayTransactionLog_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "SepayTransactionLog_receivedAt_id_idx" ON "SepayTransactionLog"("receivedAt", "id");
CREATE INDEX "SepayTransactionLog_status_receivedAt_id_idx" ON "SepayTransactionLog"("status", "receivedAt", "id");

INSERT INTO "SepayTransactionLog" ("id", "gateway", "accountLast4", "amount", "bankReference", "orderCode", "status", "receivedAt")
SELECT "sepayTransactionId", COALESCE("bankName", 'Ngân hàng'), RIGHT("accountNumber", 4),
       COALESCE("receivedAmount", "amount"), "bankTransactionId", "providerId", 'paid', COALESCE("reviewedAt", "createdAt")
FROM "Payment"
WHERE "sepayTransactionId" IS NOT NULL AND "status" = 'paid';
