// Static checks for the site in ../public. Plain Node, no dependencies.
// Run: node check-static.mjs   (prints only failures; exit code 1 if any)
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, relative, extname, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const pub = join(root, "public");
const failures = [];
const fail = (m) => failures.push(m);
const read = (p) => readFileSync(join(pub, p), "utf8");

const walk = (dir) =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
const files = walk(pub).map((p) => relative(pub, p).split("\\").join("/"));

// 1. Only expected kinds of file may be published (nothing private by accident).
const allowedExt = new Set([".html", ".css", ".jpg", ".jpeg", ".png", ".webp", ".avif", ".svg", ".ico", ".txt", ".xml", ""]);
for (const f of files) {
  const base = f.split("/").pop();
  if (base.startsWith(".") || !allowedExt.has(extname(f).toLowerCase()) || (extname(f) === "" && base !== "_headers" && base !== "_redirects")) {
    fail(`Unexpected file would be published: public/${f} (only web pages, styles, images and text files belong in public/)`);
  }
}
for (const req of ["index.html", "styles.css", "_headers", "robots.txt", "sitemap.xml", "404.html"]) {
  if (!existsSync(join(pub, req))) fail(`Missing required file: public/${req}`);
}

// 2. Security headers.
const headers = read("_headers");
const globalBlock = (headers.split(/\n(?=\S)/).find((b) => b.startsWith("/*")) || "");
const header = (name) => (globalBlock.match(new RegExp(`^\\s+${name}:\\s*(.+)$`, "mi")) || [])[1];
const csp = header("Content-Security-Policy") || "";
if (!csp) fail("_headers: Content-Security-Policy missing for /*");
for (const d of ["default-src 'none'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'", "object-src", "upgrade-insecure-requests"]) {
  if (d === "object-src") continue; // covered by default-src 'none'
  if (!csp.includes(d)) fail(`_headers: CSP should include ${d}`);
}
if (/unsafe-(inline|eval)|\*|https?:|data:|blob:/.test(csp.replace("upgrade-insecure-requests", ""))) fail("_headers: CSP allows inline code, wildcards or outside sources");
const hsts = header("Strict-Transport-Security") || "";
if (!/max-age=(\d+)/.test(hsts) || +hsts.match(/max-age=(\d+)/)[1] < 31536000) fail("_headers: Strict-Transport-Security max-age should be at least one year");
const expect = {
  "X-Content-Type-Options": /^nosniff$/i,
  "X-Frame-Options": /^DENY$/i,
  "Referrer-Policy": /^(no-referrer|strict-origin-when-cross-origin|same-origin)$/i,
  "Permissions-Policy": /camera=\(\).*microphone=\(\)|microphone=\(\).*camera=\(\)/,
  "Cross-Origin-Opener-Policy": /^same-origin$/i,
};
for (const [h, re] of Object.entries(expect)) if (!re.test(header(h) || "")) fail(`_headers: ${h} missing or weaker than expected`);
if (/interest-cohort/.test(header("Permissions-Policy") || "")) fail("_headers: Permissions-Policy uses retired 'interest-cohort' (browsers log warnings)");
if (/immutable/.test(headers)) fail("_headers: 'immutable' caching used, but file names are not versioned, so replaced files could stay stale for a year");

