# Grocery Cards, Graded

**Verdict: 3.5 / 7 — provisional, evidence-based.** The concept is a 6; the
shipped card lifecycle is a 2; the real-time layer that should be the moat is, by the
founder's own account, a liability. The path to 7 is concrete, mostly small-to-medium
efforts, and starts with one unglamorous move: let people delete and archive cards.

*Evaluation date 2026-08-20 · full method and honesty statement in
[`evidence.md`](./evidence.md) · raw persona data in
[`personas/findings.json`](./personas/findings.json)*

---

## 1 · How this was evaluated (and what it could not do)

The Trevio codebase (`mykalmorton/trevio`) is unreachable from cloud sessions — the
Claude GitHub App covers `MykalM/*` only, and no public Trevio deployment exists to
drive. So this evaluation is built from three legs, each honest about what it is:

1. **Evidence pass** — every establishable fact about the current feature (founder's
   own complaint list, the "How Far" memo written against the shipped code, session
   history, the Split mock) — see [`evidence.md`](./evidence.md).
2. **Reference implementation** — a working collaborative grocery sheet
   ([`prototype/`](./prototype), published as the live artifact **Sheet Seven**) that
   demonstrates the target: full card lifecycle, functional ink, chat, trips. Built so
   the plan below is *demonstrated, not described*.
3. **Eight agents** — five user personas (a couple on two simultaneous phones, a
   mid-store solo shopper, a cold-start new user, a six-week power user, an
   accessibility auditor) plus a three-expert UI panel added at the founder's request
   (spacing/layout, typography/hierarchy, motion/feel). Each did an expert pass over
   the current feature (claims tied to dossier facts, marked `VERIFY-IN-APP` where
   only the real app can confirm) **and** genuinely drove the reference implementation
   in real browsers — measured, not vibed: computed styles, WCAG contrast math, AX
   trees, instrumented gestures, latency probes, two-client concurrency races. Their
   findings drove a ~50-item fix batch; three agents were then resumed to re-verify
   the fixed build.

Nothing from the live app was executed here; grades carry a confidence tag, and
[`rerun/local-eval-prompt.md`](./rerun/local-eval-prompt.md) runs the true in-app pass
on your machine in one paste (plus the one-time GitHub-App fix that lets cloud sessions
do it forever after).

## 2 · The grade

| Dimension | Score | Confidence | Basis |
|---|---|---|---|
| Core value & fit | **6/7** | High | The memo's own loop — one shops, one adds, both watch — is "the part every couple currently does badly over text." Right problem, right primitive (shared sheet of cards). |
| Card lifecycle | **2/7** | High (founder-reported) | Create/edit/check exist; **no delete, no archive**, and nothing implies undo. On a *shared* surface, irreversibility is trust-breaking, and the sheet can only rot. |
| Real-time quality | **3/7** | Medium | Drawing + live typing + chat exist — genuinely ambitious — but "could be better looking and function better" from the person who built them. Transport/conflict behavior unknown (`VERIFY-IN-APP`). |
| Visual & interaction design | **3/7** | Medium | Founder-dissatisfied; recent "Spacing and layout issues" session; capture sheet redesigned from 18 tiles to 5 doors — design churn is live. |
| Resilience & edge cases | **3/7** | Low — provisional | Unknown offline/conflict story. Scored skeptically: young codebase, and the couple loop makes same-card races a *daily* event, not an edge case. |
| Accessibility | **3/7** | Low — provisional | Unknown. Gesture-heavy layers (drawing, live typing) rarely ship accessible v1; every persona-agent pass on the *reference* surfaced how much deliberate work this takes. |
| Delight | **4/7** | Medium | Ink + chat on a grocery list *is* a delight bet nobody else makes — but per the founder it underdelivers, which today makes it clutter, not magic. |

**Overall: 3.5 / 7** (confidence range 3–4.5 pending the in-app pass). Weighted toward the two things the founder asked about
(lifecycle, real-time), because those are also what a couple touches every single day.

