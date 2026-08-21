# The resurrection guard — `groceryListMemory.ts`

> **This file was rewritten after the real source arrived over the bus.** The first
> version assumed one card per grocery item, matched by `listItemId`. That is not what
> Trevio does, and the guard it specified would not have compiled, let alone worked.
> What follows is written against the actual module.

## What the card actually is

**A card is a RUN, not an item.** One `MemoryItem` per shopping trip, carrying up to 40
members in `metadata.groceryList.items`, each keyed by `ListItem` id. The module says
its own contract twice, at `:22-25` and `:144-146`:

> A timeline card is a nicety; the LIST is the record, and nothing here may ever fail a
> list write.

`runSync` finds the current card by pulling the 60 most recently touched grocery
memories, filtering them by `metadata.groceryList.listId`, and taking the first `OPEN`
one — or a just-closed one that `isResumableRun` says is still the same trip.

## The two bugs, precisely

The lookup is `where: { userId, category: 'groceries', deletedAt: null }`.

1. **Delete → resurrection.** A deleted card is filtered out, so `current` is
   `undefined`, so the code falls through to `create` and **mints a fresh card for the
   same trip**. That is the founder's complaint, exactly.
2. **Archive → no-op, and worse.** `archivedAt` is not in the clause at all, so an
   archived card still matches `deletedAt: null`, is still found as `current`, and is
   **updated on every list write** — the archive never takes. Meanwhile it occupies the
   `current` slot, so no fresh card is minted either, and the live shopping run has no
   visible card at all.

## The decision — (a), as a run tombstone, without propagation

**A retired card is a tombstone for its run.** Sync never rewrites it and never mints a
replacement while the same trip is still under way. Only a genuinely new run — the list
turned over — gets a new card.

**No propagation to the source list item.** The first spec recommended retiring the
`ListItem` alongside the card. That was wrong, for three reasons the code makes plain:

1. **It inverts the module's contract.** The list is the record; the card is a nicety.
   Deleting a nicety must never destroy the record.
2. **`memory.delete` is generic** (`memory.ts:9435`) — it soft-deletes any `MemoryItem`
   and knows nothing about groceries. Reaching into `ListItem` from there is a layering
   violation, and `memory.userArchive` (`:9473`) has the same shape, so delete and
   archive would silently diverge.
3. **It is a data-loss surprise.** A swipe on a timeline card silently emptying the
   working list at `/lists/groceries` is destructive and nobody would expect it.

Timestamp-based revival — the (b) option — is also wrong here, and for a sharper reason
than I first gave: a raw "was the list edited after retirement?" test cannot tell a
genuine new trip from someone checking off an item. Run identity can.

## The patch

### 1 · Split the lookup: live cards, and a bounded tombstone window

Removing `deletedAt: null` from the existing query would let retired rows crowd the
60-row window and push the live open card out of view. Two queries keep the live
semantics exactly as they are and add a small, separate tombstone read.

```diff
-    const recent = await prisma.memoryItem.findMany({
-      where: { userId: args.userId, category: 'groceries', deletedAt: null },
-      orderBy: { updatedAt: 'desc' },
-      take: 60,
-      select: { id: true, metadata: true, updatedAt: true },
-    });
-    const cards = recent.filter((r) => readRun(r.metadata)?.listId === args.listId);
+    const recent = await prisma.memoryItem.findMany({
+      // `archivedAt` was missing here: an archived card still matched, so it kept
+      // being found as `current` and rewritten on every list write — the archive
+      // never took, and it blocked a fresh card for the run actually under way.
+      where: { userId: args.userId, category: 'groceries', deletedAt: null, archivedAt: null },
+      orderBy: { updatedAt: 'desc' },
+      take: 60,
+      select: { id: true, metadata: true, updatedAt: true },
+    });
+    const cards = recent.filter((r) => readRun(r.metadata)?.listId === args.listId);
+
+    // Cards the user retired. Read separately and bounded, so tombstones can never
+    // crowd the live window above.
+    const retiredRows = await prisma.memoryItem.findMany({
+      where: {
+        userId: args.userId,
+        category: 'groceries',
+        OR: [{ deletedAt: { not: null } }, { archivedAt: { not: null } }],
+      },
+      orderBy: { updatedAt: 'desc' },
+      take: 20,
+      select: { id: true, metadata: true, updatedAt: true },
+    });
+    const retired = retiredRows.filter((r) => readRun(r.metadata)?.listId === args.listId);
```