// 3. HTML pages.
const htmlFiles = files.filter((f) => f.endsWith(".html"));
// square.link: Square payment links (redirect-only checkout, no embedded code; #34, #53).
const allowedLinkHosts = ["www.instagram.com", "instagram.com", "www.facebook.com", "facebook.com", "alittleinsight.com.au", "square.link"];
for (const f of htmlFiles) {
  const html = read(f);
  const text = html.replace(/<[^>]+>/g, " ");
  const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
  if (!/<html[^>]+lang="en/.test(html)) fail(`${f}: <html> needs lang="en-AU"`);
  if (!/<title>[^<]{10,70}<\/title>/.test(html)) fail(`${f}: missing or overly long <title>`);
  if (!/<meta name="viewport" content="width=device-width, initial-scale=1">/.test(html)) fail(`${f}: missing standard viewport meta tag`);
  if (/<script\b/i.test(html)) fail(`${f}: contains <script>; the CSP blocks scripts and the site is designed to need none`);
  if (/\sstyle=/i.test(html) || /<style\b/i.test(html)) fail(`${f}: inline styles are blocked by the CSP; put them in styles.css`);
  if (/\son[a-z]+=/i.test(html)) fail(`${f}: inline event handlers are blocked by the CSP`);
  if (/<iframe|<form\b|<embed|<object/i.test(html)) fail(`${f}: embeds or forms need a privacy and CSP review before being added`);
  if (/\b(PLACEHOLDER|TODO|TBC|TBA|lorem ipsum|XXX)\b/i.test(text)) fail(`${f}: placeholder text left in the page`);
  if (/\bwas\s*\$\s*\d|<(s|del|strike)\b[^>]*>[^<]*\$/i.test(html)) fail(`${f}: 'was' or crossed-out price found; reference pricing must reflect a price actually charged (ACL)`);

  // Anything the browser loads automatically must come from this site (privacy: no third-party tracking).
  for (const m of html.matchAll(/<(img|source|link|video|audio|track)\b[^>]*\s(src|srcset|href)="(https?:)?\/\/[^"]*"[^>]*>/gi)) {
    if (/rel="canonical"/.test(m[0])) continue;
    fail(`${f}: loads a resource from another site (privacy and CSP): ${m[0]}`);
  }
  if (/<h1>[^<]*\S<span/.test(html)) fail(`${f}: missing space before <span> in the main heading (reads as one word to search engines and screen readers)`);
  for (const m of html.matchAll(/<img\b[^>]*>/gi)) {
    const tag = m[0];
    for (const a of ["src", "alt", "width", "height"]) if (!new RegExp(`\\s${a}="`).test(tag)) fail(`${f}: <img> missing ${a}: ${tag}`);
  }
  for (const m of html.matchAll(/<a\b[^>]*>/gi)) {
    if (/target="_blank"/.test(m[0]) && !/rel="[^"]*noopener/.test(m[0])) fail(`${f}: link opens a new tab without rel="noopener": ${m[0]}`);
  }
  for (const m of html.matchAll(/\s(href|src|content)="([^"]*)"/g)) {
    const [, attr, url] = m;
    if (attr === "content" && !/^https?:/.test(url)) continue;
    if (url.startsWith("#")) {
      if (url.length > 1 && !ids.has(url.slice(1))) fail(`${f}: link to missing section ${url}`);
    } else if (url.startsWith("mailto:")) {
      if (!/^mailto:[a-z0-9._%+-]+@alittleinsight\.com\.au(\?|$)/i.test(url)) fail(`${f}: email link not on the business domain: ${url}`);
    } else if (/^https?:/.test(url)) {
      const u = new URL(url);
      if (u.protocol !== "https:") fail(`${f}: insecure http link: ${url}`);
      if (!allowedLinkHosts.includes(u.hostname)) fail(`${f}: link to an unreviewed outside site: ${url} (add it to allowedLinkHosts once checked)`);
    } else if (url && !url.startsWith("tel:")) {
      const target = url.split(/[?#]/)[0].replace(/^\//, "");
      if (/\.html$/.test(target) && target !== "index.html") fail(`${f}: link to ${url} should drop ".html" (Cloudflare redirects it)`);
      const exists = (t) => existsSync(join(pub, dirname(f), t)) || existsSync(join(pub, t)) || existsSync(join(pub, t + ".html"));
      if (target && !exists(target)) fail(`${f}: broken local link or file: ${url}`);
    }
  }
}
const index = read("index.html");
const readingItems = index.split('<li class="reading">').slice(1);
if (!readingItems.length) fail("index.html: no readings listed");
for (const item of readingItems) {
  const name = (item.match(/<h3>([^<]+)<\/h3>/) || [])[1] || "a reading";
  // The price shows either on its own line or on the reading's booking button.
  const priced = /<p class="price">\$\d[\d,]*(\.\d\d)?<\/p>/.test(item) || /<a class="btn"[^>]*>[^<]*\$\d[\d,]*(\.\d\d)?<\/a>/.test(item);
  if (!priced) fail(`index.html: ${name} has no price shown (format like $100, on its own line or on its booking button)`);
}
const hero = index.split('class="hero"')[1]?.split("</section>")[0] || "";
if (!/<a class="btn" href="#[a-z-]+">[^<]*Book[^<]*<\/a>/i.test(hero)) fail("index.html: the top of the page needs a Book button that jumps to a section");
for (const f of htmlFiles) { const c = (read(f).match(/<link rel="canonical" href="([^"]+)"/) || [])[1]; if (c && /\.html$/.test(c)) fail(`${f}: canonical address ${c} should drop ".html"`); }
if (!/<link rel="canonical" href="https:\/\/alittleinsight\.com\.au\/">/.test(index)) fail("index.html: canonical link should point to https://alittleinsight.com.au/");
for (const f of htmlFiles) { const n = (read(f).match(/<h1\b/g) || []).length; if (n !== 1) fail(`${f}: has ${n} main headings (<h1>); every page needs exactly one (#67)`); }
// The thank-you page says "your payment has gone through", so it must never turn up in search results (#67).
const thanks = read("what-happens-next.html");
if (!/<meta name="robots" content="noindex">/.test(thanks)) fail('what-happens-next.html: needs <meta name="robots" content="noindex"> so search engines leave it out');
if (/what-happens-next/.test(read("sitemap.xml"))) fail("sitemap.xml: must not list the thank-you page (what-happens-next)");

// 4. Styles: nothing loaded from other sites.
const css = read("styles.css");
if (/@import|url\(\s*["']?(https?:)?\/\//i.test(css)) fail("styles.css: loads something from another site");

// 5. Images: size and hidden metadata (camera, location, author).
const jpegMeta = (buf) => {
  const found = [];
  let i = 2;
  while (i + 4 < buf.length && buf[i] === 0xff) {
    const marker = buf[i + 1];
    if (marker === 0xda || marker === 0xd9) break; // start of image data
    const len = buf.readUInt16BE(i + 2);
    const seg = buf.subarray(i + 4, i + 2 + len).toString("latin1", 0, 32);
    if (marker === 0xe1 && /^Exif/.test(seg)) found.push("EXIF (may include location, camera, date)");
    if (marker === 0xe1 && /^http:\/\/ns\.adobe\.com\/xap/.test(seg)) found.push("XMP");
    if (marker === 0xed) found.push("IPTC/Photoshop");
    if (marker === 0xfe) found.push("comment");
    i += 2 + len;
  }
  return found;
};
const pngMeta = (buf) => {
  const found = [];
  let i = 8;
  while (i + 8 < buf.length) {
    const len = buf.readUInt32BE(i);
    const type = buf.toString("latin1", i + 4, i + 8);
    if (["eXIf", "tEXt", "iTXt", "zTXt", "tIME"].includes(type)) found.push(type);
    i += 12 + len;
  }
  return found;
};
for (const f of files.filter((f) => /\.(jpe?g|png)$/i.test(f))) {
  const buf = readFileSync(join(pub, f));
  if (buf.length > 600 * 1024) fail(`${f}: ${(buf.length / 1024).toFixed(0)} KB; keep images under 600 KB for mobile visitors`);
  const meta = /\.png$/i.test(f) ? pngMeta(buf) : jpegMeta(buf);
  if (meta.length) fail(`${f}: contains hidden metadata (${meta.join(", ")}); strip it before publishing`);
}

// 6. robots and sitemap.
if (!/Sitemap: https:\/\/alittleinsight\.com\.au\/sitemap\.xml/.test(read("robots.txt"))) fail("robots.txt: should list the sitemap");
if (!read("sitemap.xml").includes("<loc>https://alittleinsight.com.au/</loc>")) fail("sitemap.xml: should list https://alittleinsight.com.au/");

for (const f of failures) console.log(`FAIL  ${f}`);
// Failures only, so a passing run prints one line.
if (failures.length) console.log(`\n${failures.length} problem(s) found.`);
else console.log("static: ok");
process.exit(failures.length ? 1 : 0);
