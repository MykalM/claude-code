// The couple agent's concurrency gauntlet, run against BOTH transports.
//   node harness/gauntlet.mjs
// Same UI, same scenarios: snapshot sync vs phase0/sheet-core ops.
import { chromium } from "playwright-core";

const BASE = "http://localhost:4780";
const LATENCY = 120;                       // simulated phone RTT on the sync path
const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium", args: ["--no-sandbox"] });

const sheetState = (p) => p.evaluate(() =>
  [...document.querySelectorAll("#sheet .card")]
    .map((c) => c.querySelector(".t").textContent + "|" + c.dataset.state).sort());
const titles = (p) => p.evaluate(() =>
  [...document.querySelectorAll("#sheet .card .t")].map((t) => t.textContent).sort());

async function makePair(mode, room) {
  const q = (u, s) => `${BASE}/?testbed=1&room=${room}&user=${u}&side=${s}` + (mode === "ops" ? "&sync=ops" : "");
  const ctxA = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const ctxB = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const A = await ctxA.newPage(), B = await ctxB.newPage();
  for (const p of [A, B]) {
    p.on("pageerror", (e) => console.log("  !! pageerror:", e.message));
    await p.route("**/commit", async (r) => { await new Promise((x) => setTimeout(x, LATENCY)); r.continue(); });
    await p.route("**/ops", async (r) => { await new Promise((x) => setTimeout(x, LATENCY)); r.continue(); });
  }
  await A.goto(q("Maya", "A")); await B.goto(q("Jordan", "B"));
  await A.waitForTimeout(700);
  return { A, B, ctxA, ctxB, close: () => Promise.all([ctxA.close(), ctxB.close()]) };
}

