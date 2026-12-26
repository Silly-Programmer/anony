-- Shared content types. Tables arrive with the features that own them.
CREATE TYPE content_rating AS ENUM ('general', 'nsfw');
CREATE TYPE content_status AS ENUM ('pending', 'published', 'held', 'removed');
