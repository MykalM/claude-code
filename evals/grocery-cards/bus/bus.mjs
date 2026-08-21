#!/usr/bin/env node
// bus — a message channel between a Claude session that can reach GitHub and one
// that can reach the local filesystem.
//
// The cloud session evaluating Trevio cannot see the Trevio checkout; the local
// session on the MacBook can, but the two have no direct route to each other —
// cross-session messaging only flows one way. Both, however, can reach the same
// GitHub issue. So the issue IS the bus: each comment is a message, ordered and
// durable, and either side can read the whole history at any time.
//
//   node bus.mjs send "text"        post a message
//   node bus.mjs send --file x.ts   post a file's contents in a fenced block
//   node bus.mjs recv               print messages you have not seen
//   node bus.mjs watch [seconds]    poll for new messages until interrupted
//   node bus.mjs log                print the whole thread
//
// Requires the `gh` CLI, authenticated. Set BUS_ISSUE / BUS_REPO to override.
// The channel is PR #1's comment thread; GitHub's issue-comments API serves PRs too.

import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join, basename, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = process.env.BUS_REPO || "MykalM/claude-code";
const ISSUE = process.env.BUS_ISSUE || "1";   // PR #1 — issues are disabled on this fork
const WHO = process.env.BUS_WHO || "mac";
const SEEN = join(dirname(fileURLToPath(import.meta.url)), `.seen-${WHO}`);

const gh = (args) => execFileSync("gh", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });

function comments() {
  const out = gh(["api", `repos/${REPO}/issues/${ISSUE}/comments`, "--paginate"]);
  return JSON.parse(out).map((c) => ({
    id: c.id, at: c.created_at, body: c.body,
    from: /^\s*\[(cloud|mac)\]/i.exec(c.body)?.[1]?.toLowerCase() || c.user.login,
  }));
}
const seenId = () => (existsSync(SEEN) ? Number(readFileSync(SEEN, "utf8").trim()) : 0);
const markSeen = (id) => { mkdirSync(dirname(SEEN), { recursive: true }); writeFileSync(SEEN, String(id)); };

function render(list) {
  for (const c of list) {
    console.log(`\n─── [${c.from}] ${c.at} ─────────────────────────────`);
    console.log(c.body);
  }
}

const [cmd, ...rest] = process.argv.slice(2);

if (cmd === "send") {
  let body;
  if (rest[0] === "--file") {
    const path = rest[1];
    const text = readFileSync(path, "utf8");
    const ext = path.split(".").pop();
    // GitHub rejects comments over ~65k; split rather than fail silently.
    const header = `[${WHO}] \`${basename(path)}\``;
    const CHUNK = 60000;
    if (text.length <= CHUNK) {
      body = `${header}\n\n\`\`\`${ext}\n${text}\n\`\`\``;
    } else {
      const parts = Math.ceil(text.length / CHUNK);
      for (let i = 0; i < parts; i++) {
        const slice = text.slice(i * CHUNK, (i + 1) * CHUNK);
        gh(["api", `repos/${REPO}/issues/${ISSUE}/comments`, "-f",
            `body=${header} (part ${i + 1}/${parts})\n\n\`\`\`${ext}\n${slice}\n\`\`\``]);
        console.log(`sent part ${i + 1}/${parts}`);
      }
      process.exit(0);
    }
  } else {
    body = `[${WHO}] ${rest.join(" ")}`;
  }
  gh(["api", `repos/${REPO}/issues/${ISSUE}/comments`, "-f", `body=${body}`]);
  console.log("sent");
} else if (cmd === "recv" || cmd === undefined) {
  const all = comments();
  const since = seenId();
  const fresh = all.filter((c) => c.id > since && c.from !== WHO);
  if (!fresh.length) { console.log("(nothing new)"); process.exit(0); }
  render(fresh);
  markSeen(Math.max(...all.map((c) => c.id)));
} else if (cmd === "watch") {
  const every = (Number(rest[0]) || 20) * 1000;
  console.log(`watching ${REPO}#${ISSUE} every ${every / 1000}s — ctrl-c to stop`);
  for (;;) {
    const all = comments();
    const since = seenId();
    const fresh = all.filter((c) => c.id > since && c.from !== WHO);
    if (fresh.length) { render(fresh); markSeen(Math.max(...all.map((c) => c.id))); }
    await new Promise((r) => setTimeout(r, every));
  }
} else if (cmd === "log") {
  render(comments());
} else {
  console.error("usage: bus.mjs send <text> | send --file <path> | recv | watch [s] | log");
  process.exit(1);
}
