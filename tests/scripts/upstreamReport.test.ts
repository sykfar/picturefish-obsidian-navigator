import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const scriptPath = path.resolve('scripts/upstream-report.mjs');
let root: string;
let upstream: string;
let fork: string;

function git(cwd: string, ...args: string[]): string {
    return execFileSync(
        'git',
        ['-c', 'user.name=Test', '-c', 'user.email=test@localhost', '-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false', ...args],
        { cwd, encoding: 'utf8' }
    ).trim();
}

function commit(cwd: string, files: Record<string, string>, tag?: string): string {
    for (const [name, content] of Object.entries(files)) {
        writeFileSync(path.join(cwd, name), content);
    }
    git(cwd, 'add', '.');
    git(cwd, 'commit', '-qm', 'Change');
    if (tag) {
        git(cwd, 'tag', '-am', tag, tag);
    }
    return git(cwd, 'rev-parse', 'HEAD');
}

function run(ref = '') {
    const summary = path.join(root, 'summary.md');
    const result = spawnSync('node', [scriptPath], {
        cwd: fork,
        encoding: 'utf8',
        env: { ...process.env, UPSTREAM_URL: upstream, UPSTREAM_REF: ref, GITHUB_STEP_SUMMARY: summary, GITHUB_ACTIONS: 'true' }
    });
    return { ...result, summary: result.status === 0 ? readFileSync(summary, 'utf8') : '' };
}

describe('upstream report', () => {
    beforeEach(() => {
        root = mkdtempSync(path.join(os.tmpdir(), 'picturefish-upstream-'));
        upstream = path.join(root, 'upstream');
        fork = path.join(root, 'fork');
        for (const directory of [upstream, fork]) {
            mkdirSync(directory);
            git(directory, 'init', '-q');
        }
        const baseline = commit(upstream, { 'shared.txt': 'one\n', 'other.txt': 'one\n' }, '1.9.0');
        mkdirSync(path.join(fork, '.github'));
        // The fork shares no history with upstream, as after a squash merge.
        commit(fork, {
            'shared.txt': 'one\n',
            'other.txt': 'fork\n',
            '.github/upstream-baseline.json': JSON.stringify({ release: '1.9.0', commit: baseline })
        });
    });

    afterEach(() => {
        rmSync(root, { recursive: true, force: true });
    });

    it('reports nothing to do when the latest release is integrated', () => {
        const result = run();
        expect(result.status).toBe(0);
        expect(result.summary).toContain('Already integrated');
        expect(result.stdout).not.toContain('::warning');
    });

    it('treats changes against the recorded release as a clean merge', () => {
        commit(upstream, { 'shared.txt': 'two\n' }, '1.10.0');
        const result = run();
        expect(result.status).toBe(0);
        expect(result.summary).toContain('Upstream 1.10.0 is not integrated');
        expect(result.summary).toContain('no conflicts');
    });

    it('lists only conflicting files and leaves the checkout unchanged', () => {
        commit(upstream, { 'shared.txt': 'two\n', 'other.txt': 'two\n' }, '1.10.0');
        const head = git(fork, 'rev-parse', 'HEAD');
        const result = run();
        expect(result.status).toBe(0);
        expect(result.summary).toContain('conflicts in 1 files');
        expect(result.summary).toContain('other.txt');
        expect(result.summary).not.toContain('shared.txt');
        expect(result.stdout).toContain('::warning');
        expect(git(fork, 'rev-parse', 'HEAD')).toBe(head);
        expect(git(fork, 'status', '--porcelain')).toBe('');
    });

    it('fails when the recorded commit does not match the upstream tag', () => {
        commit(upstream, { 'shared.txt': 'two\n' });
        git(upstream, 'tag', '-fam', 'moved', '1.9.0');
        const result = run();
        expect(result.status).not.toBe(0);
        expect(result.stderr).toContain('records');
    });

    it('rejects refs that could be read as options', () => {
        const result = run('--upload-pack=true');
        expect(result.status).not.toBe(0);
        expect(result.stderr).toContain('Invalid upstream ref');
    });
});
