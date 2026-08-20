# The persona agents — five users + three UI experts

Each persona ran as an independent agent: an expert-heuristic pass over the current
feature (from `../evidence.md`, every claim tied to a sourced fact) plus a live
hands-on session driving the reference prototype in a real browser (Playwright +
Chromium, phone viewport, touch enabled; two simultaneous clients where the persona
called for it). Raw structured findings: `findings.json` in this directory.

| Persona | Who they are | What they hunt |
|---|---|---|
| **Maya + Jordan** | A couple planning the weekly shop together, both phones out; later one shops while the other adds from home | Sync latency and trust, presence, ghost typing, who-added-what, chat-while-planning, drawing together, same-card conflicts |
| **Sam** | Solo shopper mid-store: one hand, cart in the other, glare, spotty wifi | Check-off speed, touch targets, thumb reach, store mode, mis-tap recovery, offline behavior |
| **Priya** | Brand-new user, invited cold by a partner | First-30-seconds comprehension, time-to-first-item, discoverability of swipe/long-press/pen/chat/trips, label clarity, empty states |
| **Marcus** | Power user six weeks in, 100+ accumulated cards | Full lifecycle (delete/archive/restore/purge), bulk ops, duplicates, search, performance at scale, sync payload cost |
| **Elena** | Accessibility & resilience auditor | Screen-reader semantics, keyboard-only lifecycle, contrast in both themes, target sizes, reduced motion, interrupted-sync behavior |

## The UI expert panel

Added at the founder's request — a dedicated craft review (the app history includes a
"Spacing and layout issues" session, so this dimension gets specialists, not a
checklist). Each expert measures via computed styles and instrumented gestures rather
than eyeballing, and each also emits the audit checklist to run against the real app.

| Expert | Lens | What they measure |
|---|---|---|
| **Iris** | Spacing, layout & visual QA | 4/8px rhythm drift, left-edge alignment offsets, overlaps/truncation, density per viewport, dark-mode parity, ink-layer drift after reflow |
| **Theo** | Typography & hierarchy | Full type inventory (family/size/weight/leading in use), scale vs ad-hoc, state legibility from type alone, data/number typesetting, microcopy quality, chat type vs the iMessage bar |
| **Noor** | Motion & interaction feel | Animation inventory + purpose test, swipe thresholds and snap-back, long-press timing, tap→paint latency, ink stroke latency and smoothing, remote-commit continuity (mid-scroll/mid-swipe yank), reduced-motion parity, the finish-trip payoff moment |
