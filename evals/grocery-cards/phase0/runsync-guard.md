# The resurrection guard — `groceryListMemory.ts`

The founder's complaint was "cards can't be deleted or archived." The in-app audit
([`../verification.md`](../verification.md)) found the capability complete at every
layer and defeated by one lookup: `runSync` filters only `deletedAt: null` and ignores
`archivedAt` (`apps/api/src/lib/lists/groceryListMemory.ts:279`), so the next of the
nine list mutations that touch a list recreates a deleted card and overwrites an
archived one.

**Decision: (a) — a retired card is never revived by sync.** Only an explicit user
un-archive/restore brings one back. Chosen because "it came back on its own" is the
original complaint; a fix that can still resurrect is not a fix.

This file is written against the audit's file:line map rather than the source, which
this session cannot read. Field names below are placeholders — map them to the real
schema before applying. The *shape* is the deliverable; the identifiers are yours.

---

## Precondition — verify this first, it decides whether the guard is safe

**How does `runSync` match a list item to an existing card?**

- **By list-item id (or any stable per-row key)** → the guard below is correct as
  written. Deleting a card retires that row; re-adding "Oat milk" later creates a *new*
  list item with a new id, so a fresh card is created and nothing is blocked.
- **By title / normalised name** → **do not apply the guard as written.** It would make
  a deleted title un-addable forever: delete "Oat milk", try to add "Oat milk" next
  week, and sync silently refuses. That is worse than the bug being fixed. In that case
  scope the retirement to the row that was retired — carry a `retiredFromListItemId`
  (or compare `retiredAt` against the list item's `createdAt`, so only items created
  *before* the retirement are suppressed) — and re-derive the guard from there.

One grep answers it: the `where` clause at `:279`.

## The change

### 1. Let the lookup see retired cards (`:279`)

Today it filters them out, so a retired card is invisible and the create path at `:348`
makes a duplicate. Widen the query and branch explicitly:

```ts
// before — retired cards are invisible, so sync recreates them
const existing = await tx.memoryItem.findFirst({
  where: { listItemId: item.id, category: 'groceries', deletedAt: null },
});

// after — see every card for this row, then decide
const existing = await tx.memoryItem.findFirst({
  where: { listItemId: item.id, category: 'groceries' },
  // prefer a live row if one somehow exists alongside a retired one
  orderBy: [{ deletedAt: 'asc' }, { archivedAt: 'asc' }, { createdAt: 'desc' }],
});
```

### 2. Skip retired cards instead of reviving them

```ts
const isRetired = existing != null &&
  (existing.deletedAt !== null || existing.archivedAt !== null);

if (isRetired) {
  // (a) deleted means deleted. Sync never un-retires a card; only an explicit
  // user restore/un-archive clears deletedAt/archivedAt. Without this, every
  // later write to the list resurrects what the user removed.
  continue;   // match the surrounding loop/return shape
}
```

Place it immediately after the lookup, **before** the update (`:339`), create (`:348`),
and soft-delete (`:332`) branches, so all three inherit it.

### 3. Restore must be the only way back

Wherever `memory.userArchive` (`memory.ts:9473`) is mirrored by an un-archive, and
wherever a delete is undone, ensure the restore clears **both** `deletedAt` and
`archivedAt` and leaves `status` consistent. After that the row is live again and
`runSync` resumes normal update behaviour with no special casing.

### 4. Propagate card retirement to the source list item — recommended, ship second

The guard alone leaves the list and the sheet permanently disagreeing: the list still
holds an item that no longer has a card. Retiring the source row when the card is
retired makes the resurrection *structurally impossible* rather than merely guarded,
and keeps the two representations honest.

Do this as a separate change after the guard is proven, because it touches list
semantics rather than sync mechanics — and confirm the intended product behaviour
first: deleting a grocery card almost certainly should remove the item from the list,
but "saved for later" (archive) may well want the list item to stay.

## Tests worth having

1. **Delete, then write the list.** Delete a card, trigger any of the nine list
   mutations, assert the card is still gone. *This is the reported bug; it should fail
   before the change and pass after.*
2. **Archive, then write the list.** Archive a card, edit the list, assert it is still
   archived and its fields were not overwritten.
3. **Restore.** Un-archive, assert the card is live and a subsequent list edit updates
   it normally.
4. **Re-add after delete.** Delete "Oat milk", add "Oat milk" again as a new list item,
   assert a card appears. *Guards the title-matching failure mode above — if this test
   fails, the precondition was violated.*
5. **Two devices.** Device A deletes while device B edits the same list within the
   per-list lock window; assert the card stays deleted on both.

## Why this is small

No migration: `deletedAt`, `archivedAt`, and `status` are already on `MemoryItem`
(`packages/db/prisma/schema.prisma:936`). No new mutations: `memory.delete` and
`memory.userArchive` exist. No new UI: `SwipeableMemoryCard.tsx:87-88` already calls
them. The entire user-visible bug is one predicate and one early return.
