"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { siteUrlWarning } from "@/lib/cards";

/**
 * Where can this browser write the card itself?
 * - ready: Web NFC available (Android Chrome over HTTPS)
 * - need_https: Web NFC is blocked because the page isn't a secure context
 * - android_browser: Android, but not a browser with Web NFC (e.g. a vendor browser)
 * - ios / desktop: no Web NFC at all
 */
type WriteEnv = "ready" | "need_https" | "android_browser" | "ios" | "desktop";

const noopSubscribe = () => () => {};
const getWriteEnvSnapshot = (): WriteEnv => {
  if (typeof window === "undefined") return "desktop";
  const ua = navigator.userAgent;
  const android = /Android/i.test(ua);
  const ios = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  if (typeof window.NDEFReader === "function") return window.isSecureContext ? "ready" : "need_https";
  if (android) return window.isSecureContext ? "android_browser" : "need_https";
  return ios ? "ios" : "desktop";
};
const getServerWriteEnvSnapshot = (): WriteEnv => "desktop";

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

const unsupportedText: Record<Exclude<WriteEnv, "ready">, string> = {
  need_https: "网页写卡需要 HTTPS 网址，当前地址不支持。请用下面的 TagWriter 方式。",
  android_browser: "这个浏览器不支持网页写卡。用 Google Chrome 打开本页就能一键写入，或者用下面的 TagWriter 方式。",
  ios: "iPhone 不支持网页写卡，请用下面的 TagWriter 方式（App Store 搜 NXP TagWriter）。",
  desktop: "电脑不能写卡。把链接发到手机上，用下面的 TagWriter 方式写入。",
};

function writeErrorText(name: string): string {
  switch (name) {
    case "NotAllowedError":
      return "浏览器没有允许使用 NFC。请检查：① 手机设置里 NFC 已打开；② 点地址栏左边的图标 → 权限 → NFC 改成“允许”，再点一次写入。实在不行就用下面的 TagWriter 方式。";
    case "NotSupportedError":
      return "这张卡不能直接写入，多半是全新、还没格式化的芯片。先用 TagWriter “清除标签 → 擦写并格式化为NDEF”（大小填 872），再回来写。";
    case "NotReadableError":
      return "手机的 NFC 好像没打开，或者被别的 App 占用了。打开 NFC 后再试。";
    default:
      return "写入中断了：卡片可能挪动了。把卡平放在桌上，手机背面压上去别动，再试一次。";
  }
}

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span
        aria-hidden
        className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-accent font-mono text-xs font-bold text-accent-ink"
      >
        {n}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-2.5">
        <p className="text-sm font-semibold">{title}</p>
        {children}
      </div>
    </li>
  );
}

