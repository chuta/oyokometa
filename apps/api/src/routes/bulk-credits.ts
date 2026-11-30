import { randomBytes } from "node:crypto";
import { Hono } from "hono";
import { and, eq, gte } from "drizzle-orm";
import { ERROR_CODES } from "@oyokometa/config";
import { apiError } from "@oyokometa/shared";
import { bulkCreditRequests, getDb } from "@oyokometa/db";
import { allowEndpoint } from "../rate-limit.js";
import { BULK_APPLICANT_LABELS, parseBulkCreditRequest } from "../bulk-credit.js";
import { sendAdminNotice, sendBulkCreditReceipt } from "../email.js";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function referenceCode() {
  const bytes = randomBytes(8);
  let out = "OKM-B";
  for (const b of bytes) out += ALPHABET[b % ALPHABET.length];
  return out;
}

export const bulkCreditRoutes = new Hono();

bulkCreditRoutes.post("/bulk-credits", async (c) => {
  const auth = c.get("auth");
  if (!allowEndpoint(`bulk:${auth.ipHash}`, 5, 3_600_000)) {
    return c.json(apiError(ERROR_CODES.rate_limited, "Too many requests. Try again later.", auth.requestId), 429);
  }
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json(apiError(ERROR_CODES.validation_error, "Enter the request.", auth.requestId), 400);
  }
  const parsed = parseBulkCreditRequest(body);
  if (!parsed.ok) return c.json(apiError(ERROR_CODES.validation_error, parsed.message, auth.requestId), 400);

  const db = getDb();
  const request = parsed.value;
  const [existingKey] = await db
    .select({ referenceCode: bulkCreditRequests.referenceCode })
    .from(bulkCreditRequests)
    .where(eq(bulkCreditRequests.idempotencyKey, request.idempotencyKey))
    .limit(1);
  if (existingKey) return c.json({ reference: existingKey.referenceCode, email_sent: false, duplicate: true });

  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const [sameNeed] = await db
    .select({ referenceCode: bulkCreditRequests.referenceCode })
    .from(bulkCreditRequests)
    .where(
      and(
        eq(bulkCreditRequests.email, request.email),
        eq(bulkCreditRequests.need, request.need),
        gte(bulkCreditRequests.createdAt, since),
      ),
    )
    .limit(1);
  if (sameNeed) return c.json({ reference: sameNeed.referenceCode, email_sent: false, duplicate: true });

  const reference = referenceCode();
  const [row] = await db
    .insert(bulkCreditRequests)
    .values({
      referenceCode: reference,
      idempotencyKey: request.idempotencyKey,
      name: request.name,
      email: request.email,
      organizationName: request.organizationName,
      applicantType: request.applicantType,
      country: request.country,
      need: request.need,
      invoiceNeeded: request.invoiceNeeded,
    })
    .returning({ referenceCode: bulkCreditRequests.referenceCode });

  console.log(JSON.stringify({ msg: "bulk_credit_request", applicant_type: request.applicantType }));

  let emailSent = false;
  try {
    emailSent = await sendBulkCreditReceipt({ email: request.email, reference: row?.referenceCode ?? reference });
  } catch (err) {
    console.error(JSON.stringify({ msg: "bulk_credit_receipt_failed", message: (err as Error).message }));
  }
  await sendAdminNotice(`Bulk credit request ${reference}`, [
    `${request.name}, ${request.organizationName} (${request.country}).`,
    `${BULK_APPLICANT_LABELS[request.applicantType]}. ${request.email}.`,
    request.invoiceNeeded ? "Invoice or receipt requested for a funder." : "No invoice requested.",
    request.need,
    `Reference ${reference}. Credits are not granted until you review this.`,
  ]);

  return c.json({ reference: row?.referenceCode ?? reference, email_sent: emailSent, duplicate: false }, 201);
});
