const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const KEY_RE = /^[A-Za-z0-9_-]{8,80}$/;

export const BULK_APPLICANT_TYPES = ["observer", "civic", "media", "research", "donor"] as const;

export type BulkApplicantType = (typeof BULK_APPLICANT_TYPES)[number];

export const BULK_APPLICANT_LABELS: Record<BulkApplicantType, string> = {
  observer: "Accredited election observer",
  civic: "Civic monitoring group",
  media: "Media or fact-checking team",
  research: "Party situation room or academic researcher",
  donor: "Donor or grant partner",
};

export type BulkCreditRequest = {
  idempotencyKey: string;
  name: string;
  email: string;
  organizationName: string;
  applicantType: BulkApplicantType;
  country: string;
  need: string;
  invoiceNeeded: boolean;
};

export type BulkCreditResult = { ok: true; value: BulkCreditRequest } | { ok: false; message: string };

function text(value: unknown, max: number) {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, max);
}

export function parseBulkCreditRequest(body: unknown): BulkCreditResult {
  if (!body || typeof body !== "object") return { ok: false, message: "Enter the request." };
  const raw = body as Record<string, unknown>;
  if (text(raw.website_confirm, 200)) return { ok: false, message: "The request could not be accepted." };

  const idempotencyKey = text(raw.idempotency_key, 80);
  if (!KEY_RE.test(idempotencyKey)) return { ok: false, message: "Refresh the page and send the request again." };

  const name = text(raw.name, 120);
  const email = text(raw.email, 200).toLowerCase();
  const organizationName = text(raw.organization_name, 160);
  const applicantType = text(raw.applicant_type, 40);
  const country = text(raw.country, 80);
  const need = text(raw.need, 2000);
  if (!name) return { ok: false, message: "Enter your name." };
  if (!EMAIL_RE.test(email)) return { ok: false, message: "Enter a valid email address." };
  if (organizationName.length < 2) return { ok: false, message: "Enter the organisation name." };
  if (!BULK_APPLICANT_TYPES.includes(applicantType as BulkApplicantType)) {
    return { ok: false, message: "Choose who the request is for." };
  }
  if (country.length < 2) return { ok: false, message: "Enter the country." };
  if (need.length < 20) return { ok: false, message: "Describe the work in at least a sentence." };

  return {
    ok: true,
    value: {
      idempotencyKey,
      name,
      email,
      organizationName,
      applicantType: applicantType as BulkApplicantType,
      country,
      need,
      invoiceNeeded: raw.invoice_needed === true,
    },
  };
}
