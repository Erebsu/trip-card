import type { Metadata } from "next";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { publicStorageUrl } from "@/lib/storage";
import { isPlaceholderEmail } from "@/lib/login-identity";
import { PageMotion } from "@/components/page-motion";
import { AvatarForm, DeleteAccountForm, PostcardPrivacyForm, ProfileForm } from "./forms";

export const metadata: Metadata = { title: "账号" };

export default function AccountPage() {
  return (
    <PageMotion className="flex flex-col gap-10">
      <h1 className="font-serif text-3xl font-semibold">账号设置</h1>
      <Suspense fallback={<p className="text-ink-soft">加载中…</p>}>
        <AccountSections />
      </Suspense>
    </PageMotion>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-4 border-t border-line pt-6 sm:grid-cols-[12rem_1fr]">
      <h2 className="font-serif text-lg font-semibold">{title}</h2>
      <div className="max-w-lg">{children}</div>
    </section>
  );
}

async function AccountSections() {
  const user = await requireUser("/account");
  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name, username, bio, avatar_path, show_on_postcard")
    .eq("id", user.id)
    .single();
  const avatar = publicStorageUrl("avatars", profile?.avatar_path);

  return (
    <>
      <Section title="个人资料">
        <p className="mb-4 text-sm text-ink-soft">
          {isPlaceholderEmail(user.email)
            ? "登录方式：用户名 + 密码（没有绑定邮箱，忘了密码无法自助找回）"
            : `登录方式：用户名或邮箱 ${user.email}（邮箱不会公开显示）`}
        </p>
        <ProfileForm
          displayName={profile?.display_name ?? ""}
          username={profile?.username ?? ""}
          bio={profile?.bio ?? ""}
        />
      </Section>
      <Section title="隐私">
        <PostcardPrivacyForm show={profile?.show_on_postcard ?? true} />
        <p className="mt-3 text-xs text-ink-soft">
          你的邮箱、密码和私密旅行任何时候都不会给别人看到。上传的照片会自动去掉拍摄位置等信息。
        </p>
      </Section>
      <Section title="头像">
        <div className="flex items-start gap-5">
          {avatar ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={avatar} alt="当前头像" className="size-20 rounded-full border border-line object-cover" />
          ) : (
            <div className="grid size-20 place-items-center rounded-full border border-dashed border-line text-xs text-ink-soft">
              无头像
            </div>
          )}
          <AvatarForm />
        </div>
      </Section>
      <Section title="导出数据">
        <p className="mb-3 text-sm text-ink-soft">下载你的资料、旅行和卡片信息（JSON）。</p>
        <a
          href="/api/account/export"
          className="inline-block rounded-md border border-line bg-paper-raised px-4 py-2.5 text-sm font-semibold hover:border-ink-soft"
        >
          下载我的数据
        </a>
      </Section>
      <Section title="注销账号">
        <p className="mb-3 text-sm text-ink-soft">
          会永久删除你的资料、旅行、卡片和头像。你的卡片链接会立即失效。此操作无法撤销。
        </p>
        <DeleteAccountForm />
      </Section>
    </>
  );
}
