# In-app verification — what the real codebase says

Run on the founder's MacBook against `~/dev/Trevio` (the cloud session cannot reach
`mykalmorton/trevio`), read-only, three parallel Explore agents, one per question.
Every claim below carries file:line evidence returned by that pass.

**This file exists because the verification contradicted the evaluation.** The report
in [`report.md`](./report.md) was built from the founder's complaint list plus
secondhand evidence, and clearly labelled provisional. Three of its load-bearing
assumptions turned out to be wrong. They are corrected here, and the corrections are
more useful than the original.

---

## 1 · Delete and archive are NOT missing. They are defeated.

The evaluation's central premise — "cards cannot be deleted or archived" — is true as
an *experience* and false as a *diagnosis*. The capability is complete at all three
layers:

| Layer | Evidence |
|---|---|
| Data model | `MemoryItem` carries `deletedAt`, `archivedAt`, `status` — `packages/db/prisma/schema.prisma:936` |
| Mutations | `memory.delete` (`memory.ts:9435`), `memory.userArchive` (`memory.ts:9473`) |
| UI | Swipe actions wire straight to them — `SwipeableMemoryCard.tsx:87-88` |

A grocery card is a `MemoryItem` with `category=groceries`; its shape is
`GroceryCardItem` at `apps/api/src/lib/lists/groceryListMemory.ts:38`.

**The real defect is a resurrection bug in the sync engine.** Cards are written by one
engine, `runSync` (create `:348`, update `:339`, soft-delete `:332`), triggered by nine
list mutations in `list.ts`. Its lookup filters only `deletedAt: null` and **ignores
`archivedAt`** — `apps/api/src/lib/lists/groceryListMemory.ts:279`.

So the next write to the list **recreates a deleted card and overwrites an archived
one**. The user's delete succeeds; auto-sync silently undoes it. That is why the feature
reads as "you cannot delete" from the outside.

This changes the cost of the fix by an order of magnitude: a guard in one function, not
a schema migration, not new mutations, not new UI.

## 2 · Sync is better than the evaluation assumed

- Transport: a raw `ws` WebSocket "poke" (`apps/api/src/routes/listRealtime.ts:67`)
  with a 7.5s tRPC polling fallback.
- **Writes are per-item tRPC mutations** — not whole-list snapshots.
- The realtime frame is an empty `{t:'changed'}` that triggers a whole-list refetch.
- Conflicts: server-authoritative, per-item last-write-wins, under a **per-list DB
  lock**. No versions or CRDT.

**Correction to the report.** The evaluation's most-repeated finding — concurrent adds
clobbering each other, check-offs criss-crossing between phones — was measured against
the *reference testbed's* deliberately naive whole-region snapshot transport. Trevio
does not have that transport. Per-item writes plus a per-list lock already prevent the
class of loss the persona agents demonstrated. The gauntlet's "snapshot 3/7 vs ops 7/7"
compared two of my own transports; it never described this codebase.

**What does survive:** grocery list edits have **no offline queue**. An outbox exists
but is scoped to photo captures only, so an edit made without connectivity fails
silently rather than replaying. That was Sam's in-store finding, and it is real here.

## 3 · Ink is already anchored — to a comment, not a card

Drawing is Skia + PanResponder; strokes are stored as `number[]` on
`MemoryComment.drawing`, in **normalised 0..1 fractions of the note's own canvas box**
(`apps/mobile/src/ui/noteDrawing.ts:10-16`) — not screen pixels. The `MemoryComment`
row is the anchor.

**Correction to the report.** The 216px wrong-card drift measured in the reference does
not apply. Trevio's ink cannot drift on reflow, because it was never in screen space.

The remaining gap is different and smaller than described: strokes are anchored to a
*note*, not to a *grocery card*, so there is no card-level ink today and therefore no
strike-to-check / scribble-to-delete / circle-to-nudge. The wow feature is a **new
capability on a sound foundation**, not a rescue of a broken one.

