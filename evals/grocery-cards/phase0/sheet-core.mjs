// sheet-core — the Phase 0 data layer for the grocery sheet.
//
// Why this exists: the evaluation's eight agents all converged on one gating
// requirement. Whole-sheet snapshot sync with last-write-wins loses data the
// moment two phones act inside one round-trip — measured in the testbed as
// 10 of 20 concurrent adds lost, check-offs criss-crossing between devices,
// deleted cards resurrecting, and 129KB of payload per tap at 128 cards.
// Delete and archive cannot ship safely on top of that.
//
// This module is the fix, as portable dependency-free code: every change is a
// small operation against a stable card id, every field carries its own clock,
// and merge is deterministic — two devices that have seen the same set of
// operations hold identical state regardless of arrival order.
//
// It is deliberately framework-agnostic (no React, no RN, no network): drop it
// under the app's store, feed remote ops into receive(), and ship pending()
// over whatever transport exists.

const FIELDS = ["title", "qty", "note", "cat", "state", "flag", "archivedTo", "deleted"];

/** Deterministic tiebreak: later timestamp wins; equal timestamps resolve by
 *  actor id so every device picks the same winner without coordination. */
function beats(a, b) {
  if (!b) return true;
  if (a.t !== b.t) return a.t > b.t;
  return String(a.by) > String(b.by);
}

let seq = 0;
const opId = (actor, now) => `${actor}-${now.toString(36)}-${(seq++).toString(36)}`;

export class Sheet {
  /** @param {{actor: string, now?: () => number}} opts */
  constructor({ actor, now = Date.now } = {}) {
    if (!actor) throw new Error("Sheet needs an actor id");
    this.actor = actor;
    this.wall = now;
    // Hybrid logical clock. Wall time alone is not enough: two writes from the
    // same device inside one millisecond would tie, and the actor tiebreak
    // (which exists to settle genuine cross-device races) would then reject the
    // later one. Stamping max(wall, seen + 1) keeps a device's own writes
    // strictly ordered, carries causality across devices on receive, and still
    // leaves truly simultaneous writes from two devices tied — which is exactly
    // when the deterministic actor tiebreak should decide.
    this.hlc = 0;
    this.cards = new Map();   // id -> {id, fields..., _clock: {field: {t, by}}}
    this.trips = new Map();   // tripId -> {id, date, itemIds[], prices{}, totalCents, closedBy}
    this.applied = new Set(); // op ids, for idempotent replay
    this.log = [];            // ops this device produced but has not yet shipped
  }

  // ---- local mutations: each returns the op(s) it produced ------------------

