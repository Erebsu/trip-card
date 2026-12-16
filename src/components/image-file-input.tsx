"use client";

import { useState, type ChangeEvent } from "react";

/** Skip re-encoding files that are already small and within the size limit. */
const KEEP_BELOW_BYTES = 350 * 1024;

async function compressImage(file: File, maxSide: number, quality: number): Promise<File> {
  if (!file.type.startsWith("image/")) return file;
  // Honour EXIF rotation so phone photos aren't sideways.
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size <= KEEP_BELOW_BYTES) return file;

    const w = Math.round(bitmap.width * scale);
    const h = Math.round(bitmap.height * scale);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    // JPEG has no alpha: paint transparent PNG areas white instead of black.
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bitmap, 0, 0, w, h);

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    if (!blob || blob.size >= file.size) return file;
    const name = file.name.replace(/\.[^.]+$/, "") + ".jpg";
    return new File([blob], name, { type: "image/jpeg", lastModified: file.lastModified });
  } finally {
    bitmap.close();
  }
}

/**
 * A file input that shrinks the chosen photo in the browser before the form is
 * submitted. While compressing, the input is marked invalid so the form can't
 * be sent with the original file.
 */
export function ImageFileInput({
  name,
  maxSide = 2048,
  quality = 0.82,
  className,
  required,
}: {
  name: string;
  maxSide?: number;
  quality?: number;
  className?: string;
  required?: boolean;
}) {
  const [status, setStatus] = useState<string | null>(null);

  async function onChange(e: ChangeEvent<HTMLInputElement>) {
    const input = e.currentTarget;
    const file = input.files?.[0];
    if (!file) {
      setStatus(null);
      return;
    }
    input.setCustomValidity("照片正在压缩，请稍等一下再提交。");
    setStatus("正在压缩照片…");
    try {
      const small = await compressImage(file, maxSide, quality);
      if (small !== file) {
        const dt = new DataTransfer();
        dt.items.add(small);
        input.files = dt.files;
      }
      const kb = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`);
      setStatus(small === file ? null : `已压缩：${kb(file.size)} → ${kb(small.size)}`);
    } catch {
      // Unsupported format or old browser: upload the original; the server
      // still enforces type and size limits.
      setStatus(null);
    } finally {
      input.setCustomValidity("");
    }
  }

  return (
    <>
      <input
        name={name}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        required={required}
        onChange={onChange}
        className={className}
      />
      {status && <span className="text-xs text-ink-soft">{status}</span>}
    </>
  );
}