**How the agent evidence moved the needle.** The eight runs hardened, rather than
softened, the provisional scores. The couple agents demonstrated — with measured
divergence and a 10-of-20-adds-lost burst on the *deliberately naive* testbed
transport — exactly what same-second races do to a shared list, turning "resilience 3,
low confidence" into the plan's gating requirement (per-item operations, tombstones,
offline queue). Marcus quantified why snapshot-style sync can't carry a real household
(129KB per tap at 128 cards; 13.5MB in one hygiene session). Elena and the UI panel
showed how much deliberate work the accessible, well-set version takes even in a
purpose-built reference (contrast tokens, dialog focus, undo reachability, type scale
— all found and fixed there), which is precisely the work the shipped app still has in
front of it. Nothing surfaced that argues the current feature is better than 3.5; the
one score that could move *up* fast is lifecycle — Phase 0 alone takes it 2 → 5.

## 3 · The issue log

**Established (founder-reported, treated as fact):**

- **F1 · P0 — Cards cannot be deleted.** Mistakes, duplicates, and "we don't buy that
  anymore" are permanent. On a shared sheet this is also a social problem: your typo is
  visible to your partner forever.
- **F2 · P0 — Cards cannot be archived.** No "not this week", no trip history, no
  clean slate after a shop. The sheet monotonically grows toward uselessness — and any
  nudge that quotes list counts (the memo's "the list has six things on it") quotes
  rotten numbers once stale cards accumulate.
- **F3 · P1 — Real-time drawing looks and functions below bar.** Decoration, not
  utility: no stated smoothing/attribution/undo/fade model, and no functional meaning.
- **F4 · P1 — Live typing looks and functions below bar.** Unclear whether keystroke
  mirroring or indicator; either way it isn't earning its keep.
- **F5 · P1 — Chat looks and functions below bar.** The couple's channel during the
  core loop is the weakest-looking surface in the feature.

**Persona findings on the current feature** (each tied to a dossier fact; `VERIFY` =
needs the in-app pass to confirm):

| # | Sev | Finding (persona) | Grounding |
|---|---|---|---|
| C1 | P0 | The only "removal" is lying to the checkbox — which poisons spend history and the rhythm engine downstream (Marcus) | F1/F2 + memo: receipts, `dueness`, refill nudge consume this data · `VERIFY` |
| C2 | P1 | Count-based nudges drift into lies on an append-only list — "the list has six things on it" stops being true within weeks (Marcus, Sam, Priya) | Memo quotes counts directly · `VERIFY` |
| C3 | P1 | Weekly staples force a bad choice: permanent duplicates or un-checking away purchase history (Marcus) | F1 + memo cadence engine · `VERIFY` |
| C4 | P1 | Stale items under partner attribution breed blame and fall-back-to-text — the exact failure the feature exists to kill (Maya+Jordan, Marcus) | F1 + memo "every couple currently does badly over text" |
| C5 | P1 | The core loop (partner adds while you shop) lives in grocery-store dead zones and the offline/conflict story is unknown; the testbed demonstrated what silent loss there does to trust (Sam, Elena, Maya+Jordan) | Dossier unknowns · `VERIFY` |
| C6 | P1 | Lists bound to place kinds fragment the couple's single mental "our list" (Maya+Jordan) | Memo fact · `VERIFY` |
| C7 | P1 | "The trip closes itself" (receipts) contradicts no-archive — where do bought cards go? The answer decides the fix's cost (Sam, Marcus) | Memo vs F2 · `VERIFY` |
| C8 | P1 | An invitee's first session lands on an already-lived-in, uncleanable sheet — worst possible first impression, and invites are the growth path (Priya) | F1/F2 + memo invite tokens |
| C9 | P1 | Drawing is an input channel with no accessible equivalent; live typing, if keystroke-mirrored, will flood screen readers without throttled polite semantics (Elena) | F3/F4 · `VERIFY` |
| C10 | P1 | Foreground-only location makes howFar distances silently stale the moment a phone is pocketed — honest staleness marking needed (Sam, Elena) | Memo fact · `VERIFY` |
| C11 | P1 | Likely no type-scale/spacing tokens (the root behind "Spacing and layout issues"); Dynamic Type at AX sizes on fixed-height tiles/cards is the top RN clipping risk (Theo, Iris) | Session history · `VERIFY` |
| C12 | P2 | Ink must anchor to cards, not screen coordinates — the reference measured a 216px wrong-card drift after three adds; between partners that's miscommunication, not decoration (Iris, Noor) | F3 · `VERIFY` |
| C13 | P2 | Chat/typing/check-off feel bars to verify on device: send-optimism <50ms, stroke latency ≤1 frame (UI-thread rendering), keystroke echo p50 ≤300ms, check haptic ≤50ms (Noor, Theo) | F3–F5 · `VERIFY` |
| C14 | P3 | Solo-start experience is undefined — every documented loop assumes a second person, but "individuals" are a named persona (Priya) | Founder brief · `VERIFY` |

The full per-persona detail (severities, repro logic, suggested fixes) is in
[`personas/findings.json`](./personas/findings.json).

**What the persona agents found driving the reference implementation** (issues in the
*plan*, already observed for real — the plan below incorporates the fixes):

The agents filed **67 findings against the reference implementation itself** — that
was the point of building it: every issue found there is an issue caught *before* it
reaches Trevio's plan. Three classes:

- **Deliberate demonstrations (kept, documented).** The testbed intentionally syncs
  by naive whole-region snapshots; the couple, Sam, and Marcus broke it on demand
  (lost concurrent adds, criss-crossed check-offs, 129KB-per-tap payloads, silent
  offline loss). These are the measured argument for plan item 8 — per-item
  operations with tombstones and an offline queue — and the published live artifact
  doesn't share them (it rides the platform's per-element journal instead).
