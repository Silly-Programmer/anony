import type { Metadata } from "next";
import { ReviewDesk } from "@/features/admin/ReviewDesk";

export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };

export default function Page() {
  return <ReviewDesk />;
}