/** Shows a freshly issued card URL as a 3-step write wizard. */
export function CardUrlReveal({ url }: { url: string }) {
  const root = useRef<HTMLDivElement>(null);
  const fullInput = useRef<HTMLInputElement>(null);
  const restInput = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const [copied, setCopied] = useState<{ which: "full" | "rest"; manual: boolean } | null>(null);
  const env = useSyncExternalStore(noopSubscribe, getWriteEnvSnapshot, getServerWriteEnvSnapshot);
  const [nfcState, setNfcState] = useState<"idle" | "writing" | "done" | "error">("idle");
  const [nfcMessage, setNfcMessage] = useState<string | null>(null);
  const warning = siteUrlWarning(url);

  const scheme = url.startsWith("https://") ? "https://" : "http://";
  const rest = url.slice(scheme.length);

  useEffect(() => {
    // On phones the result appears below the fold: bring it into view.
    root.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  async function copy(which: "full" | "rest") {
    try {
      await navigator.clipboard.writeText(which === "full" ? url : rest);
      setCopied({ which, manual: false });
    } catch {
      // Clipboard API needs a secure context (https or localhost).
      (which === "full" ? fullInput : restInput).current?.select();
      setCopied({ which, manual: true });
    }
  }

  function copyLabel(which: "full" | "rest", idle: string) {
    if (copied?.which !== which) return idle;
    return copied.manual ? "已选中，请手动复制" : "已复制 ✓";
  }

  async function writeWithWebNfc() {
    if (!window.NDEFReader) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setNfcState("writing");
    setNfcMessage("把卡片平贴在手机背面（一般在摄像头下方），提示成功前不要移动…");

    try {
      const ndef = new window.NDEFReader();
      await ndef.write({ records: [{ recordType: "url", data: url }] }, { signal: controller.signal });
      setNfcState("done");
      setNfcMessage("写入成功！接着做第 3 步：碰一下卡片核对。");
    } catch (err: unknown) {
      if (controller.signal.aborted) {
        setNfcState("idle");
        setNfcMessage(null);
        return;
      }
      setNfcState("error");
      setNfcMessage(writeErrorText(err instanceof Error ? err.name : ""));
    }
  }

  function cancelWrite() {
    abortRef.current?.abort();
    setNfcState("idle");
    setNfcMessage(null);
  }

  const inputCls =
    "min-w-0 flex-1 rounded-xl border border-line bg-paper px-3 py-2.5 font-mono text-xs sm:text-sm";
  const quietBtn =
    "shrink-0 rounded-xl border border-line bg-paper-raised px-4 py-2.5 text-sm font-semibold hover:border-accent hover:text-accent";

  return (
    <div
      ref={root}
      className="tc-card scroll-mt-28 flex flex-col overflow-hidden rounded-2xl border-2 border-accent/55"
    >
      <div className="tc-airmail-bar h-1 w-full" aria-hidden />
      <div className="flex flex-col gap-5 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-serif text-base font-semibold">把新链接写进卡片</p>
          <span className="rounded-full bg-accent/10 px-2.5 py-0.5 text-[11px] font-medium text-accent">
            只显示这一次
          </span>
        </div>

        <ol className="flex flex-col gap-6">
          <Step n={1} title="先保存链接">
            <div className="flex gap-2">
              <input
                ref={fullInput}
                readOnly
                value={url}
                aria-label="卡片链接"
                onFocus={(e) => e.currentTarget.select()}
                className={inputCls}
              />
              <button type="button" onClick={() => copy("full")} className={quietBtn}>
                {copyLabel("full", "复制")}
              </button>
            </div>
            <p className="text-xs text-ink-soft">
              离开本页后网站也找不回这条链接。弄丢了也没关系，再换一次码就行。
            </p>
          </Step>

          <Step n={2} title="写进卡片">
            {env === "ready" ? (
              <div className="flex flex-col gap-2 rounded-xl border border-ok/40 bg-ok/6 p-3">
                {nfcState === "writing" ? (
                  <button
                    type="button"
                    onClick={cancelWrite}
                    className="rounded-xl border border-line bg-paper px-4 py-3 text-sm font-semibold"
                  >
                    取消写入
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={writeWithWebNfc}
                    className="rounded-xl bg-ok px-4 py-3 text-sm font-semibold text-paper-raised hover:opacity-90"
                  >
                    {nfcState === "done" ? "再写一次" : "点这里，然后把卡贴到手机背面"}
                  </button>
                )}
                {nfcMessage && (
                  <p className={`text-xs ${nfcState === "error" ? "text-danger" : "text-ink-soft"}`}>{nfcMessage}</p>
                )}
              </div>
            ) : (
              <p className="rounded-xl border border-line bg-paper px-3 py-2 text-xs text-ink-soft">
                {unsupportedText[env]}
              </p>
            )}

            <details className="group rounded-xl border border-line bg-paper" open={env !== "ready"}>
              <summary className="cursor-pointer list-none px-3 py-2.5 text-xs font-semibold select-none [&::-webkit-details-marker]:hidden">
                {env === "ready" ? "改用 NXP TagWriter 写入" : "用 NXP TagWriter 写入"}
                <span className="ml-1 text-ink-soft group-open:hidden">▸</span>
                <span className="ml-1 hidden text-ink-soft group-open:inline">▾</span>
              </summary>
              <ol className="flex list-decimal flex-col gap-2 px-3 pb-3 pl-8 text-xs leading-relaxed text-ink-soft">
                <li>打开 TagWriter → 写入标签 → 新数据集 → 链接。</li>
                <li>
                  “URI 类型”选 <strong className="font-mono text-ink">{scheme}</strong>
                </li>
                <li>
                  输入框里粘贴下面这段（已去掉 {scheme}，不会重复）：
                  <div className="mt-1.5 flex gap-2">
                    <input
                      ref={restInput}
                      readOnly
                      value={rest}
                      aria-label="不含协议前缀的链接"
                      onFocus={(e) => e.currentTarget.select()}
                      className={inputCls}
                    />
                    <button type="button" onClick={() => copy("rest")} className={quietBtn}>
                      {copyLabel("rest", "复制")}
                    </button>
                  </div>
                </li>
                <li>
                  保存并写入。写入选项<strong className="text-ink">只勾“确认覆盖”</strong>，不要勾“添加启动应用”、写保护或密码。
                </li>
                <li>把卡贴在手机背面不动，直到提示成功。</li>
              </ol>
            </details>
          </Step>

          <Step n={3} title="碰一下核对">
            <p className="text-xs leading-relaxed text-ink-soft">
              亮屏解锁，用手机碰一下卡片，应该打开你的旅行明信片。如果显示“找不到这张卡”，说明写进去的还是旧链接，回到第 2 步重写。
            </p>
            <a
              href={url}
              target="_blank"
              rel="noreferrer"
              className="self-start text-xs font-semibold text-accent hover:underline"
            >
              先在这台设备上打开看看 →
            </a>
          </Step>
        </ol>

        <details className="rounded-xl border border-dashed border-line px-3 py-2.5 text-xs text-ink-soft">
          <summary className="cursor-pointer font-semibold text-ink select-none">写入报错？</summary>
          <ul className="mt-2 flex list-disc flex-col gap-1 pl-4 leading-relaxed">
            <li>
              报“编码错误 / 存储失败 / 未检测到 NDEF”：芯片还没格式化。在 TagWriter 里“清除标签 → 擦写并格式化为NDEF”，大小填 872，然后重写。
            </li>
            <li>一直写不进去：摘掉厚手机壳，把卡平放在桌上，手机压上去不动。</li>
            <li>
              <strong className="text-ink">永远不要锁定卡片</strong>，锁定不可逆，以后就没法换码重写了。
            </li>
          </ul>
        </details>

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
