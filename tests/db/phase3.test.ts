/**
 * Phase 3 acceptance (database side): the trip lifecycle and card
 * management behaviours the UI relies on. Same harness as rls.test.ts:
 * real migrations on PGlite, roles/JWT switched like PostgREST.
 */
import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { asUser, createTestDb, createUser } from "./harness";

let db: PGlite;
let owner: string;
let editor: string;
let viewer: string;

type Row = Record<string, unknown>;
const rows = (uid: string | null, sql: string, params: unknown[] = []) =>
  asUser(db, uid, async (tx) => (await tx.query<Row>(sql, params)).rows);
const one = async <T = Row>(uid: string | null, sql: string, params: unknown[] = []) =>
  (await rows(uid, sql, params))[0] as T;
const cardPage = (uid: string | null, token: string) =>
  one<{ p: Row & { state: string; trip?: Row } }>(uid, "select public.get_card_page($1) as p", [token]).then(
    (r) => r.p,
  );
const newTrip = async (uid: string, title: string, visibility = "unlisted") =>
  (await one(uid, "insert into public.trips (title, visibility) values ($1, $2) returning id", [title, visibility]))
    .id as string;
const newCard = (uid: string, name: string) =>
  one<{ card_id: string; token: string }>(uid, "select * from public.create_card($1)", [name]);
const bind = (uid: string, card: string, trip: string | null) =>
  rows(uid, "update public.cards set active_trip_id = $1 where id = $2 returning id", [trip, card]);

beforeAll(async () => {
  db = await createTestDb();
  owner = await createUser(db, "owner@example.test", "Owner");
  editor = await createUser(db, "editor@example.test", "Editor");
  viewer = await createUser(db, "viewer@example.test", "Viewer");
}, 60_000);

describe("trip lifecycle seen through a card", () => {
  let trip: string;
  let card: { card_id: string; token: string };

  beforeAll(async () => {
    trip = await newTrip(owner, "Hokkaido");
    card = await newCard(owner, "Owner card");
    await bind(owner, card.card_id, trip);
  });

  it("archived trips keep showing on the card", async () => {
    await rows(owner, "update public.trips set status = 'archived' where id = $1", [trip]);
    const p = await cardPage(null, card.token);
    expect(p.state).toBe("ok");
    expect(p.trip?.title).toBe("Hokkaido");
    await rows(owner, "update public.trips set status = 'active' where id = $1", [trip]);
  });

  it("trashing hides it from the card; restoring brings it back without rebinding", async () => {
    await rows(owner, "update public.trips set status = 'trashed' where id = $1", [trip]);
    const hidden = await cardPage(null, card.token);
    expect(hidden.state).toBe("no_trip");
    expect(hidden.trip).toBeUndefined();
    // binding is kept while in the trash
    expect((await one(owner, "select active_trip_id from public.cards where id = $1", [card.card_id])).active_trip_id).toBe(trip);

    await rows(owner, "update public.trips set status = 'active' where id = $1", [trip]);
    const t = await one(owner, "select trashed_at from public.trips where id = $1", [trip]);
    expect(t.trashed_at).toBeNull();
    expect((await cardPage(null, card.token)).state).toBe("ok");
  });

  it("the owner still gets the owner bar data on non-ok states", async () => {
    await rows(owner, "select public.set_card_status($1, 'lost')", [card.card_id]);
    const mine = await cardPage(owner, card.token);
    expect(mine).toMatchObject({ state: "lost", is_owner: true, card_id: card.card_id, card_name: "Owner card" });
    const theirs = await cardPage(viewer, card.token);
    expect(theirs).toMatchObject({ state: "lost", is_owner: false, card_id: null, card_name: null });
    await rows(owner, "select public.set_card_status($1, 'active')", [card.card_id]);
  });

  it("a lost card can still be renamed and rebound by its owner", async () => {
    await rows(owner, "select public.set_card_status($1, 'lost')", [card.card_id]);
    const r = await rows(owner, "update public.cards set card_name = 'Renamed', visibility = 'private' where id = $1 returning id", [card.card_id]);
    expect(r).toHaveLength(1);
    await rows(owner, "update public.cards set card_name = 'Owner card', visibility = 'public' where id = $1", [card.card_id]);
    await rows(owner, "select public.set_card_status($1, 'active')", [card.card_id]);
  });

  it("permanently deleting a trashed trip unbinds the card", async () => {
    const doomed = await newTrip(owner, "Doomed");
    await bind(owner, card.card_id, doomed);
    await rows(owner, "update public.trips set status = 'trashed' where id = $1", [doomed]);
    const del = await rows(
      owner,
      "delete from public.trips where id = $1 and owner_id = auth.uid() and status = 'trashed' returning id",
      [doomed],
    );
    expect(del).toHaveLength(1);
    expect((await one(owner, "select active_trip_id from public.cards where id = $1", [card.card_id])).active_trip_id).toBeNull();
    expect((await cardPage(null, card.token)).state).toBe("no_trip");
    await bind(owner, card.card_id, trip);
  });
});

