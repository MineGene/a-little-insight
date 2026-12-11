// Checks the real, live website: it's up, it's serving exactly what's on main,
// security headers are in place, and nothing is about to expire.
// Run: node check-live.mjs   (exit code 1 if anything fails)
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { resolveTxt, resolveCname, setServers } from "node:dns/promises";
import tls from "node:tls";

const DOMAIN = "alittleinsight.com.au";
const pub = join(dirname(fileURLToPath(import.meta.url)), "..", "public");
const failures = [], notes = [];
const fail = (m) => failures.push(m), note = (m) => notes.push(m);
const days = (d) => Math.floor((new Date(d) - Date.now()) / 86400000);
const get = (url, opts = {}) => fetch(url, { redirect: "manual", headers: { "User-Agent": "a-little-insight-site-check" }, signal: AbortSignal.timeout(20000), ...opts });

const host = DOMAIN;
const base = `https://${host}`;

// 1. Home page is up and identical to public/index.html on main.
const expected = readFileSync(join(pub, "index.html"), "utf8");
const attempts = Number(process.env.WAIT_FOR_DEPLOY_ATTEMPTS || 1);
let res, body;
for (let i = 1; i <= attempts; i++) {
  res = await get(`${base}/`, { cache: "no-store" });
  body = await res.text();
  if (res.status === 200 && body === expected) break;
  if (i < attempts) await new Promise((r) => setTimeout(r, 60000));
}
if (res.status !== 200) fail(`${base}/ returned ${res.status}`);
else if (body !== expected) fail(`${base}/ is not serving the latest index.html from main (deploy may have failed, or Cloudflare is altering the page)`);
else note(`${base}/ matches the latest index.html on main.`);

// 1b. Every published file matches the repo byte for byte (detects tampering
// anywhere between GitHub and the live site).
if (body === expected) {
  const { readdirSync, statSync } = await import("node:fs");
  const walk = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : [p]; });
  const skip = new Set(["_headers", "404.html", "index.html"]);
  let checked = 0, mismatched = 0;
  for (const file of walk(pub)) {
    const rel = file.slice(pub.length + 1).split("\\").join("/");
    if (skip.has(rel)) continue;
    const r = await fetch(`${base}/${rel}`, { cache: "no-store", signal: AbortSignal.timeout(20000) }).catch(() => null);
    if (!r || r.status !== 200) { fail(`${rel} isn't being served (status ${r ? r.status : "no response"})`); continue; }
    const live = Buffer.from(await r.arrayBuffer());
    const repo = readFileSync(file);
    // Cloudflare adds its own AI-crawler rules to robots.txt (Bot settings), so
    // there the repo's rules must be present, not the only content.
    const ok = rel === "robots.txt" ? live.toString("utf8").includes(repo.toString("utf8").trim()) : live.equals(repo);
    if (!ok) { fail(`${rel} on the live site doesn't match the repo`); mismatched++; }
    else checked++;
  }
  if (!mismatched) note(`All ${checked + 1} published files match the repo.`);
}

// 1c. Every sitemap address loads directly (Google rejects redirected sitemap entries).
const sitemap = await get(`${base}/sitemap.xml`).catch(() => null);
if (!sitemap || sitemap.status !== 200) {
  fail(`Sitemap returns ${sitemap ? sitemap.status : "no response"} instead of 200`);
} else {
  const sitemapBody = await sitemap.text();
  for (const loc of [...sitemapBody.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])) {
    let url;
    try {
      const parsed = new URL(loc);
      if (parsed.origin !== base) throw new Error("unexpected origin");
      url = `${base}${parsed.pathname}${parsed.search}`;
    } catch {
      fail(`Sitemap contains invalid address ${loc}`);
      continue;
    }
    const r = await get(url).catch(() => null);
    if (!r || r.status !== 200) fail(`Sitemap address ${loc} returns ${r ? r.status : "no response"}${r && r.headers.get("location") ? ` (redirects to ${r.headers.get("location")})` : ""} instead of loading directly`);
  }
}

// 2. Security headers match public/_headers.
const block = readFileSync(join(pub, "_headers"), "utf8").split(/\n(?=\S)/).find((b) => b.startsWith("/*"));
for (const line of block.split("\n").slice(1).filter((l) => l.trim())) {
  const [name, value] = line.trim().split(/:\s*(.*)/s);
  const live = res.headers.get(name);
  if (live !== value) fail(`Header ${name} is ${live ? `"${live}"` : "missing"} on the live site; expected "${value}"`);
}

// 3. Missing pages.
const nf = await get(`${base}/this-page-does-not-exist`);
if (nf.status !== 404) fail(`Missing pages return ${nf.status} instead of 404`);

