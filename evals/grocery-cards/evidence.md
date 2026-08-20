# Evidence dossier — Trevio "Grocery Cards" feature

*Compiled 2026-08-20. This is every fact the evaluation could establish about the current
feature, with the source of each fact. Facts are separated from inference throughout.*

## Access statement (read this first)

This evaluation ran in a Claude Code cloud session scoped to `MykalM/claude-code`. The
Trevio codebase lives in `mykalmorton/trevio` (a different GitHub owner), and:

- `add_repo` refused the attach: cross-owner adds are not supported in a session that
  already holds `MykalM/*` sources.
- Spawning a fresh cloud session with `mykalmorton/trevio` as its source failed the
  GitHub App repository-access check — the Claude GitHub App installation covers
  `MykalM/*` only. (Earlier Trevio sessions in the account history ran **locally on the
  founder's MacBook** over Remote Control, where local git credentials had access.)
- No public web deployment of Trevio exists to drive instead: an App Store / web search
  for "Trevio" (Aug 2026) returns only unrelated products (Trepo — hellotrepo.com,
  Tevio — delivery app, trevio.ai — a chatbot).

**Consequences for this report.** Nothing in the live app was executed from this
session. The grade is *provisional, evidence-based*; every issue drawn from evidence is
labeled with its source; persona agents drove a purpose-built reference implementation
(see `prototype/`) rather than the shipped app. `rerun/local-eval-prompt.md` contains a
ready-to-paste prompt that runs the true in-app pass on the founder's machine, and the
fix for cloud access (add `mykalmorton/trevio` to the Claude GitHub App's repository
selection: GitHub → Settings → Applications → Claude → Repository access, or
https://claude.ai/admin-settings/claude-tag for an org).

## Primary evidence A — the founder's brief (verbatim complaints)

The task text itself is first-party testimony about the shipped feature:

1. **"they can not delete cards or archive them"** — the card lifecycle stops at
   create/edit/check. No removal, no archival. (Founder-reported; treated as fact.)
2. **"real-time drawing and typing and the chat could be better looking and function
   better"** — a real-time layer exists on the grocery sheet (drawing + live typing +
   chat) and all three are below the founder's own bar in both looks and function.
3. The surface is called a **"sheet"** of **"cards"** — a board-like collaborative
   surface, not a plain list.
4. The founder wants "full interactive features", personas including **couples** and
   **individuals** — confirming the two-user shared-list scenario is the core loop.

## Primary evidence B — "How Far" strategy memo (artifact `b073f049…`, Aug 2026)

Written "grounded in the shipped codebase", checked "against the shipped source". Facts
it asserts about shipped Trevio code:

- Grocery lists are **bound to place kinds** (store types), with item counts available
  to nudges ("the list has six things on it", "you're four items short of the week").
- **Learned places** with visit counts and role bindings live in `lib/places/`.
- **Rhythm engine** shipped: `rhythmLikelyOn`, `typicalCadence`, `dueness`, plus a
  refill nudge already using them.
- **Shopping sessions** with live member positions and distances: `shoppingSession.howFar`;
  **photo posting inside the session**; per-person location consent; one-tap stop;
  points scrubbed at session end; foreground-only.
- **Invites**: `createInvite` / `joinByToken`, single-use tokens, a **web join page**.
- **Receipts**: photographed, split, spend history ("The trip closes itself").
- The memo names the couple-shopping loop as the thing "every couple currently does
  badly over text": one shops, the other adds items and watches check-offs live.

## Primary evidence C — account session history (titles, Aug 14–20 2026)

Recent shipped/attempted work, useful for what exists around the grocery feature:

- "Update grocery widget to landing page with skip option" (Aug 14)
- "Add search and variety to grocery selection script" (Aug 16)
- "Receipt reading and affiliate attachment" (Aug 16)
- "Improve budget tile with debits, credits, and charts" (Aug 15)
- "Redesign capture plus sheet from 18 tiles to 5 doors" / "Capture + redesign" (Aug 15)
- "AT default today tab tile", "Today tab email tile budget section" (Aug 15–20)
- "Spacing and layout issues" (Aug 15)

Inference (labeled as such): Trevio is an iOS app (React Native — session titles
reference `email-brief.tsx`, an Icon MAP, tiles) with a Today tab of tiles, a capture
"+" sheet, budget + receipts + grocery surfaces, under active daily iteration.

## Primary evidence D — "Split — pick and pay your items" (artifact `44493cc7…`, Jul 2026)

A shipped-quality mock of the receipt-split UX: receipt aesthetic, per-item claim rows,
tax/service split proportionally to claimed items, Venmo/card pay bar, "settled so far"
meter. Establishes the design direction and that item-level claiming/settling is part
of the product's vocabulary.

## What is *not* known (and therefore not graded as fact)

- The actual sync transport (WebSocket / polling / CRDT) and conflict behavior.
- Whether delete/archive is missing in the **data model**, the **mutations**, or only
  the **UI affordance**.
- Actual visual design of the sheet, chat, and drawing layer; latency figures;
  offline behavior; accessibility state.
- Whether "typing" means live keystroke mirroring, a typing indicator, or both.

Each of these is flagged in the findings as `VERIFY-IN-APP`, and the local rerun prompt
covers them all.
