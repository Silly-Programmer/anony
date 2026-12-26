-- Random display names, image posts and automatic moderation.
ALTER TABLE posts ADD COLUMN author_name text NOT NULL DEFAULT 'Anonymous';
ALTER TABLE comments ADD COLUMN author_name text NOT NULL DEFAULT 'Anonymous';

-- A post with images may have no text.
ALTER TABLE posts DROP CONSTRAINT posts_body_check;
ALTER TABLE posts ADD CONSTRAINT posts_body_check CHECK (char_length(body) <= 10000);

ALTER TABLE media ADD COLUMN position smallint NOT NULL DEFAULT 0;
ALTER TABLE media ADD COLUMN width integer;
ALTER TABLE media ADD COLUMN height integer;
CREATE INDEX media_post ON media (post_id, position);
CREATE INDEX media_held ON media (created_at) WHERE status = 'held';

ALTER TABLE moderation_jobs ADD COLUMN run_after timestamptz NOT NULL DEFAULT now();
ALTER TABLE moderation_jobs ADD COLUMN lease_token uuid;
ALTER TABLE moderation_jobs ADD COLUMN last_error text;

CREATE TABLE moderation_results (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  media_id   uuid NOT NULL REFERENCES media (id) ON DELETE CASCADE,
  model      text NOT NULL,
  score      real NOT NULL CHECK (score BETWEEN 0 AND 1),
  verdict    text NOT NULL CHECK (verdict IN ('safe', 'suspicious', 'explicit')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX moderation_results_media ON moderation_results (media_id);
