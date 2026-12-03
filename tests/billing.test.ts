import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { billingSettingsSchema, defaultBillingSettings, paymentReviewSchema, refundRecipientSchema, refundReviewSchema, addPremiumMonths, premiumExtension, paymentImageType, vietQrUrl } from "../src/lib/billing";
import { db } from "../src/lib/db";
import { changeTransferOrder, createTransferOrder, reconcileSepayTransfer, reviewTransferOrder } from "../src/services/billing";
import { hasSepayAuthorization, sepayOrderReference, sepayTransactionSchema } from "../src/lib/sepay";

function stubTransaction(t: TestContext, tx: unknown) {
  // Prisma exposes proxy methods; Node's descriptor-based mock.method cannot replace them.
  const original = db.$transaction;
  db.$transaction = (async (fn: (client: unknown) => unknown) => fn(tx)) as typeof db.$transaction;
  t.after(() => { db.$transaction = original; });
}

test("checkout requires bank code and receiver details, but never an uploaded QR; prices are integer VND", () => {
  assert.ok(billingSettingsSchema.safeParse(defaultBillingSettings).success);
  assert.equal(billingSettingsSchema.safeParse({ ...defaultBillingSettings, enabled: true }).success, false);
  assert.equal(billingSettingsSchema.safeParse({ ...defaultBillingSettings, monthlyAmount: 1.5 }).success, false);
  assert.equal(billingSettingsSchema.safeParse({ ...defaultBillingSettings, yearlyAmount: -1 }).success, false);
  assert.ok(billingSettingsSchema.safeParse({ ...defaultBillingSettings, enabled: true, bankName: "Bank", bankCode: "970415", accountName: "Owner", accountNumber: "123456" }).success);
  assert.equal(billingSettingsSchema.safeParse({ ...defaultBillingSettings, enabled: true, bankName: "Bank", accountName: "Owner", accountNumber: "123456", qrImageId: "old-image" }).success, false);
});

test("VietQR uses fixed HTTPS origin and encodes account name, exact amount and transfer reference", () => {
  const receiver = { bankCode: " icb ", accountNumber: "1133 6666 8888", accountName: "CÔNG TY A & B" };
  const qr = new URL(vietQrUrl(receiver, { amount: 199000, reference: "EM123ABC" })!);
  assert.equal(qr.origin, "https://img.vietqr.io");
  assert.equal(qr.pathname, "/image/ICB-113366668888-compact.svg");
  assert.equal(qr.searchParams.get("accountName"), receiver.accountName);
  assert.equal(qr.searchParams.get("amount"), "199000");
  assert.equal(qr.searchParams.get("addInfo"), "EM123ABC");
  const preview = new URL(vietQrUrl(receiver)!);
  assert.equal(preview.searchParams.has("amount"), false);
  assert.equal(preview.searchParams.has("addInfo"), false);
});
test("VietQR refuses incomplete receivers, URL injection, invalid amounts and unsafe transfer references", () => {
  const receiver = { bankCode: "970415", accountNumber: "123456", accountName: "Owner" };
  assert.equal(vietQrUrl({ ...receiver, bankCode: "" }), null);
  assert.equal(vietQrUrl({ ...receiver, bankCode: "VCB/../../bad" }), null);
  assert.equal(vietQrUrl({ ...receiver, accountNumber: "123?extra=true" }), null);
  assert.equal(vietQrUrl({ ...receiver, accountNumber: "12345678901234567890" }), null);
  for (const amount of [-1, 0, 1.1, Infinity, 10000000000000]) assert.equal(vietQrUrl(receiver, { amount, reference: "EM123" }), null);
  assert.equal(vietQrUrl(receiver, { amount: 199000, reference: "EM&amount=1" }), null);
});
test("approving requires explicit confirmation and a bank reference; rejecting requires an explanation", () => {
  assert.equal(paymentReviewSchema.safeParse({ decision: "approve", bankTransactionId: "reference" }).success, false);
  assert.equal(paymentReviewSchema.safeParse({ decision: "reject", reviewNote: "" }).success, false);
  const decision = paymentReviewSchema.parse({ decision: "approve", bankTransactionId: " abc123 ", confirmedReceived: true, receivedAmount: 199000 });
  assert.ok(decision.decision === "approve");
  assert.equal(decision.bankTransactionId, "ABC123");
});
test("calendar month extensions clamp month ends and preserve time, including leap years", () => {
  assert.equal(addPremiumMonths(new Date("2026-01-31T09:15:00Z"), 1).toISOString(), "2026-02-28T09:15:00.000Z");
  assert.equal(addPremiumMonths(new Date("2024-02-29T09:15:00Z"), 12).toISOString(), "2025-02-28T09:15:00.000Z");
});

