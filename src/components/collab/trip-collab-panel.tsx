"use client";

import { useActionState, useState } from "react";
import {
  createInvitation,
  issueShareLink,
  removeMember,
  revokeInvitation,
  revokeShareLink,
  updateMemberRole,
} from "@/app/trips/collab-actions";
import { FormMessage, SubmitButton } from "@/components/form";
import { Badge, Notice } from "@/components/ui";
import { initialFormState } from "@/lib/form-state";
import { roleLabel, type TripVisibility } from "@/lib/trips";

export type CollaboratorRow = {
  userId: string;
  role: "editor" | "viewer";
  displayName: string | null;
  username: string | null;
};

export type PendingInvitationRow = {
  id: string;
  role: "editor" | "viewer";
  note: string | null;
  expiresAt: string;
};

function OneTimeLinkBox({ label, url }: { label: string; url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-col gap-2 rounded-xl border-2 border-accent/50 bg-paper p-3">
      <p className="text-xs font-semibold text-accent">{label}（只显示这一次，请立即复制发给对方）</p>
      <div className="flex gap-2">
        <input
          readOnly
          value={url}
          onFocus={(e) => e.currentTarget.select()}
          className="min-w-0 flex-1 rounded-lg border border-line bg-paper-raised px-2.5 py-1.5 font-mono text-xs"
        />
        <button
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url);
              setCopied(true);
            } catch {
              setCopied(false);
            }
          }}
          className="shrink-0 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-accent-ink"
        >
          {copied ? "已复制" : "复制"}
        </button>
      </div>
    </div>
  );
}

