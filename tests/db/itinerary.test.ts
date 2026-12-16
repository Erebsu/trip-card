/**
 * Phase 5 acceptance (database side): trip_days, itinerary_items, trip_routes
 * RLS isolation, cross-trip guard triggers, constraints, public card JSON, and export.
 */
import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { asUser, createTestDb, createUser } from "./harness";

let db: PGlite;
let owner: string;
let editor: string;
let viewer: string;
let stranger: string;

type Row = Record<string, unknown>;
const rows = (uid: string | null, sql: string, params: unknown[] = []) =>
  asUser(db, uid, async (tx) => (await tx.query<Row>(sql, params)).rows);
const affected = (uid: string | null, sql: string, params: unknown[] = []) =>
  asUser(db, uid, async (tx) => (await tx.query<Row>(sql, params)).affectedRows ?? 0);
const one = async <T = Row>(uid: string | null, sql: string, params: unknown[] = []) =>
  (await rows(uid, sql, params))[0] as T;

const cardPage = (uid: string | null, token: string) =>
  one<{ p: Row & { state: string; trip?: Row & { days?: Row[]; routes?: Row[] } } }>(
    uid,
    "select public.get_card_page($1) as p",
    [token],
  ).then((r) => r.p);

beforeAll(async () => {
  db = await createTestDb();
  owner = await createUser(db, "owner5@example.test", "Owner");
  editor = await createUser(db, "editor5@example.test", "Editor");
  viewer = await createUser(db, "viewer5@example.test", "Viewer");
  stranger = await createUser(db, "stranger5@example.test", "Stranger");
}, 60_000);