- **Real design bugs (fixed in v2, re-verified by resumed agents).** Highlights: the
  coach line could literally cause a delete (Priya); the swipe reveal showed Delete
  while release performed Archive (found independently by four agents — now a
  zone-based reveal where the visible button is the action that fires); bulk
  operations lacked undo while singles had it (Marcus); restores lost qty/note/author
  (Marcus); the faint-ink text tier failed contrast at 2.6:1 and four dark-mode fills
  fell to 1.7–2.9:1 (Elena, Theo, Iris — token repairs); dialogs never took focus and
  undo was pointer-only in a 6-second window (Elena — focus trap + a ⌘Z undo stack);
  the ghost card rendered off-viewport (three agents — now a docked pill); ink undo
  was unreachable on touch (Noor); "Set aside" was an undated second landfill (Iris,
  Marcus — now dated "Saved for later" buckets, and bring-back copies from immutable
  trip history instead of consuming it).
- **Judgment calls the panel endorsed.** Whole-card tap targets, undo-not-confirm,
  trips-as-archive, the paper language, mono tabular money, ghost typing, and
  strike-to-check all survived adversarial use and are safe to lift into Trevio as-is.

**v2 verification (three agents resumed against the fixed build).** Couple duo:
5 fixed · 2 partial · 0 regressions — both partials are the testbed's documented
region-LWW underlayment (the per-op-sync argument, again, with fresh evidence). Iris:
8 fixed · 2 partial, and she caught three real regressions from a 50vw shrink-wrap on
centered fixed chrome — fixed and re-smoked. Elena: 7 fixed · 3 partial, plus a stale
selection resurrecting the bulk bar after bulk-delete-undo and an inverted chat-merge
precedence that kept re-announcing the log to screen readers — both fixed and
re-smoked, along with per-card tick button names and the last light-theme token bumps.
Every fix round ended with the two-client smoke suite green. This loop — agents find,
fixes land, agents re-verify — is the same loop the plan prescribes for Trevio itself.

## 4 · The plan to 7

Demonstrated end-to-end in the reference implementation (**Sheet Seven** artifact /
[`prototype/`](./prototype)); every item mapped to what the dossier says already exists
in Trevio. Effort: S < 1 day · M = days · L ≈ 1–2 weeks, calibrated to a React Native
app with an existing sync channel.

### Phase 0 — Trust: complete the card lifecycle *(takes lifecycle 2 → 5; do first)*

