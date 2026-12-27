-- Repairs reply counts that drifted while posts were hidden.
UPDATE posts p SET reply_count =
  (SELECT count(*) FROM comments c WHERE c.post_id = p.id AND c.status = 'published' AND c.deleted_at IS NULL);