  add(props = {}) {
    const id = props.id || `card-${opId(this.actor, this.now())}`;
    return this.#emit({
      kind: "add",
      card: id,
      values: {
        title: props.title || "",
        qty: props.qty || "",
        note: props.note || "",
        cat: props.cat || "other",
        state: "open",
        flag: props.flag || "",
        archivedTo: null,
        deleted: false,
      },
      by: props.by || this.actor,
    });
  }

  /** Set one or more fields. Each field merges independently, so two people
   *  editing different fields of the same card both keep their change. */
  set(cardId, values) {
    return this.#emit({ kind: "set", card: cardId, values });
  }

  check(cardId) { return this.set(cardId, { state: "cart" }); }
  uncheck(cardId) { return this.set(cardId, { state: "open" }); }
  nudge(cardId, on = true) { return this.set(cardId, { flag: on ? "nudge" : "" }); }

  /** Soft delete. The card becomes a tombstone: it stays in the log so the
   *  deletion itself replicates, and purge() reclaims it later. */
  delete(cardId) { return this.set(cardId, { deleted: true }); }
  restore(cardId) { return this.set(cardId, { deleted: false }); }

  /** Individual archive — "not this week". Same card comes back on bring-back. */
  saveForLater(cardId) { return this.set(cardId, { archivedTo: "saved" }); }
  unsave(cardId) { return this.set(cardId, { archivedTo: null }); }

  /** Close out a run: archive an explicit set of card ids into one trip record.
   *  Because the sweep writes archivedTo on named ids and nothing else, a
   *  partner's concurrent check/uncheck on those cards can never resurrect
   *  them — the two writes touch different fields. */
  finishTrip({ ids, date, prices = {}, totalCents = 0 } = {}) {
    const tripId = `trip-${opId(this.actor, this.now())}`;
    const items = (ids || this.checked().map((c) => c.id)).slice();
    return this.#emit({
      kind: "trip",
      trip: { id: tripId, date: date || "", itemIds: items, prices, totalCents },
    });
  }

  /** Undo a closed trip: clear archivedTo on its items and mark the record
   *  reopened. Expressed as ordinary field writes, so it replicates and merges
   *  like everything else. */
  reopenTrip(tripId) {
    const t = this.trips.get(tripId);
    if (!t) return [];
    return this.#emit({ kind: "reopen", trip: tripId, itemIds: t.itemIds.slice() });
  }

  /** Bring an item back. From "saved" the same card returns; from a closed trip
   *  a NEW card is created so trip history stays immutable (a past trip must
   *  keep adding up after you reshop from it). */
  bringBack(cardId, { fromTrip = null } = {}) {
    const card = this.cards.get(cardId);
    if (!card) return [];
    if (!fromTrip) return this.unsave(cardId);
    return this.add({
      title: card.title, qty: card.qty, note: card.note, cat: card.cat, by: card.by,
    });
  }

  /** Bulk helpers exist because the agents found bulk paths silently diverging
   *  from single-card paths (no undo, lost metadata). One code path, always. */
  deleteMany(ids) { return ids.flatMap((id) => this.delete(id)); }
  saveManyForLater(ids) { return ids.flatMap((id) => this.saveForLater(id)); }

  // ---- replication ---------------------------------------------------------

  /** Ops produced locally and not yet acknowledged. Ship these; keep them
   *  queued while offline and hand them over again on reconnect. */
  pending() { return this.log.slice(); }
  ack(ops) {
    const done = new Set(ops.map((o) => o.id));
    this.log = this.log.filter((o) => !done.has(o.id));
    return this.log.length;
  }

  /** Apply remote (or replayed local) ops. Idempotent and order-independent. */
  receive(ops) {
    let applied = 0;
    for (const op of ops) {
      if (!op || this.applied.has(op.id)) continue;
      this.applied.add(op.id);
      this.hlc = Math.max(this.hlc, op.t);   // causality: our next write follows theirs
      this.#apply(op);
      applied++;
    }
    return applied;
  }

  // ---- reads ---------------------------------------------------------------

  /** The live sheet: not deleted, not archived. */
  visible() {
    return [...this.cards.values()].filter((c) => !c.deleted && c.archivedTo === null);
  }
  checked() { return this.visible().filter((c) => c.state === "cart"); }
  saved() { return [...this.cards.values()].filter((c) => !c.deleted && c.archivedTo === "saved"); }
  deletedCards() { return [...this.cards.values()].filter((c) => c.deleted); }
  card(id) { return this.cards.get(id); }
  trip(id) { return this.trips.get(id); }
  closedTrips() { return [...this.trips.values()].filter((t) => !t.reopened).sort((a, b) => b.t - a.t); }
  tripItems(tripId) {
    const t = this.trips.get(tripId);
    return t ? t.itemIds.map((id) => this.cards.get(id)).filter(Boolean) : [];
  }

  /** Counts the nudge/rhythm engine should consume — stale cards excluded, so
   *  "the list has six things on it" stays true. */
  liveCount() { return this.visible().length; }

  /** Reclaim tombstones past the horizon. Returns what it removed so the UI can
   *  say so out loud instead of silently destroying recoverable items. */
  purge(horizonMs = 30 * 24 * 3600 * 1000) {
    const cutoff = this.now() - horizonMs;
    const gone = [];
    for (const c of this.cards.values()) {
      const clock = c._clock.deleted;
      if (c.deleted && clock && clock.t < cutoff) { this.cards.delete(c.id); gone.push(c.id); }
    }
    return gone;
  }

  /** Deterministic fingerprint — two converged devices produce the same string. */
  fingerprint() {
    return [...this.cards.values()]
      .sort((a, b) => (a.id < b.id ? -1 : 1))
      .map((c) => FIELDS.map((f) => `${f}=${JSON.stringify(c[f])}`).join(","))
      .join("|");
  }

  // ---- internals -----------------------------------------------------------

  /** Current wall time, used for horizons and ids (not for ordering). */
  now() { return this.wall(); }

  /** Next causally-ordered stamp for a local write. */
  #stamp() {
    this.hlc = Math.max(this.wall(), this.hlc + 1);
    return this.hlc;
  }

  #emit(partial) {
    const t = this.#stamp();
    const op = { id: opId(this.actor, t), t, by: this.actor, ...partial };
    this.applied.add(op.id);
    this.#apply(op);
    this.log.push(op);
    return [op];
  }

  #apply(op) {
    if (op.kind === "trip") {
      const t = op.trip;
      if (!this.trips.has(t.id)) this.trips.set(t.id, { ...t, closedBy: op.by, t: op.t });
      for (const id of t.itemIds) this.#write(id, { archivedTo: t.id }, op);
      return;
    }
    if (op.kind === "reopen") {
      const t = this.trips.get(op.trip);
      if (t) t.reopened = true;
      for (const id of op.itemIds || []) this.#write(id, { archivedTo: null }, op);
      return;
    }
    if (op.kind === "add" || op.kind === "set") {
      this.#write(op.card, op.values, op, op.kind === "add" ? op.by : null);
    }
  }

  #write(cardId, values, op, createdBy) {
    let card = this.cards.get(cardId);
    if (!card) {
      // A set can arrive before its add (out-of-order delivery): materialise a
      // shell so the write is never dropped, then let the add fill the rest.
      card = {
        id: cardId, title: "", qty: "", note: "", cat: "other", state: "open",
        flag: "", archivedTo: null, deleted: false, by: createdBy || op.by, _clock: {},
      };
      this.cards.set(cardId, card);
    }
    if (createdBy) card.by = createdBy;
    for (const [field, value] of Object.entries(values || {})) {
      if (!FIELDS.includes(field)) continue;
      const stamp = { t: op.t, by: op.by };
      if (beats(stamp, card._clock[field])) {
        card[field] = value;
        card._clock[field] = stamp;
      }
    }
  }
}

/** Bytes on the wire for a set of ops vs. a whole-sheet snapshot — the
 *  measurement that ruled snapshot sync out at household scale. */
export function wireSize(ops) { return Buffer.byteLength(JSON.stringify(ops)); }
