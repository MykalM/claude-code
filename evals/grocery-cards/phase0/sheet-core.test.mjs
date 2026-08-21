// Every test here is a failure the evaluation's agents actually reproduced
// against snapshot sync. They are the acceptance criteria for Phase 0: if the
// shipped implementation passes these, delete and archive are safe to release.
//
//   node --test evals/grocery-cards/phase0/

import { test } from "node:test";
import assert from "node:assert/strict";
import { Sheet, wireSize } from "./sheet-core.mjs";

/** A controllable clock, so races are exact instead of hopeful. */
function clock(start = 1_000_000) {
  let t = start;
  return { now: () => t, tick: (n = 1) => (t += n), set: (v) => (t = v) };
}

/** Two devices, one household. */
function pair(c = clock()) {
  const A = new Sheet({ actor: "A", now: c.now });
  const B = new Sheet({ actor: "B", now: c.now });
  const sync = () => {
    const fromA = A.pending(), fromB = B.pending();
    B.receive(fromA); A.receive(fromB);
    A.ack(fromA); B.ack(fromB);
  };
  return { A, B, c, sync };
}

test("concurrent adds: both survive (the 10-of-20-lost burst)", () => {
  const { A, B, sync } = pair();
  A.add({ title: "Tortilla chips", cat: "pantry" });
  B.add({ title: "Salsa verde", cat: "pantry" });
  sync();
  const titles = (s) => s.visible().map((c) => c.title).sort();
  assert.deepEqual(titles(A), ["Salsa verde", "Tortilla chips"]);
  assert.deepEqual(titles(B), ["Salsa verde", "Tortilla chips"]);
});

test("burst of 10 + 10 adds: nothing is lost and both devices agree", () => {
  const { A, B, c, sync } = pair();
  for (let i = 0; i < 10; i++) { A.add({ title: `A${i}` }); B.add({ title: `B${i}` }); c.tick(); }
  sync();
  assert.equal(A.visible().length, 20);
  assert.equal(B.visible().length, 20);
  assert.equal(A.fingerprint(), B.fingerprint());
});

test("racing check-offs on different cards: both apply, no criss-cross", () => {
  const { A, B, c, sync } = pair();
  A.add({ id: "milk", title: "Oat milk" });
  A.add({ id: "bread", title: "Sourdough" });
  sync();
  c.tick();
  A.check("milk");          // same instant, different cards
  B.check("bread");
  sync();
  for (const s of [A, B]) {
    assert.equal(s.card("milk").state, "cart", "milk should be checked on both");
    assert.equal(s.card("bread").state, "cart", "bread should be checked on both");
  }
});

test("same-card toggle race: one deterministic outcome, identical on both", () => {
  const { A, B, c, sync } = pair();
  A.add({ id: "eggs", title: "Eggs" });
  sync();
  c.tick();
  A.check("eggs");     // exactly simultaneous, opposite intents
  B.uncheck("eggs");
  sync();
  assert.equal(A.card("eggs").state, B.card("eggs").state);
  assert.equal(A.fingerprint(), B.fingerprint());
});

test("dual edit of different fields: both partners' changes survive", () => {
  const { A, B, c, sync } = pair();
  A.add({ id: "limes", title: "Limes", cat: "produce" });
  sync();
  c.tick();
  A.set("limes", { title: "Key limes" });   // she renames
  B.set("limes", { cat: "other" });         // he re-aisles, same moment
  sync();
  assert.equal(A.card("limes").title, "Key limes");
  assert.equal(A.card("limes").cat, "other");
  assert.equal(A.fingerprint(), B.fingerprint());
});

test("dual edit of the same field: deterministic winner, no duplicate card", () => {
  const { A, B, c, sync } = pair();
  A.add({ id: "yog", title: "Yogurt" });
  sync();
  c.tick();
  A.set("yog", { title: "Greek yogurt" });
  B.set("yog", { title: "Skyr" });
  sync();
  assert.equal(A.card("yog").title, B.card("yog").title);
  assert.equal(A.visible().length, 1, "a stale editor must never fork the card");
});

test("delete under an open editor: the delete wins and the edit cannot resurrect it", () => {
  const { A, B, c, sync } = pair();
  A.add({ id: "chx", title: "Chicken thighs" });
  sync();
  c.tick();
  A.delete("chx");                                   // she deletes
  c.tick();
  B.set("chx", { title: "Chicken thighs (boneless)" }); // his stale editor saves after
  sync();
  assert.equal(A.card("chx").deleted, true, "the card stays deleted");
  assert.equal(B.card("chx").deleted, true);
  assert.equal(A.visible().length, 0, "and never reappears on the sheet");
});

