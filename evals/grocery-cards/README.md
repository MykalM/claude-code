# Grocery cards — holistic e2e evaluation

Requested by the founder: *"Evaluate the grocery cards and grade 1-7 … they can not
delete cards or archive them … real-time drawing and typing and the chat could be
better looking and function better … do e2e evaluation, get 5 agents to actually act as
users, different personas, couples, individual, find issues and come up with a plan to
make this a 7 and find one wow feature."*

## What's in here

| File | What it is |
|---|---|
| [`report.md`](./report.md) | **The deliverable** — grade, rubric, issue log, plan to 7, the wow feature |
| [`evidence.md`](./evidence.md) | Every fact known about the current feature, with sources, and the access statement |
| [`personas/personas.md`](./personas/personas.md) | The eight agents — five user personas + three UI experts — and what each hunts |
| [`personas/findings.json`](./personas/findings.json) | Raw structured findings from all eight agents |
| [`sim/store-run.html`](./sim) | **The feature, lived through** — friend request → invitation → a list that subtracts as they shop → chat that changes what comes home → receipt. 72-assertion e2e driver beside it |
| [`prototype/grocery-cards.html`](./prototype/grocery-cards.html) | **Reference implementation** — a working "what a 7 feels like" collaborative sheet (also published as a live artifact) |
| [`prototype/sync-server.mjs`](./prototype/sync-server.mjs) | Two-client sync harness the persona agents drove it with |
| [`phase0/`](./phase0) | **`sheet-core`** (per-item ops, tombstones, offline queue, deterministic merge) and **`ink-gestures`** (the wow's DOM-free classifier + card anchoring) — 31 tests, plus the dual-transport gauntlet and the ink-drift repro |
| [`screens/`](./screens) | Screenshots captured by the persona agents |
| [`rerun/local-eval-prompt.md`](./rerun/local-eval-prompt.md) | Paste-ready prompt to run the true in-app pass on the real trevio codebase |

## Reproduce the persona runs

```bash
cd evals/grocery-cards/prototype
node sync-server.mjs 4780
# phone A                                          # phone B
open "http://localhost:4780/?testbed=1&room=us&user=Mykal&side=A"
open "http://localhost:4780/?testbed=1&room=us&user=Jordan&side=B"
```

The same HTML file publishes as a claude.ai artifact with the live-doc `artifact`
capability, where card edits, ink, and chat are genuinely shared between viewers of the
artifact — no server needed.
