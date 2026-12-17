"use client";

import { useActionState, useRef, useState, useTransition, type FormEvent } from "react";
import { AvatarCropper, type AvatarCropHandle } from "@/components/avatar-cropper";
import { Field, FormMessage, SubmitButton, useEditFormAction } from "@/components/form";
import { initialFormState } from "@/lib/form-state";
import { deleteAccount, updateProfile, uploadAvatar } from "./actions";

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
