-- One row per confirmed strike. An appeal is part of its strike: there is only ever one.
CREATE TABLE violations (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  visitor_id   uuid NOT NULL REFERENCES anonymous_visitors (id) ON DELETE CASCADE,
  target_type  text NOT NULL CHECK (target_type IN ('post', 'comment')),
  target_id    uuid NOT NULL,
  reason       text NOT NULL,
  restorable   boolean NOT NULL,
  paused_until timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now(),
  reversed_at  timestamptz,
  appeal_text  text,
  appealed_at  timestamptz,
  appeal_state text CHECK (appeal_state IN ('open', 'accepted', 'rejected')),
  UNIQUE (target_type, target_id)
);
CREATE INDEX violations_visitor ON violations (visitor_id, created_at);

CREATE TABLE admins (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username       text NOT NULL UNIQUE,
  password_hash  text NOT NULL,
  totp_secret    bytea NOT NULL,
  last_totp_step bigint NOT NULL DEFAULT 0
);
CREATE TABLE admin_sessions (
  token_hash bytea PRIMARY KEY,
  admin_id   uuid NOT NULL REFERENCES admins (id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
-- No foreign key: the record must outlive the account.
CREATE TABLE audit_log (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  admin      text NOT NULL,
  action     text NOT NULL,
  details    jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE posts ADD COLUMN preserve_until timestamptz;
ALTER TABLE comments ADD COLUMN preserve_until timestamptz;
