# Trip Card 架构说明（第一阶段报告）

日期：2026-12-15

## 1. 现状

| 项目 | 情况 |
|---|---|
| 旧网站代码 | 没有。经确认从零开始，因此本报告不是"差异报告"，而是新项目的架构设计。 |
| 硬件 | Trip Card 01 A 版已焊接完成。芯片 NT3H2211（NTAG I2C Plus，NFC Forum Type 2）。手机 NFC Tools 能读到 UID `04:B4:A9:42:E7:23:90`，ATQA 0x0044，SAK 0x00；贴近手机时 LED 会亮。出厂时标签状态为 NdefFormatable（CC 为空），NFC Tools 直接写入报“编码错误”。2026-12-16 用 NXP TagWriter“擦写并格式化为NDEF”后识别为 NFC Forum Type 2 标签，写入 `http://<局域网IP>:3000/c/<token>` 成功，手机碰卡可打开卡片主页。步骤见 README“写入 NFC 卡”。 |
| 卡与平台的接口 | 卡上只放一条 NDEF URI：`https://<站点>/c/<token>`。token 为 43 字符，整条 URL 远小于芯片的 NDEF 容量。 |
| 开发机 | Node 24、pnpm 12、git 都有；没有 Docker、Supabase CLI 和 gh。 |

## 2. 技术选型

| 层 | 选择 | 理由 |
|---|---|---|
| Web | Next.js 16 App Router + TypeScript | 符合需求文档。服务端组件和 Server Actions 让密钥和权限判断留在服务器上。 |
| 样式 | Tailwind CSS 4，只用系统字体 | 不在构建时下载 Google Fonts，国内也能构建和部署。 |
| 账号 | Supabase Auth（邮箱 + 密码） | 自带邮箱验证、找回密码和 PKCE/OTP 链接。 |
| 数据 | Supabase PostgreSQL + RLS | 权限在数据库里强制执行，前端只做体验层面的处理。 |
| 文件 | Supabase Storage | 存放头像，以后也存旅行照片。按 `<uid>/` 文件夹隔离。 |
| 地图 | MapLibre GL JS + 高德 JS API 2.0，经适配层接入 | 见第 6 节。 |
| 测试 | Vitest + PGlite | 不需要 Docker 也能在真实 PostgreSQL 上测 RLS。 |
| 部署 | Docker（standalone 输出） | 第七阶段完成。`next.config.ts` 已设置 `output: "standalone"`。 |

这个 Next 版本默认开启 Cache Components。凡是读取登录状态（cookies）的组件，都放在 `<Suspense>` 里面。服务端的 Supabase 客户端会先读 cookies，确保依赖用户的数据不会在构建时被预渲染或缓存。

## 3. 目录结构

```
supabase/migrations/     数据库迁移（唯一的权限来源）
src/proxy.ts             刷新会话 cookie；未登录访问 /dashboard、/account 时跳转登录（仅改善体验）
src/lib/supabase/        server / client / admin / proxy 四种 Supabase 客户端
src/lib/auth.ts          数据访问层：getCurrentUser / requireUser
src/app/(auth)/          登录、注册、找回密码、重设密码
src/app/auth/confirm/    邮件链接落地（token_hash 与 code 两种方式）
src/app/account/         资料、头像、导出、注销
src/app/dashboard/       登录后首页
tests/db/                PGlite 测试：Supabase 模拟层 + RLS 测试
scripts/verify-supabase.mts  在真实 Supabase 上做越权测试
```

## 4. 数据模型

### 已实现（第二阶段）

- **profiles**：与 `auth.users` 一对一。邮箱只存在 `auth.users`，不复制到 profiles；昵称不会从邮箱自动生成。
- **trips**：`owner_id` 由数据库默认值 `auth.uid()` 填写，客户端没有写这一列的权限。`visibility` 取值 private / unlisted / public。`status` 取值 active / archived / trashed，进回收站时自动记录 `trashed_at`。`share_token_hash` 用于分享链接。
- **trip_members**：协作者，角色分 editor 和 viewer。拥有者不在这张表里。
- **cards**：`public_token_hash`、`active_trip_id`、`visibility`、`status`。`status` 取值 unclaimed / active / lost / revoked。所有 id 都是 UUID，不使用自增 id。

### 后续阶段计划

| 阶段 | 表 |
|---|---|
| 3 → 6 | 旅行封面/照片存储桶 `trip-media`（第三阶段未用到，推迟到相册阶段一起做） |
| 4 | `places`：`lng`、`lat`、`coord_system`（wgs84 / gcj02）、`provider`、`provider_place_id`、`region`（cn / intl） |
| 5 | `trip_days`、`itinerary_items`（日期、顺序、地点、备注）；路线只存用户保存的结果和来源服务，不存估算值 |
| 6 | `photos`、`journal_entries`、`trip_invitations`（邀请令牌同样只存哈希） |

## 5. 安全模型

