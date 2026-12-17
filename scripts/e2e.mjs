/**
 * End-to-end check of trips, cards and the /c/<token> page (phase 3) against
 * a RUNNING site and the REAL Supabase project in .env.local.
 *
 *   pnpm build && pnpm start            # or pnpm dev
 *   pnpm e2e [baseUrl] [screenshotDir]  # default http://localhost:3000
 *
 * Drives a headless Chrome over the DevTools protocol (no extra packages;
 * set CHROME_PATH if Chrome is not in the default location). Creates two
 * throwaway confirmed users with the secret key, logs in through the real
 * forms, exercises every action, then deletes the users.
 */
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";

const BASE = (process.argv[2] ?? "http://localhost:3000").replace(/\/+$/, "");
const OUT = process.argv[3] ?? mkdtempSync(join(tmpdir(), "tripcard-e2e-"));
const require = createRequire(join(process.cwd(), "package.json"));
for (const k of ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SECRET_KEY"]) {
  if (!process.env[k]) { console.error(`Missing ${k} (run via: pnpm e2e)`); process.exit(2); }
}
const { createClient } = require("@supabase/supabase-js");
const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const CHROME = process.env.CHROME_PATH ?? {
  win32: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  darwin: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
}[process.platform] ?? "google-chrome";
const PORT = 9333;
const chrome = spawn(CHROME, [
  "--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "cdp-"))}`,
  "--no-first-run", "--no-default-browser-check", "--lang=zh-CN", "about:blank",
], { stdio: "ignore" });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let wsUrl;
for (let i = 0; i < 50 && !wsUrl; i++) {
  try { wsUrl = (await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json()).webSocketDebuggerUrl; } catch { await sleep(200); }
}
if (!wsUrl) { console.error(`Could not start Chrome at ${CHROME}; set CHROME_PATH.`); chrome.kill(); process.exit(2); }
const ws = new WebSocket(wsUrl);
await new Promise((r) => ws.addEventListener("open", r, { once: true }));
let nextId = 1;
const pending = new Map();
ws.addEventListener("message", (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(JSON.stringify(msg.error)));
    else resolve(msg.result);
  }
});
const send = (method, params = {}, sessionId) =>
  new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params, sessionId }));
  });

async function newPage({ mobile = false } = {}) {
  const { browserContextId } = await send("Target.createBrowserContext");
  const { targetId } = await send("Target.createTarget", { url: "about:blank", browserContextId });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  await send("Page.enable", {}, sessionId);
  await send("Runtime.enable", {}, sessionId);
  await send("Emulation.setDeviceMetricsOverride", mobile
    ? { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }
    : { width: 1200, height: 900, deviceScaleFactor: 1, mobile: false }, sessionId);
  const p = {
    async eval(expr) {
      const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }, sessionId);
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
      return r.result.value;
    },
    async waitFor(expr, what, timeout = 15000) {
      const end = Date.now() + timeout;
      while (Date.now() < end) {
        try { if (await p.eval(expr)) return; } catch {}
        await sleep(150);
      }
      throw new Error(`timeout waiting for ${what ?? expr}; url=${await p.url()} text=${(await p.text()).slice(0, 300)}`);
    },
    async goto(url) {
      await send("Page.navigate", { url }, sessionId);
      await sleep(300);
      await p.waitFor(`document.readyState === "complete" && !/加载中…|正在打开卡片…/.test(document.body.innerText)`, `load ${url}`);
    },
    text: () => p.eval("document.body.innerText"),
    url: () => p.eval("location.href"),
    async waitText(t, timeout) { await p.waitFor(`document.body.innerText.includes(${JSON.stringify(t)})`, `text "${t}"`, timeout); },
    async fill(name, value) {
      await p.eval(`(() => { const el = document.querySelector('[name=${JSON.stringify(name)}]:not([type=hidden])');
        if (!el) throw new Error("no field ${name}");
        const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement : el.tagName === "SELECT" ? HTMLSelectElement : HTMLInputElement;
        Object.getOwnPropertyDescriptor(proto.prototype, "value").set.call(el, ${JSON.stringify(value)});
        el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); })()`);
    },
    async check(name, value) {
      await p.eval(`document.querySelector('input[name=${JSON.stringify(name)}][value=${JSON.stringify(value)}]').click()`);
    },
    async click(text, tag = "button,summary") {
      await p.waitFor(`[...document.querySelectorAll(${JSON.stringify(tag)})].some(e => e.innerText.trim() === ${JSON.stringify(text)} && !e.disabled)`, `clickable "${text}"`);
      await p.eval(`[...document.querySelectorAll(${JSON.stringify(tag)})].find(e => e.innerText.trim() === ${JSON.stringify(text)} && !e.disabled).click()`);
    },
    async shot(file, full = true) {
      const m = await send("Page.getLayoutMetrics", {}, sessionId);
      const r = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: full,
        ...(full ? { clip: { x: 0, y: 0, width: m.cssContentSize.width, height: m.cssContentSize.height, scale: 1 } } : {}) }, sessionId);
      writeFileSync(join(OUT, file), Buffer.from(r.data, "base64"));
    },
  };
  return p;
}

