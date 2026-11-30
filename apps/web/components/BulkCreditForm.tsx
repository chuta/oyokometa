"use client";

import { useRef, useState } from "react";
import { useSearchParams } from "next/navigation";

const APPLICANTS = [
  { id: "observer", label: "Accredited election observer" },
  { id: "civic", label: "Civic monitoring group" },
  { id: "media", label: "Media or fact-checking team" },
  { id: "research", label: "Party situation room or academic researcher" },
  { id: "donor", label: "Donor or grant partner" },
] as const;

type Result = { reference: string; email_sent: boolean };

export function BulkCreditForm() {
  const params = useSearchParams();
  const preset = params.get("as") === "donor" ? "donor" : "";
  const idempotencyKey = useRef(crypto.randomUUID());
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [organization, setOrganization] = useState("");
  const [applicantType, setApplicantType] = useState(preset);
  const [country, setCountry] = useState("");
  const [need, setNeed] = useState("");
  const [invoiceNeeded, setInvoiceNeeded] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);

  const submit = async (form: HTMLFormElement) => {
    if (!name.trim()) {
      setError("Enter your name.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Enter a valid email address.");
      return;
    }
    if (organization.trim().length < 2) {
      setError("Enter the organisation name.");
      return;
    }
    if (!APPLICANTS.some((item) => item.id === applicantType)) {
      setError("Choose who the request is for.");
      return;
    }
    if (country.trim().length < 2) {
      setError("Enter the country.");
      return;
    }
    if (need.trim().length < 20) {
      setError("Describe the work in at least a sentence.");
      return;
    }
    setPending(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/bulk-credits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idempotency_key: idempotencyKey.current,
          name,
          email,
          organization_name: organization,
          applicant_type: applicantType,
          country,
          need,
          invoice_needed: invoiceNeeded,
          website_confirm: String(new FormData(form).get("website_confirm") ?? ""),
        }),
      });
      const data = (await res.json()) as { reference?: string; email_sent?: boolean; error?: { message?: string } };
      if (!res.ok || !data.reference) {
        setError(data.error?.message ?? "The request could not be sent. Try again.");
        return;
      }
      setResult({ reference: data.reference, email_sent: data.email_sent === true });
    } catch {
      setError("The request could not be sent. Try again.");
    } finally {
      setPending(false);
    }
  };

  if (result) {
    return (
      <div>
        <h2>Request received.</h2>
        <p>
          Reference <span className="mono">{result.reference}</span>.
          {result.email_sent
            ? " A confirmation was sent to your email."
            : " We saved the request."}{" "}
          Credits are added after review, not when this form is sent.
        </p>
      </div>
    );
  }

  return (
    <form
      className="intake"
      onSubmit={(event) => {
        event.preventDefault();
        void submit(event.currentTarget);
      }}
    >
      <div className="intake-grid">
        <label>
          Your name
          <input value={name} onChange={(e) => setName(e.target.value)} required autoComplete="name" maxLength={120} />
        </label>
        <label>
          Email
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
            maxLength={200}
          />
        </label>
        <label>
          Organisation
          <input
            value={organization}
            onChange={(e) => setOrganization(e.target.value)}
            required
            autoComplete="organization"
            maxLength={160}
          />
        </label>
        <label>
          Country
          <input value={country} onChange={(e) => setCountry(e.target.value)} required autoComplete="country-name" maxLength={80} />
        </label>
      </div>
      <label>
        Who the request is for
        <select value={applicantType} onChange={(e) => setApplicantType(e.target.value)} required>
          <option value="">Choose one</option>
          {APPLICANTS.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
      </label>
      <label>
        What the work needs
        <textarea value={need} onChange={(e) => setNeed(e.target.value)} required rows={6} maxLength={2000} />
      </label>
      <p className="field-hint">
        For example, credits for a week of polling-unit checks, a higher free allowance for a newsroom, priority
        review, a shared workspace, or a receipt a funder can file.
      </p>
      <label className="choice">
        <input type="checkbox" checked={invoiceNeeded} onChange={(e) => setInvoiceNeeded(e.target.checked)} />
        <span>We need an invoice or receipt for a funder.</span>
      </label>
      <div className="sr-only" aria-hidden="true">
        <label>
          Leave this blank
          <input tabIndex={-1} autoComplete="off" name="website_confirm" defaultValue="" />
        </label>
      </div>
      {error ? <p role="alert">{error}</p> : <p>We review each request and reply by email. Sending this form does not add credits.</p>}
      <p className="intake-actions">
        <button className="btn" type="submit" disabled={pending}>
          {pending ? "Sending" : "Request bulk credit"}
        </button>
      </p>
    </form>
  );
}
