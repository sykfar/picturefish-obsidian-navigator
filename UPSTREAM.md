# Upstream relationship

Picturefish Obsidian Navigator is an independent fork of
[johansan/notebook-navigator](https://github.com/johansan/notebook-navigator).

## Current baseline

| Field                | Value                                                |
| -------------------- | ---------------------------------------------------- |
| Picturefish version  | `0.7.1`                                              |
| Integrated release   | `3.4.3` (`202330738cf7afeedbf3990f623b44eea992233b`) |
| Integrated on        | 2026-10-04, in `main` since 2026-12-27               |
| Method               | Selective three-way file comparison, not a Git merge |
| Latest upstream seen | `3.6.2` on 2026-12-29, not reviewed                  |

The Git histories have diverged, so `main` does not contain the upstream commits of 3.4.3. What was taken over and what
Picturefish keeps is recorded in [docs/upstream-3.4.3-integration.md](docs/upstream-3.4.3-integration.md).

## Initial baseline

| Field               | Value                                                |
| ------------------- | ---------------------------------------------------- |
| Upstream repository | `johansan/notebook-navigator`                        |
| Initial fork commit | `747383f6e1bfeaaf4d98d1db6aec00f210b63049`           |
| Git description     | `3.3.2-34-g747383f6`                                 |
| Fork initialized    | 2026-08-09                                           |
| Reviewed release    | `3.3.3` (`7ae7db62d32d9df9b6f577eff4e2ed758661a982`) |
| Runtime status      | M1 namespacing merged on 2026-08-10                  |

M1 started from this documented baseline. Upstream `3.3.3` was rechecked on 2026-08-10. The only changes between the
fork commit and the signed release line are upstream version metadata in `manifest.json`, `package.json`,
`package-lock.json`, and `versions.json`; there are no additional source changes. Picturefish intentionally keeps its
own version line, starting at `0.1.0`, so no code integration is required for this tag. Later functional releases go
through a dedicated integration branch before entering Picturefish `main`.

## Initial fork changes

The initialization branch changed documentation and repository governance only. The M1 branch adds runtime namespacing
without intentionally changing navigation behavior. It also retains the locked development-only transitive dependency
updates for `js-yaml` from 4.3.0 to 4.3.1 and `nanoid` from 3.3.16 to 3.3.18 to clear the security advisories present at
fork time. Production dependencies were not affected.

## Remotes

Local development checkouts use:

```text
origin    https://github.com/sykfar/picturefish-obsidian-navigator.git
upstream  https://github.com/johansan/notebook-navigator.git
```

The `upstream` remote is read-only by policy. Contributors must never push to it.

## Synchronization policy

1. Fetch upstream tags without rewriting them.
2. Create `integration/upstream-<version>` from the current Picturefish main branch.
3. Merge the selected reviewed upstream release into the integration branch, or port it selectively when the histories
   conflict, as done for 3.4.3.
4. Resolve conflicts with explicit notes for every Picturefish behavior that is retained.
5. Run upstream and Picturefish tests, security checks, migration tests, and performance benchmarks.
6. Merge through review without rewriting published main history.
7. Update this file with the new baseline and add an upstream-integration learning note.

The scheduled `Prepare upstream integration` workflow prepares step 2 and 3 for clean merges. It fetches the selected
upstream ref, creates a uniquely named integration branch, and opens a review-only pull request only when the merge is
clean. A conflicting merge fails without pushing a branch. The workflow never merges into `main` automatically;
maintainers must review the generated diff and run the complete validation before merging.

As of 2026-12-29 the weekly run fails on merge conflicts and creates no pull request. Until this is resolved, upstream
releases have to be checked and ported by hand.

Upstream does not accept external pull requests. General bugs may be reported through upstream issues, but Picturefish
planning assumes long-term ownership of all fork-specific changes.

## Patch categories

- **A — additive modules:** Picturefish code isolated under a dedicated module tree;
- **B — hook points:** small, intentional changes to upstream files;
- **C — core changes:** indexing, selection, drag-and-drop, or file operations;
- **D — UI forks:** substantial divergence in existing React components.

The initial target was at least 70 percent of Picturefish code in category A and no more than ten documented category-C
or category-D hotspots before the first alpha. It has not been measured for 0.7.1.

## Attribution and license

Inherited files keep their original copyright headers. Picturefish-specific authorship is visible in Git history and
new-file headers. The complete work remains GPL-3.0-or-later. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
