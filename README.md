# Trip Card

开源的 NFC 旅行卡片与旅行规划平台。手机碰一下卡片，打开对应的旅行主页；换一段旅行不需要重写卡片。

> 状态：第一至第七阶段已全部完成（架构；账号、数据库、RLS；旅行与卡片管理、卡片主页 `/c/<token>`；地图适配层、高德搜索/定位/点图/建筑图标点亮；每日行程、真实路线与导航；旅途相册、手记、分享链接 `/s/<token>`、一次性协作邀请 `/invite/<token>`、公开主页 `/u/<username>`；Docker 部署与开源文档）。见 [docs/architecture.md](docs/architecture.md) 与 [docs/nfc-guide.md](docs/nfc-guide.md)。

## 技术栈

Next.js 16（App Router，Cache Components）· TypeScript · Tailwind CSS 4 · Supabase（Auth / PostgreSQL / Storage）· 高德 JS API 2.0 / Web 服务（经适配层与服务端代理接入，海外底图预留 MapLibre 接口）· Vitest + PGlite（数据库权限测试）。

## 本地开发

需要 Node.js 20.9+ 和 pnpm。

```bash
pnpm install
cp .env.example .env.local     # 然后填入你自己的 Supabase 项目信息
pnpm dev                       # http://localhost:3000
```

### 1. 创建 Supabase 项目

1. 在 supabase.com 新建项目（或自建 Supabase）。
2. 按文件名顺序执行 `supabase/migrations/` 下的 SQL：
   - 用 Supabase CLI：`supabase link --project-ref <ref>`，然后 `supabase db push`；
   - 或在 Dashboard → SQL Editor 里依次粘贴执行。
3. Project Settings → API Keys：把 URL、Publishable key、Secret key 填进 `.env.local`。**Secret key 只放服务器端，永远不要提交。**

### 2. 配置 Auth

Dashboard → Authentication：

- **URL Configuration**：Site URL 设为 `NEXT_PUBLIC_SITE_URL`；Redirect URLs 加上 `<站点>/auth/confirm`。
- **Email Templates**（推荐，换设备打开邮件也能验证）：
  - Confirm signup 的链接改为
    `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email&next=/dashboard`
  - Reset password 的链接改为
    `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/reset-password`
- 公共平台上线前请配置自定义 SMTP；Supabase 自带的邮件服务有很低的发送频率限制。

## 测试

```bash
pnpm test               # 全部单元测试 + 数据库 RLS 测试（PGlite，无需 Docker、无需联网）
pnpm verify:supabase    # 连接 .env.local 中的真实 Supabase 项目做越权测试（会创建并删除两个临时用户）
pnpm e2e [网址]         # 先启动网站，再用无头 Chrome 走一遍旅行/卡片全流程（默认 http://localhost:3000，同样会创建并删除临时用户）
pnpm typecheck && pnpm lint && pnpm build
```

数据库测试直接执行 `supabase/migrations/` 里的真实迁移文件，在内存 PostgreSQL 中切换 `anon` / `authenticated` 角色和 JWT 用户，验证权限由数据库强制，而不是由前端隐藏按钮实现。

## 安全约定

- 所有表启用 RLS，并按列授予权限；匿名访问者没有任何表权限，公开页面只通过返回固定字段的数据库函数读取。
- NFC 卡只存 `https://<站点>/c/<随机令牌>`；数据库只保存令牌的 SHA-256。不使用 NFC UID 作为凭据。
- 地图、Supabase 等所有密钥由部署者自行配置，仓库内不包含任何真实密钥。

## 写入 NFC 卡（NTAG I2C Plus 等 NFC Forum Type 2 标签）

> 完整写卡、零配置预制待认领卡、Web NFC 一键写卡、裸片首次格式化与多系统碰卡指南，见 **[docs/nfc-guide.md](docs/nfc-guide.md)**。

在“卡片”页面创建卡片，会得到一条**只显示一次**的链接（数据库只存它的 SHA-256）。在 Android Chrome + HTTPS 下可直接点“贴卡一键写入”；其余环境用 NXP TagWriter / NFC Tools：写 → 新数据集 → 链接，粘贴链接，贴卡写入，再读一次核对。**不要锁定卡片**（锁定不可逆）。链接丢了就在卡片管理里“换码”，重写即可。

卡片链接的域名来自 `NEXT_PUBLIC_SITE_URL`。指向 `localhost` 的链接手机打不开，网站会在显示链接时提醒你。

### 写卡报“编码错误”/“存储失败”：芯片还没格式化为 NDEF

新焊的芯片可能没有写入 Capability Container（CC），手机读到的是 `NdefFormatable`。NFC Tools 会报“编码错误”，TagWriter 会显示“使用前对卡片进行格式化”“未检测到NDEF”，写入时报“存储失败”。这和网站生成的链接无关。

解决（Trip Card 01 A 版 NT3H2211 实测有效）：

1. NXP TagWriter → **清除标签** → **擦写并格式化为NDEF**，贴卡不动。
2. 如果要求输入以字节为单位的大小，填 `872`（NTAG I2C plus 1k 的标准容量，全部在第一个扇区内，兼容性最好；一条卡片链接只占约 70 字节）。不要填超过芯片实际容量的数。
3. 再用 TagWriter **读取**，应显示“NFC Forum Type 2 标签”，内容为“空白”。
4. 写入 → 新数据集 → 链接：URI 类型选 `http://` 或 `https://`，输入框只填后半段，避免前缀重复。写入选项只勾“确认覆盖”，不要勾“添加启动应用”（会写入 Android 应用记录），也不要“配置镜像选项”、写保护或密码。

> CC 一般只能写一次，格式化前请确认芯片型号。不要使用“锁定标签”，锁定不可逆。

### 用手机在局域网里临时测试

1. 查电脑在 Wi‑Fi 下的 IP（Windows：`ipconfig` 里“无线局域网适配器 WLAN”的 IPv4，例如 `192.168.1.20`；注意别选 VPN/虚拟网卡的地址）。
2. `.env.local` 里设 `NEXT_PUBLIC_SITE_URL=http://192.168.1.20:3000`；用 `pnpm dev` 时再加 `DEV_ALLOWED_ORIGINS=192.168.1.20`。
3. 重启网站（`pnpm build && pnpm start` 时 `NEXT_PUBLIC_*` 在构建时写入，要重新 build）。Windows 防火墙第一次会询问，允许“专用网络”。
4. 手机连同一个 Wi‑Fi，先在手机浏览器打开 `http://192.168.1.20:3000` 确认能访问。
5. 创建卡片（或对已有卡片“换码”），把新链接写进卡。正式上线换域名后，再换码重写一次。

## Docker 部署

`NEXT_PUBLIC_*` 变量在构建阶段写入前端产物，其余服务端密钥（`SUPABASE_SECRET_KEY`、`AMAP_JS_SECURITY_CODE`、`AMAP_WEB_SERVICE_KEY` 等）仅在容器运行时通过环境变量注入，不会写入镜像层：

```bash
cp .env.example .env           # 填入正式域名（HTTPS）、Supabase 与地图配置
docker compose up -d --build   # 默认监听 3000 端口，健康检查 /api/health
```

## 许可证

MIT（见 [LICENSE](LICENSE)；公开发布前可按需调整）。

## 参与贡献与安全反馈

见 [CONTRIBUTING.md](CONTRIBUTING.md) 与 [SECURITY.md](SECURITY.md)。
