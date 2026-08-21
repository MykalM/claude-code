// The store run, driven end to end, as the end user lives it:
//   connection request → accept → invitation → decline → rejoin → chat →
//   shop → add mid-trip → a question that stops the run → receipt.
// Served over http, not file://, because the connection is remembered in
// localStorage and file:// origins can't write it.
// playwright-core is resolved from next to this file by default; point
// PW_FROM at any directory that has it installed to borrow that copy:
//   PW_FROM=/some/project node storerun.test.mjs
import { createRequire } from "node:module";
const require_ = createRequire(process.env.PW_FROM ? process.env.PW_FROM + "/x.js" : import.meta.url);
const { chromium } = require_("playwright-core");
const BASE = process.env.SIM_BASE || "http://127.0.0.1:4791/store-run.html";
const FILE = BASE + "?speed=0.08";
const S = process.env.SIM_SHOTS || "";   // set it to capture screenshots
let fails = 0;
const ok = (m) => console.log("  PASS  " + m);
const bad = (m) => { fails++; console.log("  FAIL  " + m); };
const check = (cond, m) => (cond ? ok(m) : bad(m));

// The pre-installed Chromium, not a downloaded one — versions differ.
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/opt/pw-browsers/chromium",
  args: ["--no-sandbox"],
});
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: 2 });
const p = await ctx.newPage();
p.on("pageerror", (e) => bad("pageerror: " + e.message));
await p.goto(FILE);
await p.waitForTimeout(300);

const left = () => p.evaluate(() => window.__sim.remaining);
const stage = () => p.evaluate(() => window.__sim.stage);
const count = () => p.locator("#count").textContent();
const settle = () => p.evaluate(() => window.__sim.settle());
const pause = () => p.evaluate(() => window.__sim.pause());
const resume = () => p.evaluate(() => window.__sim.resume());

console.log("\n0 · THE CONNECTION REQUEST");
check(await p.locator("#connect").isVisible(), "a connection request is waiting when you open the app");
const friend = await p.evaluate(() => window.__sim.them);
check((await p.locator("#connect h1").textContent()).includes(friend), `it says who wants to connect (${friend})`);
check(await p.locator("#invite").isHidden(), "and nothing is shared yet — no invitation until you accept");
const myname = await p.inputValue("#mename");
check(myname === "Mykal", `you are the end user, named (“${myname}”), not a placeholder`);
check((await p.locator("#connnote").textContent()).includes(myname), "the note is addressed to you by name");
check((await p.locator("#connme").textContent()) === "M", "your avatar carries your initial");
if (S) await p.screenshot({ path: S + "/run-0-connect.png" });

console.log("\n0b · THE NAME IS YOURS TO SET");
await p.fill("#mename", "Sam");
await p.waitForTimeout(120);
check((await p.locator("#connnote").textContent()).includes("Sam"), "changing it repaints the note");
check((await p.locator("#connme").textContent()) === "S", "and the avatar");
await p.fill("#mename", "Mykal");
await p.locator("#mename").blur();
await p.waitForTimeout(120);
check((await p.evaluate(() => window.__sim.me)) === "Mykal", "and it's kept once you're done typing");

console.log("\n0c · DECLINING THE CONNECTION");
await p.locator("#connect-no").click();
await p.waitForTimeout(150);
check(await p.locator("#unconnected").isVisible(), "“Not now” leaves you unconnected");
check(await p.locator("#invite").isHidden(), "and no run invitation reaches you");
check((await stage()) === "unconnected", "state records it");

console.log("\n0d · ACCEPTING IT");
await p.locator("#connect-later").click();
await p.waitForTimeout(200);
check((await p.locator("#connectedh1").textContent()).includes("Mykal"), "accepting confirms the pair by name: " + (await p.locator("#connectedh1").textContent()));
check(await p.evaluate(() => window.__sim.connected) === true, "you are connected");
if (S) await p.screenshot({ path: S + "/run-0b-connected.png" });
await p.waitForSelector("#invite:not([hidden])", { timeout: 15000 })
  .then(() => ok("and the invitation arrives on its own, because you're connected"))
  .catch(() => bad("the invitation never arrived after connecting"));

console.log("\n1 · THE INVITATION");
check((await p.locator("#invite h1").textContent()).includes("H-E-B"), "it names the store and who's going");
check((await p.locator("#invitesub").textContent()).includes("Mykal"), "it speaks to you by name");
check(await p.locator("#banner").isVisible(), "with the connection still visible above it");
const peek = await p.locator("#peek li").count();
check(peek === 5, `it previews what's already on the list (${peek} chips incl. the +more)`);
if (S) await p.screenshot({ path: S + "/run-1-invite.png" });