test("offline: changes queue and replay on reconnect, nothing silently lost", () => {
  const { A, B, c, sync } = pair();
  A.add({ id: "m", title: "Oat milk" });
  A.add({ id: "b", title: "Bread" });
  sync();

  // A goes offline in the store: three real actions, no connectivity.
  c.tick();
  A.check("m");
  A.check("b");
  A.add({ id: "batt", title: "AA batteries" });
  assert.equal(A.pending().length, 3, "offline work is held, not dropped");

  // Meanwhile B keeps shopping from home.
  c.tick();
  B.add({ id: "butter", title: "Butter" });
  const fromB = B.pending();
  A.receive(fromB);                       // B's commit lands on A first
  assert.equal(A.card("m").state, "cart", "an incoming commit must not revert A's own work");

  sync();                                  // A reconnects
  assert.equal(A.pending().length, 0);
  for (const s of [A, B]) {
    assert.equal(s.card("m").state, "cart");
    assert.equal(s.card("b").state, "cart");
    assert.ok(s.card("batt"), "the offline add reaches the other phone");
    assert.ok(s.card("butter"));
  }
});

test("finish trip while a partner checks a card: nothing resurrects", () => {
  const { A, B, c, sync } = pair();
  for (const [id, title] of [["av", "Avocados"], ["om", "Oat milk"], ["sd", "Sourdough"], ["c5", "Kimchi"]])
    A.add({ id, title });
  sync();
  A.check("av"); A.check("om"); A.check("sd");
  sync();

  c.tick();
  A.finishTrip({ ids: ["av", "om", "sd"], date: "Thu, Aug 21", totalCents: 1552 });
  B.check("c5");                       // his tap lands in the same instant
  sync();

  for (const s of [A, B]) {
    const live = s.visible().map((x) => x.id);
    assert.deepEqual(live, ["c5"], "swept items stay swept; the late check stays on the sheet");
    assert.equal(s.card("c5").state, "cart", "and his check is not lost");
  }
  assert.equal(A.fingerprint(), B.fingerprint());
});

test("trip history is immutable: bring-back copies instead of consuming the row", () => {
  const { A, sync } = pair();
  A.add({ id: "om", title: "Oat milk", qty: "2", cat: "dairy" });
  A.check("om");
  const [tripOp] = A.finishTrip({ ids: ["om"], date: "Sat, Aug 15", totalCents: 499 });
  const tripId = tripOp.trip.id;
  sync();

  A.bringBack("om", { fromTrip: tripId });
  assert.equal(A.tripItems(tripId).length, 1, "the past trip still lists its item");
  const back = A.visible();
  assert.equal(back.length, 1);
  assert.equal(back[0].title, "Oat milk");
  assert.equal(back[0].qty, "2", "and the reshopped card keeps its metadata");
  assert.notEqual(back[0].id, "om", "as a new card, so history keeps adding up");
});

test("bulk delete then undo restores every card with metadata and author intact", () => {
  const { A, sync } = pair();
  A.add({ id: "a", title: "Avocados", qty: "3", note: "ripe", by: "B" });
  A.add({ id: "l", title: "Limes", qty: "4", note: "for tacos", flag: "nudge" });
  sync();

  A.deleteMany(["a", "l"]);
  assert.equal(A.visible().length, 0);
  A.restore("a"); A.restore("l");            // one aggregate undo

  const byId = Object.fromEntries(A.visible().map((c) => [c.id, c]));
  assert.equal(byId.a.qty, "3");
  assert.equal(byId.a.note, "ripe");
  assert.equal(byId.a.by, "B", "restores must not reattribute the card to whoever undid");
  assert.equal(byId.l.flag, "nudge");
});

test("replaying the same ops is a no-op (idempotent transport)", () => {
  const { A, B } = pair();
  const ops = [...A.add({ id: "x", title: "Coffee" }), ...A.set("x", { qty: "2" })];
  B.receive(ops);
  B.receive(ops);            // duplicate delivery
  B.receive(ops.slice().reverse());
  assert.equal(B.visible().length, 1);
  assert.equal(B.card("x").qty, "2");
});

test("out-of-order delivery converges: a set arriving before its add is not dropped", () => {
  const { A, B } = pair();
  const add = A.add({ id: "q", title: "Quinoa", cat: "pantry" });
  const set = A.set("q", { qty: "1" });
  B.receive(set);            // reversed on the wire
  B.receive(add);
  assert.equal(B.card("q").title, "Quinoa");
  assert.equal(B.card("q").qty, "1");
});

