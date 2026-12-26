import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Sidebar } from "@/features/navigation/Sidebar";
import { themeCss, themeScript } from "@/theme/css";
import { theme } from "@/theme/theme";
import "./globals.css";

export const metadata: Metadata = { title: theme.appName, description: "A social network without accounts." };
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <style dangerouslySetInnerHTML={{ __html: themeCss }} />
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-screen antialiased">
        <div className="mx-auto max-w-5xl md:flex md:justify-center md:gap-8">
          <Sidebar />
          <main className="w-full min-w-0 max-w-(--content) px-4 pt-6 pb-24 md:pb-10">{children}</main>
        </div>
      </body>
    </html>
  );
}
