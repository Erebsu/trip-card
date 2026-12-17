"use client";

import { useActionState, useRef, useState, useTransition, type FormEvent } from "react";
import { AvatarCropper, type AvatarCropHandle } from "@/components/avatar-cropper";
import { Field, FormMessage, SubmitButton, useEditFormAction } from "@/components/form";
import { initialFormState } from "@/lib/form-state";
import { deleteAccount, setShowOnPostcard, updateProfile, uploadAvatar } from "./actions";

/** One switch: show nickname + avatar on postcards, or sign as "一位旅行者". */
export function PostcardPrivacyForm({ show }: { show: boolean }) {
  const [state, action, pending] = useActionState(setShowOnPostcard, initialFormState);
  const [on, setOn] = useState(show);
  return (
    <form action={action} className="flex flex-col gap-3">
      <label className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-line bg-paper-raised px-4 py-3">
        <span className="flex flex-col gap-0.5">
          <span className="text-sm font-semibold">明信片上显示我的昵称和头像</span>
          <span className="text-xs text-ink-soft">
            {on
              ? "别人碰卡能看到你的昵称、头像，点名字能进你的公开主页。"
              : "别人碰卡只看到“由一位旅行者寄出”，看不到你的昵称、头像和主页。"}
          </span>
        </span>
        <input
          type="checkbox"
          role="switch"
          name="show"
          value="1"
          checked={on}
          disabled={pending}
          onChange={(e) => {
            setOn(e.target.checked);
            e.currentTarget.form?.requestSubmit();
          }}
          className="mt-1 size-5 shrink-0 accent-[var(--accent)]"
        />
      </label>
      <FormMessage state={state} />
    </form>
  );
}

export function ProfileForm({
  displayName,
  username,
  bio,
}: {
  displayName: string;
  username: string;
  bio: string;
}) {
  const [state, onSubmit, pending] = useEditFormAction(updateProfile, initialFormState);
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <FormMessage state={state} />
      <Field label="昵称" name="displayName" defaultValue={displayName} maxLength={60} required errors={state.fieldErrors?.displayName} />
      <Field
        label="用户名"
        name="username"
        defaultValue={username}
        maxLength={30}
        hint="用于你的公开旅行主页 /u/用户名，可留空"
        errors={state.fieldErrors?.username}
      />
      <div className="flex flex-col gap-1.5">
        <label htmlFor="f-bio" className="text-sm font-medium">
          简介
        </label>
        <textarea
          id="f-bio"
          name="bio"
          defaultValue={bio}
          maxLength={500}
          rows={3}
          className="rounded-md border border-line bg-paper-raised px-3 py-2 outline-none focus:border-accent focus:ring-2 focus:ring-accent/25"
        />
        {state.fieldErrors?.bio && <p className="text-sm text-danger">{state.fieldErrors.bio[0]}</p>}
      </div>
      <div>
        <SubmitButton pending={pending}>保存资料</SubmitButton>
      </div>
    </form>
  );
}

export function AvatarForm() {
  const [state, action, pending] = useActionState(uploadAvatar, initialFormState);
  const [, startTransition] = useTransition();
  const cropper = useRef<AvatarCropHandle>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const blob = await cropper.current?.crop();
    if (!blob) {
      setLocalError("请先选择一张图片。");
      return;
    }
    setLocalError(null);
    const fd = new FormData();
    fd.set("avatar", new File([blob], "avatar.jpg", { type: "image/jpeg" }));
    startTransition(() => action(fd));
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3">
      <FormMessage state={localError ? { message: localError } : state} />
      <AvatarCropper ref={cropper} />
      <div>
        <SubmitButton variant="quiet" pending={pending}>
          上传头像
        </SubmitButton>
      </div>
    </form>
  );
}

export function DeleteAccountForm() {
  const [state, action] = useActionState(deleteAccount, initialFormState);
  return (
    <form action={action} className="flex flex-col gap-3">
      <FormMessage state={state} />
      <Field
        label="输入 DELETE 确认永久注销"
        name="confirm"
        autoComplete="off"
        required
        errors={state.fieldErrors?.confirm}
      />
      <div>
        <SubmitButton variant="danger">永久注销账号</SubmitButton>
      </div>
    </form>
  );
}
