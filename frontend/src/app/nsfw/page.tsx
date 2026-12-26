import { AgeGate } from "@/features/nsfw/AgeGate";
import { Feed } from "@/features/posts/Feed";

export default function Page() {
  return (
    <AgeGate>
      <Feed sort="latest" rating="nsfw" />
    </AgeGate>
  );
}
