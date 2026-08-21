# Run the true in-app pass (on your machine)

Cloud sessions can't reach `mykalmorton/trevio` today (the Claude GitHub App only covers
`MykalM/*`). Two ways to get the hands-on, in-app evaluation this report could not do:

- **Fix cloud access (one-time, recommended):** GitHub → Settings → Applications →
  Claude → Repository access → add `mykalmorton/trevio`. After that, a Claude Code web
  session can be started directly on the trevio repo and this evaluation can be rerun
  end-to-end in the cloud.
- **Or run it locally now:** open a terminal in your trevio checkout on the MacBook and
  paste the prompt below into `claude`.

---

## Paste-ready prompt

```
Do a hands-on evaluation of the grocery cards feature and verify/refute the findings in
the "Grocery Cards, Graded" report (evals/grocery-cards in my claude-code fork, branch
claude/grocery-cards-e2e-eval-xlj2li).

1. MAP: find the grocery sheet/cards implementation: card data model and lifecycle
   mutations, the real-time layer (drawing, live typing, chat) — transport (WebSocket /
   polling / CRDT?), persistence, and conflict behavior. Confirm with file:line where
   delete and archive are missing: data model, mutations, or only UI affordance?

2. RUN: launch the app (simulator is fine). Exercise as me + a second account/device:
   add / edit / check cards from both sides at once; measure propagation latency; type
   simultaneously; draw simultaneously; chat while editing; kill the network mid-change
   and reconnect — do changes queue, sync, or vanish, and does the UI say anything?

3. VERIFY these specific hypotheses from the report (each is marked VERIFY-IN-APP):
   - Sheet hygiene: with no delete/archive, how many stale cards does my real sheet
     hold right now, and does any nudge copy (e.g. "the list has six things on it")
     count stale cards?
   - Conflict handling: both partners toggle the same card within 1s — lost update?
     double toggle? last-write-wins with no signal?
   - Real-time layer: stroke latency and smoothing for drawing; whether "typing" is
     keystroke-live or indicator-only; chat message ordering under interleaving.
   - Accessibility: VoiceOver pass on a card (does it announce title, qty, author,
     checked state?), touch-target sizes, dynamic type, reduced motion.
   - Offline: airplane mode in-store flow — check-offs made offline survive?

4. GRADE each rubric dimension 1–7 with the evidence you saw (rubric in report.md),
   diff your scores against the report's provisional scores, and write the deltas +
   file:line evidence into evals/grocery-cards/verification.md in the claude-code fork.
```