// 4. HTTPS certificate and HTTP-to-HTTPS redirect.
const certDays = await new Promise((ok, bad) => {
  const s = tls.connect(443, host, { servername: host, timeout: 20000 }, () => { const c = s.getPeerCertificate(); s.end(); ok(days(c.valid_to)); });
  s.on("error", bad); s.on("timeout", () => bad(new Error("TLS timeout")));
}).catch((e) => { fail(`Could not check the HTTPS certificate: ${e.message}`); return null; });
if (certDays !== null && certDays < 14) fail(`HTTPS certificate expires in ${certDays} days (Cloudflare normally renews automatically; check the domain's SSL settings)`);
{
  const http = await get(`http://${DOMAIN}/`).catch(() => null);
  if (!http || ![301, 302, 307, 308].includes(http.status) || !http.headers.get("location")?.startsWith("https://")) fail("http:// does not redirect to https:// (turn on Always Use HTTPS in Cloudflare)");
  const www = await get(`https://www.${DOMAIN}/readings?x=1`).catch(() => null);
  if (!www || ![301, 308].includes(www.status) || www.headers.get("location") !== `https://${DOMAIN}/readings?x=1`) fail(`www.${DOMAIN} doesn't permanently redirect to ${DOMAIN} with the path kept (check the Redirect Rule in Cloudflare)`);
  const oldTls = await new Promise((ok) => {
    const s = tls.connect(443, host, { servername: host, maxVersion: "TLSv1.1", minVersion: "TLSv1", timeout: 15000 }, () => { s.end(); ok(true); });
    s.on("error", () => ok(false)); s.on("timeout", () => { s.destroy(); ok(false); });
  });
  if (oldTls) fail("The site accepts outdated TLS 1.0/1.1 connections (set Minimum TLS Version to 1.2 in Cloudflare)");
  try {
    const ds = await (await fetch(`https://dns.google/resolve?name=${DOMAIN}&type=DS`, { signal: AbortSignal.timeout(15000) })).json();
    const signed = await (await fetch(`https://dns.google/resolve?name=${DOMAIN}&type=A`, { signal: AbortSignal.timeout(15000) })).json();
    if (!ds.Answer?.length) fail("DNSSEC isn't active: no DS record at the .au registry (check DNSSEC in Cloudflare and Porkbun)");
    else if (!signed.AD) fail("DNSSEC is set up but answers aren't validating (DS record at Porkbun may not match Cloudflare)");
    else note("DNSSEC is active and validating.");
  } catch { note("Could not check DNSSEC this time."); }
}

// 4b. Email anti-spoofing records (stop scammers emailing clients "from" the business).
setServers(["8.8.8.8", "1.1.1.1"]);
const txt = async (name) => (await resolveTxt(name).catch(() => [])).map((r) => r.join(""));
const spf = (await txt(DOMAIN)).filter((r) => /^v=spf1\b/i.test(r));
if (spf.length !== 1) fail(`Email: expected exactly one SPF record on ${DOMAIN}, found ${spf.length}`);
else if (!/(^|\s)include:icloud\.com(\s|$)/.test(spf[0]) || !/\s[~-]all$/.test(spf[0])) fail(`Email: SPF record looks wrong: "${spf[0]}" (expected "v=spf1 include:icloud.com ~all")`);
const dmarc = (await txt(`_dmarc.${DOMAIN}`)).filter((r) => /^v=DMARC1\b/i.test(r));
if (dmarc.length !== 1) fail(`Email: expected exactly one DMARC record on _dmarc.${DOMAIN}, found ${dmarc.length}`);
else if (!/;\s*p=(quarantine|reject)\b/i.test(dmarc[0])) fail(`Email: DMARC policy should be quarantine or reject: "${dmarc[0]}"`);
const dkim = await resolveCname(`sig1._domainkey.${DOMAIN}`).catch(() => []);
const icloudDkimHost = "icloudmailadmin.com";
if (!dkim.some((c) => {
  const hostname = c.toLowerCase().replace(/\.$/, "");
  return hostname === icloudDkimHost || hostname.endsWith(`.${icloudDkimHost}`);
})) fail(`Email: iCloud DKIM record sig1._domainkey.${DOMAIN} is missing`);
if (!failures.some((f) => f.startsWith("Email:"))) note("Email anti-spoofing records (SPF, DKIM, DMARC) are in place.");

// 5. Domain registration expiry (.au registry), best effort.
try {
  const rdap = await (await fetch(`https://rdap.cctld.au/rdap/domain/${DOMAIN}`, { signal: AbortSignal.timeout(20000) })).json();
  const exp = rdap.events?.find((e) => e.eventAction === "expiration")?.eventDate;
  if (exp && days(exp) < 45) fail(`Domain ${DOMAIN} registration expires in ${days(exp)} days; check auto-renew at Porkbun`);
  else if (exp) note(`Domain registered until ${exp.slice(0, 10)}.`);
} catch { note("Could not look up the domain's expiry date this time."); }

const report = [...notes.map((n) => `- ${n}`), ...failures.map((f) => `- **Problem:** ${f}`)].join("\n");
console.log(report || "Nothing to report.");
if (process.env.CI) {
  for (const f of failures) console.log(`::error title=Live site problem::${f}`);
  for (const n of notes) console.log(`::notice title=Live site::${n}`);
}
process.exit(failures.length ? 1 : 0);
