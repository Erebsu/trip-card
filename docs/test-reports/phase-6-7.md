# 第六、七阶段测试报告：旅途相册、手记、分享协作、Docker 与开源整理

日期：2026-12-16 · 环境：Windows / Node 24.15 / Next 16.4.6（standalone 输出）

## 结论

| 检查 | 结果 |
|---|---|
| `vitest run`（全部单元测试 + PGlite 数据库 RLS 测试） | 121/121 通过（14 个测试文件） |
| `tsc --noEmit` / `eslint` | 通过，0 错误、0 警告 |
| `next build`（Turbopack 生产构建） | 通过，26/26 页面生成，`.next/standalone/server.js` 正常输出 |
| 客户端静态产物密钥泄露扫描（`.next/static` 28 个文件） | 0 泄露 |

## 1. 第六阶段：旅途相册、手记、分享与协作

### 数据库与存储桶（`20261216000300_phase6.sql`、`20261216000400_trip_media_storage.sql`）

- **`public.photos` + `trip-media` 存储桶**：
  - 存储路径采用 `<trip_id>/<uuid>.<ext>`（测试中发现若前缀含上传者 `<uid>` 会在公开卡片 JSON 中暴露协作者 UUID，已改为纯 `<trip_id>/` 前缀并由 `photos_guard` 与 Storage RLS 共同校验 `can_edit_trip`）。
  - 支持将相册中任意照片设为旅行实景封面（`trips.cover_path`），也可随时切回插画风景封面；删除照片或注销账号时同步清理 Storage 对象。
- **`public.journal_entries`**：旅途手记/随笔表，支持关联具体日程或地标，含跨旅行完整性触发器与 RLS。
- **`public.trip_invitations` 与一次性协作邀请 RPC**：
  - `create_trip_invitation`：仅拥有者可签发 7 天有效的 43 位随机令牌，数据库只保存 SHA-256 哈希，且对 `authenticated` 角色撤回了 `token_hash` 列读取权限。
  - `get_trip_invitation` / `accept_trip_invitation`：被邀请者接受后写入 `trip_members`（若已有权限则保留更高权限）并**立即销毁该一次性邀请令牌**，防止链接外泄被二次冒用。
- 更新 `app_private.trip_public_json` 与 `public.export_my_data()`，公开载荷与数据导出同步包含脱敏的照片与手记。

### 页面与交互

- **旅行工作台 `/trips/[id]`**：升级为四分区（地标 / 行程 / 相册手记 / 分享设置），支持照片上传、封面切换、手记增删改、分享链接生成与关闭、同行协作者权限切换/移除、一次性邀请链接签发与撤销。
- **分享链接页 `/s/[token]`**、**协作邀请页 `/invite/[token]`**、**公开旅行页 `/t/[id]`**、**旅行者公开主页 `/u/[username]`** 全部接通，统一复用明信片视觉组件 `PublicTripPostcard`。
- `/c/:token`、`/s/:token`、`/invite/:token` 统一配置 `Referrer-Policy: no-referrer`、`X-Robots-Tag: noindex, nofollow` 与 `Cache-Control: private, no-store`。

## 2. 第七阶段：Docker 容器化与开源整理

- **容器化部署**：新增多阶段 [Dockerfile](../../Dockerfile)（`node:24-alpine`，构建期通过 `ARG` 注入 `NEXT_PUBLIC_*`，运行期以非 root 用户 `nextjs` 运行 standalone 服务，绝不把服务端密钥烤入镜像层）、[docker-compose.yml](../../docker-compose.yml)、[.dockerignore](../../.dockerignore)（排除 `.env*`）与健康检查接口 `/api/health`。
- **开源规范文档**：新增 [CONTRIBUTING.md](../../CONTRIBUTING.md)、[SECURITY.md](../../SECURITY.md)、[LICENSE](../../LICENSE)（MIT）以及硬件/写卡完整指南 [docs/nfc-guide.md](../nfc-guide.md)。
