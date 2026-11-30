import { describe, expect, it } from "vitest";
import { parseBulkCreditRequest } from "./bulk-credit.js";

function base(overrides: Record<string, unknown> = {}) {
  return {
    idempotency_key: "bulk-12345678",
    name: "Ada Okonkwo",
    email: "Ada@Example.com",
    organization_name: "Civic Watch",
    applicant_type: "observer",
    country: "Nigeria",
    need: "Credits for a week of polling-unit sheet checks, plus a receipt for our funder.",
    invoice_needed: true,
    ...overrides,
  };
}

describe("parseBulkCreditRequest", () => {
  it("accepts a partner request and lowercases the email", () => {
    const parsed = parseBulkCreditRequest(base());
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.value.email).toBe("ada@example.com");
    expect(parsed.value.applicantType).toBe("observer");
    expect(parsed.value.invoiceNeeded).toBe(true);
  });

  it("rejects an unknown applicant type", () => {
    expect(parseBulkCreditRequest(base({ applicant_type: "enterprise" })).ok).toBe(false);
  });

  it("rejects a need that is too short", () => {
    expect(parseBulkCreditRequest(base({ need: "More credits" })).ok).toBe(false);
  });

  it("rejects a filled honeypot", () => {
    expect(parseBulkCreditRequest(base({ website_confirm: "https://spam.example" })).ok).toBe(false);
  });
});
