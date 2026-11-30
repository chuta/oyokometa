CREATE TABLE IF NOT EXISTS bulk_credit_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference_code text NOT NULL UNIQUE,
  idempotency_key text NOT NULL UNIQUE,
  name text NOT NULL,
  email text NOT NULL,
  organization_name text NOT NULL,
  applicant_type text NOT NULL,
  country text NOT NULL,
  need text NOT NULL,
  invoice_needed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS bulk_credit_requests_email_idx ON bulk_credit_requests (email, created_at);

ALTER TABLE bulk_credit_requests ENABLE ROW LEVEL SECURITY;
