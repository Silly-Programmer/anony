CREATE TABLE anonymous_visitors (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash   bytea NOT NULL UNIQUE CHECK (octet_length(token_hash) = 32),
  created_at   timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  expires_at   timestamptz NOT NULL
);
CREATE INDEX anonymous_visitors_expiry ON anonymous_visitors (expires_at);

-- Keyed hashes of client addresses, for abuse checks. Purged after the retention period.
CREATE TABLE ip_signals (
  visitor_id uuid  NOT NULL REFERENCES anonymous_visitors (id) ON DELETE CASCADE,
  ip_hmac    bytea NOT NULL CHECK (octet_length(ip_hmac) = 32),
  seen_on    date  NOT NULL DEFAULT current_date,
  PRIMARY KEY (visitor_id, ip_hmac, seen_on)
);
CREATE INDEX ip_signals_seen_on ON ip_signals (seen_on);
CREATE INDEX ip_signals_ip ON ip_signals (ip_hmac);