export function TripCollabPanel({
  tripId,
  currentUserId,
  isOwner,
  visibility,
  hasShareLink,
  collaborators,
  invitations,
}: {
  tripId: string;
  currentUserId: string;
  isOwner: boolean;
  visibility: TripVisibility;
  hasShareLink: boolean;
  collaborators: CollaboratorRow[];
  invitations: PendingInvitationRow[];
}) {
  const [shareState, shareAction] = useActionState(issueShareLink, initialFormState);
  const [revokeShareState, revokeShareAction] = useActionState(revokeShareLink, initialFormState);
  const [inviteState, inviteAction] = useActionState(createInvitation, initialFormState);
  const [, revokeInviteAction] = useActionState(revokeInvitation, initialFormState);
  const [, roleAction] = useActionState(updateMemberRole, initialFormState);
  const [, removeAction] = useActionState(removeMember, initialFormState);

  return (
    <div className="flex flex-col gap-5">
      {/* Share link section (owner-only) */}
      {isOwner && (
        <div className="tc-card flex flex-col gap-3.5 rounded-2xl p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-serif text-lg font-semibold">网页分享链接</h2>
            <Badge tone={hasShareLink && visibility !== "private" ? "ok" : "neutral"}>
              {hasShareLink ? "已开启" : "未开启"}
            </Badge>
          </div>
          <p className="text-xs leading-relaxed text-ink-soft">
            没有 NFC 卡片的朋友也能通过专属链接浏览这张旅行明信片（数据库仅保存链接哈希）。
          </p>
          {visibility === "private" && (
            <Notice>
              当前旅行是“私密”状态，分享链接不会对外生效。如需分享，请在下方“基本信息”把可见范围改为“仅限链接”或“公开”。
            </Notice>
          )}
          <FormMessage state={shareState} />
          <FormMessage state={revokeShareState} />
          {shareState.shareUrl && <OneTimeLinkBox label="分享链接" url={shareState.shareUrl} />}
          <div className="flex flex-wrap gap-2">
            <form action={shareAction}>
              <input type="hidden" name="tripId" value={tripId} />
              <SubmitButton variant={hasShareLink ? "quiet" : "primary"}>
                {hasShareLink ? "重新生成链接（旧链接失效）" : "生成分享链接"}
              </SubmitButton>
            </form>
            {hasShareLink && (
              <form action={revokeShareAction}>
                <input type="hidden" name="tripId" value={tripId} />
                <SubmitButton variant="danger">关闭分享链接</SubmitButton>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Collaborators & Invitations */}
      <div className="tc-card flex flex-col gap-4 rounded-2xl p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-serif text-lg font-semibold">同行协作者</h2>
          <Badge>{collaborators.length} 人</Badge>
        </div>

        {collaborators.length > 0 ? (
          <ul className="flex flex-col gap-2">
            {collaborators.map((m) => (
              <li
                key={m.userId}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-paper px-3.5 py-2.5 text-sm"
              >
                <div>
                  <span className="font-medium">
                    {m.displayName ?? m.username ?? "同行旅行者"}
                  </span>
                  {m.userId === currentUserId && (
                    <span className="ml-1.5 text-xs text-ink-soft">（你）</span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {isOwner ? (
                    <>
                      <form action={roleAction}>
                        <input type="hidden" name="tripId" value={tripId} />
                        <input type="hidden" name="userId" value={m.userId} />
                        <input
                          type="hidden"
                          name="role"
                          value={m.role === "editor" ? "viewer" : "editor"}
                        />
                        <button
                          type="submit"
                          title="点击切换权限"
                          className="rounded-full border border-line bg-paper-raised px-2.5 py-0.5 text-xs font-medium hover:border-accent"
                        >
                          {roleLabel[m.role]} ⇄
                        </button>
                      </form>
                      <form action={removeAction}>
                        <input type="hidden" name="tripId" value={tripId} />
                        <input type="hidden" name="userId" value={m.userId} />
                        <button type="submit" className="text-xs text-danger hover:underline">
                          移除
                        </button>
                      </form>
                    </>
                  ) : (
                    <Badge tone="accent">{roleLabel[m.role]}</Badge>
                  )}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-ink-soft">目前只有你一个人管理这段旅行。</p>
        )}

        {!isOwner && (
          <form action={removeAction}>
            <input type="hidden" name="tripId" value={tripId} />
            <input type="hidden" name="userId" value={currentUserId} />
            <SubmitButton variant="danger">退出这段旅行的协作</SubmitButton>
          </form>
        )}

        {isOwner && (
          <div className="flex flex-col gap-3 border-t border-dashed border-line pt-4">
            <h3 className="text-sm font-semibold">邀请朋友一起编辑或查看</h3>
            <FormMessage state={inviteState} />
            {inviteState.inviteUrl && <OneTimeLinkBox label="一次性协作邀请链接" url={inviteState.inviteUrl} />}

            <form action={inviteAction} className="flex flex-col gap-2.5 sm:flex-row">
              <input type="hidden" name="tripId" value={tripId} />
              <select
                name="role"
                defaultValue="editor"
                className="rounded-xl border border-line bg-paper px-3 py-2 text-xs font-medium outline-none focus:border-accent"
              >
                <option value="editor">可编辑（添加地标、行程、照片）</option>
                <option value="viewer">只读（查看私密旅行）</option>
              </select>
              <input
                name="note"
                maxLength={120}
                placeholder="备注（可选，如：发给小李）"
                className="min-w-0 flex-1 rounded-xl border border-line bg-paper px-3 py-2 text-xs outline-none focus:border-accent"
              />
              <SubmitButton variant="quiet">生成邀请链接</SubmitButton>
            </form>

            {invitations.length > 0 && (
              <div className="flex flex-col gap-1.5 pt-1">
                <p className="text-xs text-ink-soft">待接受的邀请（7 天有效）：</p>
                <ul className="flex flex-col gap-1.5">
                  {invitations.map((inv) => (
                    <li
                      key={inv.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-line bg-paper px-3 py-1.5 text-xs"
                    >
                      <span className="truncate text-ink-soft">
                        {roleLabel[inv.role]}
                        {inv.note ? ` · ${inv.note}` : ""} · 截止{" "}
                        {new Date(inv.expiresAt).toLocaleDateString("zh-CN")}
                      </span>
                      <form action={revokeInviteAction}>
                        <input type="hidden" name="id" value={inv.id} />
                        <input type="hidden" name="tripId" value={tripId} />
                        <button type="submit" className="text-danger hover:underline">
                          撤销
                        </button>
                      </form>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