describe("trip_days, itinerary_items, and trip_routes RLS", () => {
  let tripId: string;
  let otherTripId: string;
  let placeA: string;
  let placeB: string;
  let otherPlace: string;
  let day1: string;
  let card: { card_id: string; token: string };

  beforeAll(async () => {
    tripId = (
      await one(owner, "insert into public.trips (title, visibility) values ('北京两日', 'unlisted') returning id")
    ).id as string;
    otherTripId = (
      await one(owner, "insert into public.trips (title, visibility) values ('上海一日', 'private') returning id")
    ).id as string;

    await rows(
      owner,
      "insert into public.trip_members (trip_id, user_id, role) values ($1, $2, 'editor'), ($1, $3, 'viewer')",
      [tripId, editor, viewer],
    );

    placeA = (
      await one(
        owner,
        `insert into public.places (trip_id, name, lng, lat, coord_system, region, provider, sort_order)
         values ($1, '故宫博物院', 116.397026, 39.918058, 'gcj02', 'cn', 'amap', 0) returning id`,
        [tripId],
      )
    ).id as string;
    placeB = (
      await one(
        owner,
        `insert into public.places (trip_id, name, lng, lat, coord_system, region, provider, sort_order)
         values ($1, '景山公园', 116.396795, 39.925551, 'gcj02', 'cn', 'amap', 1) returning id`,
        [tripId],
      )
    ).id as string;
    otherPlace = (
      await one(
        owner,
        `insert into public.places (trip_id, name, lng, lat, coord_system, region, provider, sort_order)
         values ($1, '外滩', 121.490317, 31.241701, 'gcj02', 'cn', 'amap', 0) returning id`,
        [otherTripId],
      )
    ).id as string;

    card = await one(owner, "select * from public.create_card('Beijing Itinerary Card')");
    await rows(owner, "update public.cards set active_trip_id = $1 where id = $2", [tripId, card.card_id]);
  });

  it("denies anon direct table access to all phase 5 tables", async () => {
    for (const table of ["trip_days", "itinerary_items", "trip_routes"]) {
      await expect(rows(null, `select * from public.${table}`)).rejects.toThrow(/permission denied/);
    }
  });

  it("allows owner/editor to manage days and items; blocks viewer and stranger", async () => {
    day1 = (
      await one(
        owner,
        "insert into public.trip_days (trip_id, day_index, trip_date, title) values ($1, 1, '2026-05-01', '中轴线') returning id",
        [tripId],
      )
    ).id as string;

    await rows(
      editor,
      `insert into public.itinerary_items (trip_id, day_id, place_id, title, start_time, duration_minutes, sort_order)
       values ($1, $2, $3, '参观故宫', '09:00', 180, 0),
              ($1, $2, $4, '登景山看全景', '14:00', 90, 1)`,
      [tripId, day1, placeA, placeB],
    );

    expect(await rows(viewer, "select id from public.trip_days where trip_id = $1", [tripId])).toHaveLength(1);
    expect(await rows(viewer, "select id from public.itinerary_items where trip_id = $1", [tripId])).toHaveLength(2);
    expect(await rows(stranger, "select id from public.trip_days where trip_id = $1", [tripId])).toHaveLength(0);

    await expect(
      rows(viewer, "insert into public.trip_days (trip_id, day_index) values ($1, 2)", [tripId]),
    ).rejects.toThrow(/row-level security/);
    expect(await affected(stranger, "delete from public.trip_days where id = $1", [day1])).toBe(0);
  });

  it("blocks cross-trip day/place references and invalid time/route values", async () => {
    await expect(
      rows(
        owner,
        `insert into public.itinerary_items (trip_id, day_id, place_id, title)
         values ($1, $2, $3, 'cross trip')`,
        [tripId, day1, otherPlace],
      ),
    ).rejects.toThrow(/place does not belong to trip/);

    await expect(
      rows(
        owner,
        `insert into public.itinerary_items (trip_id, day_id, title, start_time)
         values ($1, $2, 'bad time', '25:99')`,
        [tripId, day1],
      ),
    ).rejects.toThrow(/itinerary_items_start_time_fmt/);

    await expect(
      rows(
        owner,
        `insert into public.trip_routes
         (trip_id, day_id, from_place_id, to_place_id, mode, provider, distance_meters, duration_seconds, polyline, coord_system)
         values ($1, $2, $3, $4, 'walking', 'amap', 1200, 900, '[]'::jsonb, 'gcj02')`,
        [tripId, day1, placeA, otherPlace],
      ),
    ).rejects.toThrow(/route endpoints must belong to trip/);

    await expect(
      rows(
        owner,
        `insert into public.trip_routes
         (trip_id, day_id, from_place_id, to_place_id, mode, provider, distance_meters, duration_seconds, polyline, coord_system)
         values ($1, $2, $3, $4, 'walking', 'amap', 0, 900, '[]'::jsonb, 'gcj02')`,
        [tripId, day1, placeA, placeB],
      ),
    ).rejects.toThrow(/trip_routes_positive_distance/);
  });

  it("saves real route segments and exposes days, items, and routes in get_card_page", async () => {
    await rows(
      editor,
      `insert into public.trip_routes
       (trip_id, day_id, from_place_id, to_place_id, mode, provider, distance_meters, duration_seconds, polyline, coord_system)
       values ($1, $2, $3, $4, 'walking', 'amap', 1350, 1080, '[[116.397026,39.918058],[116.396795,39.925551]]'::jsonb, 'gcj02')`,
      [tripId, day1, placeA, placeB],
    );

    const page = await cardPage(null, card.token);
    expect(page.state).toBe("ok");
    const days = page.trip?.days ?? [];
    expect(days).toHaveLength(1);
    expect(days[0]).toMatchObject({ day_index: 1, title: "中轴线" });
    expect((days[0].items as Row[]).map((i) => i.title)).toEqual(["参观故宫", "登景山看全景"]);

    const routes = page.trip?.routes ?? [];
    expect(routes).toHaveLength(1);
    expect(routes[0]).toMatchObject({
      mode: "walking",
      provider: "amap",
      distance_meters: 1350,
      duration_seconds: 1080,
      coord_system: "gcj02",
    });
  });

  it("prevents moving days/items/routes across trips via column privileges", async () => {
    await expect(
      rows(owner, "update public.trip_days set trip_id = $1 where id = $2", [otherTripId, day1]),
    ).rejects.toThrow(/permission denied/);
  });

  it("includes days, items, and routes in export_my_data", async () => {
    const exported = (await one(owner, "select public.export_my_data() as d")).d as Row;
    expect(exported.trip_days as Row[]).toHaveLength(1);
    expect(exported.itinerary_items as Row[]).toHaveLength(2);
    expect(exported.trip_routes as Row[]).toHaveLength(1);
  });
});
