ALTER TABLE media ADD COLUMN spoiler boolean NOT NULL DEFAULT false;

-- Deep reply chains. The everyday limit is comments.max_depth in config; this is the hard ceiling.
ALTER TABLE comments DROP CONSTRAINT comments_depth_check;
ALTER TABLE comments ADD CONSTRAINT comments_depth_check CHECK (depth BETWEEN 0 AND 100);
