/**
 * Live acceptance check against a REAL Supabase project (phase 2).
 *
 *   node --env-file=.env.local scripts/verify-supabase.mts
 *
 * Creates two throwaway confirmed users with the secret key, runs the
 * isolation checks through the public API exactly like the app does, prints
 * PASS/FAIL per check, then deletes the users. Requires the migrations in
 * supabase/migrations to be applied to that project.
 */
import { randomBytes } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publishable = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const secret = process.env.SUPABASE_SECRET_KEY;
if (!url || !publishable || !secret) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY.");
  process.exit(2);
}

const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url, secret, opts);
const anon = createClient(url, publishable, opts);

const results: { name: string; ok: boolean; detail?: string }[] = [];
async function check(name: string, fn: () => Promise<boolean | string>) {
  try {
    const r = await fn();
    results.push({ name, ok: r === true, detail: r === true ? undefined : String(r) });
  } catch (e) {
    results.push({ name, ok: false, detail: e instanceof Error ? e.message : String(e) });
  }
}

async function makeUser(label: string) {
  const email = `verify-${label}-${randomBytes(4).toString("hex")}@example.com`;
  const password = randomBytes(18).toString("base64url");
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { display_name: `Verify ${label}` },
  });
  if (error || !data.user) throw new Error(`createUser ${label}: ${error?.message}`);
  const client = createClient(url!, publishable!, opts);
  const { error: signErr } = await client.auth.signInWithPassword({ email, password });
  if (signErr) throw new Error(`signIn ${label}: ${signErr.message}`);
  return { id: data.user.id, email, client };
}

async function cardState(client: SupabaseClient, token: string) {
  const { data, error } = await client.rpc("get_card_page", { p_token: token });
  if (error) throw error;
  return data as { state: string; trip?: { title: string } };
}

const created: string[] = [];
try {
  const a = await makeUser("a");
  created.push(a.id);
  const b = await makeUser("b");
  created.push(b.id);

  const { data: tripA, error: e1 } = await a.client
    .from("trips")
    .insert({ title: "A private trip" })
    .select("id, owner_id")
    .single();
  if (e1 || !tripA) throw new Error(`A insert trip: ${e1?.message}`);

  await check("A's trip is owned by A (owner from session)", async () => tripA.owner_id === a.id);

  await check("B cannot read A's private trip", async () => {
    const { data, error } = await b.client.from("trips").select("id").eq("id", tripA.id);
    return !error && data.length === 0;
  });

  await check("B cannot update A's trip", async () => {
    const { data } = await b.client.from("trips").update({ title: "pwned" }).eq("id", tripA.id).select("id");
    return (data ?? []).length === 0;
  });

  await check("B cannot delete A's trip", async () => {
    const { data } = await b.client.from("trips").delete().eq("id", tripA.id).select("id");
    const { data: still } = await a.client.from("trips").select("id").eq("id", tripA.id);
    return (data ?? []).length === 0 && (still ?? []).length === 1;
  });

  await check("anon has no direct table access", async () => {
    const { data, error } = await anon.from("trips").select("id");
    return Boolean(error) || (data ?? []).length === 0;
  });

  await check("B cannot read A's profile", async () => {
    const { data } = await b.client.from("profiles").select("id").eq("id", a.id);
    return (data ?? []).length === 0;
  });

  const { data: tripB } = await b.client
    .from("trips")
    .insert({ title: "B unlisted trip", visibility: "unlisted" })
    .select("id")
    .single();
  await a.client.from("trips").update({ visibility: "unlisted" }).eq("id", tripA.id);

  const { data: cardsA } = await a.client.rpc("create_card", { p_card_name: "A card" });
  const { data: cardsB } = await b.client.rpc("create_card", { p_card_name: "B card" });
  const cardA = cardsA?.[0] as { card_id: string; token: string };
  const cardB = cardsB?.[0] as { card_id: string; token: string };

  await check("B cannot bind a card to A's trip", async () => {
    const { error } = await b.client.from("cards").update({ active_trip_id: tripA.id }).eq("id", cardB.card_id);
    return Boolean(error);
  });

  await a.client.from("cards").update({ active_trip_id: tripA.id }).eq("id", cardA.card_id);
  await b.client.from("cards").update({ active_trip_id: tripB!.id }).eq("id", cardB.card_id);

  await check("two cards open two different trip pages", async () => {
    const [pa, pb] = await Promise.all([cardState(anon, cardA.token), cardState(anon, cardB.token)]);
    return (
      (pa.state === "ok" && pb.state === "ok" && pa.trip?.title === "A private trip" &&
        pb.trip?.title === "B unlisted trip") || JSON.stringify({ pa, pb })
    );
  });

  await check("B cannot see A's cards", async () => {
    const { data } = await b.client.from("cards").select("id").eq("id", cardA.card_id);
    return (data ?? []).length === 0;
  });

  await check("private trip behind a card is hidden from anon", async () => {
    await a.client.from("trips").update({ visibility: "private" }).eq("id", tripA.id);
    const p = await cardState(anon, cardA.token);
    return p.state === "trip_private" || JSON.stringify(p);
  });

  await check("rotating a card token kills the old URL", async () => {
    const { data: fresh } = await a.client.rpc("rotate_card_token", { p_card_id: cardA.card_id });
    const old = await cardState(anon, cardA.token);
    const now = await cardState(anon, fresh as string);
    return (old.state === "not_found" && now.state === "trip_private") || JSON.stringify({ old, now });
  });

  await check("share link only works while unlisted", async () => {
    const { data: token } = await a.client.rpc("create_share_link", { p_trip_id: tripA.id });
    const { data: hidden } = await anon.rpc("get_shared_trip", { p_token: token });
    await a.client.from("trips").update({ visibility: "unlisted" }).eq("id", tripA.id);
    const { data: shown } = await anon.rpc("get_shared_trip", { p_token: token });
    return (hidden === null && (shown as { title?: string })?.title === "A private trip") ||
      JSON.stringify({ hidden, shown });
  });
} finally {
  for (const id of created) await admin.auth.admin.deleteUser(id);
}

for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.name}${r.detail ? `  -> ${r.detail}` : ""}`);
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed; test users deleted.`);
process.exit(failed ? 1 : 0);
