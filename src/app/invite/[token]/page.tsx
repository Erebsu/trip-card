import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { acceptInvitation } from "@/app/trips/collab-actions";
import { ActionForm } from "@/components/action-form";
import { getCurrentUser } from "@/lib/auth";
import { isCardTokenFormat } from "@/lib/cards";
import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { roleLabel } from "@/lib/trips";

export const metadata: Metadata = {
  title: "协作邀请",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function InvitePage({ params }: PageProps<"/invite/[token]">) {
  return (
    <div className="mx-auto flex w-full max-w-md flex-col py-8">
      <Suspense fallback={<p className="py-12 text-center text-ink-soft">正在核对邀请函…</p>}>
        {params.then(({ token }) => (
          <InviteCard token={token} />
        ))}
      </Suspense>
    </div>
  );
}

type InvitePreview = {
  state: "not_found" | "expired" | "valid";
  trip_title?: string;
  destination?: string | null;
  role?: "editor" | "viewer";
  expires_at?: string;
  inviter_name?: string | null;
};

async function InviteCard({ token }: { token: string }) {
  if (!isSupabaseConfigured() || !isCardTokenFormat(token)) {
    return <InviteError title="邀请链接无效" body="这条邀请链接不存在、格式不正确，或已经被接受使用。" />;
  }

  const [user, supabase] = await Promise.all([getCurrentUser(), createClient()]);
  const { data, error } = await supabase.rpc("get_trip_invitation", { p_token: token });
  if (error || !data) {
    return <InviteError title="暂时无法读取邀请" body="请稍后刷新页面重试。" />;
  }

  const inv = data as InvitePreview;
  if (inv.state === "not_found") {
    return <InviteError title="邀请已失效" body="这条一次性邀请链接已被使用，或被旅行拥有者撤销。" />;
  }
  if (inv.state === "expired") {
    return (
      <InviteError
        title="邀请已过期"
        body={`「${inv.trip_title ?? "该旅行"}」的协作邀请已超过 7 天有效期，请让拥有者重新生成。`}
      />
    );
  }

  const next = encodeURIComponent(`/invite/${token}`);
  const roleText = inv.role ? roleLabel[inv.role] : "协作者";

  return (
    <section className="tc-card tc-rise overflow-hidden rounded-3xl text-center">
      <div className="tc-airmail-bar h-1.5 w-full" aria-hidden />
      <div className="flex flex-col items-center gap-4 px-6 py-8">
        <span aria-hidden className="tc-led inline-block size-3 rounded-full bg-accent" />
        <p className="font-mono text-xs tracking-[0.2em] text-ink-soft">COLLABORATION INVITE</p>
        <h1 className="font-serif text-2xl font-semibold">
          {inv.inviter_name ? `${inv.inviter_name} 邀请你加入旅行` : "邀请你加入旅行协作"}
        </h1>
        <div className="w-full rounded-2xl border border-dashed border-line bg-paper p-4">
          <p className="font-serif text-xl font-semibold text-ink">{inv.trip_title}</p>
          {inv.destination && <p className="mt-0.5 text-xs text-ink-soft">{inv.destination}</p>}
          <p className="mt-2 inline-block rounded-full bg-accent/10 px-3 py-0.5 text-xs font-semibold text-accent">
            协作权限：{roleText}
          </p>
        </div>

        {user ? (
          <div className="w-full pt-2">
            <ActionForm
              action={acceptInvitation}
              hidden={{ token }}
              label="接受邀请并进入旅行"
              variant="primary"
            />
          </div>
        ) : (
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link
              href={`/login?next=${next}`}
              className="rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-accent-ink hover:opacity-90"
            >
              登录后接受邀请
            </Link>
            <Link
              href="/signup"
              className="rounded-xl border border-line bg-paper px-5 py-2.5 text-sm font-semibold hover:border-ink-soft"
            >
              注册新账号
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}

function InviteError({ title, body }: { title: string; body: string }) {
  return (
    <section className="tc-card tc-rise flex flex-col items-center gap-3 rounded-3xl px-6 py-10 text-center">
      <span aria-hidden className="inline-block size-2.5 rounded-full bg-danger" />
      <h1 className="font-serif text-2xl font-semibold">{title}</h1>
      <p className="text-sm leading-relaxed text-ink-soft">{body}</p>
    </section>
  );
}
