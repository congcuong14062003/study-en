import { timingSafeEqual } from "node:crypto";
import { z } from "zod";

export function sepayConfig() {
  const apiKey = process.env.SEPAY_WEBHOOK_API_KEY?.trim();
  const bankCode = process.env.SEPAY_BANK_CODE?.trim().toUpperCase();
  const gateway = process.env.SEPAY_BANK_GATEWAY?.trim().toLowerCase();
  const accountNumber = process.env.SEPAY_ACCOUNT_NUMBER?.replace(/\s/g, "");
  return apiKey && bankCode && gateway && accountNumber
    ? { apiKey, bankCode, gateway, accountNumber }
    : null;
}

export function hasSepayAuthorization(request: Request, apiKey: string) {
  const actual = Buffer.from(request.headers.get("authorization") || "");
  const expected = Buffer.from(`Apikey ${apiKey}`);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export const sepayTransactionSchema = z.object({
  id: z.number().int().positive(),
  gateway: z.string().trim().min(1).max(120).toLowerCase(),
  accountNumber: z.string().trim().min(1).max(100),
  transferType: z.enum(["in", "out"]),
  transferAmount: z.number().int().positive(),
  referenceCode: z.string().trim().max(120).toUpperCase().nullish(),
  code: z.string().trim().max(250).nullish(),
  content: z.string().max(4096),
});

export type SepayTransaction = z.infer<typeof sepayTransactionSchema>;

export function sepayOrderReference(transaction: SepayTransaction): string | null {
  const content = transaction.content.toUpperCase();
  const candidates = new Set<string>(content.match(/\bEM[A-F0-9]{12}\b/g) ?? []);
  const code = transaction.code?.toUpperCase();
  if (code && /^EM[A-F0-9]{12}$/.test(code)) candidates.add(code);
  return candidates.size === 1 ? [...candidates][0] : null;
}
