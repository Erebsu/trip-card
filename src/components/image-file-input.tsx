"use client";

import { useState, type ChangeEvent } from "react";
import { stripJpegMetadata } from "@/lib/image-metadata";

/**
 * Re-draws every photo on a canvas: that shrinks big photos and, just as
 * important, drops all metadata (GPS location, camera, time) because a canvas
 * never carries EXIF over.
 */
async function compressImage(file: File, maxSide: number, quality: number): Promise<File> {
  if (!file.type.startsWith("image/")) return file;
  // Honour EXIF rotation so phone photos aren't sideways.
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const w = Math.round(bitmap.width * scale);
    const h = Math.round(bitmap.height * scale);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no canvas");
    // JPEG has no alpha: paint transparent PNG areas white instead of black.
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bitmap, 0, 0, w, h);

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    if (!blob) throw new Error("encode failed");
    const name = file.name.replace(/\.[^.]+$/, "") + ".jpg";
    return new File([blob], name, { type: "image/jpeg", lastModified: file.lastModified });
  } finally {
    bitmap.close();
  }
}

/** Fallback when the canvas route fails: strip JPEG metadata byte-wise. */
async function stripOnly(file: File): Promise<File> {
  if (file.type !== "image/jpeg") return file;
  const clean = stripJpegMetadata(new Uint8Array(await file.arrayBuffer()));
  if (!clean) return file;
  return new File([clean as Uint8Array<ArrayBuffer>], file.name, { type: "image/jpeg", lastModified: file.lastModified });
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
    input.setCustomValidity("照片正在处理，请稍等一下再提交。");
    setStatus("正在处理照片…");
    const kb = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`);
    const replace = (f: File) => {
      const dt = new DataTransfer();
      dt.items.add(f);
      input.files = dt.files;
    };
    try {
      const small = await compressImage(file, maxSide, quality);
      replace(small);
      setStatus(
        small.size < file.size
          ? `已压缩并去掉拍摄位置：${kb(file.size)} → ${kb(small.size)}`
          : "已去掉拍摄位置等信息",
      );
    } catch {
      // Old browser / unusual format: at least strip JPEG metadata. The server
      // still enforces type and size limits.
      try {
        const clean = await stripOnly(file);
        if (clean !== file) {
          replace(clean);
          setStatus("已去掉拍摄位置等信息");
        } else {
          setStatus(null);
        }
      } catch {
        setStatus(null);
      }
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
