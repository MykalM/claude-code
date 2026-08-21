# Phase 0 — the data layer and the wow's engine

The evaluation's eight agents converged on one gating requirement: **delete and
archive cannot ship on top of whole-sheet snapshot sync.** They proved it by
breaking it — 10 of 20 concurrent adds lost, check-offs criss-crossing between
phones, deleted cards resurrecting mid-sweep, offline work silently destroyed on
reconnect, and 129 KB of payload per tap at 128 cards.

This directory is that problem solved as portable, tested code — the piece of
Phase 0 that is hardest to get right and easiest to get wrong, ready to drop
under Trevio's store when repo access lands.

```
node --test evals/grocery-cards/phase0/sheet-core.test.mjs     # 17/17
```

## What it gives you

- **Per-item operations against stable card ids.** One tap is ~100 bytes on the
  wire instead of a 56 KB sheet snapshot — measured in the suite at **565×**.
- **Per-field clocks with a deterministic tiebreak.** Two people editing
  different fields of one card both keep their change; the same field resolves
  to the same winner on every device without coordination.
- **A hybrid logical clock**, so a device's own successive writes are strictly
  ordered while genuinely simultaneous cross-device writes stay tied (that tie is
  what the actor tiebreak exists to settle).
- **Tombstones, not deletions** — deletes replicate, undo is just a later write,
  and `purge()` *returns what it reclaimed* so the UI can say so out loud instead
  of silently destroying recoverable items.
- **Finish-trip that cannot resurrect.** The sweep writes `archivedTo` on a named
  id set; a partner's concurrent check touches `state` — different fields, so
  the race the agents reproduced is structurally impossible.
- **An offline queue.** Work made in a dead aisle is held in `pending()`, an
  incoming commit can never revert it, and reconnect replays it. Idempotent, so
  duplicate delivery is free.

## Proven through the real UI, not just unit tests

`gauntlet.mjs` runs the couple agent's own concurrency scenarios against the
reference UI twice — once on the snapshot transport the evaluation broke, once
with the same interface driving `sheet-core` (`?sync=ops`). Two phone-sized
browsers, a 120 ms simulated RTT on the sync path, one real offline window:

```
node evals/grocery-cards/phase0/gauntlet.mjs      # server must be running
```

| Scenario | snapshot sync | sheet-core ops |
|---|---|---|
| concurrent adds | **fail** | pass |
| 5+5 add burst | **fail** | pass |
| racing check-offs | **fail** | pass |
| dual edit, same card | pass | pass |
| delete under an open editor | pass | pass |
| finish trip vs partner's tap | pass | pass |
| offline work survives reconnect | **fail** | pass |
| | **3 / 7** | **7 / 7** |

Same UI, same gestures, same timings — only the transport differs. The three
failures that remain on the left are the couple agent's original findings
reproducing on demand: each partner's own items vanishing when both type at
once, five of five adds lost in a burst, and a dead-aisle check-off silently
reverted by the partner's next commit.

## `ink-gestures.mjs` — the wow feature's engine

Functional ink is the chosen wow: strike a card to check it, scribble to
delete, circle to nudge. Two things decide whether it lands or embarrasses you,
and both are here, with **no DOM in the module** so it runs under Skia in React
Native exactly as it does under SVG on the web:

- **Classification** — `classifyStroke(points, cardRects)` returns
  `strike | scribble | circle | doodle | dot` with the card it refers to.
  Direction reversals are tracked as a running sign with a deadband, because a
  real hand decelerates almost to zero at each turn; comparing only adjacent
  segments misses the reversal exactly where it happens (that bug was live in
  the first cut and is now a test).
- **Anchoring** — a stroke belongs to a **card**, not a screen position.
  `anchorStroke` stores points relative to the item; `projectStroke` re-places
  them after any reflow and returns `null` when the item is gone, so a mark
  about a deleted card dies with it instead of pointing at its neighbour.

The evaluation measured a doodle drifting **216 px onto the wrong card** after
three items were added above it, and the verdict was that unanchored ink between
partners is worse than no ink — "not THAT one" becomes a lie the app is telling.
`ink-drift.mjs` replays that exact repro against the running UI:

```
node evals/grocery-cards/phase0/ink-drift.mjs     # server must be running

after drawing:       {"title":"Oat milk","dist":2,"inkY":327,"anchor":"c4"}
after 3 adds above:  {"title":"Oat milk","dist":2,"inkY":543,"anchor":"c4"}
ink moved 216px with the sheet; still marks "Oat milk"
PASS — the mark stayed on its item
PASS — deleting the item removed its mark
```

Same 216 px — now travelled *with* the card instead of away from it.

## Integrating

```js
import { Sheet } from "./sheet-core.mjs";

const sheet = new Sheet({ actor: deviceOrUserId });

// local intent → ops (apply optimistically, then ship)
const ops = sheet.check(cardId);
transport.send(ops);

// remote ops in
transport.onMessage((ops) => { sheet.receive(ops); render(sheet.visible()); });

// reconnect
transport.onOpen(() => transport.send(sheet.pending()));
transport.onAck((ops) => sheet.ack(ops));
```

Reads are plain arrays, so the view layer stays dumb: `visible()`, `checked()`,
`saved()`, `deletedCards()`, `tripItems(id)`, and `liveCount()` — the last one
being what the rhythm/nudge engine should consume so *"the list has six things on
it"* stays true once stale cards exist.

## The test suite is the acceptance criteria

Every test is a failure an agent actually reproduced. If the shipped
implementation passes these, delete and archive are safe to release:

| Test | The failure it locks out |
|---|---|
| concurrent adds · 10+10 burst | items vanishing when both partners type at once |
| racing check-offs · same-card toggle | the two phones disagreeing about the cart |
| dual edit (different / same field) | a stale editor forking or clobbering a card |
| delete under an open editor | a deleted card resurrecting from a stale save |
| offline queue + replay | a check-off made in a dead aisle disappearing |
| finish trip vs a partner's tap | swept items resurrecting onto the sheet |
| trip history immutable | past trips losing items when you reshop from them |
| bulk delete + undo | restores dropping qty/note/author |
| idempotent + out-of-order delivery | duplicate or reordered transport |
| fuzz: 200 ops, 3 orderings | any divergence at all |
| purge honesty | silently destroying "recoverable" items |
| nudge counts | intelligence quoting a rotten list |
| payload size | snapshot sync at household scale |

## What this does *not* cover

The UI half of Phase 0 (swipe zones, undo snack, bulk bar, Trips drawer) is
demonstrated in [`../prototype/`](../prototype) and the live **Sheet Seven**
artifact. And the model here has to be reconciled with whatever Trevio's cards
actually look like — the first task of the in-app pass
([`../rerun/local-eval-prompt.md`](../rerun/local-eval-prompt.md)) is to find out
whether delete/archive is missing in the data model, the mutations, or only the
UI, which decides how much of this is a drop-in versus a migration.
