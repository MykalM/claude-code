# Grocery Cards, Graded

**Verdict: <!--GRADE--> — provisional, evidence-based.** The concept is a 6; the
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
3. **Five persona agents** — couples, solo shopper, new user, power user,
   accessibility auditor — each did an expert pass over the current feature (claims
   tied to dossier facts, marked `VERIFY-IN-APP` where only the real app can confirm)
   **and** genuinely drove the reference implementation in real browsers (two
   simultaneous phone-viewport clients where the persona called for it).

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

**Overall: <!--GRADE-->.** Weighted toward the two things the founder asked about
(lifecycle, real-time), because those are also what a couple touches every single day.

<!--PERSONA-ADJUSTMENTS-->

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

<!--CURRENT-FINDINGS-->

**What the persona agents found driving the reference implementation** (issues in the
*plan*, already observed for real — the plan below incorporates the fixes):

<!--PROTO-FINDINGS-->

## 4 · The plan to 7

Demonstrated end-to-end in the reference implementation (**Sheet Seven** artifact /
[`prototype/`](./prototype)); every item mapped to what the dossier says already exists
in Trevio. Effort: S < 1 day · M = days · L ≈ 1–2 weeks, calibrated to a React Native
app with an existing sync channel.

### Phase 0 — Trust: complete the card lifecycle *(takes lifecycle 2 → 5; do first)*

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
7. **Drawing → functional ink (M–L).** Per-person colored strokes with midpoint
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
11. **The wow feature (L)** — next section.
12. **Polish pass (S each).** Empty states with a voice, first-run coach line, haptics
    on check/strike, reduced-motion + VoiceOver labels that announce card state
    changes.

## 5 · The wow feature

Three candidates, all buildable on what the dossier proves you already have:

| Candidate | Built on | Why it could be The One |
|---|---|---|
| **A · Close the Trip** — receipt closes the loop | Receipt OCR (Aug 16 session), Split mock, budget tiles, Trips (Phase 0) | Finish trip → snap receipt → prices land on the very cards you shopped → trip archives *priced* → one-tap split → budget tile updates. Nobody closes list → shop → receipt → split → budget in one sweep. |
| B · Functional ink | The existing drawing layer | Redeems the weakest feature into the signature interaction; demos in 5 seconds. |
| C · Who's-closest handoff | `howFar`, learned places, rhythm | Your own memo's thesis — it belongs to the How Far track, not to the sheet. |

<!--WOW-VOTES-->

**Pick: A — Close the Trip.** Functional ink ships anyway in Phase 1 (it's an
interaction upgrade, not a bet), and C is already the How Far plan. Close the Trip is
the one that *compounds*: it turns the new archive into a priced household ledger,
answers "what does our week actually cost," feeds the budget tile you're already
building, and is the only candidate with a monetization edge (the receipt/affiliate
work you've already explored). The reference implementation demos the whole loop —
finish trip → paste receipt → fuzzy match → totals + "split · $6.96 each" chip on the
archived trip.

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
