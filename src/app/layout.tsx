import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { UserNav } from "@/components/user-nav";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Trip Card", template: "%s · Trip Card" },
  description: "开源的 NFC 旅行卡片与旅行规划平台。轻触卡片，打开你的旅行明信片与行程地图。",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Trip Card",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f1e7" },
    { media: "(prefers-color-scheme: dark)", color: "#13181a" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="zh-CN" className="h-full antialiased">
      <body className="flex min-h-full flex-col">
        <header className="sticky top-0 z-30 border-b border-line/80 bg-paper/85 backdrop-blur-md">
          <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
            <Link href="/" className="group flex items-center gap-2.5 font-serif text-lg font-semibold tracking-wide">
              <span
                aria-hidden
                className="tc-led inline-block size-2.5 rounded-full bg-accent transition-transform group-hover:scale-125"
              />
              <span>Trip Card</span>
            </Link>
            <Suspense fallback={<span className="h-5 w-24" />}>
              <UserNav />
            </Suspense>
          </div>
        </header>
        <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 pb-24 pt-6 sm:px-6 sm:py-10">{children}</main>
        <footer className="hidden border-t border-line/80 bg-paper/60 sm:block">
          <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-6 text-xs text-ink-soft sm:px-6">
            <span className="flex items-center gap-2">
              <span aria-hidden className="inline-block size-1.5 rounded-full bg-accent" />
              Trip Card · 开源 NFC 旅行明信片平台
            </span>
            <span>你的数据只属于你</span>
          </div>
        </footer>
      </body>
    </html>
  );
}
