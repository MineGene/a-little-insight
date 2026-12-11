# Decisions

One line each, newest first.

- 2026-12-11: Dependabot runs weekly for both ecosystems, still grouped with a 14-day cooldown. Why: security fixes arrive sooner, and grouping keeps it to one PR per ecosystem.
- 2026-12-04: Cloudflare AI crawler policy: Training = Disallow, Search and Agents = Allow, Bot Preference Sync on (live robots.txt carries `ai-train=no`). Why: stops AI training use of the site while keeping search and agent access.
- 2026-12-01: Commits are authored as the owner, set by `/ship`, not as Claude. Why: GitHub adds a `Co-authored-by` line on squash merge for any author who is not the merger, which `attribution` settings do not stop.
- 2026-12-01: Workers Builds deploys the site from this repo's `main`; Zaraz auto-inject, Email Obfuscation and Server-side Excludes are off. Why: each injects scripts the CSP blocks and the no-third-party-code rule forbids.
- 2026-12-01: Site repo is public with fresh history; Reading Builder stays in its own private repo. Why: a public repo gets free rulesets, auto-merge and secret scanning, which replace the custom guards.
- 2026-12-01: The owner approves and merges every PR; Claude never merges. Why: one approver, enforced by a ruleset on `main`.
- 2026-12-01: No `@claude` or AI-review workflows, alert issues, preview reports, push guards, `security.txt`, AGENTS.md or custom agents. Why: native GitHub features cover the risk, and each added maintenance and token cost.
- 2026-12-01: Browser tests cover Chromium and WebKit on iPhone with axe (WCAG 2.2 AA). Firefox, iPad, Android and the iOS 12 CSS checks were dropped. Why: the goal is modern browsers, and WebKit covers Safari.
- 2026-11-28: The reader's delivery email is a field on Square's checkout, not a form on the site. Why: a site form enforces nothing, and forms would need a CSP change and break the no-personal-data rule.
- 2026-11-27: Keep the short privacy page, linked from the footer. Why: readings can involve personal questions, and the page costs nothing to keep.
- 2026-11-27: The thank-you page is `noindex` and not in the sitemap. Why: it says the payment went through, which is wrong for anyone arriving from search.
- 2026-11-26: Square payments use redirect-only links, no embedded widgets. Why: no third-party scripts on the site.
- 2026-11-26: HSTS stays on via `_headers`; the domain is not submitted to the preload list. Why: preload submission is near-irreversible for little gain.
