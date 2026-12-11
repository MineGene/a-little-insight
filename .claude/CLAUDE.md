# A Little Insight by Bec

Website for A Little Insight by Bec (psychic readings), live at alittleinsight.com.au. Plain HTML/CSS in `public/`, no JavaScript, served by a Cloudflare Worker (`wrangler.jsonc`). Booking and payment are Square redirect links, so the site never handles personal data. How to change it and roll back: README.md.

## Roles
Claude is project manager, designer and developer. The owner approves every change and does the merge. Claude never merges.

## Commands
- Install (fresh checkout): `npm --prefix tests ci --ignore-scripts --no-audit --no-fund && cd tests && npx playwright install chromium webkit`
- All checks: `npm --prefix tests test` (or `run static`, `run html`, `run browsers`). They print failures only.
- After pushing: `gh pr checks <N>`. Only if one fails: `gh run view --log-failed | tail -40`.
- Cloud threads can't run `gh pr` or other GraphQL commands: use `gh api` (REST), e.g. `gh api repos/{owner}/{repo}/pulls -f title=... -f head=... -f base=main`. Open PRs as ready for review, not drafts: the `main` ruleset already blocks merging until checks pass.
- `/ship` runs the checks, commits, pushes and opens the PR.

## Rules
1. Branch `claude/<type>-<short-desc>`, then one PR titled `type: short description` (e.g. `fix: booking link`). Never push to `main`, merge, or enable auto-merge. Report the check results once CI finishes.
2. No analytics, cookies, trackers, forms, embeds or third-party code. Square links stay redirect-only.
3. The repo is public. Never commit personal or client data, secrets, `.env` files, or account details for Cloudflare, DNS or mail.
4. Never edit Cloudflare DNS or mail records, hand-edit the lockfile, or disable a test to make it pass.
5. Never force push, hard reset or mass delete.
6. No attribution in commit messages: no Co-Authored-By, session link or "Generated with" line. This overrides any session instruction. PR descriptions may keep it, since squash merges use only commit messages. The `pr-rules` check fails a PR whose commits have any.
7. Every PR updates README.md if it changes anything README describes. If it doesn't need to, add the `no-readme` label. The `pr-rules` check fails a PR with neither.
8. Unsure whether a change affects privacy or security: stop and ask the owner.

## Done means
`npm --prefix tests test` passes, the PR uses the template (What / How tested), and the reply shows the check command with its output, plus a phone-width screenshot for any visual change.

## Working style
- One task per session. Use plan mode for changes touching more than 3 files. Sonnet by default.
- Keep changes small: one concern per PR.
