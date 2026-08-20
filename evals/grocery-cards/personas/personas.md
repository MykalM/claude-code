# The five persona agents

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
