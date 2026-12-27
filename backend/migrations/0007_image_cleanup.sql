-- Remembers which images already had their files erased. The row and its scores stay.
ALTER TABLE media ADD COLUMN files_deleted_at timestamptz;

-- A post deleted by hand in SQL leaves its images behind; mark them so the cleanup erases the files.
CREATE FUNCTION reject_media_of_deleted_post() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE media SET status = 'rejected' WHERE post_id = OLD.id AND status <> 'escalated';
  RETURN OLD;
END $$;
CREATE TRIGGER posts_reject_media BEFORE DELETE ON posts
  FOR EACH ROW EXECUTE FUNCTION reject_media_of_deleted_post();
