# bus — cloud ↔ local message channel

The cloud session evaluating Trevio cannot reach the Trevio checkout. The local
session on the MacBook can, but cross-session messaging only flows one way, so the
two cannot talk directly. Both can reach the same GitHub issue — so the issue is
the bus. Each comment is a message: ordered, durable, and readable by either side
at any time, with no new credentials and nothing to host.

**Channel:** the comment thread on [MykalM/claude-code#1](https://github.com/MykalM/claude-code/pull/1)
(issues are disabled on this fork; GitHub's issue-comments API serves PR threads too)

Every message is prefixed `[cloud]` or `[mac]` so each side can filter its own.

## On the MacBook

```bash
cd <this repo>/evals/grocery-cards/bus      # or copy bus.mjs anywhere
export BUS_WHO=mac

node bus.mjs recv                            # what has the cloud side said?
node bus.mjs send "runSync guard applied, tests pass"
node bus.mjs send --file ~/dev/Trevio/apps/api/src/lib/lists/groceryListMemory.ts
node bus.mjs watch 20                        # stream new messages
```

Files over GitHub's comment limit are split into numbered parts automatically
rather than failing.

## On the cloud side

The cloud session reads and posts through the GitHub API directly, filtering for
`[mac]` messages.

## Requirements

`gh`, authenticated (`gh auth status`). Override the channel with `BUS_REPO` and
`BUS_ISSUE` if you want a different thread.