const scenarios = {
  async "concurrent adds"({ A, B }) {
    await A.fill("#addinput", "Tortilla chips"); await B.fill("#addinput", "Salsa verde");
    await Promise.all([A.press("#addinput", "Enter"), B.press("#addinput", "Enter")]);
    await A.waitForTimeout(1200);
    const [ta, tb] = [await titles(A), await titles(B)];
    const both = (t) => t.includes("Tortilla chips") && t.includes("Salsa verde");
    return { ok: both(ta) && both(tb) && ta.length === tb.length,
             detail: `A has ${ta.length} cards, B has ${tb.length}; both items present on A=${both(ta)} B=${both(tb)}` };
  },
  async "5+5 add burst"({ A, B }) {
    await Promise.all([
      A.evaluate(async () => { for (let i = 0; i < 5; i++) { const el = document.querySelector("#addinput"); el.value = "M" + i; el.dispatchEvent(new Event("input", { bubbles: true })); document.querySelector("#addbtn").click(); } }),
      B.evaluate(async () => { for (let i = 0; i < 5; i++) { const el = document.querySelector("#addinput"); el.value = "J" + i; el.dispatchEvent(new Event("input", { bubbles: true })); document.querySelector("#addbtn").click(); } }),
    ]);
    await A.waitForTimeout(2500);
    const [ta, tb] = [await titles(A), await titles(B)];
    const mine = (t, p) => t.filter((x) => /^[MJ]\d$/.test(x) && x[0] === p).length;
    return { ok: mine(ta, "M") === 5 && mine(ta, "J") === 5 && mine(tb, "M") === 5 && mine(tb, "J") === 5,
             detail: `A sees ${mine(ta, "M")}/5 hers + ${mine(ta, "J")}/5 his · B sees ${mine(tb, "M")}/5 + ${mine(tb, "J")}/5` };
  },
  async "racing check-offs"({ A, B }) {
    await Promise.all([A.locator("#c1").tap(), B.locator("#c4").tap()]);
    await A.waitForTimeout(1400);
    const st = async (p, id) => p.locator(id).getAttribute("data-state");
    const [a1, a4, b1, b4] = [await st(A, "#c1"), await st(A, "#c4"), await st(B, "#c1"), await st(B, "#c4")];
    return { ok: a1 === "cart" && a4 === "cart" && b1 === "cart" && b4 === "cart",
             detail: `A: c1=${a1} c4=${a4} · B: c1=${b1} c4=${b4}` };
  },
  async "dual edit, same card"({ A, B }) {
    await A.locator('#c3 [data-act="more"]').click();
    await B.locator('#c3 [data-act="more"]').click();
    await A.fill("#ed-t", "Key limes"); await A.locator("#ed-save").click();
    await A.waitForTimeout(600);
    await B.locator('#ed-cat button[data-cat="other"]').click(); await B.locator("#ed-save").click();
    await A.waitForTimeout(1400);
    const count = async (p) => p.locator("#sheet .card", { has: p.locator(".t", { hasText: "imes" }) }).count();
    const [ca, cb] = [await count(A), await count(B)];
    const [ta, tb] = [await sheetState(A), await sheetState(B)];
    return { ok: ca === 1 && cb === 1 && JSON.stringify(ta) === JSON.stringify(tb),
             detail: `lime cards A=${ca} B=${cb}; sheets ${JSON.stringify(ta) === JSON.stringify(tb) ? "identical" : "DIVERGED"}` };
  },
  async "delete under an open editor"({ A, B }) {
    await B.locator('#c6 [data-act="more"]').click();
    await B.fill("#ed-t", "Chicken thighs (boneless)");
    await A.locator('#c6 [data-act="more"]').click(); await A.locator("#ed-delete").click();
    await A.waitForTimeout(900);
    await B.locator("#ed-save").click().catch(() => {});
    await A.waitForTimeout(1400);
    const [ta, tb] = [await titles(A), await titles(B)];
    const gone = (t) => !t.some((x) => x.startsWith("Chicken"));
    return { ok: gone(ta) && gone(tb), detail: `deleted stays deleted on A=${gone(ta)} B=${gone(tb)}` };
  },
  async "finish trip vs partner's tap"({ A, B }) {
    for (const id of ["#c1", "#c4", "#c5"]) await A.locator(id).tap();
    await A.waitForTimeout(900);
    await A.locator("#finishwrap > summary").click();
    await Promise.all([A.locator("#ft-plain").click(), B.locator("#c7").tap()]);
    await A.waitForTimeout(2000);
    const [ta, tb] = [await sheetState(A), await sheetState(B)];
    const swept = (t) => !t.some((x) => /^(Avocados|Oat milk|Greek yogurt)\|/.test(x));
    return { ok: swept(ta) && swept(tb) && JSON.stringify(ta) === JSON.stringify(tb),
             detail: `no resurrection A=${swept(ta)} B=${swept(tb)}; sheets ${JSON.stringify(ta) === JSON.stringify(tb) ? "identical" : "DIVERGED"}` };
  },
  async "offline work survives reconnect"({ A, B, ctxA }) {
    await ctxA.setOffline(true);
    await A.locator("#c1").tap();
    await A.locator("#c4").tap();
    await A.fill("#addinput", "AA batteries"); await A.press("#addinput", "Enter");
    await A.waitForTimeout(400);
    await B.fill("#addinput", "Butter"); await B.press("#addinput", "Enter");   // partner commits meanwhile
    await A.waitForTimeout(900);
    await ctxA.setOffline(false);
    await A.evaluate(() => window.dispatchEvent(new Event("online")));
    await A.waitForTimeout(2500);
    const [ta, tb] = [await sheetState(A), await sheetState(B)];
    const kept = (t) => t.includes("Avocados|cart") && t.includes("Oat milk|cart") && t.some((x) => x.startsWith("AA batteries"));
    return { ok: kept(ta) && kept(tb) && t2(ta, tb), detail: `A kept its offline work=${kept(ta)}, reached B=${kept(tb)}` };
  },
};
const t2 = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const results = {};
for (const mode of ["snapshot", "ops"]) {
  console.log(`\n=== ${mode.toUpperCase()} transport ===`);
  results[mode] = {};
  for (const [name, fn] of Object.entries(scenarios)) {
    const room = `${mode}-${name.replace(/\W+/g, "")}-${Date.now().toString(36)}`;
    const pair = await makePair(mode, room);
    let r;
    try { r = await fn(pair); } catch (e) { r = { ok: false, detail: "threw: " + e.message.split("\n")[0] }; }
    results[mode][name] = r;
    console.log(`  ${r.ok ? "PASS" : "FAIL"}  ${name}\n        ${r.detail}`);
    await pair.close();
  }
}

console.log("\n\n| Scenario | snapshot sync | sheet-core ops |");
console.log("|---|---|---|");
for (const name of Object.keys(scenarios)) {
  console.log(`| ${name} | ${results.snapshot[name].ok ? "pass" : "**fail**"} | ${results.ops[name].ok ? "pass" : "**fail**"} |`);
}
const score = (m) => Object.values(results[m]).filter((r) => r.ok).length;
console.log(`\nsnapshot ${score("snapshot")}/7  ·  ops ${score("ops")}/7`);
await browser.close();