test("fuzz: 200 interleaved ops in random order converge to identical state", () => {
  const c = clock();
  const source = new Sheet({ actor: "A", now: c.now });
  const ids = [];
  const ops = [];
  for (let i = 0; i < 200; i++) {
    c.tick();
    const roll = i % 7;
    if (roll === 0 || ids.length === 0) {
      const id = `f${i}`;
      ids.push(id);
      ops.push(...source.add({ id, title: `Item ${i}`, cat: i % 2 ? "produce" : "dairy" }));
    } else {
      const id = ids[i % ids.length];
      if (roll === 1) ops.push(...source.check(id));
      else if (roll === 2) ops.push(...source.uncheck(id));
      else if (roll === 3) ops.push(...source.set(id, { qty: String(i % 5) }));
      else if (roll === 4) ops.push(...source.saveForLater(id));
      else if (roll === 5) ops.push(...source.delete(id));
      else ops.push(...source.nudge(id, i % 2 === 0));
    }
  }
  // Deal the same ops to three devices in three different orders.
  const orders = [
    ops.slice(),
    ops.slice().reverse(),
    ops.slice().sort((a, b) => (a.id < b.id ? -1 : 1)),
  ];
  const prints = orders.map((order) => {
    const s = new Sheet({ actor: "Z", now: c.now });
    s.receive(order);
    return s.fingerprint();
  });
  assert.equal(prints[0], prints[1], "reverse order must converge");
  assert.equal(prints[0], prints[2], "shuffled order must converge");
  assert.equal(prints[0], source.fingerprint(), "and match the originating device");
});

test("purge reports what it reclaimed instead of silently destroying it", () => {
  const c = clock();
  const s = new Sheet({ actor: "A", now: c.now });
  s.add({ id: "old", title: "Kale" });
  s.delete("old");
  s.add({ id: "fresh", title: "Basil" });
  s.delete("fresh");

  assert.deepEqual(s.purge(30 * 24 * 3600 * 1000), [], "nothing is reclaimed early");
  c.set(c.now() + 31 * 24 * 3600 * 1000);
  s.delete("fresh");                       // touched today, so it survives
  const gone = s.purge(30 * 24 * 3600 * 1000);
  assert.deepEqual(gone, ["old"]);
  assert.ok(s.card("fresh"), "recently deleted items stay recoverable");
});

test("nudge counts exclude deleted and archived cards", () => {
  const { A } = pair();
  A.add({ id: "1", title: "One" });
  A.add({ id: "2", title: "Two" });
  A.add({ id: "3", title: "Three" });
  A.delete("1");
  A.saveForLater("2");
  assert.equal(A.liveCount(), 1, '"the list has N things on it" must count only live cards');
});

test("per-op payload is orders of magnitude smaller than a whole-sheet snapshot", () => {
  const s = new Sheet({ actor: "A" });
  for (let i = 0; i < 128; i++) s.add({ id: `c${i}`, title: `Bulk item ${i}`, cat: "pantry", note: "note" });
  s.ack(s.pending());

  const tapOps = s.check("c7");
  const perOp = wireSize(tapOps);
  const snapshot = wireSize([...s.cards.values()]);   // what snapshot sync ships per tap

  assert.ok(perOp < 400, `one tap should cost a few hundred bytes, got ${perOp}`);
  assert.ok(snapshot / perOp > 40, `snapshot is ${(snapshot / perOp).toFixed(0)}x an op — the reason snapshot sync was ruled out`);
  console.log(`      · one tap: ${perOp} B  ·  whole-sheet snapshot: ${(snapshot / 1024).toFixed(1)} KB  ·  ${(snapshot / perOp).toFixed(0)}x`);
});

test("undoing a closed trip returns its items to the sheet on both devices", () => {
  const { A, B, sync } = pair();
  A.add({ id: "x", title: "Rice" });
  A.add({ id: "y", title: "Beans" });
  A.check("x"); A.check("y");
  sync();
  const [tripOp] = A.finishTrip({ ids: ["x", "y"], date: "Thu" });
  sync();
  assert.equal(B.visible().length, 0, "the sweep reaches the partner");

  A.reopenTrip(tripOp.trip.id);
  sync();
  for (const s of [A, B]) {
    assert.equal(s.visible().length, 2, "undo returns both items");
    assert.equal(s.closedTrips().length, 0, "and the trip record is no longer listed");
  }
  assert.equal(A.fingerprint(), B.fingerprint());
});
