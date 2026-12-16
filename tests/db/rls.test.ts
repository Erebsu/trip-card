/**
 * Phase 2 acceptance: multi-user isolation enforced by PostgreSQL RLS.
 * Runs the real migration files on PGlite, switching roles/JWT claims the
 * way Supabase does. Every assertion here is a database-level guarantee,
 * independent of the UI.
 */
import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { asUser, createTestDb, createUser } from "./harness";

let db: PGlite;
let alice: string;
let bob: string;
let carol: string;

type Row = Record<string, unknown>;

async function rows(uid: string | null, sql: string, params: unknown[] = []) {
  return asUser(db, uid, async (tx) => (await tx.query<Row>(sql, params)).rows);
}

async function affected(uid: string | null, sql: string, params: unknown[] = []) {
  return asUser(db, uid, async (tx) => (await tx.query(sql, params)).affectedRows ?? 0);
}

async function one<T = Row>(uid: string | null, sql: string, params: unknown[] = []) {
  const r = await rows(uid, sql, params);
  return r[0] as T;
}

const cardPage = (uid: string | null, token: string) =>
  one<{ p: Row & { state: string; trip?: Row } }>(uid, "select public.get_card_page($1) as p", [
    token,
  ]).then((r) => r.p);

beforeAll(async () => {
  db = await createTestDb();
  alice = await createUser(db, "alice@example.test", "Alice");
  bob = await createUser(db, "bob@example.test", "Bob");
  carol = await createUser(db, "carol@example.test");
}, 60_000);

describe("users and profiles", () => {
  it("creates a profile per user without copying the email", async () => {
    const p = await one(alice, "select * from public.profiles where id = $1", [alice]);
    expect(p.display_name).toBe("Alice");
    expect(JSON.stringify(p)).not.toContain("alice@example.test");
    const c = await one(carol, "select display_name from public.profiles where id = $1", [carol]);
    expect(c.display_name).toBeNull();
  });

  it("hides other users' profiles until they share a trip", async () => {
    expect(await rows(bob, "select id from public.profiles where id = $1", [alice])).toHaveLength(0);
  });

  it("forbids editing someone else's profile", async () => {
    expect(
      await affected(bob, "update public.profiles set display_name = 'x' where id = $1", [alice]),
    ).toBe(0);
  });

  it("gives anon no table access at all", async () => {
    for (const t of ["profiles", "trips", "trip_members", "cards"]) {
      await expect(rows(null, `select * from public.${t}`)).rejects.toThrow(/permission denied/);
    }
  });
});

