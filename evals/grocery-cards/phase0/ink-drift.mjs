// Iris's repro, run against the live UI: draw beside a card, add items above,
// and check the mark is still on the item it was drawn on.
import { chromium } from "playwright-core";
const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium", args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
const A = await ctx.newPage();
A.on("pageerror", (e) => console.log("!! pageerror:", e.message));
await A.goto("http://localhost:4780/?testbed=1&room=ink-" + Date.now().toString(36) + "&user=Mykal&side=A");
await A.waitForTimeout(600);

const markedCard = () => A.evaluate(() => {
  const sr = document.querySelector("#stage").getBoundingClientRect();
  const all = [...document.querySelectorAll('#ink path[data-key]')];
  const p = all[all.length - 1];          // the stroke just drawn, not the seeded margin doodle
  if (!p) return { err: "no stroke" };
  const b = p.getBoundingClientRect();
  const cx = b.left + b.width / 2, cy = b.top + b.height / 2;
  let best = null, bestD = Infinity;
  for (const c of document.querySelectorAll("#sheet .card")) {
    const r = c.getBoundingClientRect();
    const d = Math.abs(r.top + r.height / 2 - cy);
    if (d < bestD) { bestD = d; best = c; }
  }
  return { title: best && best.querySelector(".t").textContent, dist: Math.round(bestD),
           inkY: Math.round(cy - sr.top), anchor: p.dataset.anchor || null };
});

// draw a short mark across the dairy card (Oat milk)
await A.locator("#pentool").click();
const box = await A.locator("#c4").boundingBox();
await A.mouse.move(box.x + 40, box.y + box.height / 2);
await A.mouse.down();
for (let i = 1; i <= 6; i++) await A.mouse.move(box.x + 40 + i * 12, box.y + box.height / 2 - (i % 2) * 6, { steps: 2 });
await A.mouse.up();
await A.waitForTimeout(500);
await A.locator("#pentool").click();
const before = await markedCard();
console.log("after drawing:      ", JSON.stringify(before));

// three items land above it — the reflow that broke the old implementation
for (const t of ["Apples", "Onions", "Garlic"]) {
  await A.fill("#addinput", t);
  await A.press("#addinput", "Enter");
  await A.waitForTimeout(250);
}
await A.waitForTimeout(600);
const after = await markedCard();
console.log("after 3 adds above: ", JSON.stringify(after));

const moved = after.inkY - before.inkY;
const ok = before.title === after.title && after.title === "Oat milk";
console.log(`\nink moved ${moved}px with the sheet; still marks "${after.title}"`);
console.log(ok ? "PASS — the mark stayed on its item" : "FAIL — the mark drifted to a different item");

// and when the item is deleted, its mark goes with it
await A.locator('#c4 [data-act="more"]').click();
await A.locator("#ed-delete").click();
await A.waitForTimeout(600);
const left = await A.evaluate(() => [...document.querySelectorAll('#ink path[data-anchor]')].length);
console.log(left === 0 ? "PASS — deleting the item removed its mark" : `FAIL — ${left} orphaned anchored stroke(s) left behind`);
await browser.close();