describe("collaborators", () => {
  let trip: string;

  beforeAll(async () => {
    trip = await newTrip(owner, "Shared trip", "private");
    await rows(owner, "insert into public.trip_members (trip_id, user_id, role) values ($1, $2, 'editor'), ($1, $3, 'viewer')", [
      trip,
      editor,
      viewer,
    ]);
  });

  it("editors cannot archive, trash or delete the owner's trip", async () => {
    for (const status of ["archived", "trashed"]) {
      await expect(
        rows(editor, "update public.trips set status = $1 where id = $2", [status, trip]),
      ).rejects.toThrow(/only the trip owner/);
    }
    expect(await rows(editor, "delete from public.trips where id = $1 returning id", [trip])).toHaveLength(0);
    expect((await one(owner, "select status from public.trips where id = $1", [trip])).status).toBe("active");
  });

  it("editors can bind their own card to the trip; viewers cannot", async () => {
    const ec = await newCard(editor, "Editor card");
    expect(await bind(editor, ec.card_id, trip)).toHaveLength(1);
    // private trip: the editor (a member) sees it, strangers don't
    expect((await cardPage(editor, ec.token)).state).toBe("ok");
    expect((await cardPage(null, ec.token)).state).toBe("trip_private");

    const vc = await newCard(viewer, "Viewer card");
    await expect(bind(viewer, vc.card_id, trip)).rejects.toThrow(/row-level security/);
  });

  it("trash list for members is empty even when the owner trashes the trip", async () => {
    await rows(owner, "update public.trips set status = 'trashed' where id = $1", [trip]);
    expect(await rows(editor, "select id from public.trips where status = 'trashed'")).toHaveLength(0);
    expect(await rows(owner, "select id from public.trips where status = 'trashed'")).toEqual([{ id: trip }]);
    await rows(owner, "update public.trips set status = 'active' where id = $1", [trip]);
  });
});

describe("card management", () => {
  it("deleting a card kills its URL", async () => {
    const c = await newCard(owner, "Temp");
    expect((await cardPage(null, c.token)).state).toBe("no_trip");
    expect(await rows(owner, "delete from public.cards where id = $1 returning id", [c.card_id])).toHaveLength(1);
    expect((await cardPage(null, c.token)).state).toBe("not_found");
  });

  it("card name is limited to 60 chars and blank names become null", async () => {
    const blank = await newCard(owner, "   ");
    expect((await one(owner, "select card_name from public.cards where id = $1", [blank.card_id])).card_name).toBeNull();
    await expect(newCard(owner, "x".repeat(61))).rejects.toThrow(/cards_name_len/);
  });

  it("revoked cards show revoked and can be reactivated", async () => {
    const c = await newCard(owner, "Rev");
    await rows(owner, "select public.set_card_status($1, 'revoked')", [c.card_id]);
    expect((await cardPage(null, c.token)).state).toBe("revoked");
    await rows(owner, "select public.set_card_status($1, 'active')", [c.card_id]);
    expect((await cardPage(null, c.token)).state).toBe("no_trip");
    await expect(rows(owner, "select public.set_card_status($1, 'unclaimed')", [c.card_id])).rejects.toThrow(/invalid status/);
  });

  it("claiming an already-owned card fails without changing it", async () => {
    const c = await newCard(owner, "Owned");
    await expect(rows(editor, "select public.claim_card($1)", [c.token])).rejects.toThrow(/card not claimable/);
    expect(await rows(owner, "select id from public.cards where id = $1", [c.card_id])).toHaveLength(1);
  });
});