`current` needs no change: it now searches live cards only, which is what it always
meant to do.

### 2 · Do not mint a replacement for a retired run

The only place a card is created is after `if (openCount === 0) return null;`. One guard
covers it:

```diff
     if (openCount === 0) return null; // a finished run needs no new card
 
+    // The user retired this run's card. Do not mint a replacement while the trip it
+    // covered is still under way — a card clawing its way back on the next list write
+    // is the whole complaint. Once the list has turned over, a new trip earns a new
+    // card, and that is not the bug.
+    if (retired.some((r) => retiredRunCoversList(readRun(r.metadata), live))) return null;
+
     const created = await prisma.memoryItem.create({
```

### 3 · The membership test, exported and pure

Next to `isResumableRun`, following the module's own convention of exporting the rules
so they are tested directly rather than inferred from a card:

```ts
/**
 * Does a retired run still cover the trip the list is on?
 *
 * OVERLAP, not identity — and this is the difference from `isResumableRun`. By the
 * time a card is retired, some of its rows may already have been picked up and
 * cleared away. Any surviving member means this is still the trip that was retired.
 * Once NONE of them remain, the list has turned over and a genuinely new run deserves
 * its own card.
 *
 * Members with no id predate membership tracking and can prove nothing either way, so
 * — as with `isResumableRun` — a run with nothing identifiable has no claim, and the
 * tombstone lapses rather than silencing the card forever.
 */
export function retiredRunCoversList(
  run: StoredRun | undefined,
  live: Map<string, GroceryListRow>,
): boolean {
  const identified = (run?.items ?? []).filter((i) => !!i?.id);
  if (identified.length === 0) return false;
  return identified.some((i) => live.has(i.id!));
}
```

`isResumableRun` uses `every` because resuming a finished trip means nothing was
cleared. A tombstone uses `some` because the user may well have shopped half the list
before removing the card. Using `every` here would let a card come back the moment one
item was checked off and cleared — the bug, wearing a guard's uniform.

## Tests

Against `retiredRunCoversList` directly:

1. Retired run holds `[a, b, c]`, live list holds `[b, c]` → **true** (same trip).
2. Retired run holds `[a, b, c]`, live list holds `[x, y]` → **false** (turned over).
3. Retired run holds `[a]`, live list empty → **false**.
4. Retired run holds only id-less legacy members → **false** (no claim).

Through `syncGroceryListMemory`:

5. **The reported bug.** Open a run, delete its card, add an item to the list. Assert no
   new card exists. *Fails before this change, passes after.*
6. **Archive takes.** Archive a run's card, edit the list. Assert it stays archived, its
   `title`/`note`/`metadata` are unchanged, and no replacement is minted.
7. **New trip after a retired one.** Delete a card, clear every row it held, add
   something new. Assert a fresh card **is** created — the tombstone must not be a
   permanent gag.
8. **Half-shopped then deleted.** Pick up two of three, clear them, delete the card, add
   an item. Assert no new card (test 1's overlap case, end to end).
9. **Live card wins.** With both a retired card and a live `OPEN` card for the list,
   assert the open one is still updated normally.

## What this does not fix

An archived or deleted run leaves the list holding rows with no timeline card. That is
now deliberate — the list is the record — but it means the sheet and the list can show
different things, and no UI currently explains that. Worth a product decision later;
not a sync bug.