> **The data layer for this phase is built and tested:**
> [`phase0/sheet-core.mjs`](./phase0) — per-item operations, tombstones, an
> offline queue, and deterministic per-field merge, with a 17-test suite in
> which every test is a failure an agent actually reproduced (concurrent adds,
> racing check-offs, delete-under-edit, offline replay, the finish-trip race,
> convergence fuzz). It also measures the payload case: **102 bytes per tap vs a
> 56.3 KB snapshot — 565×**. Portable and dependency-free, so it drops under
> Trevio's store once the model question below is answered.
>
> It is also proven **through the reference UI**, not only in unit tests:
> `phase0/gauntlet.mjs` runs the couple agent's concurrency scenarios twice —
> once on the snapshot transport, once with the same interface driving
> `sheet-core` — under a 120 ms simulated phone RTT and a real offline window.
> **Snapshot 3/7 · sheet-core 7/7.** Same UI, same gestures, only the transport
> differs; the three remaining left-hand failures are the agents' original
> findings reproducing on demand.

1. **Soft delete with tombstones + undo (M).** `deletedAt`/`deletedBy` on the card;
   views filter tombstones; purge after 30 days ("Recently deleted" drawer until then).
   Sync-safe by construction — a tombstone is just a field update racing like any
   other. Surfaces: swipe-left reveal, ⋯ menu, long-press multi-select → bulk bar.
   Every deletion gets a 6-second undo snack. *Never* a confirm dialog — undo, not
   interrogation.
2. **Archive = Trips (M).** "Finish trip" sweeps checked cards into a dated trip
   record; individual archive for "not this week." Trips are browsable, and every item
   has **bring back** (the single most-used archive verb in practice — restore-to-sheet
   in one tap). This reframes archive from filing cabinet to *history of what we
   bought*, which is exactly where the receipts/spend direction in your memo wants to
   land.
