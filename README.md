# A Little Insight by Bec

Website for **A Little Insight by Bec** (psychic readings), live at [alittleinsight.com.au](https://alittleinsight.com.au).

Plain HTML and CSS: no JavaScript, cookies, tracking, forms or third-party code. Booking and payment are Square links, so the site never handles personal data.

## Making a change

| To change | Edit |
|---|---|
| Wording, prices, readings, FAQ | `public/index.html` |
| Privacy page | `public/privacy.html` |
| Thank-you page shown after paying | `public/what-happens-next.html` |
| Colours, fonts, spacing | `public/styles.css` |
| Photos | `public/images/` (under 600 KB each, no location or camera data) |

1. Work on a branch and open a pull request.
2. The PR shows a Cloudflare preview link and the `checks` and `pr-rules` results. Add the `no-readme` label if README.md needs no change. Merge only when both are green.
3. Squash and merge. Cloudflare publishes `public/` from `main` within about a minute, and the live-site check confirms it.

## Hosting

- Cloudflare Worker `a-little-insight` (config: `wrangler.jsonc`) serves `public/` and runs the domain's DNS.
- Domain registered at Porkbun, with nameservers pointing to Cloudflare. Business email is on iCloud Mail.
- Do not edit DNS or mail records without checking first. Mail and Search Console verification records live there.
- Never add analytics, cookies or embedded content without a privacy review: it would make the privacy page wrong.

## Repo safeguards

- Commits to `main` must have verified signatures (ruleset).
- Squash commits use only the PR title, with a blank body.
- Merged branches are deleted automatically.
- Dependabot opens grouped PRs weekly, and CodeQL with Copilot Autofix scans every PR.

## Rolling back

A failed build leaves the last good version live. To undo a bad change, revert it through a PR:

```sh
git switch -c claude/revert-<topic> && git revert <merge-commit-sha> && git push -u origin HEAD
```

## Running the checks locally

Needs Node.js 24 or later.

```sh
cd tests
npm ci --ignore-scripts
npx playwright install chromium webkit
npm test
```

`checks` (PR) runs the site rules, HTML standards and browser tests (Chromium and WebKit on iPhone, with accessibility checks). `live-site` runs after each change to `main` and every Monday: the live site matches `main`, plus HTTPS, security headers, DNS and expiry dates. `pr-rules` (PR) fails if README.md is unchanged and the PR has no `no-readme` label, or if a commit message carries AI attribution. Instructions for Claude are in [.claude/CLAUDE.md](.claude/CLAUDE.md).