test("refund details preserve leading zeros and each admin action requires confirmation", () => {
  const recipient = { bankName: "MB Bank", accountName: "TEST OWNER", accountNumber: "0001 2345" };
  assert.equal(refundRecipientSchema.safeParse({ ...recipient, confirmedOwner: false }).success, false);
  assert.equal(refundRecipientSchema.parse({ ...recipient, confirmedOwner: true }).accountNumber, "00012345");
  assert.equal(refundRecipientSchema.safeParse({ ...recipient, accountNumber: "https://test", confirmedOwner: true }).success, false);
  assert.equal(refundReviewSchema.safeParse({ action: "start", confirmedRecipient: false }).success, false);
  assert.equal(refundReviewSchema.safeParse({ action: "request_details", note: "Sai số tài khoản", confirmedNotSent: false }).success, false);
  const completion = { action: "complete", amount: 21000, refundReference: " ft-refund ", confirmedSent: true };
  const parsed = refundReviewSchema.parse(completion);
  assert.equal(parsed.action === "complete" && parsed.refundReference, "FT-REFUND");
  assert.equal(refundReviewSchema.safeParse({ ...completion, confirmedSent: false }).success, false);
  assert.equal(refundReviewSchema.safeParse({ ...completion, amount: 0 }).success, false);
});
test("renewals extend a still-active term, restart expired terms, and never truncate lifetime Premium", () => {
  const now = new Date("2026-10-16T00:00:00Z");
  assert.equal(premiumExtension(null, "monthly", now)?.toISOString(), "2026-11-16T00:00:00.000Z");
  const sub = { plan: "PREMIUM", status: "active", currentPeriodEnd: new Date("2026-12-31T00:00:00Z") };
  assert.equal(premiumExtension(sub, "yearly", now)?.toISOString(), "2027-12-31T00:00:00.000Z");
  assert.equal(premiumExtension({ ...sub, currentPeriodEnd: new Date("2025-01-01Z") }, "monthly", now)?.toISOString(), "2026-11-16T00:00:00.000Z");
  assert.equal(premiumExtension({ ...sub, currentPeriodEnd: null }, "monthly", now), null);
});
test("uploaded images use byte signatures rather than trusting names or MIME types", () => {
  assert.equal(paymentImageType(new TextEncoder().encode('<svg onload="alert(1)"></svg>')), null);
  assert.equal(paymentImageType(new TextEncoder().encode("not an image")), null);
  assert.equal(paymentImageType(new Uint8Array([137,80,78,71,13,10,26,10])), "image/png");
  assert.equal(paymentImageType(new Uint8Array([255,216,255,0])), "image/jpeg");
});
test("order creation resumes the existing pending order even if prices or selected period changed", async (t) => {
  const order = { id: "existing", amount: 199000, period: "monthly", status: "pending_review" };
  const tx = { $queryRaw: async () => [], payment: { findFirst: async () => order } };
  stubTransaction(t, tx);
  assert.equal(await createTransferOrder("learner", "yearly"), order);
});
test("new orders snapshot receiver, QR and server-owned prices; disabled checkout creates nothing", async (t) => {
  let enabled = true;
  let saved: Record<string, unknown> = {};
  const tx = {
    $queryRaw: async () => [],
    payment: { findFirst: async () => null, create: async ({ data }: { data: Record<string, unknown> }) => { saved = data; return data; } },
    bankTransferSettings: { findUnique: async () => ({ ...defaultBillingSettings, enabled, bankCode: "970415", bankName: "Receiver bank", accountNumber: "123456", accountName: "Owner" }) },
    subscription: { findUnique: async () => null },
  };
  stubTransaction(t, tx);
  await createTransferOrder("learner", "yearly");
  assert.equal(saved.amount, 1788000);
  assert.equal(saved.qrImageId, undefined);
  assert.equal(saved.bankCode, "970415");
  const qr = new URL(saved.qrCodeUrl as string);
  assert.equal(qr.searchParams.get("amount"), "1788000");
  assert.equal(qr.searchParams.get("addInfo"), saved.providerId);
  assert.equal(qr.pathname, "/image/970415-123456-compact.svg");
  assert.equal(saved.bankName, "Receiver bank");
  assert.match(saved.providerId as string, /^EM[A-F0-9]{12}$/);
  enabled = false;
  await assert.rejects(() => createTransferOrder("learner", "monthly"), /chưa được mở/);
});