const results = [];
async function step(name, fn) {
  try { await fn(); results.push(["PASS", name]); console.log("PASS ", name); }
  catch (e) { results.push(["FAIL", name, e.message]); console.log("FAIL ", name, "\n      ", e.message.slice(0, 600)); }
}
const expect = (cond, msg) => { if (!cond) throw new Error(msg); };
const local = (url) => BASE + new URL(url).pathname;

const users = [];
async function makeUser(label) {
  const email = `e2e-${label}-${randomBytes(4).toString("hex")}@example.com`;
  const password = randomBytes(18).toString("base64url");
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { display_name: `E2E ${label}` } });
  if (error) throw error;
  users.push(data.user.id);
  return { email, password, id: data.user.id };
}
async function login(p, u, next) {
  await p.goto(`${BASE}/login?next=${encodeURIComponent(next)}`);
  await p.fill("identifier", u.email);
  await p.fill("password", u.password);
  await p.click("登录");
  await p.waitFor(`location.pathname === ${JSON.stringify(next)}`, `redirect to ${next}`);
}

let tripId, cardId, cardUrl1, cardUrl2;
try {
  const A = await makeUser("a");
  const B = await makeUser("b");
  const a = await newPage();
  const anon = await newPage({ mobile: true });
  const b = await newPage();

  await step("signed-out /trips redirects to login", async () => {
    await anon.goto(`${BASE}/trips`);
    expect((await anon.url()).includes("/login?next=%2Ftrips"), await anon.url());
  });

  await step("login through the form", () => login(a, A, "/trips"));

  await step("sign up with username only, then log in with the username", async () => {
    const username = `e2e_${randomBytes(4).toString("hex")}`;
    const pw = randomBytes(12).toString("base64url");
    const s = await newPage();
    await s.goto(`${BASE}/signup`);
    await s.fill("username", username);
    await s.fill("password", pw);
    await s.click("注册");
    await s.waitFor(`location.pathname === "/dashboard"`, "dashboard after signup");
    const { data: prof } = await admin.from("profiles").select("id").eq("username", username).single();
    users.push(prof.id);
    const { data: au } = await admin.auth.admin.getUserById(prof.id);
    expect(au.user.email.endsWith("@users.tripcard.invalid"), "expected placeholder email");

    // Same username again is refused with a clear message.
    const s2 = await newPage();
    await s2.goto(`${BASE}/signup`);
    await s2.fill("username", username.toUpperCase());
    await s2.fill("password", pw);
    await s2.click("注册");
    await s2.waitText("这个用户名已经有人用了");

    // Fresh session: log in by username (any case), wrong password refused.
    await s2.goto(`${BASE}/login?next=%2Fdashboard`);
    await s2.fill("identifier", username.toUpperCase());
    await s2.fill("password", "wrong-password-123");
    await s2.click("登录");
    await s2.waitText("用户名 / 邮箱或密码不正确");
    await s2.fill("password", pw);
    await s2.click("登录");
    await s2.waitFor(`location.pathname === "/dashboard"`, "dashboard after username login");
  });

  await step("create trip", async () => {
    await a.goto(`${BASE}/trips/new`);
    await a.fill("title", "E2E 京都赏樱");
    await a.fill("destination", "日本 · 京都");
    await a.fill("startDate", "2027-03-28");
    await a.fill("endDate", "2027-04-03");
    await a.fill("summary", "哲学之道、鸭川、岚山。\n第二行。");
    await a.check("visibility", "unlisted");
    await a.click("创建旅行");
    await a.waitFor(`/\\/trips\\/[0-9a-f-]{36}/.test(location.pathname)`, "trip page");
    tripId = (await a.url()).match(/trips\/([0-9a-f-]{36})/)[1];
    await a.waitText("旅行已创建");
    await a.waitText("2027年3月28日 – 4月3日");
  });

  // The trip edit form lives in the workbench's "分享设置" tab.
  const openTripSettings = async (p) => {
    await p.waitFor(`[...document.querySelectorAll('[role=tab]')].some(e => e.innerText.startsWith("分享设置"))`, "settings tab");
    await p.eval(`[...document.querySelectorAll('[role=tab]')].find(e => e.innerText.startsWith("分享设置")).click()`);
    await p.waitFor(`!!document.querySelector('[name=summary]')`, "trip edit form");
  };

  await step("validation: end before start is rejected", async () => {
    await openTripSettings(a);
    await a.fill("startDate", "2027-04-05");
    await a.click("保存修改");
    await a.waitText("结束日期不能早于开始日期");
    const kept = await a.eval(`[document.querySelector('[name=startDate]').value, document.querySelector('[name=title]').value]`);
    expect(kept[0] === "2027-04-05" && kept[1] === "E2E 京都赏樱", "form lost user input after error: " + kept);
  });

  await step("edit trip", async () => {
    await a.goto(`${BASE}/trips/${tripId}`);
    await openTripSettings(a);
    await a.fill("startDate", "2027-03-28");
    await a.fill("summary", "哲学之道、鸭川、岚山。\n第二行。\n编辑过。");
    await a.click("保存修改");
    await a.waitText("已保存。");
    await a.shot("trip-detail.png");
  });

  await step("create card shows one-time URL", async () => {
    await a.goto(`${BASE}/cards`);
    await a.fill("name", "Trip Card 01 A");
    await a.click("创建卡片");
    await a.waitText("只显示这一次");
    cardUrl1 = await a.eval(`document.querySelector('input[aria-label="卡片链接"]').value`);
    expect(/\/c\/[A-Za-z0-9_-]{43}$/.test(cardUrl1), cardUrl1);
    await a.shot("cards-created.png");
    await a.goto(`${BASE}/cards`);
    expect(!(await a.text()).includes(new URL(cardUrl1).pathname.slice(3)), "token still visible after reload");
    cardId = await a.eval(`document.querySelector('a[href^="/cards/"]').getAttribute("href").split("/")[2]`);
  });

  await step("anon: fresh card shows 'no trip'", async () => {
    await anon.goto(local(cardUrl1));
    await anon.waitText("还没有旅行");
  });

  await step("/c response headers: no-referrer, noindex, no-store", async () => {
    const r = await fetch(local(cardUrl1));
    expect(r.headers.get("referrer-policy") === "no-referrer", "referrer " + r.headers.get("referrer-policy"));
    expect(/noindex/.test(r.headers.get("x-robots-tag") ?? ""), "robots");
    expect(/no-store/.test(r.headers.get("cache-control") ?? ""), "cache " + r.headers.get("cache-control"));
  });

  await step("bind trip to card", async () => {
    await a.goto(`${BASE}/cards/${cardId}`);
    await a.fill("tripId", tripId);
    await a.click("保存");
    await a.waitText("已保存。碰卡就能看到新内容");
    await a.waitText("访客会看到绑定旅行的主页");
    await sleep(500);
    const sel = await a.eval(`document.querySelector('[name=tripId]').value`);
    expect(sel === tripId, "trip select reset after save: '" + sel + "'");
    await a.goto(`${BASE}/cards/${cardId}`);
    expect((await a.eval(`document.querySelector('[name=tripId]').value`)) === tripId, "select wrong after reload");
    await a.shot("card-manage.png");
  });

  await step("anon: card opens the trip homepage", async () => {
    await anon.goto(local(cardUrl1));
    await anon.waitText("E2E 京都赏樱");
    const t = await anon.text();
    expect(t.includes("由 E2E a 记录") && !t.includes("管理卡片"), "author/owner bar");
    await anon.shot("c-ok-mobile.png");
  });

  await step("owner sees owner bar on the card page", async () => {
    await a.goto(local(cardUrl1));
    await a.waitText("这是你的卡片「Trip Card 01 A」");
  });

  await step("private trip: anon sees 'private', owner still sees content", async () => {
    await a.goto(`${BASE}/trips/${tripId}`);
    await a.check("visibility", "private");
    await a.click("保存修改");
    await a.waitText("已保存。");
    await anon.goto(local(cardUrl1));
    await anon.waitText("这段旅行是私密的");
    await a.goto(local(cardUrl1));
    await a.waitText("E2E 京都赏樱");
    await a.goto(`${BASE}/cards/${cardId}`);
    await a.waitText("访客会看到：这段旅行是私密的");
    await a.goto(`${BASE}/trips/${tripId}`);
    await a.check("visibility", "unlisted");
    await a.click("保存修改");
    await a.waitText("已保存。");
  });

  await step("stranger B cannot open A's trip or card admin pages", async () => {
    await login(b, B, "/trips");
    await b.goto(`${BASE}/trips/${tripId}`);
    expect(!(await b.text()).includes("E2E 京都赏樱"), "B saw A's trip");
    await b.goto(`${BASE}/cards/${cardId}`);
    expect(!(await b.text()).includes("Trip Card 01 A"), "B saw A's card");
  });

  await step("archive: still on card, listed under 已归档", async () => {
    await a.goto(`${BASE}/trips/${tripId}`);
    await a.click("归档旅行");
    await a.waitText("已归档。");
    await anon.goto(local(cardUrl1));
    await anon.waitText("E2E 京都赏樱");
    await a.goto(`${BASE}/trips?view=archived`);
    await a.waitText("E2E 京都赏樱");
    await a.goto(`${BASE}/trips`);
    expect(!(await a.text()).includes("E2E 京都赏樱"), "archived trip in active list");
    await a.goto(`${BASE}/trips/${tripId}`);
    await a.click("取消归档");
    await a.waitText("已取消归档。");
  });

  await step("trash with confirm: card hides it; restore brings it back", async () => {
    await a.goto(`${BASE}/trips/${tripId}`);
    await a.click("移入回收站");
    await a.waitText("有 1 张卡片绑定了这个旅行");
    await a.click("确认移入回收站");
    await a.waitFor(`location.pathname === "/trips" && location.search.includes("trashed=")`, "list redirect");
    await a.waitText("「E2E 京都赏樱」已移入回收站");
    expect(!(await a.eval(`!!document.querySelector('a[href="/trips/${tripId}"]')`)), "trashed trip still in active list");
    await a.shot("trips-undo.png");
    await anon.goto(local(cardUrl1));
    await anon.waitText("还没有旅行");
    // undo straight from the notice
    await a.click("撤销");
    await a.waitFor(`location.search.includes("restored=1")`, "restore redirect");
    await a.waitText("旅行已从回收站恢复");
    await anon.goto(local(cardUrl1));
    await anon.waitText("E2E 京都赏樱");
    // trash again, restore from the trash view
    await a.click("移入回收站");
    await a.click("确认移入回收站");
    await a.waitFor(`location.search.includes("trashed=")`, "list redirect 2");
    await a.goto(`${BASE}/trips?view=trash`);
    await a.waitText("E2E 京都赏樱");
    await a.shot("trips-trash.png");
    await a.goto(`${BASE}/trips/${tripId}`);
    await a.waitText("在回收站中");
    await a.click("恢复旅行");
    await a.waitText("旅行已从回收站恢复");
    await anon.goto(local(cardUrl1));
    await anon.waitText("E2E 京都赏樱");
  });

  await step("report lost, then reactivate", async () => {
    await a.goto(`${BASE}/cards/${cardId}`);
    await a.click("挂失");
    await a.click("确认挂失");
    await a.waitText("已挂失。");
    await anon.goto(local(cardUrl1));
    await anon.waitText("此卡已挂失");
    expect(!(await anon.text()).includes("E2E 京都赏樱"), "lost card leaks trip");
    await a.goto(`${BASE}/cards/${cardId}`);
    await a.click("解除挂失，恢复正常");
    await a.waitText("卡片已恢复正常。");
    await anon.goto(local(cardUrl1));
    await anon.waitText("E2E 京都赏樱");
  });

  await step("rotate: new URL works, old URL is dead", async () => {
    await a.goto(`${BASE}/cards/${cardId}`);
    await a.click("生成新链接并写卡");
    await a.click("确定，生成新链接");
    await a.waitText("已换码，旧链接立即失效");
    cardUrl2 = await a.eval(`document.querySelector('input[aria-label="卡片链接"]').value`);
    expect(cardUrl2 !== cardUrl1 && /\/c\/[A-Za-z0-9_-]{43}$/.test(cardUrl2), cardUrl2);
    await anon.goto(local(cardUrl1));
    await anon.waitText("找不到这张卡");
    await anon.goto(local(cardUrl2));
    await anon.waitText("E2E 京都赏樱");
  });

  await step("release (unbind) → unclaimed page", async () => {
    await a.goto(`${BASE}/cards/${cardId}`);
    await a.click("解除绑定并转让");
    await a.click("确认转让");
    await a.waitFor(`location.pathname === "/cards" && location.search.includes("released=1")`, "released redirect");
    await a.waitText("已转让");
    await anon.goto(local(cardUrl2));
    await anon.waitText("这张卡还没有主人");
    await anon.waitText("登录后认领");
    await anon.shot("c-unclaimed-mobile.png");
  });

  await step("B claims the card; A's trip did not travel along", async () => {
    await b.goto(local(cardUrl2));
    await b.click("认领这张卡");
    await b.waitFor(`location.pathname.startsWith("/cards/") && location.search.includes("claimed=1")`, "claim redirect");
    await b.waitText("认领成功");
    expect(!(await b.text()).includes("E2E 京都赏樱"), "A's trip visible to B");
    expect(!(await b.text()).includes("Trip Card 01 A"), "A's card name carried over");
    await anon.goto(local(cardUrl2));
    await anon.waitText("还没有旅行");
  });

  await step("B deletes the card → URL not found", async () => {
    await b.click("删除卡片");
    await b.click("永久删除");
    await b.waitFor(`location.search.includes("deleted=1")`, "deleted redirect");
    await anon.goto(local(cardUrl2));
    await anon.waitText("找不到这张卡");
  });

  await step("A: trash → permanent delete → empty trash", async () => {
    await a.goto(`${BASE}/trips/${tripId}`);
    await a.click("移入回收站");
    await a.click("确认移入回收站");
    await a.waitFor(`location.search.includes("trashed=")`, "list redirect");
    await a.goto(`${BASE}/trips/${tripId}`);
    await a.click("永久删除");
    await a.click("确认永久删除");
    await a.waitFor(`location.search.includes("view=trash")`, "trash redirect");
    await a.waitText("回收站是空的");
    // empty-trash with two trips
    for (const title of ["E2E 删除 1", "E2E 删除 2"]) {
      await a.goto(`${BASE}/trips/new`);
      await a.fill("title", title);
      await a.click("创建旅行");
      await a.waitText("旅行已创建");
      await a.click("移入回收站");
      await a.click("确认移入回收站");
      await a.waitText("已移入回收站");
    }
    await a.goto(`${BASE}/cards`);
    await a.waitText("还没有卡片");
    await a.goto(`${BASE}/trips?view=trash`);
    await a.click("清空回收站");
    await a.click("永久删除全部");
    await a.waitText("已永久删除 2 个旅行");
  });
} catch (e) {
  results.push(["FAIL", "harness", e.message]);
  console.log("FAIL  harness", e.message);
} finally {
  for (const id of users) await admin.auth.admin.deleteUser(id);
  chrome.kill();
  const failed = results.filter((r) => r[0] === "FAIL").length;
  console.log(`\n${results.length - failed}/${results.length} passed; ${users.length} test users deleted. Screenshots: ${OUT}`);
  process.exit(failed ? 1 : 0);
}
