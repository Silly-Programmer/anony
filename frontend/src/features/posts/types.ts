export interface PostImage {
  id: string;
  url: string;
  thumbnail_url: string;
  width: number | null;
  height: number | null;
  spoiler: boolean;
}

export interface Post {
  id: string;
  name: string;
  body: string;
  nsfw: boolean;
  status: "pending" | "published" | "held" | "removed";
  images: PostImage[];
  like_count: number;
  reply_count: number;
  created_at: string;
  mine: boolean;
  liked: boolean;
}

export interface FeedConfig {
  nsfw_enabled: boolean;
  max_text_length: number;
  /** Hours back the popular feed looks, so the UI can say "last 48 h". */
  popular_window_hours: number;
  images: { max_count: number; max_bytes: number } | null;
}
