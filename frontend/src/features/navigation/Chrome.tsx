"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Banner } from "@/features/announcements/Banner";
import { WriteDialog } from "@/features/posts/WriteDialog";
import { OfflineBanner } from "@/shared/ui/OfflineBanner";
import { Toaster } from "@/shared/ui/toast";
import { ConfirmProvider } from "@/shared/ui/ConfirmDialog";
import { WakingNotice } from "@/shared/ui/WakingNotice";
import { RightRail } from "./RightRail";
import { Sidebar } from "./Sidebar";

/** The frame around every page. The admin desk brings its own, so it gets none of the public one. */
export function Chrome({ children }: { children: ReactNode }) {
  const admin = usePathname().startsWith("/admin");
  const notices = <><OfflineBanner /><WakingNotice /></>;
  return (
    <ConfirmProvider>
      {admin ? (
        <main className="min-h-screen">{notices}{children}</main>
      ) : (
        <>
          <div className="md:flex">
            <Sidebar />
            <main className="min-h-screen w-full min-w-0 flex-1 border-line px-(--gutter) pt-5 pb-28 lg:border-r md:pb-10">
              {notices}
              <Banner />
              {children}
            </main>
            <RightRail />
          </div>
          <WriteDialog />
        </>
      )}
      <Toaster />
    </ConfirmProvider>
  );
}
