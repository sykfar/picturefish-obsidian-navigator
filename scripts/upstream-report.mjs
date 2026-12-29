#!/usr/bin/env node
// Trial-merges an upstream release into the current HEAD and reports the conflicts.
// Upstream releases arrive in main as squashed commits, so Git does not know which one is already integrated.
// Both sides are therefore compared through the release recorded in .github/upstream-baseline.json.
// Nothing is checked out, committed to a branch, or pushed.
import { execFileSync, spawnSync } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';

const upstreamUrl = process.env.UPSTREAM_URL || 'https://github.com/johansan/notebook-navigator.git';
const requestedRef = process.env.UPSTREAM_REF || '';
const baselineFile = '.github/upstream-baseline.json';

const identity = {
    GIT_AUTHOR_NAME: 'upstream-report',
    GIT_AUTHOR_EMAIL: 'upstream-report@localhost',
    GIT_COMMITTER_NAME: 'upstream-report',
    GIT_COMMITTER_EMAIL: 'upstream-report@localhost'
};

function git(...args) {
    return execFileSync('git', args, { encoding: 'utf8', env: { ...process.env, ...identity } }).trim();
}

function fetchCommit(ref) {
    git('fetch', '--quiet', '--no-tags', upstreamUrl, ref);
    return git('rev-parse', 'FETCH_HEAD^{commit}');
}

function findLatestRelease() {
    const releases = git('ls-remote', '--tags', '--refs', upstreamUrl)
        .split('\n')
        .map(line => /refs\/tags\/(\d+)\.(\d+)\.(\d+)$/.exec(line))
        .filter(match => match !== null)
        .map(match => match.slice(1).map(Number))
        .sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
    if (releases.length === 0) {
        throw new Error('No upstream release tag found.');
    }
    return releases[releases.length - 1].join('.');
}

function listConflicts(baseline, upstream) {
    // Both synthetic commits have the integrated release as their only parent, which makes it the merge base.
    const ours = git('commit-tree', 'HEAD^{tree}', '-p', baseline, '-m', 'Picturefish');
    const theirs = git('commit-tree', `${upstream}^{tree}`, '-p', baseline, '-m', 'Upstream');
    const result = spawnSync('git', ['merge-tree', '--write-tree', '--name-only', '--no-messages', '-z', ours, theirs], {
        encoding: 'utf8'
    });
    // 0 is a clean merge, 1 a merge with conflicts. Anything else means that the comparison itself failed.
    if (result.status !== 0 && result.status !== 1) {
        throw new Error(`git merge-tree failed: ${result.stderr || result.error}`);
    }
    const files = result.stdout.split('\0').slice(1).filter(Boolean);
    if ((result.status === 1) !== files.length > 0) {
        throw new Error('git merge-tree returned an unexpected result.');
    }
    return files;
}

function report(lines) {
    const text = `${lines.join('\n')}\n`;
    process.stdout.write(text);
    if (process.env.GITHUB_STEP_SUMMARY) {
        appendFileSync(process.env.GITHUB_STEP_SUMMARY, text);
    }
}

const { release, commit } = JSON.parse(readFileSync(baselineFile, 'utf8'));
if (!/^\d+\.\d+\.\d+$/.test(release) || !/^[0-9a-f]{40}$/.test(commit)) {
    throw new Error(`Invalid baseline in ${baselineFile}.`);
}
if (requestedRef && !/^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(requestedRef)) {
    throw new Error('Invalid upstream ref.');
}

const baseline = fetchCommit(`refs/tags/${release}`);
if (baseline !== commit) {
    throw new Error(`Upstream tag ${release} points to ${baseline}, but ${baselineFile} records ${commit}.`);
}

const target = requestedRef || findLatestRelease();
const upstream = fetchCommit(requestedRef || `refs/tags/${target}`);

if (upstream === baseline) {
    report([`## Upstream ${target}`, '', 'Already integrated. Nothing to do.']);
} else {
    const files = listConflicts(baseline, upstream);
    const result =
        files.length === 0
            ? 'The trial merge has no conflicts. Build, tests, and review are still required.'
            : `The trial merge has conflicts in ${files.length} files.`;
    report([
        `## Upstream ${target} is not integrated`,
        '',
        `Integrated release: ${release}. Compared commit: ${upstream}.`,
        '',
        result,
        ...(files.length === 0 ? [] : ['', '```text', ...files.map(file => file.replace(/[`\r\n]/g, '?')), '```'])
    ]);
    if (process.env.GITHUB_ACTIONS) {
        process.stdout.write(`::warning title=Upstream ${target} is not integrated::${result} See the job summary.\n`);
    }
}
