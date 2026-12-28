-- How an admin request ended (HTTP status). NULL for entries written before this.
ALTER TABLE audit_log ADD COLUMN status integer;

-- A pause an admin gives without a strike.
CREATE TABLE pauses (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  visitor_id  uuid NOT NULL REFERENCES anonymous_visitors (id) ON DELETE CASCADE,
  target_type text NOT NULL CHECK (target_type IN ('post', 'comment')),
  target_id   uuid NOT NULL,
  until       timestamptz NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  lifted_at   timestamptz
);
CREATE INDEX pauses_visitor ON pauses (visitor_id);

CREATE TABLE announcement (
  one        boolean PRIMARY KEY DEFAULT true CHECK (one),
  message    text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
