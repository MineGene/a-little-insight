---
description: Run the checks, commit, push and open a PR (never merges)
---
1. Run `npm --prefix tests test`. Fix any failure before going on.
2. Commit on a `claude/<topic>` branch, never `main`. No attribution lines. Commit as the owner, so GitHub adds no co-author line when the owner squash-merges:
   ```sh
   L=$(gh api repos/{owner}/{repo} --jq .owner.login); I=$(gh api repos/{owner}/{repo} --jq .owner.id)
   git config user.name "$L"; git config user.email "$I+$L@users.noreply.github.com"
   ```
3. `git push -u origin claude/<topic>`, then `gh pr create` filled from `.github/pull_request_template.md`.
4. Reply with the PR number, which checks ran, and the Cloudflare preview link once its check appears. Do not merge.