test("SePay checks the webhook key and extracts a single EM code even when SePay code is null", () => {
  const path = "https://example.com/api/webhooks/sepay";
  const key = "test-webhook-key";
  assert.equal(hasSepayAuthorization(new Request(path), key), false);
  assert.equal(hasSepayAuthorization(new Request(path, { headers: { Authorization: `Apikey ${key}` } }), key), true);
  const transaction = sepayTransactionSchema.parse({
    id: 123, gateway: "Vietcombank", accountNumber: "00123456", transferType: "in", transferAmount: 199000,
    code: null, content: "NAPAS em0123456789ab chuyen tien", referenceCode: "",
  });
  assert.equal(sepayOrderReference(transaction), "EM0123456789AB");
  assert.equal(sepayOrderReference({ ...transaction, code: "EMBBBBBBBBBBBB" }), null);
  assert.equal(sepayOrderReference({ ...transaction, content: "XEM0123456789ABC" }), null);
});

test("SePay leaves underpaid and overpaid orders open and extends Premium once for the exact price", async (t) => {
  const config = { apiKey: "test", gateway: "vietcombank", bankCode: "970436", accountNumber: "00123456" };
  const transaction = sepayTransactionSchema.parse({
    id: 123, gateway: "Vietcombank", accountNumber: config.accountNumber, transferType: "in", transferAmount: 199000,
    code: null, content: "NAPAS EM0123456789AB chuyen tien", referenceCode: "ft-test",
  });
  const order = {
    id: "order", userId: "learner", providerId: "EM0123456789AB", method: "bank_transfer", currency: "VND",
    status: "awaiting_transfer", amount: 199000, period: "monthly", bankCode: config.bankCode, accountNumber: config.accountNumber,
  };
  const user = {
    name: "Learner", email: "learner@example.com", role: "PREMIUM", banned: false,
    subscription: { plan: "PREMIUM", status: "active", currentPeriodEnd: new Date("2099-01-31T09:15:00Z") },
  };
  let paymentUpdates = 0;
  let notificationCount = 0;
  let reconciledData: Record<string, unknown> = {};
  let newExpiry: Date | null = null;
  stubTransaction(t, {
    $queryRaw: async () => [],
    payment: {
      findUnique: async () => order,
      findFirst: async () => paymentUpdates ? order : null,
      update: async ({ data }: { data: Record<string, unknown> }) => {
        paymentUpdates++;
        reconciledData = data;
        order.status = "paid";
        return order;
      },
    },
    paymentTransfer: { findFirst: async () => null, create: async () => {} },
    user: { findUniqueOrThrow: async () => user, update: async () => user },
    subscription: { upsert: async ({ update }: { update: { currentPeriodEnd: Date } }) => { newExpiry = update.currentPeriodEnd; } },
    notification: { create: async () => { notificationCount++; } },
  });

  assert.equal((await reconcileSepayTransfer({ ...transaction, transferType: "out" }, config)).status, "outgoing");
  assert.equal((await reconcileSepayTransfer({ ...transaction, accountNumber: "wrong" }, config)).status, "receiver_mismatch");
  assert.equal(sepayTransactionSchema.safeParse({ ...transaction, transferAmount: 0 }).success, false);
  for (const transferAmount of [2000, 200000]) {
    const mismatch = { ...transaction, id: transferAmount, referenceCode: `FT-${transferAmount}`, transferAmount };
    assert.equal((await reconcileSepayTransfer(mismatch, config)).status, "amount_mismatch");
  }
  assert.equal(paymentUpdates, 0);
  assert.equal(notificationCount, 0);
  assert.equal(newExpiry, null);
  assert.equal(order.status, "awaiting_transfer");
  const outcome = await reconcileSepayTransfer(transaction, config);
  assert.equal(outcome.status, "paid");
  if (outcome.status === "paid") assert.equal(outcome.email.amount, order.amount);
  assert.equal((await reconcileSepayTransfer(transaction, config)).status, "duplicate");
  assert.equal(paymentUpdates, 1);
  assert.equal(notificationCount, 1);
  assert.equal(reconciledData.sepayTransactionId, "123");
  assert.equal(reconciledData.bankTransactionId, "FT-TEST");
  assert.equal(reconciledData.receivedAmount, order.amount);
  assert.equal(order.amount, 199000);
  assert.deepEqual(newExpiry, new Date("2099-02-28T09:15:00Z"));
});