describe("trips", () => {
  let aliceTrip: string;
  let bobTrip: string;

  beforeAll(async () => {
    aliceTrip = (
      await one(alice, "insert into public.trips (title) values ('Kyoto spring') returning id")
    ).id as string;
    bobTrip = (
      await one(bob, "insert into public.trips (title) values ('Iceland') returning id")
    ).id as string;
  });

  it("sets owner_id from the session, not the client", async () => {
    const t = await one(alice, "select owner_id from public.trips where id = $1", [aliceTrip]);
    expect(t.owner_id).toBe(alice);
    await expect(
      rows(bob, "insert into public.trips (title, owner_id) values ('forged', $1)", [alice]),
    ).rejects.toThrow(/permission denied/);
  });

  it("user B cannot read, update or delete user A's private trip", async () => {
    expect(await rows(bob, "select * from public.trips where id = $1", [aliceTrip])).toHaveLength(0);
    expect(await affected(bob, "update public.trips set title = 'pwn' where id = $1", [aliceTrip])).toBe(0);
    expect(await affected(bob, "delete from public.trips where id = $1", [aliceTrip])).toBe(0);
    expect(await rows(bob, "select id from public.trips")).toEqual([{ id: bobTrip }]);
  });

  it("anon cannot see a private trip through any public function", async () => {
    expect((await one(null, "select public.get_public_trip($1) as t", [aliceTrip])).t).toBeNull();
  });

  it("viewer can read but not edit; editor can edit content only", async () => {
    await rows(alice, "insert into public.trip_members (trip_id, user_id, role) values ($1, $2, 'viewer')", [
      aliceTrip,
      bob,
    ]);
    expect(await rows(bob, "select id from public.trips where id = $1", [aliceTrip])).toHaveLength(1);
    expect(await affected(bob, "update public.trips set title = 'edit' where id = $1", [aliceTrip])).toBe(0);

    await rows(alice, "update public.trip_members set role = 'editor' where trip_id = $1 and user_id = $2", [
      aliceTrip,
      bob,
    ]);
    expect(
      await affected(bob, "update public.trips set title = 'Kyoto (edited)' where id = $1", [aliceTrip]),
    ).toBe(1);
    await expect(
      rows(bob, "update public.trips set visibility = 'public' where id = $1", [aliceTrip]),
    ).rejects.toThrow(/only the trip owner/);
    await expect(
      rows(bob, "update public.trips set owner_id = $2 where id = $1", [aliceTrip, bob]),
    ).rejects.toThrow(/permission denied/);
    expect(await affected(bob, "delete from public.trips where id = $1", [aliceTrip])).toBe(0);
  });

  it("collaborators can see each other's profile; strangers cannot", async () => {
    expect(await rows(bob, "select id from public.profiles where id = $1", [alice])).toHaveLength(1);
    expect(await rows(carol, "select id from public.profiles where id = $1", [alice])).toHaveLength(0);
  });

  it("only the owner manages members; members may leave", async () => {
    await expect(
      rows(bob, "insert into public.trip_members (trip_id, user_id) values ($1, $2)", [aliceTrip, carol]),
    ).rejects.toThrow(/row-level security/);
    await expect(
      rows(bob, "insert into public.trip_members (trip_id, user_id) values ($1, $2)", [bobTrip, bob]),
    ).rejects.toThrow(/row-level security/);
  });

  it("trashing hides the trip from members, owner can restore", async () => {
    await rows(alice, "update public.trips set status = 'trashed' where id = $1", [aliceTrip]);
    expect(await rows(bob, "select id from public.trips where id = $1", [aliceTrip])).toHaveLength(0);
    const t = await one(alice, "select status, trashed_at from public.trips where id = $1", [aliceTrip]);
    expect(t.status).toBe("trashed");
    expect(t.trashed_at).not.toBeNull();
    await rows(alice, "update public.trips set status = 'active' where id = $1", [aliceTrip]);
    expect(await rows(bob, "select id from public.trips where id = $1", [aliceTrip])).toHaveLength(1);
  });

  it("archive keeps the trip readable", async () => {
    await rows(alice, "update public.trips set status = 'archived' where id = $1", [aliceTrip]);
    expect(await rows(bob, "select id from public.trips where id = $1", [aliceTrip])).toHaveLength(1);
    await rows(alice, "update public.trips set status = 'active' where id = $1", [aliceTrip]);
  });

  it("share links work only for UNLISTED/PUBLIC and can be revoked", async () => {
    const token = (await one(alice, "select public.create_share_link($1) as t", [aliceTrip])).t as string;
    const shared = () => one(null, "select public.get_shared_trip($1) as t", [token]).then((r) => r.t);

    expect(await shared()).toBeNull(); // still private
    await rows(alice, "update public.trips set visibility = 'unlisted' where id = $1", [aliceTrip]);
    const trip = (await shared()) as Row;
    expect(trip.title).toBe("Kyoto (edited)");
    expect(await one(null, "select public.get_public_trip($1) as t", [aliceTrip])).toEqual({ t: null });

    await expect(rows(bob, "select public.create_share_link($1)", [aliceTrip])).rejects.toThrow(
      /trip not found/,
    );
    await rows(alice, "select public.revoke_share_link($1)", [aliceTrip]);
    expect(await shared()).toBeNull();
  });

  it("public payloads never contain owner ids, emails or token hashes", async () => {
    await rows(alice, "update public.trips set visibility = 'public' where id = $1", [aliceTrip]);
    await rows(alice, "update public.profiles set username = 'alice_trips' where id = $1", [alice]);
    const t = (await one(null, "select public.get_public_trip($1) as t", [aliceTrip])).t as Row;
    const p = (await one(null, "select public.get_public_profile('alice_trips') as p")).p as Row;
    const blob = JSON.stringify([t, p]);
    expect(t.title).toBe("Kyoto (edited)");
    expect((p.trips as Row[]).map((x) => x.id)).toEqual([aliceTrip]);
    for (const secret of [alice, "alice@example.test", "share_token_hash", "owner_id"]) {
      expect(blob).not.toContain(secret);
    }
    await rows(alice, "update public.trips set visibility = 'private' where id = $1", [aliceTrip]);
  });
});

