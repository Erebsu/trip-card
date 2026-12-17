"use client";

import { useEffect, useImperativeHandle, useRef, useState, type PointerEvent, type Ref } from "react";

/** Size of the on-screen crop box (CSS px) and of the exported square (px). */
const VIEW = 256;
const OUT = 512;
const MAX_ZOOM = 4;

export type AvatarCropHandle = {
  /** The visible square as a JPEG, or null when no image is loaded. */
  crop: () => Promise<Blob | null>;
};

type Pos = { x: number; y: number; zoom: number };
type Size = { w: number; h: number };

/** "Cover" scale: the short side of the image fills the box at zoom 1. */
const scaleFor = (zoom: number, s: Size) => (VIEW / Math.min(s.w, s.h)) * zoom;

/** Keep the image covering the whole box. */
function clamp(p: Pos, s: Size): Pos {
  const k = scaleFor(p.zoom, s);
  return {
    zoom: p.zoom,
    x: Math.min(0, Math.max(VIEW - s.w * k, p.x)),
    y: Math.min(0, Math.max(VIEW - s.h * k, p.y)),
  };
}

/**
 * Pick an image, drag it into place and zoom with the slider. Nothing is
 * uploaded from here: the parent form asks for the cropped JPEG on submit.
 */
export function AvatarCropper({ ref }: { ref?: Ref<AvatarCropHandle> }) {
  const [src, setSrc] = useState<string | null>(null);
  const [size, setSize] = useState<Size | null>(null);
  const [pos, setPos] = useState<Pos>({ x: 0, y: 0, zoom: 1 });
  const [error, setError] = useState<string | null>(null);
  const img = useRef<HTMLImageElement>(null);
  const drag = useRef<{ id: number; startX: number; startY: number; x: number; y: number } | null>(null);

  useEffect(() => {
    return () => {
      if (src) URL.revokeObjectURL(src);
    };
  }, [src]);

  useImperativeHandle(
    ref,
    () => ({
      async crop() {
        const el = img.current;
        if (!el || !size) return null;
        const k = scaleFor(pos.zoom, size);
        const canvas = document.createElement("canvas");
        canvas.width = OUT;
        canvas.height = OUT;
        const ctx = canvas.getContext("2d");
        if (!ctx) return null;
        ctx.fillStyle = "#ffffff"; // transparent PNGs: white, not black
        ctx.fillRect(0, 0, OUT, OUT);
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(el, -pos.x / k, -pos.y / k, VIEW / k, VIEW / k, 0, 0, OUT, OUT);
        return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
      },
    }),
    [pos, size],
  );

  function onPick(file: File | undefined) {
    if (!file) return;
    setError(null);
    setSize(null);
    setSrc(URL.createObjectURL(file));
  }

  function onLoad() {
    const el = img.current;
    if (!el) return;
    const s = { w: el.naturalWidth, h: el.naturalHeight };
    const k = scaleFor(1, s);
    setSize(s);
    setPos({ zoom: 1, x: (VIEW - s.w * k) / 2, y: (VIEW - s.h * k) / 2 });
  }

  function zoomTo(zoom: number) {
    if (!size) return;
    setPos((p) => {
      // Zoom around the centre of the box.
      const k0 = scaleFor(p.zoom, size);
      const k1 = scaleFor(zoom, size);
      const cx = (VIEW / 2 - p.x) / k0;
      const cy = (VIEW / 2 - p.y) / k0;
      return clamp({ zoom, x: VIEW / 2 - cx * k1, y: VIEW / 2 - cy * k1 }, size);
    });
  }

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (!size) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id: e.pointerId, startX: e.clientX, startY: e.clientY, x: pos.x, y: pos.y };
  }
  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId || !size) return;
    setPos((p) => clamp({ zoom: p.zoom, x: d.x + e.clientX - d.startX, y: d.y + e.clientY - d.startY }, size));
  }
  function onPointerUp() {
    drag.current = null;
  }

  const k = size ? scaleFor(pos.zoom, size) : 1;

  return (
    <div className="flex flex-col gap-3">
      <label className="self-start cursor-pointer rounded-md border border-line bg-paper-raised px-3 py-1.5 text-sm font-medium hover:border-accent hover:text-accent">
        {src ? "换一张图片" : "选择图片"}
        <input
          type="file"
          accept="image/*"
          className="sr-only"
          onChange={(e) => {
            onPick(e.currentTarget.files?.[0]);
            e.currentTarget.value = "";
          }}
        />
      </label>

      {error && <p className="text-sm text-danger">{error}</p>}

      {src && (
        <div className="flex flex-col gap-2.5">
          <div
            className="relative cursor-grab touch-none overflow-hidden rounded-xl bg-ink/10 select-none active:cursor-grabbing"
            style={{ width: VIEW, height: VIEW, maxWidth: "100%" }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- local object URL */}
            <img
              ref={img}
              src={src}
              alt="待裁剪的头像"
              draggable={false}
              onLoad={onLoad}
              onError={() => {
                setSrc(null);
                setError("这张图片打不开，请换一张 JPG 或 PNG。");
              }}
              className="pointer-events-none absolute top-0 left-0 max-w-none"
              style={
                size
                  ? { width: size.w * k, height: size.h * k, transform: `translate(${pos.x}px, ${pos.y}px)` }
                  : { visibility: "hidden" }
              }
            />
            {/* Dim everything outside the circle. */}
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 rounded-full border-2 border-white/85 shadow-[0_0_0_999px_rgba(0,0,0,0.45)]"
            />
          </div>
          <label className="flex items-center gap-3 text-xs text-ink-soft">
            缩放
            <input
              type="range"
              min={1}
              max={MAX_ZOOM}
              step={0.01}
              value={pos.zoom}
              disabled={!size}
              onChange={(e) => zoomTo(Number(e.currentTarget.value))}
              className="w-44 accent-[var(--accent)]"
            />
          </label>
          <p className="text-xs text-ink-soft">拖动图片调整位置，圆圈里的部分就是头像。</p>
        </div>
      )}
    </div>
  );
}
