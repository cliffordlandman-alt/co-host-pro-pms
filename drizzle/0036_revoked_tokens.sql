-- 0036: server-side logout. A signed-out token is stored (SHA-256 hash only) until it would have expired, and is refused afterwards.
CREATE TABLE IF NOT EXISTS revoked_tokens (
  token_hash text PRIMARY KEY,
  user_id integer,
  revoked_at timestamp NOT NULL DEFAULT now(),
  expires_at timestamp NOT NULL
);
