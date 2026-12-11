---
description: Run the checks, commit, push and open a PR (never merges)
---
1. Run `npm --prefix tests test`. Fix any failure before going on.
2. Commit on a `claude/<type>-<short-desc>` branch, never `main`. No attribution lines. Commit as the owner, so GitHub adds no co-author line when the owner squash-merges:
   ```sh
   L=$(gh api repos/{owner}/{repo} --jq .owner.login); I=$(gh api repos/{owner}/{repo} --jq .owner.id)
   git config user.name "$L"; git config user.email "$I+$L@users.noreply.github.com"
   ```
3. `git push -u origin HEAD`, then open the PR titled `type: short description`, filled from `.github/pull_request_template.md` (`gh pr create`, or `gh api` in cloud threads).
4. Update README.md if the change affects anything it describes; otherwise add the `no-readme` label (`gh api repos/{owner}/{repo}/issues/<N>/labels -f "labels[]=no-readme"`).
5. Reply with the PR number, which checks ran, and the Cloudflare preview link once its check appears. Do not merge.