describe("NFC cards", () => {
  let aliceTrip: string;
  let bobTrip: string;
  let aliceCard: { card_id: string; token: string };
  let bobCard: { card_id: string; token: string };

  beforeAll(async () => {
    aliceTrip = (
      await one(alice, "insert into public.trips (title, visibility) values ('Lisbon', 'unlisted') returning id")
    ).id as string;
    bobTrip = (
      await one(bob, "insert into public.trips (title, visibility) values ('Patagonia', 'public') returning id")
    ).id as string;
    aliceCard = await one(alice, "select * from public.create_card('Alice card')");
    bobCard = await one(bob, "select * from public.create_card('Bob card')");
  });

  it("issues unguessable tokens and stores only their hash", async () => {
    expect(aliceCard.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(aliceCard.token).not.toBe(bobCard.token);
    const c = await one(alice, "select public_token_hash from public.cards where id = $1", [aliceCard.card_id]);
    expect(c.public_token_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(c.public_token_hash).not.toContain(aliceCard.token);
  });

  it("anon cannot create cards", async () => {
    await expect(rows(null, "select * from public.create_card('x')")).rejects.toThrow(/permission denied/);
  });

  it("users only see and edit their own cards", async () => {
    expect(await rows(bob, "select id from public.cards")).toEqual([{ id: bobCard.card_id }]);
    expect(
      await affected(bob, "update public.cards set card_name = 'mine' where id = $1", [aliceCard.card_id]),
    ).toBe(0);
    expect(await affected(bob, "delete from public.cards where id = $1", [aliceCard.card_id])).toBe(0);
    await expect(
      rows(bob, "update public.cards set status = 'unclaimed' where id = $1", [bobCard.card_id]),
    ).rejects.toThrow(/permission denied/);
  });

  it("cannot bind a card to someone else's trip", async () => {
    await expect(
      rows(bob, "update public.cards set active_trip_id = $1 where id = $2", [aliceTrip, bobCard.card_id]),
    ).rejects.toThrow(/row-level security/);
  });

  it("two cards open two different homepages", async () => {
    expect((await cardPage(null, aliceCard.token)).state).toBe("no_trip");
    await rows(alice, "update public.cards set active_trip_id = $1 where id = $2", [aliceTrip, aliceCard.card_id]);
    await rows(bob, "update public.cards set active_trip_id = $1 where id = $2", [bobTrip, bobCard.card_id]);

    const a = await cardPage(null, aliceCard.token);
    const b = await cardPage(null, bobCard.token);
    expect(a.state).toBe("ok");
    expect(b.state).toBe("ok");
    expect(a.trip?.title).toBe("Lisbon");
    expect(b.trip?.title).toBe("Patagonia");
    expect(a.card_name).toBeNull(); // name is only shown to the owner
    expect((await cardPage(alice, aliceCard.token)).card_name).toBe("Alice card");
  });

  it("switching the active trip changes the page without a new token", async () => {
    const t2 = (
      await one(alice, "insert into public.trips (title, visibility) values ('Porto', 'unlisted') returning id")
    ).id as string;
    await rows(alice, "update public.cards set active_trip_id = $1 where id = $2", [t2, aliceCard.card_id]);
    expect((await cardPage(null, aliceCard.token)).trip?.title).toBe("Porto");
    await rows(alice, "update public.cards set active_trip_id = $1 where id = $2", [aliceTrip, aliceCard.card_id]);
  });

  it("private trips behind a card are only shown to people with access", async () => {
    await rows(alice, "update public.trips set visibility = 'private' where id = $1", [aliceTrip]);
    expect((await cardPage(null, aliceCard.token)).state).toBe("trip_private");
    expect((await cardPage(bob, aliceCard.token)).state).toBe("trip_private");
    expect((await cardPage(alice, aliceCard.token)).state).toBe("ok");
    await rows(alice, "update public.trips set visibility = 'unlisted' where id = $1", [aliceTrip]);
  });

  it("a private card shows nothing to visitors", async () => {
    await rows(alice, "update public.cards set visibility = 'private' where id = $1", [aliceCard.card_id]);
    const p = await cardPage(null, aliceCard.token);
    expect(p.state).toBe("private");
    expect(p.trip).toBeUndefined();
    await rows(alice, "update public.cards set visibility = 'public' where id = $1", [aliceCard.card_id]);
  });

  it("lost card hides content; rotating the token kills the old URL", async () => {
    await rows(alice, "select public.set_card_status($1, 'lost')", [aliceCard.card_id]);
    const lost = await cardPage(null, aliceCard.token);
    expect(lost.state).toBe("lost");
    expect(lost.trip).toBeUndefined();

    await expect(rows(bob, "select public.rotate_card_token($1)", [aliceCard.card_id])).rejects.toThrow(
      /card not found/,
    );
    const fresh = (await one(alice, "select public.rotate_card_token($1) as t", [aliceCard.card_id])).t as string;
    expect((await cardPage(null, aliceCard.token)).state).toBe("not_found");
    expect((await cardPage(null, fresh)).state).toBe("ok");
    aliceCard.token = fresh;
  });

  it("release + claim transfers a card to a new owner", async () => {
    await rows(alice, "select public.release_card($1)", [aliceCard.card_id]);
    expect((await cardPage(null, aliceCard.token)).state).toBe("unclaimed");
    expect(await rows(alice, "select id from public.cards where id = $1", [aliceCard.card_id])).toHaveLength(0);

    await expect(rows(null, "select public.claim_card($1)", [aliceCard.token])).rejects.toThrow(
      /permission denied/,
    );
    const claimed = (await one(carol, "select public.claim_card($1) as id", [aliceCard.token])).id;
    expect(claimed).toBe(aliceCard.card_id);
    const c = await one(carol, "select card_name, active_trip_id from public.cards where id = $1", [claimed]);
    expect(c).toEqual({ card_name: null, active_trip_id: null }); // Alice's data did not travel along
    await expect(rows(bob, "select public.claim_card($1)", [aliceCard.token])).rejects.toThrow(
      /card not claimable/,
    );
  });

  it("removing an editor unbinds their card from that trip", async () => {
    await rows(alice, "insert into public.trip_members (trip_id, user_id, role) values ($1, $2, 'editor')", [
      aliceTrip,
      bob,
    ]);
    await rows(bob, "update public.cards set active_trip_id = $1 where id = $2", [aliceTrip, bobCard.card_id]);
    expect((await cardPage(null, bobCard.token)).trip?.title).toBe("Lisbon");
    await rows(alice, "delete from public.trip_members where trip_id = $1 and user_id = $2", [aliceTrip, bob]);
    expect((await cardPage(null, bobCard.token)).state).toBe("no_trip");
  });

  it("unknown or oversized tokens are just not_found", async () => {
    expect((await cardPage(null, "nope")).state).toBe("not_found");
    expect((await cardPage(null, "x".repeat(5000))).state).toBe("not_found");
  });
});

describe("data export and account deletion", () => {
  it("exports only the caller's data, without token hashes", async () => {
    const data = (await one(bob, "select public.export_my_data() as d")).d as Row;
    const blob = JSON.stringify(data);
    expect((data.profile as Row).id).toBe(bob);
    expect(blob).not.toContain("public_token_hash");
    expect(blob).not.toContain("share_token_hash");
    expect((data.owned_trips as Row[]).every((t) => t.owner_id === bob)).toBe(true);
    expect(blob).not.toContain(alice);
  });

  it("deleting the auth user removes their profile, trips and cards", async () => {
    const dave = await createUser(db, "dave@example.test", "Dave");
    const card = await one<{ token: string }>(dave, "select * from public.create_card('d')");
    await rows(dave, "insert into public.trips (title) values ('Dave trip')");

    await db.query("delete from auth.users where id = $1", [dave]); // what auth.admin.deleteUser does
    const left = await db.query<{ n: number }>(
      "select (select count(*) from public.profiles where id = $1) + (select count(*) from public.trips where owner_id = $1) + (select count(*) from public.cards where owner_id = $1) as n",
      [dave],
    );
    expect(Number(left.rows[0].n)).toBe(0);
    expect((await cardPage(null, card.token)).state).toBe("not_found");
  });
});