test("admin credits a short payment once, replaces the QR and SePay settles the exact balance", async (t) => {
  const config = { apiKey: "test", gateway: "mbbank", bankCode: "970422", accountNumber: "00012345" };
  const order = {
    id: "order", userId: "learner", providerId: "EM0123456789AB", method: "bank_transfer", currency: "VND",
    status: "awaiting_transfer", amount: 199000, receivedAmount: null as number | null, period: "monthly",
    bankCode: config.bankCode, accountName: "TEST OWNER", accountNumber: config.accountNumber,
    qrCodeUrl: null as string | null,
  };
  const first = sepayTransactionSchema.parse({
    id: 401, gateway: "MBBank", accountNumber: config.accountNumber, transferType: "in",
    transferAmount: 150000, content: order.providerId, referenceCode: "FT-FIRST",
  });
  const credits: { bankTransactionId?: string | null; sepayTransactionId?: string | null; amount: number }[] = [];
  let extensions = 0;
  let firstLogStatus = "amount_mismatch";
  const messages: { title: string; href: string }[] = [];
  const originalFind = db.payment.findFirst;
  db.payment.findFirst = (async () => ({ userId: order.userId })) as typeof db.payment.findFirst;
  t.after(() => { db.payment.findFirst = originalFind; });
  stubTransaction(t, {
    $queryRaw: async () => [],
    payment: {
      findFirst: async ({ where }: { where: { id?: string } }) => where.id === order.id ? order : null,
      findUnique: async () => order,
      findUniqueOrThrow: async () => order,
      update: async ({ data }: { data: Partial<typeof order> }) => Object.assign(order, data),
    },
    paymentTransfer: {
      findFirst: async ({ where }: { where: { OR?: Partial<(typeof credits)[number]>[]; sepayTransactionId?: null } }) =>
        credits.find((credit) => where.OR
          ? where.OR.some((ref) => Object.entries(ref).every(([key, value]) => credit[key as keyof typeof credit] === value))
          : credit.sepayTransactionId == null),
      create: async ({ data }: { data: (typeof credits)[number] }) => { credits.push(data); },
    },
    sepayTransactionLog: {
      findFirst: async () => firstLogStatus === "amount_mismatch" ? { id: String(first.id) } : null,
      update: async ({ data }: { data: { status: string } }) => { firstLogStatus = data.status; },
    },
    user: {
      findUnique: async () => ({ role: "ADMIN", banned: false }),
      findUniqueOrThrow: async () => ({ name: "Learner", role: "USER", email: "test@example.invalid", banned: false, subscription: null }),
      update: async () => {},
    },
    subscription: { upsert: async () => { extensions++; } },
    notification: { create: async ({ data }: { data: (typeof messages)[number] }) => { messages.push(data); } },
  });

  assert.equal((await reconcileSepayTransfer(first, config)).status, "amount_mismatch");
  const partial = {
    decision: "partial", bankTransactionId: first.referenceCode, receivedAmount: first.transferAmount, confirmedReceived: true,
  };
  await reviewTransferOrder("admin", order.id, partial);
  assert.equal(order.status, "partially_paid");
  assert.equal(order.receivedAmount, 150000);
  assert.equal(extensions, 0);
  const qr = new URL(order.qrCodeUrl!);
  assert.equal(qr.searchParams.get("amount"), "49000");
  assert.equal(qr.searchParams.get("addInfo"), order.providerId);
  assert.equal(firstLogStatus, "credited_partial");
  assert.equal(messages[0].href, "/billing?order=order");
  await assert.rejects(reviewTransferOrder("admin", order.id, { ...partial, receivedAmount: 10000 }), /đã được ghi nhận/);
  await assert.rejects(changeTransferOrder(order.userId, order.id, "cancel", {}), /đã nhận một phần/);

  assert.equal((await reconcileSepayTransfer({ ...first, referenceCode: null }, config)).status, "duplicate");
  assert.equal((await reconcileSepayTransfer({ ...first, id: 402 }, config)).status, "duplicate");
  assert.deepEqual(credits.map((credit) => credit.amount), [150000]);
  const balance = { ...first, id: 403, transferAmount: 49000, referenceCode: null };
  assert.equal((await reconcileSepayTransfer({ ...balance, transferAmount: 49001 }, config)).status, "amount_mismatch");
  const outcome = await reconcileSepayTransfer(balance, config);
  assert.equal(outcome.status, "paid");
  if (outcome.status === "paid") assert.equal(outcome.email.amount, 199000);
  assert.equal((await reconcileSepayTransfer(balance, config)).status, "duplicate");
  assert.equal(order.status, "paid");
  assert.equal(order.receivedAmount, 199000);
  assert.equal(extensions, 1);
  assert.deepEqual(credits.map((credit) => credit.amount), [150000, 49000]);
});
