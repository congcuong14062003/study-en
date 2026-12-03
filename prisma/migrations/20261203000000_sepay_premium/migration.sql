ALTER TABLE "Payment" ADD COLUMN "sepayTransactionId" TEXT;

CREATE UNIQUE INDEX "Payment_sepayTransactionId_key" ON "Payment"("sepayTransactionId");
