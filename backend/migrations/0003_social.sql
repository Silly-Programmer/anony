-- Millisecond timestamps, so a feed cursor survives the trip through JavaScript exactly.
CREATE TABLE posts (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id   uuid REFERENCES anonymous_visitors (id) ON DELETE SET NULL,
  body        text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 10000),
  rating      content_rating NOT NULL DEFAULT 'general',
  status      content_status NOT NULL DEFAULT 'published',
  like_count  integer NOT NULL DEFAULT 0 CHECK (like_count >= 0),
  reply_count integer NOT NULL DEFAULT 0 CHECK (reply_count >= 0),
  created_at  timestamptz(3) NOT NULL DEFAULT now(),
  deleted_at  timestamptz
);
CREATE INDEX posts_general_feed ON posts (created_at DESC, id DESC)
  WHERE rating = 'general' AND status = 'published' AND deleted_at IS NULL;
CREATE INDEX posts_nsfw_feed ON posts (created_at DESC, id DESC)
  WHERE rating = 'nsfw' AND status = 'published' AND deleted_at IS NULL;
CREATE INDEX posts_author ON posts (author_id, created_at DESC);

CREATE TABLE comments (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id    uuid NOT NULL REFERENCES posts (id) ON DELETE CASCADE,
  parent_id  uuid,
  depth      smallint NOT NULL CHECK (depth BETWEEN 0 AND 4),
  author_id  uuid REFERENCES anonymous_visitors (id) ON DELETE SET NULL,
  body       text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 10000),
  status     content_status NOT NULL DEFAULT 'published',
  like_count integer NOT NULL DEFAULT 0 CHECK (like_count >= 0),
  created_at timestamptz(3) NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  UNIQUE (id, post_id),
  FOREIGN KEY (parent_id, post_id) REFERENCES comments (id, post_id) ON DELETE CASCADE
);
CREATE INDEX comments_thread ON comments (post_id, created_at, id);

CREATE TABLE post_likes (
  post_id    uuid NOT NULL REFERENCES posts (id) ON DELETE CASCADE,
  visitor_id uuid NOT NULL REFERENCES anonymous_visitors (id) ON DELETE CASCADE,
  PRIMARY KEY (post_id, visitor_id)
);
CREATE TABLE comment_likes (
  comment_id uuid NOT NULL REFERENCES comments (id) ON DELETE CASCADE,
  visitor_id uuid NOT NULL REFERENCES anonymous_visitors (id) ON DELETE CASCADE,
  PRIMARY KEY (comment_id, visitor_id)
);
CREATE INDEX post_likes_visitor ON post_likes (visitor_id);
CREATE INDEX comment_likes_visitor ON comment_likes (visitor_id);

CREATE TABLE reports (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  target_type text NOT NULL CHECK (target_type IN ('post', 'comment')),
  target_id   uuid NOT NULL,
  reporter_id uuid REFERENCES anonymous_visitors (id) ON DELETE SET NULL,
  category    text NOT NULL,
  urgent      boolean NOT NULL,
  state       text NOT NULL DEFAULT 'open' CHECK (state IN ('open', 'removed', 'dismissed')),
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (target_type, target_id, reporter_id)
);
CREATE INDEX reports_queue ON reports (urgent DESC, created_at) WHERE state = 'open';
