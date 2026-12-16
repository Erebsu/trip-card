import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
import { signOut } from "@/app/(auth)/actions";
import { MobileTabBar } from "./mobile-tab-bar";

export async function UserNav() {
  if (!isSupabaseConfigured()) return null;
  const user = await getCurrentUser();
  if (!user) {
    return (
      <nav className="flex items-center gap-4 text-sm">
        <Link href="/login" className="hover:text-accent">
          登录
        </Link>
        <Link href="/signup" className="rounded-xl bg-accent px-3.5 py-1.5 font-semibold text-accent-ink">
          注册
        </Link>
      </nav>
    );
  }
  return (
    <>
      <nav className="flex items-center gap-3 text-sm sm:gap-5">
        <Link href="/dashboard" className="hidden hover:text-accent sm:inline">
          首页
        </Link>
        <Link href="/trips" className="hover:text-accent">
          旅行
        </Link>
        <Link href="/cards" className="hover:text-accent">
          卡片
        </Link>
        <Link href="/account" className="hidden hover:text-accent sm:inline">
          账号
        </Link>
        <form action={signOut}>
          <button type="submit" className="text-ink-soft hover:text-accent">
            退出
          </button>
        </form>
      </nav>
      <MobileTabBar signedIn />
    </>
  );
}
