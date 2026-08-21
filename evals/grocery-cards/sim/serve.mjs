// Serves the store-run simulation the way the artifact host does: over http,
// as UTF-8, with the <head> the artifact wrapper supplies. file:// won't do —
// the connection between you and your friend is remembered in localStorage,
// and file:// origins can't write it.
//
//   node serve.mjs [port]      → http://localhost:4791/store-run.html
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const PORT = Number(process.argv[2] || 4791);
const PAGE = join(dirname(fileURLToPath(import.meta.url)), "store-run.html");
const HEAD =
  '<!doctype html><html><head><meta charset="utf-8">' +
  '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">' +
  "</head><body>";

createServer((req, res) => {
  if (new URL(req.url, "http://x").pathname === "/favicon.ico") {
    res.writeHead(204).end();
    return;
  }
  res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
  res.end(HEAD + readFileSync(PAGE, "utf8") + "</body></html>");
}).listen(PORT, () => console.log("store run on http://localhost:" + PORT + "/store-run.html"));
