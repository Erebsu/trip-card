"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  {
    href: "/dashboard",
    label: "首页",
    match: (p: string) => p === "/dashboard",
    icon: (
      <path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-5v-5.5h-4V20H5a1 1 0 0 1-1-1v-8.5Z" />
    ),
  },
  {
    href: "/trips",
    label: "旅行",
    match: (p: string) => p === "/trips" || p.startsWith("/trips/"),
    icon: (
      <>
        <path d="M3 6.5 9 4l6 2.5 6-2.5v13.5L15 20l-6-2.5L3 20V6.5Z" />
        <path d="M9 4v13.5M15 6.5V20" />
      </>
    ),
  },
  {
    href: "/cards",
    label: "卡片",
    match: (p: string) => p === "/cards" || p.startsWith("/cards/"),
    icon: (
      <>
        <rect x="3" y="5.5" width="18" height="13" rx="2.5" />
        <circle cx="8" cy="10" r="1.3" fill="currentColor" stroke="none" />
        <path d="M14.5 9.5a3.5 3.5 0 0 1 0 5M17 8a6 6 0 0 1 0 8" />
      </>
    ),
  },
  {
    href: "/account",
    label: "我的",
    match: (p: string) => p === "/account",
    icon: (
      <>
        <circle cx="12" cy="8.5" r="3.5" />
        <path d="M5 19.5c1.5-3.2 4-4.8 7-4.8s5.5 1.6 7 4.8" />
      </>
    ),
  },
];

/**
 * Fixed mobile App-like bottom navigation bar. Hidden on public NFC card
 * pages (/c/*) and desktop screens so /c/[token] stays pure full-bleed.
 */
export function MobileTabBar({ signedIn }: { signedIn: boolean }) {
  const pathname = usePathname();
  if (!signedIn) return null;
  if (
    pathname === "/" ||
    pathname.startsWith("/c/") ||
    pathname.startsWith("/s/") ||
    pathname.startsWith("/t/") ||
    pathname.startsWith("/u/") ||
    pathname.startsWith("/invite/") ||
    pathname.startsWith("/login") ||
    pathname.startsWith("/signup")
  ) {
    return null;
  }

  return (
    <nav
      aria-label="移动端底部导航"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line/90 bg-paper-raised/92 pb-[env(safe-area-inset-bottom)] backdrop-blur-md sm:hidden"
    >
      <ul className="mx-auto grid max-w-md grid-cols-4">
        {TABS.map((tab) => {
          const active = tab.match(pathname);
          return (
            <li key={tab.href}>
              <Link
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium transition ${
                  active ? "text-accent" : "text-ink-soft"
                }`}
              >
                <svg
                  width="21"
                  height="21"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={active ? 2.1 : 1.7}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden
                >
                  {tab.icon}
                </svg>
                <span>{tab.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
