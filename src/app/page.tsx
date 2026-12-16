import Link from "next/link";
import { LandmarkIcon } from "@/components/map/landmark-icon";
import { isSupabaseConfigured } from "@/lib/env";

export default function Home() {
  return (
    <div className="flex flex-col gap-14 py-2 sm:py-6">
      {!isSupabaseConfigured() && (
        <p className="rounded-xl border border-danger/40 bg-danger/5 px-4 py-3 text-sm text-danger">
          此实例尚未配置 Supabase。请按 README 填写 <code>.env.local</code> 后重启。
        </p>
      )}

      {/* Editorial Postcard Hero */}
      <section className="grid items-center gap-10 lg:grid-cols-[1.15fr_0.85fr]">
        <div className="tc-rise flex flex-col gap-6">
          <div className="inline-flex w-fit items-center gap-2 rounded-full border border-accent/30 bg-accent/8 px-3 py-1 text-xs font-semibold tracking-[0.2em] text-accent">
            <span aria-hidden className="tc-led inline-block size-2 rounded-full bg-accent" />
            TAP · TRAVEL · REMEMBER
          </div>

          <h1 className="font-serif text-4xl leading-[1.15] font-semibold tracking-tight sm:text-5xl">
            一张实体 NFC 卡片，
            <br />
            装下整段旅行明信片。
          </h1>

          <p className="max-w-xl text-base leading-relaxed text-ink-soft sm:text-lg">
            把自制或收藏的 NFC 旅行卡片轻触手机，即刻展开专属旅程：点亮的标志性建筑地图、每日行程时间轴与真实路线导航。
            随时更换绑定旅程，永远不用重写芯片。
          </p>

          <div className="flex flex-wrap gap-3 pt-1">
            <Link
              href="/signup"
              className="rounded-xl bg-accent px-6 py-3 text-sm font-semibold text-accent-ink shadow-sm transition hover:opacity-90"
            >
              开始制作我的旅行卡
            </Link>
            <Link
              href="/login"
              className="rounded-xl border border-line bg-paper-raised px-6 py-3 text-sm font-semibold transition hover:border-ink-soft"
            >
              已有账号，登录
            </Link>
          </div>
        </div>

        {/* Tactile Physical Trip Card 01 Preview */}
        <div className="tc-rise mx-auto w-full max-w-md">
          <div className="tc-card relative overflow-hidden rounded-3xl">
            <div className="tc-airmail-bar h-2 w-full" aria-hidden />
            <div className="flex flex-col gap-5 p-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span aria-hidden className="tc-led inline-block size-2.5 rounded-full bg-accent" />
                  <span className="font-mono text-xs font-semibold tracking-[0.22em] text-ink-soft">
                    TRIP CARD 01
                  </span>
                </div>
                {/* NFC Wave Emblem */}
                <svg
                  width="24"
                  height="24"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  aria-hidden
                  className="text-ink-soft/75"
                >
                  <path d="M8.5 15.5a5 5 0 0 1 0-7" />
                  <path d="M11.8 18a8.5 8.5 0 0 1 0-12" />
                  <path d="M15.2 20.5a12 12 0 0 1 0-17" />
                </svg>
              </div>

              <div className="flex flex-col gap-1.5 border-y border-dashed border-line py-5">
                <span className="text-xs font-medium text-accent">北京 · 中轴线两日漫游</span>
                <p className="font-serif text-2xl font-semibold">红墙金瓦与旧城日落</p>
                <p className="text-xs text-ink-soft">2026年5月1日 – 5月2日 · 3 个点亮地标</p>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    ["heritage", "故宫博物院", "#b83a2b"],
                    ["nature", "景山万春亭", "#2c6e50"],
                    ["street", "南锣鼓巷", "#b44b4b"],
                  ] as const
                ).map(([kind, label, color]) => (
                  <div
                    key={label}
                    className="flex flex-col items-center gap-1.5 rounded-2xl border border-line bg-paper p-3 text-center"
                  >
                    <span
                      className="inline-flex size-8 items-center justify-center rounded-xl"
                      style={{ backgroundColor: `${color}18`, color }}
                    >
                      <LandmarkIcon kind={kind} size={17} />
                    </span>
                    <span className="w-full truncate text-[11px] font-medium">{label}</span>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between text-[11px] text-ink-soft">
                <span>轻触手机即可打开</span>
                <span className="font-mono">NTAG · NDEF</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Feature Cards */}
      <section className="grid gap-5 border-t border-line pt-10 sm:grid-cols-3">
        {[
          [
            "明信片式碰卡体验",
            "每张卡拥有独立加密令牌链接，支持预制待认领、网页 Web NFC 直写、挂失、换码与转让。",
          ],
          [
            "标志性建筑地图点亮",
            "内置素雅/清新/马卡龙/夜游 4 套高德底图与 8 类建筑 SVG 图标，支持自动定位、点图选点与足迹巡游。",
          ],
          [
            "真实行程路线 & 开源自部署",
            "按天安排行程并获取高德真实距离与耗时，一键跳转高德/Apple/Google 导航；代码开源，数据完全归你。",
          ],
        ].map(([title, body]) => (
          <div key={title} className="tc-card flex flex-col gap-2.5 rounded-2xl p-5">
            <h2 className="font-serif text-lg font-semibold">{title}</h2>
            <p className="text-sm leading-relaxed text-ink-soft">{body}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
