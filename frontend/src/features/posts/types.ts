export interface Post {
  id: string;
  body: string;
  like_count: number;
  reply_count: number;
  created_at: string;
  mine: boolean;
  liked: boolean;
}