console.log("\n2 · DECLINING THE RUN");
await p.locator("#decline").click();
await p.waitForTimeout(150);
check(await p.locator("#declined").isVisible(), "declining is respected — you're out of the run");
check(await p.locator("#run").isHidden(), "and the list is not shown");
check((await stage()) === "declined", "state records the decline");
check(await p.evaluate(() => window.__sim.connected) === true, "but you stay connected — declining a trip isn't unfriending");
if (S) await p.screenshot({ path: S + "/run-2-declined.png" });

console.log("\n3 · CHANGING YOUR MIND");
await p.locator("#rejoin").click();
await pause();                       // freeze the shopper; assert on a still list
await p.waitForTimeout(150);
check(await p.locator("#run").isVisible(), "you can still join after declining");
const start = await left();
check(start === 7, `the run opens with the full list (${start} to get)`);
check((await count()).includes("7"), "the counter agrees: " + (await count()).replace(/\s+/g, " "));

console.log("\n3b · THEY SAY SOMETHING");
await settle();
check((await p.evaluate(() => window.__sim.msgs.length)) >= 1, "they open with a message when you join");
const un = await p.evaluate(() => window.__sim.unread);
check(un >= 1, `the dock shows it unread (${un})`);
check(await p.locator("#unread").isVisible(), "with a badge you can't miss");
check((await p.locator("#chatpeek").textContent()).startsWith(friend + ":"), "and the line itself: " + (await p.locator("#chatpeek").textContent()));
if (S) await p.screenshot({ path: S + "/run-3a-unread.png" });

console.log("\n3c · YOU CHAT BACK");
await p.locator("#chatbtn").click();
await p.waitForTimeout(200);
check(await p.locator("#sheet").isVisible(), "tapping the strip opens the thread");
check((await p.evaluate(() => window.__sim.unread)) === 0, "opening it clears the unread count");
check(await p.locator(".msg.them").count() >= 1, "their message is in the thread");
await p.fill("#say", "grab a lime if they look good");
await p.press("#say", "Enter");
await p.waitForTimeout(120);
check(await p.locator(".msg.me").count() === 1, "your message posts to the thread");
check((await p.locator("#seen").textContent()) === "Delivered", "and reports itself delivered");
const sawTyping = await p.waitForSelector("#typing", { timeout: 6000 }).then(() => true).catch(() => false);
check(sawTyping, "you see them typing before the reply lands");
if (S) await p.screenshot({ path: S + "/run-3b-chat.png" });
await settle();
check(await p.locator(".msg.them").count() >= 2, "they reply");
check((await p.locator("#seen").textContent()) === "Seen", "and your message flips to Seen");
await p.locator("#shclose").click();
await p.waitForTimeout(150);
check(await p.locator("#sheet").isHidden(), "back to the list");

console.log("\n4 · THE LIST SUBTRACTS AS THEY SHOP");
await resume();
const seen = [];
for (let i = 0; i < 3; i++) {
  const before = await left();
  await p.waitForFunction((b) => window.__sim.remaining < b, before, { timeout: 15000 });
  seen.push(`${before}→${await left()}`);
}
check(seen.length === 3, "the count goes down on its own as they pick things up: " + seen.join(", "));
const gotByThem = await p.locator(".item[data-got] .gotby", { hasText: friend }).count();
check(gotByThem >= 3, `picked items are struck through and attributed (${gotByThem} say “${friend} got it”)`);
if (S) await p.screenshot({ path: S + "/run-3-shopping.png" });

await pause();
await p.waitForTimeout(120);

console.log("\n5 · YOU UPDATE THE LIST MID-TRIP");
const beforeAdd = await left();
await p.fill("#add", "2 lemons");
await p.press("#add", "Enter");
await p.waitForTimeout(250);
const afterAdd = await left();
check(afterAdd === beforeAdd + 1, `adding puts it on the run (${beforeAdd} → ${afterAdd} to get)`);
const lemon = p.locator(".item", { has: p.locator(".nm", { hasText: "Lemons" }) }).first();
check(await lemon.isVisible(), "your item appears on the shared list");
check((await lemon.getAttribute("data-by")) === "me", "and it's attributed to you, not them");
check((await lemon.locator(".qty").textContent()) === "2", "“2 lemons” parsed the quantity");
await settle();
check((await p.locator(".msg.them").last().textContent()).includes("lemons"), "and they answer it in the thread: “" + (await p.locator(".msg.them").last().textContent()) + "”");

console.log("\n6 · YOU PICK SOMETHING UP YOURSELF");
const beforePick = await left();
await lemon.click();
await p.waitForTimeout(200);
check((await left()) === beforePick - 1, `tapping it subtracts it (${beforePick} → ${await left()})`);
check((await lemon.locator(".gotby").textContent()).includes("you"), "and credits you with getting it");

