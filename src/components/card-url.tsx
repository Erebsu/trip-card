"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { siteUrlWarning } from "@/lib/cards";

const noopSubscribe = () => () => {};
type WebNfcStatus = "ready" | "need_https" | "unsupported";
const getWebNfcStatusSnapshot = (): WebNfcStatus => {
  if (typeof window === "undefined") return "unsupported";
  if (!window.isSecureContext) return "need_https";
  return typeof window.NDEFReader === "function" ? "ready" : "unsupported";
};
const getServerWebNfcSnapshot = (): WebNfcStatus => "unsupported";

type NDEFReaderCtor = new () => {
  write: (
    message: { records: Array<{ recordType: string; data: string }> },
    options?: { signal?: AbortSignal },
  ) => Promise<void>;
};

declare global {
  interface Window {
    NDEFReader?: NDEFReaderCtor;
  }
}

/** Shows a freshly issued card URL with one-tap Web NFC write (where supported). */
export function CardUrlReveal({ url }: { url: string }) {
  const input = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const [copied, setCopied] = useState<"yes" | "manual" | null>(null);
  const webNfcStatus = useSyncExternalStore(noopSubscribe, getWebNfcStatusSnapshot, getServerWebNfcSnapshot);
  const [nfcState, setNfcState] = useState<"idle" | "writing" | "done" | "error">("idle");
  const [nfcMessage, setNfcMessage] = useState<string | null>(null);
  const warning = siteUrlWarning(url);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied("yes");
    } catch {
      // Clipboard API needs a secure context (https or localhost).
      input.current?.select();
      setCopied("manual");
    }
  }

  async function writeWithWebNfc() {
    if (!window.NDEFReader) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setNfcState("writing");
    setNfcMessage("请将 NFC 卡片平贴在手机背面感应区，提示成功前不要移动…");

    try {
      const ndef = new window.NDEFReader();
      await ndef.write({ records: [{ recordType: "url", data: url }] }, { signal: controller.signal });
      setNfcState("done");
      setNfcMessage("写入成功！现在可以直接用手机碰卡打开旅行明信片。");
    } catch (err: unknown) {
      if (controller.signal.aborted) {
        setNfcState("idle");
        setNfcMessage(null);
        return;
      }
      setNfcState("error");
      const name = err instanceof Error ? err.name : "";
      if (name === "NotAllowedError") {
        setNfcMessage("未授予 NFC 权限，请在浏览器弹窗中允许访问 NFC 后重试。");
      } else if (name === "NotSupportedError") {
        setNfcMessage("当前设备或芯片不支持直接写入。如果是全新未格式化的裸芯片，请先用 NXP TagWriter“擦写并格式化为NDEF”。");
      } else {
        setNfcMessage("写入中断或失败：请保持卡片紧贴手机背面不动重试；全新裸片需先用 TagWriter 格式化一次。");
      }
    }
  }

  function cancelWrite() {
    abortRef.current?.abort();
    setNfcState("idle");
    setNfcMessage(null);
  }

  return (
    <div className="tc-card flex flex-col gap-3.5 overflow-hidden rounded-2xl border-2 border-accent/55">
      <div className="tc-airmail-bar h-1 w-full" aria-hidden />
      <div className="flex flex-col gap-3.5 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-serif text-base font-semibold">卡片链接（只显示这一次）</p>
          <span className="rounded-full bg-accent/10 px-2.5 py-0.5 text-[11px] font-medium text-accent">
            离开页面后无法找回
          </span>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            ref={input}
            readOnly
            value={url}
            aria-label="卡片链接"
            onFocus={(e) => e.currentTarget.select()}
            className="min-w-0 flex-1 rounded-xl border border-line bg-paper px-3 py-2 font-mono text-xs sm:text-sm"
          />
          <button
            type="button"
            onClick={copy}
            className="rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-accent-ink hover:opacity-90"
          >
            {copied === "yes" ? "已复制" : "复制链接"}
          </button>
        </div>

        {copied === "manual" && (
          <p className="text-xs text-ink-soft">已选中，请手动复制（Ctrl/⌘ + C）。</p>
        )}

        {/* Always-visible Web NFC One-Tap Write panel with clear environment status */}
        <div
          className={`flex flex-col gap-2 rounded-xl border p-3 ${
            webNfcStatus === "ready"
              ? "border-ok/40 bg-ok/6"
              : "border-line bg-paper"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className={`text-xs font-semibold ${webNfcStatus === "ready" ? "text-ok" : "text-ink"}`}>
              贴卡一键写入（免装 App · Web NFC）
            </span>
            {webNfcStatus === "ready" ? (
              nfcState === "writing" ? (
                <button
                  type="button"
                  onClick={cancelWrite}
                  className="rounded-lg border border-line bg-paper px-3 py-1.5 text-xs font-semibold text-ink hover:border-ink-soft"
                >
                  取消写入
                </button>
              ) : (
                <button
                  type="button"
                  onClick={writeWithWebNfc}
                  className="rounded-lg bg-ok px-3.5 py-1.5 text-xs font-semibold text-paper-raised hover:opacity-90"
                >
                  {nfcState === "done" ? "重新贴卡写入" : "贴卡一键写入"}
                </button>
              )
            ) : (
              <button
                type="button"
                disabled
                className="cursor-not-allowed rounded-lg border border-line bg-paper-raised px-3 py-1.5 text-xs font-semibold text-ink-soft opacity-60"
              >
                {webNfcStatus === "need_https" ? "需 HTTPS 启用" : "当前浏览器不支持"}
              </button>
            )}
          </div>
          {webNfcStatus === "ready" ? (
            nfcMessage && (
              <p className={`text-xs ${nfcState === "error" ? "text-danger" : "text-ink-soft"}`}>
                {nfcMessage}
              </p>
            )
          ) : (
            <p className="text-xs text-ink-soft">
              {webNfcStatus === "need_https"
                ? "当前是局域网 HTTP 地址，手机浏览器出于安全策略禁用了网页写卡；正式部署 HTTPS 后用 Android Chrome 即可直接点此一键写卡。现在请复制链接用 NXP TagWriter 写入。"
                : "网页一键写卡需使用 Android Chrome 浏览器（iOS 与电脑浏览器暂不支持 Web NFC）。当前请复制链接用 NXP TagWriter 写入。"}
            </p>
          )}
        </div>

        <ol className="list-decimal space-y-1 pl-5 text-xs leading-relaxed text-ink-soft sm:text-sm">
          <li>现在就复制保存。离开页面后数据库只保留它的哈希指纹，网站也无法再次显示。</li>
          <li>用 NXP TagWriter（或 NFC Tools）：写 → 新数据集 → 链接，粘贴完整网址，贴卡写入。</li>
          <li>首次写入裸芯片（如 NT3H2211）若报错，先在 TagWriter 里“清除标签 → 擦写并格式化为NDEF（填 872）”。</li>
          <li>写完用“读”核对一次。<strong>切勿锁定卡片</strong>（锁定不可逆）。</li>
        </ol>

        {warning === "localhost" && (
          <p className="rounded-xl border border-danger/40 bg-danger/5 px-3 py-2 text-xs text-danger sm:text-sm">
            注意：链接指向 localhost，手机碰卡后打不开。写卡前请把 NEXT_PUBLIC_SITE_URL 改成手机能访问的地址（局域网 IP
            或正式域名），重启网站，然后对这张卡“换码”。
          </p>
        )}
        {warning === "lan" && (
          <p className="rounded-xl border border-line bg-paper px-3 py-2 text-xs text-ink-soft sm:text-sm">
            这是局域网测试地址：手机要和电脑连同一个 Wi-Fi。正式上线换 HTTPS 域名后，对这张卡“换码”重写一次即可。
          </p>
        )}
      </div>
    </div>
  );
}
