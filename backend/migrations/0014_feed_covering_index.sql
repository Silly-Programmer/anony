-- Covering indexes so the feed query can be answered from the index alone.
-- The existing partial indexes match the WHERE clause; these add the columns the
-- SELECT reads, so Postgres does an index-only scan for the common case.
CREATE INDEX posts_general_feed_cover ON posts (created_at DESC, id DESC)
  INCLUDE (author_id, author_name, body, like_count, reply_count)
  WHERE rating = 'general' AND status = 'published' AND deleted_at IS NULL;

CREATE INDEX posts_nsfw_feed_cover ON posts (created_at DESC, id DESC)
  INCLUDE (author_id, author_name, body, like_count, reply_count)
  WHERE rating = 'nsfw' AND status = 'published' AND deleted_at IS NULL;
