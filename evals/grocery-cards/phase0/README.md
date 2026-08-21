# Phase 0 — `sheet-core`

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
