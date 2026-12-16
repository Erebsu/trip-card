# 第二阶段测试报告：账号、数据库、RLS

日期：2026-12-15 · 环境：Windows / Node 24.15 / pnpm 12.16 / PGlite 0.6.1（PostgreSQL 19.0 WASM）

## 结论

本地自动化测试全部通过（42/42）。真实 Supabase 项目（东京 ap-northeast-1，免费版）上的越权验收也全部通过（12/12），见第 5 节。

## 1. 数据库权限测试 `tests/db/rls.test.ts`（28 项，全部通过）

测试方法：把 `supabase/migrations` 里的真实迁移文件加载进 PGlite，再加一层只供测试用的 Supabase 模拟（anon、authenticated、service_role 三个角色，`auth.users`，`auth.uid()`）。然后按 Supabase/PostgREST 的方式切换角色、设置 JWT 里的用户 id，再执行 SQL。`_storage.sql` 依赖 Supabase Storage，这里没有执行。

| 验收项 | 结果 |
|---|---|
| 两个用户注册，各自自动生成 profile，且 profile 里不含邮箱 | 通过 |
| 用户 B 无法读取、修改或删除 A 的私人旅行 | 通过 |
| B 无法伪造 owner_id 来创建旅行（列权限拒绝） | 通过 |
| 匿名访问者对四张表都没有权限 | 通过 |
| 只读成员能看不能改；编辑者能改内容，但不能改可见性或所有者 | 通过 |
| 回收站里的旅行，成员看不到，拥有者可以恢复；归档的旅行仍可读 | 通过 |
| 分享链接只在 unlisted/public 时有效，撤销后立即失效 | 通过 |
| 公开接口返回的数据里没有 owner_id、邮箱或令牌哈希 | 通过 |
| 两个用户各绑定一张卡，两张卡打开不同的主页 | 通过 |
| 切换卡片关联的旅行不需要换令牌 | 通过 |
| 不能把卡绑定到别人的旅行 | 通过 |
| 挂失后卡片页面不显示内容；换码后旧链接返回 not_found | 通过 |
| 解绑后可以被他人认领，原主人的数据不会转移过去 | 通过 |
| 编辑者被移出旅行后，他绑定的卡自动显示为"无旅行" | 通过 |
| 导出数据只包含本人数据，不含令牌哈希 | 通过 |
| 删除 auth 用户后，资料、旅行、卡片都被级联删除，卡片链接失效 | 通过 |

### 变异测试（验证测试本身有效）

临时把 `trips_select` 策略改成 `using (true)`，即不再限制可见范围：有 2 个测试失败（"B 无法读取 A 的旅行"和"回收站隐藏"），恢复后全部通过。说明测试确实在检查权限，不是空过。

## 2. 单元测试 `src/lib/safe-redirect.test.ts`（14 项，全部通过）

验证登录后的 `next` 跳转参数无法被利用成开放重定向。`//evil`、`/\evil`、`https://…`、`javascript:`、控制字符和超长输入都被拒绝。

## 3. 构建与运行

| 检查 | 结果 |
|---|---|
| `pnpm typecheck` | 通过 |
| `pnpm lint` | 0 错误、0 警告 |
| `pnpm build`（不提供任何环境变量） | 通过 |
| 运行 `next start` 后请求各页面 | `/`、`/login`、`/signup`、`/forgot-password`、`/reset-password`、`/dashboard`、`/account` 返回 200；不存在的路径返回 404；未配置 Supabase 时 `/api/account/export` 和 `/auth/confirm` 返回 500，日志提示缺少环境变量，符合预期 |

## 4. 尚未测试

- 注册邮件、邮箱验证链接、找回密码邮件，这些要走完整流程。
- 头像上传，以及 Storage 的 RLS 策略（`20261215000300_storage.sql` 已在真实项目执行成功，但还没有上传测试）。
- 网页上的账号注销操作。

## 5. 真实 Supabase 验收 `pnpm verify:supabase`

日期 2026-12-15。三个迁移文件在 SQL Editor 中依次执行，均返回 Success。脚本用 Secret key 创建两个已验证的临时用户，再用 Publishable key 以普通用户身份登录，通过 Supabase 公开 API 测试，测完删除临时用户。

```
PASS  A's trip is owned by A (owner from session)
PASS  B cannot read A's private trip
PASS  B cannot update A's trip
PASS  B cannot delete A's trip
PASS  anon has no direct table access
PASS  B cannot read A's profile
PASS  B cannot bind a card to A's trip
PASS  two cards open two different trip pages
PASS  B cannot see A's cards
PASS  private trip behind a card is hidden from anon
PASS  rotating a card token kills the old URL
PASS  share link only works while unlisted

12/12 passed; test users deleted.
```