3. **Attribution on destructive acts (S).** A quiet system line ("Jordan deleted Oat
   milk · undo") in the activity/chat stream. Shared surfaces need blameless
   reversibility more than they need permissions.
4. **Nudge counts exclude archived/deleted (S).** Protects the rhythm engine
   (`rhythmLikelyOn`/`dueness`) from quoting stale lists.

### Phase 1 — The real-time layer earns its place *(takes real-time 3 → 6)*

5. **Presence + ghost typing (M).** Live avatar ring; while a partner types a new
   item, others see a shimmering ghost card filling in keystroke by keystroke. You
   already stream live positions over the session channel (`shoppingSession.howFar`) —
   the same transport carries ephemeral typing/presence events; nothing new to build at
   the infra layer.
6. **Chat that respects the sheet (M).** Bottom drawer that *peeks* (never a separate
   screen), bubbles grouped by author in their person color, timestamps,
   **card-reference chips** (tap → scroll + pulse the card), reactions, unread pill,
   typing indicator, and system lines for sheet events — chat doubles as the activity
   ledger. Bar: iMessage-clean, not IRC-log.
7. **Drawing → functional ink — this is the wow feature, see §5 (M–L).** Per-person colored strokes with midpoint
   smoothing, undo-my-last, fade-to-background after a beat, attribution. Then the
   move that changes its meaning — **ink as gestures**: strike through a card to check
   it, scribble it out to delete (with inline confirm), circle it to nudge your
   partner. The pen stops being a novelty and becomes the fastest way to operate the
   sheet with one finger. (All three gestures live in the reference implementation.)
8. **Conflict + offline story (M–L).** Per-field last-write-wins with idempotent
   toggles (same-card races collapse to one visible outcome + pulse); on-device
   mutation journal, replay on reconnect, "n changes waiting" pill. The couple loop
   makes both *daily* paths, not edge cases.

### Phase 2 — Delight *(takes design/delight to 6–7)*

9. **Store mode (S–M).** One tap: aisle order, oversized targets, progress ("7 of
   15"), chat/pen tucked away, glare-legible contrast. In-store is one-handed or it's
   broken.
10. **Quick-add intelligence (S–M).** "2 lemons" parses; category auto-guess; dedupe
    ("already on the sheet — bump it?"); suggestion chips from *your* history.
11. **Close the Trip — the Phase 2 capstone (L)** — §5 runner-up: receipt → priced
    cards → archived trip → split → budget tile.
12. **Polish pass (S each).** Empty states with a voice, first-run coach line, haptics
    on check/strike, reduced-motion + VoiceOver labels that announce card state
    changes.

## 5 · The wow feature

Three candidates, all buildable on what the dossier proves you already have — and a
vote from all eight agents after using each in anger:

| Candidate | Built on | Agent votes |
|---|---|---|
| **A · Functional ink** — the pen *means* it | The existing drawing layer | **4** — Priya ("teaches itself: I crossed out a card the way anyone would on paper"), Theo ("gesture and typography are the same metaphor"), Noor ("the moment the sheet feels like shared paper"), Iris ("the one gesture no grocery app has — but only shipped with per-card anchoring") |
| B · Close the Trip — receipt closes the loop | Receipt OCR (Aug 16 session), Split mock, budget tiles, Trips (Phase 0) | 1 — Sam ("the clearest bridge from today's feature to a 7/7") |
| C · Who's-closest handoff | `howFar`, learned places, rhythm | 0 — it's already your How Far memo's thesis; it belongs to that track |

*(Remaining votes named enabling patterns rather than features: ghost typing —
Maya+Jordan; undo-everywhere — Marcus; the accessible keyboard-drivable foundation —
Elena. All three ship inside the phases above.)*

**The wow: A — Functional ink.** Strike a line through a card and it checks itself
off, synced to your partner's phone. Scribble a card out and it offers to delete.
Circle it and it pulses on everyone's sheet as a nudge. Per-person colored, smoothed,
undoable, and — non-negotiable, per Iris's 216px drift measurement — **anchored to the
card, not the screen**. This is the answer the evaluation kept converging on because
it inverts your own complaint: the drawing layer stops being the thing that "could be
better looking" and becomes the reason the sheet feels like one piece of paper two
people are holding. It demos in five seconds, no other grocery app has it, and every
agent who tried it classified strike/scribble/circle correctly on their first attempt
in the reference implementation. Build sketch for Trevio: strokes as
`{anchorCardId, points[], author, t}` on the existing session channel; render
UI-thread (Skia/Reanimated) within one frame; classify on stroke end (the reference's
thresholds — width > 55% of card, ≤2 direction flips = strike; ≥5 flips = scribble;
closed loop enclosing center = circle — transferred cleanly); Noor's 300ms "burn-in"
beat when a strike converts to a strikethrough. Effort L, and Phase 0 is a
prerequisite (scribble-to-delete needs delete to exist).

**Runner-up, promoted to the Phase 2 capstone: B — Close the Trip.** It compounds
everything you already own — finish trip → snap receipt → prices land on the very
cards you shopped → the trip archives *priced* → one-tap split (your Split mock) →
the budget tile updates. It's the loop nobody else closes, it's the archive's reason
to exist, and it's the only candidate with a monetization edge. The reference
implementation demos it end-to-end today (receipt matching, totals, "split · $6.96
each", immutable trip history with bring-back), and Noor specced its missing
celebration beat (cards FLIP-sweep into Trips, ≤900ms, reduced-motion fallback).

## 6 · Verification path

Every `VERIFY-IN-APP` item above folds into one paste-ready prompt:
[`rerun/local-eval-prompt.md`](./rerun/local-eval-prompt.md). One-time fix to let cloud
sessions reach trevio forever after: GitHub → Settings → Applications → Claude →
Repository access → add `mykalmorton/trevio`.

## Appendix — sources

- Founder brief (this task), verbatim complaints — primary.
- "How Far — the errand, not the dot" artifact (Aug 2026), written against shipped
  trevio source — feature facts.
- Account session history Aug 14–20 2026 — active-work facts.
- "Split — pick and pay your items" artifact (Jul 2026) — design-direction facts.
- App Store / web search "Trevio" (Aug 2026): no public deployment; hits are unrelated
  ([Trepo](https://hellotrepo.com/), [Tevio](https://apps.apple.com/us/app/tevio/id1635969325),
  [trevio.ai](https://trevio.ai/) — a chatbot).
- Raw persona findings: [`personas/findings.json`](./personas/findings.json).
