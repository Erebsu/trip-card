# 安全策略（Security Policy）

## 核心安全设计

Trip Card 在设计上遵循以下安全边界：

1. **物理 NFC 卡片不存身份凭据**：卡片 NDEF 仅存一条 ~244 位强随机令牌 URL（`https://<site>/c/<token>`），不使用芯片 UID 鉴权；数据库只存令牌的 SHA-256 摘要，丢失卡片可随时在后台挂失或换码作废。
2. **数据库层强制多租户隔离**：所有业务表启用 PostgreSQL Row Level Security（RLS）并实行列级最小权限授予；匿名访客对业务表零直接访问权限。
3. **服务端密钥零前端暴露**：`SUPABASE_SECRET_KEY`、`AMAP_JS_SECURITY_CODE`、`AMAP_WEB_SERVICE_KEY` 等密钥仅在服务端使用；高德 JS API 2.0 安全密钥通过同源服务端代理 `/api/amap/service/[...path]` 注入。
4. **持票链接防泄漏**：`/c/*`、`/s/*`、`/invite/*` 全部设置 `Referrer-Policy: no-referrer`、`X-Robots-Tag: noindex, nofollow` 与 `Cache-Control: private, no-store`，所有外链均带 `rel="noopener noreferrer"`。

## 报告安全漏洞

如果你发现了越权访问、RLS 绕过、令牌泄漏、路径穿越或密钥暴露等安全隐患：

- **请勿在公开 Issue 中直接披露可利用的漏洞细节**；
- 请通过仓库的 **GitHub Security Advisories（Report a vulnerability）** 或项目维护者的私密联系方式提交复现步骤；
- 报告中请勿包含任何真实部署环境的密钥或真实用户隐私数据。

我们会在确认问题后第一时间评估修复并发布补丁。