1. **RLS 覆盖所有表**。迁移文件先执行 `revoke all`，再按列授权，例如 `owner_id`、`status`、令牌哈希这些列，客户端都无权直接写。
2. **匿名访问者没有任何表权限**。公开页面只通过 `get_card_page`、`get_shared_trip`、`get_public_trip`、`get_public_profile` 这几个函数读取数据，返回固定字段，不包含 owner_id、邮箱或任何哈希。
3. **协作权限**：editor 可以改内容，但不能改可见性、状态和分享设置（由 `trips_guard` 触发器拦截）；viewer 只能读。旅行进回收站后只有拥有者能看到。
4. **卡片令牌**：由服务器强随机数生成（约 244 位），数据库只存 SHA-256。原始令牌只在创建或换码时显示一次。
5. **卡片生命周期**：

```
create_card ─► active ──set_card_status──► lost / revoked ──► active
                 │                              │
                 └── rotate_card_token（旧链接立即失效，需重写卡）◄┘
active ── release_card ──► unclaimed ── claim_card(token) ──► active（新主人）
```

   转让卡片时，原主人的卡名、绑定的旅行和可见性都会清空，不会带给新主人。
   一张卡只能绑定持卡人自己拥有或可编辑的旅行。如果持卡人后来失去了这个旅行的编辑权，卡片页面会显示"无旅行"。

6. **Server Actions**：每个操作都在服务端重新校验用户身份和输入（zod）。跳转参数 `next` 只接受同站相对路径。
7. **密钥**：`SUPABASE_SECRET_KEY` 只在 `src/lib/supabase/admin.ts`（带 `server-only`）里使用；高德 `AMAP_JS_SECURITY_CODE` 和 `AMAP_WEB_SERVICE_KEY` 只在 `src/lib/maps/env.server.ts`（带 `server-only`）和服务端 Route Handlers 中使用，绝不进入浏览器代码。

## 6. 地图架构（第四、五阶段设计）

```
            ┌──────────── MapProvider（按地区选择）────────────┐
            │  cn   → AMap 适配器（GCJ-02）                    │
            │  intl → MapLibre + 合规矢量瓦片（WGS84）         │
            └──────────────────────────────────────────────────┘
接口：MapRenderer | PlaceSearchProvider | GeocodingProvider | RoutingProvider | NavigationProvider
```

- 渲染、搜索、地理编码和路线是相互独立的服务，各自通过环境变量配置，不写死任何 Key。
- 坐标：每个点都存原始坐标和 `coord_system`。只有适配器在绘制或调用服务前做转换，禁止把不同坐标系的点直接画在同一张图上。测试会覆盖已知控制点的往返转换误差。
- 路线只展示服务实际返回的距离和时间。拿不到路线时明确提示用户，并提供"用手机地图导航"的外部链接（高德、Apple 地图、Google 地图）。

## 7. 阶段进度

| 阶段 | 内容 | 状态 |
|---|---|---|
| 1 | 架构 | ✅ 本文档 |
| 2 | 账号、数据库、RLS | ✅ 代码和本地测试已完成；真实 Supabase 验收待你提供项目 |
| 3 | 旅行管理、卡片绑定、/c/[token] 主页 | ✅ 见 [test-reports/phase-3.md](test-reports/phase-3.md) |
| 4 | 地图适配层、地点搜索 | ✅ 见 [test-reports/phase-4.md](test-reports/phase-4.md)（国内高德已接通；海外瓦片留好接口待配置样式地址） |
| 5 | 每日行程、路线、导航 | ✅ 见 [test-reports/phase-5.md](test-reports/phase-5.md)（含 GPS 自动定位、点击地图选点、高德真实路线与折线渲染） |
| 6 | 相册、分享、协作 | ✅ 见 [test-reports/phase-6-7.md](test-reports/phase-6-7.md)（相册上传/封面、旅途手记、分享链接、一次性协作邀请、公开主页） |
| 7 | 开源整理、Docker、部署测试 | ✅ 见 [test-reports/phase-6-7.md](test-reports/phase-6-7.md)（多阶段 Dockerfile、compose、健康检查、CONTRIBUTING/SECURITY/LICENSE/NFC 指南） |

## 8. 风险和待决事项

- **国内访问 Supabase 云服务**：`*.supabase.co` 在中国大陆可能较慢或不稳定。面向国内用户的公共平台建议评估自建 Supabase 或选择离用户近的区域。这个问题要在第七阶段的部署测试里实测。
- **国内服务器需要 ICP 备案**，高德商用也需要遵守其服务条款。
- **邮件送达**：公共平台需要自定义 SMTP。
- **NEXT_PUBLIC_* 变量在构建时写入代码**：Docker 镜像要在构建阶段传入这些变量（第七阶段处理）。
- **许可证**：默认采用 MIT（见根目录 `LICENSE`，项目所有者在公开发布前可按需调整）。
- **多语言**：目前界面是中文，国际化排在第七阶段之前。
