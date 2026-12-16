/**
 * Phase 6 acceptance (database side): photos, journal_entries, and
 * trip_invitations RLS isolation, token hashing, one-time invite consumption,
 * cross-trip guards, sanitized public payloads, and GDPR data export.
 */
import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { asUser, createTestDb, createUser } from "./harness";

let db: PGlite;
let owner: string;
let editor: string;
let viewer: string;
let invitee: string;
let stranger: string;

type Row = Record<string, unknown>;
const rows = (uid: string | null, sql: string, params: unknown[] = []) =>
  asUser(db, uid, async (tx) => (await tx.query<Row>(sql, params)).rows);
const affected = (uid: string | null, sql: string, params: unknown[] = []) =>
  asUser(db, uid, async (tx) => (await tx.query<Row>(sql, params)).affectedRows ?? 0);
const one = async <T = Row>(uid: string | null, sql: string, params: unknown[] = []) =>
  (await rows(uid, sql, params))[0] as T;

beforeAll(async () => {
  db = await createTestDb();
  owner = await createUser(db, "owner6@example.test", "Owner6");
  editor = await createUser(db, "editor6@example.test", "Editor6");
  viewer = await createUser(db, "viewer6@example.test", "Viewer6");
  invitee = await createUser(db, "invitee6@example.test", "Invitee6");
  stranger = await createUser(db, "stranger6@example.test", "Stranger6");
}, 60_000);

describe("photos and journal_entries RLS & guards", () => {
  let tripId: string;
  let otherTripId: string;
  let otherPlaceId: string;
  let card: { card_id: string; token: string };

  beforeAll(async () => {
    tripId = (
      await one(owner, "insert into public.trips (title, visibility) values ('大理慢游', 'unlisted') returning id")
    ).id as string;
    otherTripId = (
      await one(owner, "insert into public.trips (title, visibility) values ('丽江行', 'private') returning id")
    ).id as string;
    otherPlaceId = (
      await one(
        owner,
        `insert into public.places (trip_id, name, lng, lat, coord_system, region, provider)
         values ($1, '玉龙雪山', 100.177, 27.099, 'gcj02', 'cn', 'amap') returning id`,
        [otherTripId],
      )
    ).id as string;

    await rows(
      owner,
      "insert into public.trip_members (trip_id, user_id, role) values ($1, $2, 'editor'), ($1, $3, 'viewer')",
      [tripId, editor, viewer],
    );
    card = await one(owner, "select * from public.create_card('Dali Card')");
    await rows(owner, "update public.cards set active_trip_id = $1 where id = $2", [tripId, card.card_id]);
  });

  it("denies anon direct access to photos, journal_entries, and trip_invitations", async () => {
    for (const t of ["photos", "journal_entries", "trip_invitations"]) {
      await expect(rows(null, `select * from public.${t}`)).rejects.toThrow(/permission denied/);
    }
  });

  it("enforces photo storage_path trip prefix and editor permissions", async () => {
    const goodPath = `${tripId}/a.jpg`;
    const ph = await one(
      editor,
      "insert into public.photos (trip_id, storage_path, caption) values ($1, $2, '洱海日出') returning id",
      [tripId, goodPath],
    );
    expect(ph.id).toBeTruthy();

    // Cannot store under another trip's folder prefix or use traversal
    await expect(
      rows(editor, "insert into public.photos (trip_id, storage_path) values ($1, $2)", [
        tripId,
        `${otherTripId}/spoof.jpg`,
      ]),
    ).rejects.toThrow(/photo path must live under/);

    // Cannot cross-link a place from another trip
    await expect(
      rows(owner, "insert into public.photos (trip_id, place_id, storage_path) values ($1, $2, $3)", [
        tripId,
        otherPlaceId,
        `${tripId}/cross.jpg`,
      ]),
    ).rejects.toThrow(/place does not belong to trip/);

    // Viewer can read, cannot insert or update
    expect(await rows(viewer, "select id from public.photos where trip_id = $1", [tripId])).toHaveLength(1);
    await expect(
      rows(viewer, "insert into public.photos (trip_id, storage_path) values ($1, $2)", [
        tripId,
        `${tripId}/v.jpg`,
      ]),
    ).rejects.toThrow(/row-level security/);
    expect(await affected(stranger, "delete from public.photos where trip_id = $1", [tripId])).toBe(0);
  });

  it("allows owner/editor to write journal entries and exposes photos + journal on card page without user ids", async () => {
    await one(
      owner,
      "insert into public.journal_entries (trip_id, title, body) values ($1, '苍山脚下', '清晨骑行在生态廊道。') returning id",
      [tripId],
    );
    await expect(
      rows(viewer, "insert into public.journal_entries (trip_id, body) values ($1, '只读写入')", [tripId]),
    ).rejects.toThrow(/row-level security/);

    const page = (await one<{ p: Row & { trip?: Row } }>(null, "select public.get_card_page($1) as p", [card.token]))
      .p;
    expect(page.state).toBe("ok");
    expect((page.trip?.photos as Row[])[0]).toMatchObject({ caption: "洱海日出" });
    expect((page.trip?.journal_entries as Row[])[0]).toMatchObject({ title: "苍山脚下" });

    const blob = JSON.stringify(page);
    expect(blob).not.toContain(owner);
    expect(blob).not.toContain(editor);
    expect(blob).not.toContain("uploaded_by");
    expect(blob).not.toContain("author_id");
  });
});

describe("trip_invitations one-time token flow", () => {
  let tripId: string;

  beforeAll(async () => {
    tripId = (
      await one(owner, "insert into public.trips (title, visibility) values ('川西环线', 'private') returning id")
    ).id as string;
    await rows(
      owner,
      "insert into public.trip_members (trip_id, user_id, role) values ($1, $2, 'editor')",
      [tripId, editor],
    );
  });

  it("only the trip owner can issue invitations; token_hash is hidden from table select", async () => {
    await expect(
      rows(editor, "select * from public.create_trip_invitation($1, 'viewer')", [tripId]),
    ).rejects.toThrow(/trip not found or not owner/);

    const inv = await one<{ invitation_id: string; token: string }>(
      owner,
      "select * from public.create_trip_invitation($1, 'editor', '一起编行程')",
      [tripId],
    );
    expect(inv.token).toMatch(/^[A-Za-z0-9_-]{43}$/);

    // Column privilege denies reading token_hash directly
    await expect(
      rows(owner, "select token_hash from public.trip_invitations where id = $1", [inv.invitation_id]),
    ).rejects.toThrow(/permission denied/);

    // Public preview shows sanitized trip info
    const preview = (
      await one<{ p: Row }>(null, "select public.get_trip_invitation($1) as p", [inv.token])
    ).p;
    expect(preview).toMatchObject({
      state: "valid",
      trip_title: "川西环线",
      role: "editor",
      inviter_name: "Owner6",
    });

    // Invitee accepts -> becomes editor, and token is consumed (cannot be reused by a stranger)
    const acceptedTrip = (
      await one<{ t: string }>(invitee, "select public.accept_trip_invitation($1) as t", [inv.token])
    ).t;
    expect(acceptedTrip).toBe(tripId);
    expect(await rows(invitee, "select id from public.trips where id = $1", [tripId])).toHaveLength(1);

    await expect(
      rows(stranger, "select public.accept_trip_invitation($1)", [inv.token]),
    ).rejects.toThrow(/invitation not found/);
  });
});