Live typing is an ephemeral WebSocket typing ghost; chat is `ListChatSheet.tsx`, one
thread per list on the shared comments surface.

---

## What this does to the grade

| Dimension | Was | Now | Why |
|---|---|---|---|
| Card lifecycle | 2/7 | **4/7** | Fully built and wired; defeated by one unguarded lookup. Still broken for the user, but the engineering is there and the fix is hours. |
| Resilience | 3/7 | **4/7** | Per-item writes, server-authoritative, per-list lock. Genuinely missing: an offline queue for list edits. |
| Real-time quality | 3/7 | **4/7** | Normalised stroke storage, a real WS layer with a polling fallback, ephemeral typing. Below the founder's own bar on looks/function, but structurally sound. |

**Overall: 3.5 → ~4.5 / 7**, and — more importantly — the distance to 7 is shorter than
the report estimated. Phase 0 is no longer a rebuild; it is a guard, an offline queue,
and the interaction work.

## Outcome — the fix is written, tested, and under review

The local session applied the tombstone patch on branch `fix/grocery-card-tombstone`.

**Before the patch**, run against the repo's own test fakes: cases 5, 6 and 8 fail —
delete minted a replacement card, archive was rewritten in place, and a half-shopped
run that was then deleted resurrected. Cases 7 and 9 already passed.

**After**: all nine new tests pass, the full `src/lib/lists/` suite is green (277 tests,
13 files, no regressions) and `tsc --noEmit` is clean on `apps/api`.

Case 8 failing beforehand is what justified the one place this session pushed back on
the local design: it proposed reusing `isResumableRun`'s `every` test, and `some` is
correct. With `every`, the tombstone lapses the moment one picked-up row is cleared —
so case 8 would have passed before *and* after, and the bug would have shipped behind a
guard.

Two review findings went back on the bus:

1. **The engine tombstones its own cards.** The abandoned-run branch writes `deletedAt`
   itself, and that row is indistinguishable from a user deletion while still carrying
   the run's members in metadata. If any path restores a soft-deleted `ListItem` rather
   than inserting a new row, that engine-authored retirement suppresses a legitimate
   future card. Fix: clear membership as the card is retired, so the tombstone lapses.
2. **Confirm the test fake honours `OR` / `not: null`.** The repo documents that its
   vitest fake executes no SQL and that a raw-SQL bug once shipped green. If the fake
   ignores unimplemented operators, the new retired-rows query could be green without
   its filter ever being exercised.

Neither blocks the approach; both are cheap. A staging smoke against real Postgres is
still owed, since the new query has only ever run against the fake.

## Corrected next actions

1. **The resurrection guard** (hours). In `runSync`'s lookup, stop ignoring
   `archivedAt`, and refuse to resurrect a card whose `deletedAt`/`archivedAt` is set
   unless the source list item changed *after* the retirement timestamp. Clear
   `archivedAt` only on an explicit un-archive. Consider also propagating card deletion
   back to the source list item so the two representations cannot disagree.
2. **Offline queue for list edits** (days). Widen the existing capture outbox to cover
   list mutations, with replay on reconnect and a visible pending state.
3. **The wow — card-level ink** (weeks). Strike / scribble / circle on grocery cards.
   `phase0/ink-gestures.mjs` still applies: its classifier is transport-agnostic and its
   anchoring model matches how Trevio already thinks (normalised, row-anchored).

## What in `phase0/` still earns its place

- **`ink-gestures.mjs`** — yes. The classifier is the wow's core logic and Trevio has no
  equivalent. Skia takes points, which is exactly what this module speaks.
- **`sheet-core.mjs`** — mostly **no**, and this should be said plainly. It solves
  whole-snapshot sync loss, which Trevio does not have. Its offline-queue design and its
  tombstone semantics remain useful as a reference for action 2; the merge engine does
  not need to ship.
- **The persona findings on UX** (undo affordances, bulk actions, store mode, contrast,
  focus, motion) — unaffected by any of this. They were about interaction, not
  architecture, and they still stand.
