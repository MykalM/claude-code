// Two-client sync harness for the grocery-cards testbed.
// No dependencies: serves the page, keeps one in-memory doc per room, and
// relays commits (region snapshots) + ephemeral events (typing, ghost cards,
// live pen strokes, presence) over Server-Sent Events.
//
//   node sync-server.mjs [port]
//   open http://localhost:PORT/?testbed=1&room=r1&user=Mykal&side=A
//   open http://localhost:PORT/?testbed=1&room=r1&user=Jordan&side=B
//
// Every client in the same `room` shares one doc; rooms are isolated, so
// parallel test runs never bleed state into each other.

import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";

const PORT = Number(process.argv[2] || 4780);
const HERE = dirname(fileURLToPath(import.meta.url));
const PAGE = join(HERE, "grocery-cards.html");
const CORE = resolve(HERE, "../phase0/sheet-core.mjs");

const rooms = new Map(); // name -> {v, regions, clients:Map(res->{user,id})}
function room(name) {
  let r = rooms.get(name);
  if (!r) { r = { v: 0, regions: {}, ops: [], clients: new Map() }; rooms.set(name, r); }
  return r;
}
function roster(r) {
  const seen = new Map();
  for (const c of r.clients.values()) seen.set(c.user, { name: c.user, id: c.id, live: 1 });
  return [...seen.values()];
}
function send(res, obj) {
  res.write(`data: ${JSON.stringify(obj)}\n\n`);
}
function fanout(r, obj, exceptUser) {
  for (const [res, c] of r.clients) {
    if (exceptUser && c.user === exceptUser) continue;
    try { send(res, obj); } catch {}
  }
}
function body(req) {
  return new Promise((resolve) => {
    let b = "";
    req.on("data", (c) => (b += c));
    req.on("end", () => { try { resolve(JSON.parse(b || "{}")); } catch { resolve({}); } });
  });
}

createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  const r = room(url.searchParams.get("room") || "main");
  if (url.pathname === "/" || url.pathname === "/grocery-cards.html") {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
    res.end("<!doctype html><html><head><meta charset=utf-8><meta name=viewport content=\"width=device-width,initial-scale=1\"></head><body>" + readFileSync(PAGE, "utf8") + "</body></html>");
    return;
  }
  if (url.pathname === "/events") {
    res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store", connection: "keep-alive" });
    const me = { user: url.searchParams.get("user") || "guest", id: url.searchParams.get("id") || "B" };
    r.clients.set(res, me);
    send(res, { type: "init", v: r.v, regions: r.regions, ops: r.ops, users: roster(r) });
    fanout(r, { type: "presence", users: roster(r) });
    req.on("close", () => { r.clients.delete(res); fanout(r, { type: "presence", users: roster(r) }); });
    return;
  }
  if (url.pathname === "/commit" && req.method === "POST") {
    const b = await body(req);
    const rr = room(b.room || url.searchParams.get("room") || "main");
    rr.v++;
    Object.assign(rr.regions, b.regions || {});
    fanout(rr, { type: "commit", v: rr.v, by: b.by, regions: b.regions || {}, touch: { chat: b.regions && "chat" in b.regions ? 1 : 0 } }, b.by);
    res.writeHead(200).end('{"ok":1,"v":' + rr.v + "}");
    return;
  }
  // Op-based transport (?sync=ops): the server relays operations and keeps a
  // log so a late joiner can replay the room. Contrast with /commit above,
  // which ships whole-region snapshots — the transport the evaluation broke.
  if (url.pathname === "/ops" && req.method === "POST") {
    const b = await body(req);
    const rr = room(b.room || url.searchParams.get("room") || "main");
    const incoming = Array.isArray(b.ops) ? b.ops : [];
    const seen = new Set(rr.ops.map((o) => o.id));
    for (const op of incoming) if (!seen.has(op.id)) rr.ops.push(op);
    rr.v++;
    fanout(rr, { type: "ops", v: rr.v, by: b.by, ops: incoming }, b.by);
    res.writeHead(200).end(JSON.stringify({ ok: 1, v: rr.v, applied: incoming.length }));
    return;
  }
  if (url.pathname === "/sheet-core.mjs") {
    res.writeHead(200, { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-store" });
    res.end(readFileSync(CORE, "utf8"));
    return;
  }
  if (url.pathname === "/ephemeral" && req.method === "POST") {
    const b = await body(req);
    const rr = room(b.room || url.searchParams.get("room") || "main");
    fanout(rr, { type: "eph", ...b }, b.by);
    res.writeHead(200).end('{"ok":1}');
    return;
  }
  if (url.pathname === "/state") {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ v: r.v, users: roster(r), regions: Object.keys(r.regions), ops: r.ops.length, rooms: [...rooms.keys()] }));
    return;
  }
  res.writeHead(404).end("not found");
}).listen(PORT, () => console.log("sheet testbed on http://localhost:" + PORT));
