import { expect, it } from 'vitest';
import {
    homeConfig,
    safeHomeFolder,
    localDate,
    homeHeading,
    taskTitle,
    nextStep,
    dueLabel,
    readableName,
    selectEntries
} from '../src/services/vaultHome/config';
it('allows explicit safe folders and rejects root, traversal and restricted sources', () => {
    expect(safeHomeFolder('04 Ressourcen/Zeitschriften')).toBe(true);
    for (const path of [
        '',
        '/',
        '04 Ressourcen/../01 Kontext',
        '04 Ressourcen//',
        '999_classified_confidential',
        '04 Ressourcen/999_classified_confidential'
    ])
        expect(safeHomeFolder(path)).toBe(false);
});
it('keeps chosen order and disabled/empty modules and sanitizes malformed input', () => {
    const config = homeConfig({
        limit: 10,
        density: 'compact',
        modules: [
            { id: 'reading', enabled: true, folders: [] },
            { id: 'tasks', enabled: false, folders: ['02 Projekte'] },
            { id: 'reading' },
            { id: 'unknown' }
        ]
    });
    expect(config.modules[0]).toEqual({ id: 'reading', enabled: true, folders: [] });
    expect(config.modules[1].enabled).toBe(false);
    expect(config.modules).toHaveLength(8);
    expect(homeConfig({ limit: 1000 }).limit).toBe(5);
});
it('uses the local calendar date', () => {
    expect(localDate(new Date(2026, 9, 4, 0, 1))).toBe('2026-10-04');
});

it('uses local time for the approved greeting without changing task date comparisons', () => {
    for (const [hour, greeting] of [
        [0, 'Guten Abend'],
        [5, 'Guten Morgen'],
        [10, 'Guten Morgen'],
        [11, 'Guten Tag'],
        [17, 'Guten Tag'],
        [18, 'Guten Abend']
    ] as const) {
        const date = new Date(2026, 9, 4, hour);
        expect(homeHeading('Alexander', 'de', date)).toEqual({ date: 'Sonntag, 4. Oktober 2026', greeting: `${greeting}, Alexander.` });
        expect(localDate(date)).toBe('2026-10-04');
    }
    expect(homeHeading('', 'en', new Date(2026, 9, 4, 9)).greeting).toBe('Good morning.');
});
it('keeps personalization optional and bounds names in malformed settings', () => {
    expect(homeConfig({ name: '  Alexander  ' }).name).toBe('Alexander');
    expect(homeConfig({ name: 17 }).name).toBe('');
    expect(homeConfig({ name: 'a'.repeat(200) }).name).toHaveLength(80);
});
it('shows task titles without link brackets, dates, recurrence and tags', () => {
    expect(taskTitle('Studium prüfen ([[03 Bereiche/Plan|Herkunft]]) 🔼 📅 2026-12-18 #an/alexander')).toBe('Studium prüfen (Herkunft)');
    expect(taskTitle('Feed-Triage 🔁 every week on Monday 📅 2026-08-03')).toBe('Feed-Triage');
    expect(taskTitle('`config` in **Repo** #31 lesen ⏫')).toBe('config in Repo #31 lesen');
    expect(taskTitle('#nur-tag')).toBe('#nur-tag');
});
it('reads the next step from a project header and stays empty without one', () => {
    const page =
        '---\nnext: x\n---\n> [!summary] Stand\n> 02.01. · Fertig. **Nächster Schritt:** [[A|Build 36]] laden, dann prüfen. Danach Pause.';
    expect(nextStep(page)).toBe('Build 36 laden, dann prüfen');
    expect(nextStep('Nächster Schritt: woche vom 01.01. bis 07.01.2027 mit Build 78. Danach mehr.')).toBe(
        'Woche vom 01.01. bis 07.01.2027 mit Build 78'
    );
    expect(nextStep('Nächster Schritt: Am 3. Januar laden.')).toBe('Am 3. Januar laden');
    expect(nextStep('Kein Schritt genannt.')).toBe('');
    expect(nextStep(`Nächster Schritt: ${'wort '.repeat(80)}`).length).toBeLessThan(184);
});
it('labels due dates relative to today', () => {
    expect(dueLabel('2027-01-02', '2027-01-02', true)).toBe('heute');
    expect(dueLabel('2027-01-01', '2027-01-02', true)).toBe('seit gestern');
    expect(dueLabel('2026-12-18', '2027-01-02', true)).toBe('seit 15 Tagen');
    expect(dueLabel('2026-08-28', '2027-01-02', true)).toBe('seit 4 Monaten');
});
it('turns folder slugs into names and keeps chosen spellings', () => {
    expect(readableName('lokale-infrastruktur')).toBe('Lokale Infrastruktur');
    expect(readableName('OKR-System')).toBe('OKR-System');
});
it('takes module entries only from the configured folders and up to the configured limit', () => {
    const items = [
        '02 Projekte/b/README.md',
        '03 Bereiche/Security/Offene Punkte.md',
        '02 Projekte/a/README.md',
        '02 Projekte alt/c.md'
    ].map(path => ({ path }));
    const byPath = (a: { path: string }, b: { path: string }) => a.path.localeCompare(b.path);
    const paths = (folders: string[], limit: number) => selectEntries(items, folders, limit, byPath).map(item => item.path);
    expect(paths(['02 Projekte'], 5)).toEqual(['02 Projekte/a/README.md', '02 Projekte/b/README.md']);
    expect(paths(['02 Projekte', '03 Bereiche/Security'], 5)).toHaveLength(3);
    expect(paths(['02 Projekte', '03 Bereiche/Security'], 1)).toEqual(['02 Projekte/a/README.md']);
    expect(paths([], 5)).toEqual([]);
    expect(items[0].path).toBe('02 Projekte/b/README.md');
});
