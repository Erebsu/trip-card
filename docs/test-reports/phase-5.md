# 第五阶段测试报告：每日行程、真实路线、自动定位与导航

日期：2026-12-16 · 环境：Windows / Node 24.15 / Next 16.4.6 / 高德 JS API 2.0 + Web 服务 API

## 结论

| 检查 | 结果 |
|---|---|
| `vitest run`（全部单元测试 + PGlite 数据库测试） | 112/112 通过（新增 12 项） |
| `tsc --noEmit` / `eslint` | 通过，0 错误、0 警告 |
| `next build`（Turbopack 生产构建） | 通过，20/20 页面壳生成，新增 `/api/maps/regeo` 已注册 |
| 客户端静态产物密钥泄露扫描（`.next/static` 24 个文件） | 0 泄露 |
| 高德逆地理编码实测（故宫坐标） | `status: "1"`，返回地标“故宫博物院-保和殿”及完整地址 |
| 高德步行路线实测（故宫 → 景山公园） | `status: "1"`，1489 米 · 1191 秒 · 14 段折线 |

## 1. 实现内容

### 数据库与权限（`supabase/migrations/20261216000200_itinerary.sql`）

- 新增 `route_mode` 枚举（`driving` / `walking` / `cycling` / `transit`）与三张表：`public.trip_days`、`public.itinerary_items`、`public.trip_routes`。
- 启用 RLS 与按列授权：匿名用户无表权限；拥有者和可编辑协作者可增删改，只读成员仅可读，无关用户完全隔离；`trip_id` 在 `UPDATE` 上不可修改。
- 新增跨旅行完整性触发器 `itinerary_items_guard` 与 `trip_routes_guard`，在数据库层强制 `day_id`、`place_id`、`from_place_id`、`to_place_id` 必须属于同一段旅行。
- `trip_routes` 强制 `distance_meters > 0`、`duration_seconds > 0` 且记录 `provider`，只保存路线服务返回的真实结果，不存估算值。
- 更新 `app_private.trip_public_json` 与 `public.export_my_data()`，公开卡片页与数据导出同步包含每日行程与已保存路线。

### 自动定位与点击地图选点

- 新增鉴权接口 `/api/maps/regeo`：接收 `wgs84` 或 `gcj02` 坐标，国内自动转换到 GCJ-02 并调用高德逆地理编码（`extensions=all`），提取周边地标名称与地址；海外或未配置 Key 时平滑降级返回坐标。
- 旅行详情页“添加地点”新增“自动定位 / 点图”标签：
  - **获取当前定位**：调用浏览器 Geolocation API 获取 WGS84 坐标并自动识别地名，一键添加。对非安全上下文（局域网 HTTP）给出明确提示。
  - **点击地图选点**：在地图上点击任意位置即自动识别地名与地址并预览落点，一键添加到旅行（局域网 HTTP 下也可直接使用）。

### 每日行程、真实路线规划与导航

- `AmapRoutingProvider`（`src/lib/maps/amap-server.ts`）：支持高德驾车、步行、骑行（v4）、公交/地铁（无城市参数时自动逆地理获取出发城市）四种真实路线查询，折线均匀采样保存。
- `src/app/trips/itinerary-actions.ts`：添加/编辑/删除天数（删除后自动重排天数序号）、添加/排序/删除行程项、服务端查询并保存真实路线（`fetchTripRoute`）。拿不到路线时明确提示，绝不伪造估值。
- `AmapRenderer` 支持在地图上绘制已保存的真实路线折线（步行虚线、公交绿色、驾车/骑行陶土红）。
- 旅行详情页（`/trips/[id]`）与 NFC 卡片主页（`/c/[token]`）均支持展示每日行程、真实距离与耗时、以及按对应坐标系生成的起点→终点外部手机导航链接（高德 / Apple 地图 / Google 地图）。

## 2. 新增测试

- `tests/db/itinerary.test.ts`（6 项）：匿名拒绝、拥有者/编辑者/只读/无关用户隔离、跨旅行 `place_id` / `from_place_id` 注入拦截、时间格式与正数距离约束、`get_card_page` 返回有序 `days` / `items` / `routes`、`trip_id` 不可篡改、`export_my_data` 完整导出。
- `src/lib/itinerary.test.ts`（5 项）：天数/行程/路线表单校验、相同起终点拦截、日期递增计算、距离/耗时格式化、A→B 外部导航链接坐标系验证。
- `src/lib/maps/amap-server.test.ts`（+1 项）：高德折线解析、接缝去重与保留端点的采样测试。

## 3. 待你在真实环境完成的一步

- 在 Supabase Dashboard → **SQL Editor** 中依次确认已执行：
  1. `supabase/migrations/20261216000100_places.sql`（第四阶段，如尚未执行）
  2. `supabase/migrations/20261216000200_itinerary.sql`（第五阶段）
- 重启 `pnpm dev` 即可体验自动定位、点图选点、每日行程与真实路线规划。
