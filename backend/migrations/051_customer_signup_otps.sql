CREATE TABLE IF NOT EXISTS customer_signup_otps (
  id BIGSERIAL PRIMARY KEY,
  email CITEXT NOT NULL UNIQUE,
  code_hash TEXT NOT NULL,
  attempts INT NOT NULL DEFAULT 0,
  expires_at TIMESTAMPTZ NOT NULL,
  verified_at TIMESTAMPTZ,
  verification_token_hash TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
