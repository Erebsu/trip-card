# 第四阶段测试报告：地图适配层、地点搜索与旅行地图

日期：2026-12-16 · 环境：Windows / Node 24.15 / Next 16.4.6 / 高德 JS API 2.0 + Web 服务 API

## 结论

| 检查 | 结果 |
|---|---|
| `vitest run`（全部单元测试 + PGlite 数据库测试） | 100/100 通过（新增 24 项） |
| `tsc --noEmit` / `eslint` | 通过，0 错误、0 警告 |
| `next build`（Turbopack 生产构建） | 通过，19/19 页面壳生成，`/api/amap/service/[...path]` 与 `/api/maps/search` 均已注册 |
| 客户端静态产物密钥泄露扫描（`.next/static` 23 个文件） | 0 泄露（`AMAP_JS_SECURITY_CODE`、`AMAP_WEB_SERVICE_KEY`、`SUPABASE_SECRET_KEY` 均未出现在前端产物中） |
| 高德 Web 服务 API 实测（搜索“故宫博物院”，城市“北京”） | `status: "1"`, `info: "OK"`，返回 2 条规范化 POI |

## 1. 实现内容

### 数据库与权限（`supabase/migrations/20261216000100_places.sql`）

- 新增枚举 `coord_system`（`wgs84` / `gcj02`）、`map_region`（`cn` / `intl`）与表 `public.places`（含坐标范围、文本长度、排序范围 `CHECK` 约束）。
- 启用 RLS 并按列授权：匿名用户无表权限；拥有者和可编辑协作者可增删改地点，只读成员仅可读，无关用户完全隔离；`trip_id` 与 `created_by` 不在 `UPDATE` 授权列中，客户端无法篡改归属或跨旅行移动地点。
- 更新 `app_private.trip_public_json`：公开卡片页/分享页载荷自动附带按 `sort_order, created_at` 排序的脱敏 `places` 列表（不包含 `created_by`）。
- 更新 `public.export_my_data()`：个人数据导出包含自有旅行的地点记录（剔除 `created_by`）。

### 坐标转换与地图适配层（`src/lib/maps/`）

- `coords.ts`：WGS84 ↔ GCJ-02 转换（逆变换使用定点迭代，中国大陆 5 个控制点往返误差 < 1 厘米；海外坐标保持不变）、统一转换入口 `toCoordSystem`、大圆距离计算与地区识别。
- `types.ts`：统一适配器接口 `PlaceSearchProvider`、`GeocodingProvider`、`RoutingProvider`（第五阶段预留）、`NavigationProvider`；外部导航链接生成 `buildNavigationLinks`（高德使用 GCJ-02，Apple / Google 地图使用 WGS84）。
- `amap-server.ts` / `providers.server.ts`：高德 Web 服务地点搜索与正/逆地理编码适配器（处理高德空数组字段、直辖市地址去重、超时控制）。
- `places.ts`：地点增删改排序的 zod 校验规则（与数据库约束一致）。

### 服务端代理与搜索接口

- `/api/amap/service/[...path]`：高德 JS API 2.0 安全密钥代理。校验路径白名单（仅 `v3` / `v4` / `v5`，禁止路径穿越）与请求中的 `key`，在服务端追加 `jscode` 后转发至 `restapi.amap.com`，浏览器全程接触不到 `AMAP_JS_SECURITY_CODE`。
- `/api/maps/search`：登录鉴权后的服务端地点搜索接口，防止匿名流量消耗部署者的高德 Web 服务配额。

### 页面与组件

- `src/components/map/`：高德 JS API 2.0 按需加载器（自动配置 `window._AMapSecurityConfig.serviceHost`）、高德地图渲染器（绘制前统一转换到 GCJ-02、编号标注点、选中高亮与联动定位、自动缩放视野）、地区自适应 `<TripMap />`（支持混合国内/海外视图切换，未配置海外瓦片时优雅降级）。
- `/trips/[id]`：新增“地图与地点”区块，支持高德搜索添加、手动输入坐标（国内/海外）、编辑名称与备注、上下调整顺序、删除、以及一键打开手机地图导航。
- `/c/[token]`：旅行存在地点时，NFC 卡片主页自动展示只读旅行地图与地点列表，支持点选定位和外链导航（不泄露卡片 URL）。

## 2. 新增测试

- `tests/db/places.test.ts`（9 项）：匿名拒绝、拥有者/编辑者/只读/无关用户隔离、`created_by` 与 `trip_id` 不可篡改、坐标范围校验、`get_card_page` 返回有序脱敏地点、回收站对协作者隐藏地点、`export_my_data` 导出校验、删除旅行级联删除地点。
- `src/lib/maps/coords.test.ts`（5 项）：北京/上海/广州/成都/深圳 5 个控制点参考值与偏移校验、双向往返误差 < 0.01m、东京/伦敦/纽约/悉尼不变、`toCoordSystem` 恒等与混用转换。
- `src/lib/maps/places.test.ts`（6 项）：地点表单校验、高德/Apple/Google 导航链接坐标系校验、默认地区选择。
- `src/lib/maps/amap-server.test.ts`（4 项）：高德坐标解析、空数组字段规范化与直辖市地址去重、安全代理路径白名单与防穿越校验。

## 3. 测试中发现并修复的问题

1. **Next.js App Router 私有目录规则**：最初将代理路由建在 `src/app/api/amap/_AMapService/[...path]/route.ts`，但 App Router 会将 `_` 开头的目录视为私有目录而不注册路由。在 `next build` 路由表中发现缺失后，改为 `src/app/api/amap/service/[...path]/route.ts` 并同步更新 `serviceHost`，重新构建确认路由正常注册。
2. **Turbopack 在 Windows 受限沙箱中的子进程 IPC**：`next build` 启动的 Tailwind Turbopack loader 子进程需要连接本机 `127.0.0.1` 随机端口；在常规本机终端（或允许回环端口的环境）下构建完全正常（1.58 秒编译完成）。

## 4. 待你在真实环境完成的一步

- 在 Supabase Dashboard → **SQL Editor** 中执行新增的迁移文件 `supabase/migrations/20261216000100_places.sql`，然后重启 `pnpm dev`，即可在网页和手机碰卡页面体验地图与地点功能。
- 海外矢量瓦片（MapLibre + `NEXT_PUBLIC_MAP_STYLE_URL`）与海外搜索提供方保留了独立适配层接口，后续配置样式地址即可接入。
