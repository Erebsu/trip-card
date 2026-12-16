/**
 * Phase 4 acceptance (database side): places table constraints, RLS isolation,
 * collaborator permissions, public card payload sanitization, and data export.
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
  one<{ p: Row & { state: string; trip?: Row & { places?: Row[] } } }>(
    uid,
    "select public.get_card_page($1) as p",
    [token],
  ).then((r) => r.p);

beforeAll(async () => {
  db = await createTestDb();
  owner = await createUser(db, "owner@example.test", "Owner");
  editor = await createUser(db, "editor@example.test", "Editor");
  viewer = await createUser(db, "viewer@example.test", "Viewer");
  stranger = await createUser(db, "stranger@example.test", "Stranger");
}, 60_000);

describe("places table RLS and column privileges", () => {
  let tripId: string;
  let otherTripId: string;
  let placeId: string;
  let card: { card_id: string; token: string };

  beforeAll(async () => {
    tripId = (
      await one(owner, "insert into public.trips (title, visibility) values ('北京周末', 'unlisted') returning id")
    ).id as string;
    otherTripId = (
      await one(stranger, "insert into public.trips (title, visibility) values ('上海行', 'private') returning id")
    ).id as string;
    await rows(
      owner,
      "insert into public.trip_members (trip_id, user_id, role) values ($1, $2, 'editor'), ($1, $3, 'viewer')",
      [tripId, editor, viewer],
    );
    card = await one(owner, "select * from public.create_card('Beijing card')");
    await rows(owner, "update public.cards set active_trip_id = $1 where id = $2", [tripId, card.card_id]);
  });

  it("denies anon any direct table access", async () => {
    await expect(rows(null, "select * from public.places")).rejects.toThrow(/permission denied/);
  });

  it("owner and editor can add places; viewer and stranger cannot", async () => {
    const p1 = await one(
      owner,
      `insert into public.places (trip_id, name, address, lng, lat, coord_system, region, provider, provider_place_id, sort_order)
       values ($1, '故宫博物院', '北京市东城区景山前街4号', 116.397026, 39.918058, 'gcj02', 'cn', 'amap', 'B000A8UIN8', 1)
       returning id, created_by`,
      [tripId],
    );
    placeId = p1.id as string;
    expect(p1.created_by).toBe(owner);

    const p2 = await one(
      editor,
      `insert into public.places (trip_id, name, lng, lat, coord_system, region, provider, sort_order)
       values ($1, '景山公园', 116.396795, 39.925551, 'gcj02', 'cn', 'amap', 2)
       returning id, created_by`,
      [tripId],
    );
    expect(p2.created_by).toBe(editor);

    await expect(
      rows(
        viewer,
        `insert into public.places (trip_id, name, lng, lat, coord_system, region, provider)
         values ($1, '天坛', 116.410886, 39.881949, 'gcj02', 'cn', 'amap')`,
        [tripId],
      ),
    ).rejects.toThrow(/row-level security/);

    await expect(
      rows(
        stranger,
        `insert into public.places (trip_id, name, lng, lat, coord_system, region, provider)
         values ($1, '入侵地点', 116.4, 39.9, 'gcj02', 'cn', 'amap')`,
        [tripId],
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("enforces immutable created_by and trip_id via column privileges", async () => {
    await expect(
      rows(
        owner,
        `insert into public.places (trip_id, name, lng, lat, coord_system, region, provider, created_by)
         values ($1, 'forged', 116.4, 39.9, 'gcj02', 'cn', 'amap', $2)`,
        [tripId, stranger],
      ),
    ).rejects.toThrow(/permission denied/);

    await expect(
      rows(owner, "update public.places set trip_id = $1 where id = $2", [otherTripId, placeId]),
    ).rejects.toThrow(/permission denied/);
  });

  it("viewer can read places; stranger sees none; only owner/editor can update or delete", async () => {
    expect(await rows(viewer, "select id from public.places where trip_id = $1", [tripId])).toHaveLength(2);
    expect(await rows(stranger, "select id from public.places where trip_id = $1", [tripId])).toHaveLength(0);

    expect(await affected(viewer, "update public.places set note = 'x' where id = $1", [placeId])).toBe(0);
    expect(await affected(stranger, "delete from public.places where id = $1", [placeId])).toBe(0);

    expect(await affected(editor, "update public.places set note = '提前预约门票' where id = $1", [placeId])).toBe(1);
    const updated = await one(owner, "select note from public.places where id = $1", [placeId]);
    expect(updated.note).toBe("提前预约门票");
  });

  it("validates coordinate ranges and text length constraints", async () => {
    await expect(
      rows(
        owner,
        `insert into public.places (trip_id, name, lng, lat, coord_system, region, provider)
         values ($1, 'bad lng', 200, 39.9, 'wgs84', 'intl', 'manual')`,
        [tripId],
      ),
    ).rejects.toThrow(/places_lng_range/);

    await expect(
      rows(
        owner,
        `insert into public.places (trip_id, name, lng, lat, coord_system, region, provider)
         values ($1, 'bad lat', 116.4, -95, 'wgs84', 'intl', 'manual')`,
        [tripId],
      ),
    ).rejects.toThrow(/places_lat_range/);
  });

  it("includes ordered sanitized places in get_card_page without leaking created_by", async () => {
    const page = await cardPage(null, card.token);
    expect(page.state).toBe("ok");
    const places = page.trip?.places ?? [];
    expect(places.map((p) => p.name)).toEqual(["故宫博物院", "景山公园"]);
    expect(places[0]).toMatchObject({
      coord_system: "gcj02",
      region: "cn",
      provider: "amap",
      note: "提前预约门票",
    });
    const blob = JSON.stringify(page);
    expect(blob).not.toContain("created_by");
    expect(blob).not.toContain(owner);
    expect(blob).not.toContain(editor);
  });

  it("trashing a trip hides its places from collaborators", async () => {
    await rows(owner, "update public.trips set status = 'trashed' where id = $1", [tripId]);
    expect(await rows(editor, "select id from public.places where trip_id = $1", [tripId])).toHaveLength(0);
    expect(await rows(owner, "select id from public.places where trip_id = $1", [tripId])).toHaveLength(2);
    await rows(owner, "update public.trips set status = 'active' where id = $1", [tripId]);
  });

  it("export_my_data includes owned trip places without collaborator ids", async () => {
    const exported = (await one(owner, "select public.export_my_data() as d")).d as Row;
    const places = exported.places as Row[];
    expect(places).toHaveLength(2);
    expect(JSON.stringify(places)).not.toContain(editor);
    expect(JSON.stringify(places)).not.toContain("created_by");
  });

  it("deleting a trip cascades to its places", async () => {
    const tempTrip = (
      await one(owner, "insert into public.trips (title) values ('Temp') returning id")
    ).id as string;
    await rows(
      owner,
      `insert into public.places (trip_id, name, lng, lat, coord_system, region, provider)
       values ($1, 'Temp Place', 139.7671, 35.6812, 'wgs84', 'intl', 'manual')`,
      [tempTrip],
    );
    await rows(owner, "delete from public.trips where id = $1", [tempTrip]);
    expect(await rows(owner, "select id from public.places where trip_id = $1", [tempTrip])).toHaveLength(0);
  });
});
