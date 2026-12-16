# 参与贡献（Contributing to Trip Card）

感谢你关注并参与 Trip Card 开源项目！在提交 Issue 或 Pull Request 之前，请先阅读以下开发规范与安全准则。

## 1. 本地开发环境

- **Node.js**：20.9+（推荐 Node 22 / 24 LTS）
- **包管理器**：`pnpm`（启用 Corepack：`corepack enable`）

```bash
pnpm install
cp .env.example .env.local   # 填入你自己的 Supabase 与可选的高德地图 Key
pnpm dev
```

> **离线数据库权限测试无需联网或 Docker**：本项目使用内存版 PostgreSQL（PGlite）直接加载 `supabase/migrations/` 下的真实 SQL 迁移并模拟 PostgREST 角色切换，直接运行 `pnpm test` 即可完成全部单元测试和 RLS 权限验证。

## 2. 核心架构与安全红线（所有 PR 必须满足）

1. **绝不硬编码任何密钥或私有配置**：
   - 严禁在代码、测试、配置文件、提交信息中出现任何真实的 Supabase Key、高德 Key、安全密钥或个人域名/IP。
   - 仅属于服务端的密钥（`SUPABASE_SECRET_KEY`、`AMAP_JS_SECURITY_CODE`、`AMAP_WEB_SERVICE_KEY`、`ROUTING_API_KEY`）只能放在标注了 `import "server-only"` 的模块或 Route Handlers 中。
2. **权限由数据库强制执行（RLS + 按列授权）**：
   - 新增任何表时，必须在迁移文件中启用 `enable row level security`，先 `revoke all ... from anon, authenticated`，再按最小必需列 `grant insert (...)` / `grant update (...)`。
   - 匿名用户（`anon`）不得拥有任何表的直接读写权限；公开页面（`/c/[token]`、`/s/[token]`、`/t/[id]`、`/u/[username]`）只能通过返回固定脱敏 JSON 结构的 `SECURITY DEFINER` 函数读取数据，且载荷中绝不能包含任何用户的 UUID、邮箱或令牌哈希。
   - 卡片链接、分享链接、协作邀请链接中的随机令牌在数据库中只能保存 SHA-256 哈希，且对应路由必须带有 `Referrer-Policy: no-referrer` 与 `X-Robots-Tag: noindex, nofollow`。
   - 每一个新增的表或 RPC 都必须在 `tests/db/` 中补充正反两面的越权测试（拥有者 / 编辑者 / 只读成员 / 无关登录用户 / 匿名访客）。
3. **地图与坐标系规范**：
   - 每个地点都必须保留原始坐标与 `coord_system`（`wgs84` / `gcj02`）。
   - 绘制到地图或生成外部导航链接前，必须通过 `toCoordSystem(...)` 显式转换到目标坐标系，禁止在同一底图上混画不同坐标系的坐标。
   - 路线规划只展示和保存服务实际返回的距离与耗时，拿不到路线时明确提示并提供手机地图外链导航，绝不展示估算值。

## 3. 提交前自检清单

```bash
pnpm test          # 所有单元测试 + PGlite 数据库 RLS 测试通过
pnpm typecheck     # TypeScript 0 错误
pnpm lint          # ESLint 0 错误、0 警告
pnpm build         # Next.js 生产构建通过
```

## 4. 硬件与写卡文档

如果你在改进实体 NFC 卡片体验或补充兼容芯片测试记录，请同步更新 [docs/nfc-guide.md](docs/nfc-guide.md)。
