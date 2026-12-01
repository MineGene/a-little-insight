// Tiny static server for tests. Serves ../public with the headers from
// public/_headers, so the browser tests run under the real security policy.
import { createServer } from "node:http";
import { readFileSync, existsSync, statSync } from "node:fs";
import { join, extname, dirname, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const pub = join(dirname(fileURLToPath(import.meta.url)), "..", "public");
const port = Number(process.env.PORT || 4173);
const types = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8", ".xml": "application/xml",
};

// Parse _headers into [{pattern, headers}] following Cloudflare's format.
const rules = readFileSync(join(pub, "_headers"), "utf8")
  .split(/\n(?=\S)/)
  .map((block) => {
    const [pattern, ...lines] = block.split("\n").filter((l) => l.trim() && !l.trim().startsWith("#"));
    const headers = Object.fromEntries(lines.map((l) => l.trim().split(/:\s*(.*)/s).slice(0, 2)));
    return { re: new RegExp("^" + pattern.trim().replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*") + "$"), headers };
  });

createServer((req, res) => {
  let path = decodeURIComponent(new URL(req.url, "http://x").pathname);
  let file = normalize(join(pub, path));
  if (!file.startsWith(pub)) { res.writeHead(400).end(); return; }
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, "index.html");
  // Mirror Cloudflare's default HTML handling: /about would serve about.html, and
  // /about.html would redirect to /about.
  if (path.endsWith(".html") && !path.endsWith("/index.html") && path !== "/404.html" && existsSync(file)) {
    res.writeHead(307, { Location: path.slice(0, -5) }).end(); return;
  }
  if (!existsSync(file) && existsSync(file + ".html")) file = file + ".html";
  let status = 200;
  if (!existsSync(file)) { status = 404; file = join(pub, "404.html"); }
  const headers = { "Content-Type": types[extname(file)] || "application/octet-stream" };
  for (const r of rules) if (r.re.test(path)) Object.assign(headers, r.headers);
  // HSTS and upgrade-insecure-requests only make sense over HTTPS; drop them on local http.
  delete headers["Strict-Transport-Security"];
  if (headers["Content-Security-Policy"]) headers["Content-Security-Policy"] = headers["Content-Security-Policy"].replace(/;\s*upgrade-insecure-requests/, "");
  res.writeHead(status, headers).end(readFileSync(file));
}).listen(port, "127.0.0.1", () => console.log(`Serving ${pub} on http://127.0.0.1:${port}`));
