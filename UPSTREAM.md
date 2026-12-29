# Upstream relationship

Picturefish Obsidian Navigator is an independent fork of
[johansan/notebook-navigator](https://github.com/johansan/notebook-navigator).

## Current baseline

| Field                | Value                                                |
| -------------------- | ---------------------------------------------------- |
| Picturefish version  | `0.8.0`                                              |
| Integrated release   | `3.6.2` (`af3d8285a49ed35947f82efc2cc4523f993e0b21`) |
| Integrated on        | 2026-12-29                                           |
| Method               | Three-way merge against 3.4.3, squashed              |
| Latest upstream seen | `3.6.2` on 2026-12-29                                |

`main` accepts squash merges only, so it does not contain the upstream commits of 3.6.2 and Git cannot tell that the
release is integrated. The integrated release is therefore also recorded in
[.github/upstream-baseline.json](.github/upstream-baseline.json). What was taken over and what Picturefish keeps is
recorded in [docs/upstream-3.6.2-integration.md](docs/upstream-3.6.2-integration.md) and, for the earlier step,
[docs/upstream-3.4.3-integration.md](docs/upstream-3.4.3-integration.md).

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
   conflict. For 3.6.2 the merge used 3.4.3 as the base; 3.4.3 itself was ported selectively.
4. Resolve conflicts with explicit notes for every Picturefish behavior that is retained.
5. Run upstream and Picturefish tests, security checks, migration tests, and performance benchmarks.
6. Merge through review without rewriting published main history.
7. Update this file and `.github/upstream-baseline.json` with the new baseline and add an upstream-integration learning
   note.

The scheduled `Report upstream changes` workflow supports step 1. Every Monday it trial-merges the latest upstream
release into `main`, using the recorded release as the merge base, and lists the conflicting files in the job summary.
An outstanding release is a warning, not a failure. The run fails only when the comparison itself does not work. Another
branch or tag can be compared by starting the workflow by hand, or locally with
`UPSTREAM_REF=<ref> node scripts/upstream-report.mjs`.

The workflow has read access only. It creates no branch and no pull request: the Actions token must not push changed
workflow files, which upstream releases regularly contain, and this repository does not allow Actions to open pull
requests. Steps 2 to 7 are done by hand.

Upstream does not accept external pull requests. General bugs may be reported through upstream issues, but Picturefish
planning assumes long-term ownership of all fork-specific changes.

## Patch categories

- **A — additive modules:** Picturefish code isolated under a dedicated module tree;
- **B — hook points:** small, intentional changes to upstream files;
- **C — core changes:** indexing, selection, drag-and-drop, or file operations;
- **D — UI forks:** substantial divergence in existing React components.

The initial target was at least 70 percent of Picturefish code in category A and no more than ten documented category-C
or category-D hotspots before the first alpha. It has not been measured since.

## Attribution and license

Inherited files keep their original copyright headers. Picturefish-specific authorship is visible in Git history and
new-file headers. The complete work remains GPL-3.0-or-later. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
