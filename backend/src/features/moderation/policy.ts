// The rules, with no database or network, so they can be read and tested on their own.
import type { Rating, Status } from "../posts/index.ts";
import type { MediaStatus } from "../uploads/index.ts";
import type { ModerationSettings } from "./config.ts";

export type Verdict = "safe" | "adult" | "blocked";
/** `explicit` is sexual acts or nudity; `adult` also counts suggestive pictures. Both run 0 to 1. */
export interface Scores {
  explicit: number;
  adult: number;
}
type Thresholds = Pick<ModerationSettings, "adult_above" | "block_above" | "nsfw_images_need_review">;

export function verdictFor(scores: Scores, rules: Thresholds): Verdict {
  if (scores.explicit > rules.block_above) return "blocked";
  return scores.adult > rules.adult_above ? "adult" : "safe";
}

/** Where an image ends up. An adult image moves its post to the 18+ section, if there is one. */
export function decide(verdict: Verdict, rating: Rating, rules: Thresholds, nsfwEnabled: boolean): { status: MediaStatus; rating: Rating } {
  if (verdict === "blocked") return { status: "rejected", rating };
  const target = verdict === "adult" ? "nsfw" : rating;
  if (target === "nsfw" && !nsfwEnabled) return { status: "rejected", rating };
  return { status: target === "nsfw" && rules.nsfw_images_need_review ? "held" : "approved", rating: target };
}

/** A post with several images takes the strictest result. */
export function postStatusFor(media: MediaStatus[]): Status {
  if (media.includes("rejected")) return "removed";
  if (media.includes("held")) return "held";
  if (media.includes("quarantined")) return "pending";
  return "published";
}
