-- Images start in quarantine. Only an 'approved' row may ever be shown.
CREATE TABLE media (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id    uuid REFERENCES anonymous_visitors (id) ON DELETE SET NULL,
  post_id     uuid REFERENCES posts (id) ON DELETE SET NULL,
  object_key  text NOT NULL UNIQUE,
  mime_type   text NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp')),
  byte_size   integer NOT NULL CHECK (byte_size BETWEEN 1 AND 10485760),
  status      text NOT NULL DEFAULT 'quarantined'
              CHECK (status IN ('quarantined', 'approved', 'held', 'rejected', 'escalated')),
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE moderation_jobs (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  media_id     uuid NOT NULL UNIQUE REFERENCES media (id) ON DELETE CASCADE,
  attempts     integer NOT NULL DEFAULT 0,
  locked_until timestamptz,
  finished_at  timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX moderation_jobs_waiting ON moderation_jobs (created_at) WHERE finished_at IS NULL;