console.log("\n7 · UNDO — PUT IT BACK");
await lemon.click();
await p.waitForTimeout(200);
check((await left()) === beforePick, `tapping again puts it back (${await left()} to get)`);
await lemon.click();   // take it again so the trip can finish

console.log("\n8 · THEY ADD SOMETHING TOO");
await p.evaluate(() => window.__sim.ghostNow());
const hadGhost = await p.waitForSelector("#ghost", { timeout: 20000 }).then(() => true).catch(() => false);
check(hadGhost, "you see them typing on the list before the item lands");
await p.waitForFunction(() => window.__sim.items.some((i) => i.name === "Tortilla chips"), null, { timeout: 20000 })
  .then(() => ok("their item joins the run")).catch(() => bad("their item never arrived"));
await pause();

console.log("\n9 · THE QUESTION THAT STOPS THE RUN");
await resume();
await p.waitForFunction(() => !!window.__sim.ask, null, { timeout: 25000 })
  .then(() => ok("they hit the one item with a preference on it and stop to ask"))
  .catch(() => bad("they never asked"));
const askItem = p.locator(".item[data-ask]");
check((await askItem.count()) === 1, "the card itself is flagged as waiting on you");
check((await askItem.locator(".asking").textContent()) === "answer", "with something to do about it");
const stuck = await left();
await p.waitForTimeout(1400);
check((await left()) === stuck, `and the run genuinely waits — nothing moves while it's unanswered (${stuck} to get, still)`);
if (S) await p.screenshot({ path: S + "/run-4-asking.png" });

console.log("\n9b · ANSWERING IT FROM THE CARD");
await askItem.click();
await p.waitForTimeout(200);
check(await p.locator("#sheet").isVisible(), "tapping the flagged card opens the question, it doesn't tick it off");
check((await p.locator(".msg.them .about").last().textContent()).includes("Greek yogurt"),
  "the question is anchored to the item: " + (await p.locator(".msg.them .about").last().textContent()));
const chips = await p.locator(".quick button").allTextContents();
check(chips.join("|") === "Fage|Chobani|skip it", "with one-tap answers so you don't type in a store: " + chips.join(" / "));
await p.locator(".quick button", { hasText: "Fage" }).click();
await settle();
check((await p.evaluate(() => window.__sim.ask)) === null, "answering clears it");
check(await p.locator(".item[data-ask]").count() === 0, "the card is no longer waiting");
const renamed = await p.evaluate(() => window.__sim.items.some((i) => i.name === "Fage yogurt" && i.got));
check(renamed, "your answer changed the list — “Greek yogurt” is now “Fage yogurt”, in the cart");
await p.locator("#shclose").click().catch(() => {});

console.log("\n10 · THE TRIP CLOSES ITSELF");
await resume();
await p.waitForFunction(() => window.__sim.closed === true, null, { timeout: 60000 })
  .then(() => ok("when the last thing is picked up, the run closes")).catch(() => bad("trip never closed"));
await p.waitForTimeout(400);
check(await p.locator(".receipt").isVisible(), "a receipt is waiting for you");
const total = await p.locator(".tl.grand b").textContent();
check(/^\$\d+\.\d{2}$/.test(total), "with a real total: " + total);
const split = await p.locator("#rsplit").textContent();
check(split.includes("split"), "and the split: " + split);
const lines = await p.locator(".rline").count();
check(lines === 9, `every item is itemised (${lines} lines — 7 seeded + your lemons + their chips)`);
check(await p.locator("#dock").isHidden(), "the add box is gone once the trip is closed");
check(await p.locator("#sheet").isHidden(), "and so is the chat");
if (S) await p.screenshot({ path: S + "/run-5-receipt.png" });

console.log("\n11 · NEXT TIME YOU OPEN IT");
await p.locator("#again").click();
await p.waitForFunction(() => !!window.__sim && window.__sim.stage !== "done", null, { timeout: 15000 });
check(await p.locator("#connect").isHidden(), "you aren't asked to friend them twice — the connection stuck");
check(await p.locator("#invite").isVisible(), "it opens straight on a fresh invitation");
check((await p.inputValue("#mename")) === "Mykal", "and this phone still knows your name");

console.log("\n12 · STARTING OVER ON PURPOSE");
await p.goto(FILE + "&fresh=1");
await p.waitForFunction(() => !!window.__sim, null, { timeout: 15000 });
check(await p.locator("#connect").isVisible(), "?fresh=1 brings the connection request back");

console.log(fails ? `\n${fails} FAILED` : "\nALL PASSED");
await browser.close();
process.exitCode = fails ? 1 : 0;
