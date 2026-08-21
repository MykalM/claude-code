# The store run — the feature, lived through

A single page you can open on a phone and actually use. It exists because the
report could only *describe* what a 7 feels like; this lets you feel it.

It runs the whole arc the founder asked for, in order:

| Stage | What you do |
|---|---|
| **Connection** | A friend request is waiting. Accept it, or don't — nothing is shared until you do. Your name is yours to set, and the phone remembers it. |
| **Invitation** | Because you're connected, their run reaches you. Join it, or sit it out and rejoin later. |
| **The run** | Their picks subtract from the list live, attributed. Add things mid-trip (`2 lemons` parses the quantity). Tap to pick something up yourself; tap again to put it back. |
| **Chat** | A thread with typing beats, unread counts, and read receipts — but the point is that it *carries work*: a message can be **about an item**. |
| **The question** | They hit the one thing on the list with a preference attached and stop to ask. The card is flagged, the run genuinely waits, and one tap on `Fage` renames the item and puts it in the cart. |
| **Receipt** | The trip closes itself, itemised, taxed, split. |

## Run it

```bash
node serve.mjs 4791          # http://localhost:4791/store-run.html
```

Serve it — don't open the file directly. The connection between you and your
friend lives in `localStorage`, and `file://` origins can't write it.

| Query | Effect |
|---|---|
| `?me=Sam` | Who you are (otherwise: whatever this phone last saved) |
| `?friend=Alex` | Who's on the other end (default: `Claude`) |
| `?join=1` | The link *is* the connection — opens straight on the invitation |
| `?fresh=1` | Forget the connection, so the friend request comes back |
| `?speed=0.08` | Run the trip at 12×, for the driver |

## Test it

```bash
node serve.mjs 4791 &
PW_FROM=/dir/with/playwright-core node storerun.test.mjs   # 72 assertions, phone viewport
```

`SIM_SHOTS=/some/dir` captures a screenshot at each stage; `SIM_BASE` points it
at a different host.

The driver holds the shopper still (`__sim.pause()`) before asserting anything
arithmetical — otherwise the test races the person it's watching.
