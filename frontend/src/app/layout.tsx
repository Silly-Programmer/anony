import type { Metadata, Viewport } from "next";
import { Instrument_Sans, Space_Grotesk, Space_Mono } from "next/font/google";
import type { ReactNode } from "react";
import { RightRail } from "@/features/navigation/RightRail";
import { Sidebar } from "@/features/navigation/Sidebar";
import { Standing } from "@/features/enforcement/Standing";
import { WriteDialog } from "@/features/posts/WriteDialog";
import { WakingNotice } from "@/shared/ui/WakingNotice";
import { Banner } from "@/features/announcements/Banner";
import { OfflineBanner } from "@/shared/ui/OfflineBanner";
import { Toaster } from "@/shared/ui/toast";
import { themeCss, themeScript } from "@/theme/css";
import "./globals.css";

const body = Instrument_Sans({ subsets: ["latin"], variable: "--font-body" });
const heading = Space_Grotesk({ subsets: ["latin"], variable: "--font-heading" });
const meta = Space_Mono({ subsets: ["latin"], weight: ["400", "700"], variable: "--font-meta" });

export const metadata: Metadata = {
  title: { default: "Chalk.", template: "%s · Chalk" },
  description: "A social network without accounts.",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icon-192.png", type: "image/png", sizes: "192x192" },
    ],
    apple: "/apple-touch-icon.png",
  },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${body.variable} ${heading.variable} ${meta.variable}`} suppressHydrationWarning>
      <head>
        <style dangerouslySetInnerHTML={{ __html: themeCss }} />
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-screen antialiased">
        <div className="md:flex">
          <Sidebar />
          <main className="min-h-screen w-full min-w-0 flex-1 border-line px-(--gutter) pt-5 pb-28 lg:border-r md:pb-10">
            <OfflineBanner />
            <Banner />
            <WakingNotice />
            <Standing />
            {children}
          </main>
          <RightRail />
        </div>
        <WriteDialog />
        <Toaster />
      </body>
    </html>
  );
}
