import { expect, it } from 'vitest';
import {
    byAudience,
    dashboardConfig,
    excludedFromTasks,
    projectChoices,
    roomOf,
    taskRecords,
    taskState,
    taskList,
    type Page
} from '../src/services/vaultDashboards/model';
import { classifyBook, bookRead, isOpenReading } from '../src/services/vaultDashboards/books';
import { DashboardApi } from '../src/services/vaultDashboards/VaultDashboards';
import type NotebookNavigatorPlugin from '../src/main';
const cfg = () => ({
    entries: [{ path: 'Dashboard/Book.md', label: 'Book', area: 'sources' }],
    favorites: ['Dashboard/Book.md', 'Dashboard/Book.md'],
    visible: ['sources'],
    sources: { tasks: ['TaskForge'], books: ['04 Ressourcen/Bücher'], activity: ['02 Projekte'], clips: ['Clippings'] }
});
it('fails closed on absent, root, hidden and unsafe sources and deduplicates only navigation paths', () => {
    expect(dashboardConfig(cfg()).favorites).toHaveLength(1);
    for (const path of [
        '',
        '/',
        '04 Ressourcen/.system',
        '04 Ressourcen/../02 Projekte',
        '999_classified_confidential',
        'TaskForge/999_classified_confidential'
    ]) {
        expect(() => dashboardConfig({ ...cfg(), sources: { ...cfg().sources, tasks: [path] } })).toThrow();
    }
    expect(() => dashboardConfig(null)).toThrow();
    expect(() => dashboardConfig({ ...cfg(), visible: [] })).toThrow();
});
it('keeps identical tasks on separate lines and ignores YAML, fenced examples and parked/completed work', () => {
    const body =
        '---\nexample: "- [ ] Not a task"\n---\n- [ ] Same 📅 2026-10-05\n- [ ] Same 📅 2026-10-05\n```md\n- [ ] Example\n```\n- [ ] Parked #status/parked 📅 2026-10-04\n- [x] Done #parked ✅ 2026-10-05\n- [ ] Later 📅 2026-10-06\n';
    const records = taskRecords('TaskForge/P.md', {}, body);
    expect(records).toHaveLength(5);
    expect(new Set(records.map(r => r.id)).size).toBe(5);
    expect(records[0].line).toBe(3);
    expect(taskList(records, 'today', new Date(2026, 9, 5, 0, 1))).toHaveLength(2);
    expect(taskList(records, 'overdue', new Date(2026, 9, 5))).toHaveLength(0);
    expect(taskList(records, 'done', new Date(2026, 9, 5))).toHaveLength(1);
    expect(taskState('done', true, 'parked')).toBe('done');
});
it('normalizes TaskNotes notes, scheduled dates, status and priorities without conflating subtasks', () => {
    const notes = taskRecords(
        'TaskNotes/N.md',
        { type: 'task', title: 'Parent', status: 'open', work_state: 'wip', scheduled: '2026-10-05', due: '2026-10-06' },
        '- [ ] Child ⏫'
    );
    expect(notes.map(t => t.id)).toEqual(['TaskNotes/N.md::note', 'TaskNotes/N.md::line:0']);
    expect(taskList(notes, 'today', new Date(2026, 9, 5))).toHaveLength(1);
    expect(taskList(notes, 'high', new Date(2026, 9, 5))).toHaveLength(1);
    expect(taskList(notes, 'undated', new Date(2026, 9, 5))).toHaveLength(1);
});
it('all book perspectives preserve explicit classifications and treat false read values as unread', () => {
    const page = {
        file: { path: '04 Ressourcen/Bücher/B.md', name: 'B', folder: '04 Ressourcen/Bücher' },
        bereich: 'Eigene Zuordnung',
        unterthema: 'Eigenes Thema',
        tags: ['leadership'],
        gelesen: 'false'
    } as Page;
    expect(classifyBook(page)).toMatchObject({ area: 'Eigene Zuordnung', topic: 'Eigenes Thema', read: false });
    expect(bookRead({ gelesen: false, lesestatus: 'gelesen' })).toBe(false);
    expect(bookRead({ gelesen: ' true ' })).toBe(true);
    expect(bookRead({ lesestatus: 'gelesen' })).toBe(true);
});

it('lists open reading on the homepage with the same book status as the dashboards', () => {
    expect(isOpenReading({ type: 'buch', gelesen: false, lesestatus: 'gelesen' })).toBe(true);
    expect(isOpenReading({ type: 'buch', gelesen: true })).toBe(false);
    expect(isOpenReading({ type: 'buch', lesestatus: 'gelesen' })).toBe(false);
    expect(isOpenReading({ type: 'zeitschriftenartikel', lesestatus: 'offen' })).toBe(true);
    expect(isOpenReading({ type: 'zeitschriftenartikel', status: 'gelesen' })).toBe(false);
    expect(isOpenReading({ type: 'learning' })).toBe(false);
});

it('keeps project groups contiguous across different due dates', () => {
    const records = [
        ...taskRecords('TaskForge/A.md', { project: 'A' }, '- [ ] First 📅 2026-10-05\n- [ ] Third 📅 2026-10-07'),
        ...taskRecords('TaskForge/B.md', { project: 'B' }, '- [ ] Second 📅 2026-10-06')
    ];
    expect(taskList(records, 'projects', new Date(2026, 9, 5)).map(r => r.project)).toEqual(['A', 'A', 'B']);
});

it('separates tasks for the AI by the exact #an/ki tag and keeps everything else for Alexander', () => {
    const records = [
        ...taskRecords(
            '02 Projekte/x/Notes/Offene Punkte.md',
            {},
            [
                '- [ ] Gerätetest auf dem iPhone 📅 2026-10-12',
                '- [ ] Upload-Aufräumer erweitern #an/ki',
                '- [ ] Stempel prüfen #ki',
                '- [ ] Kinderbuch planen #an/kinderbuch',
                '- [/] Migration schreiben #An/KI, danach Test'
            ].join('\n')
        ),
        ...taskRecords('TaskNotes/Tasks/Gross.md', { type: 'task', title: 'Große KI-Aufgabe', tags: ['task', 'an/ki'] }, '')
    ];
    expect(records.filter(r => r.forAi).map(r => r.text)).toEqual([
        'Upload-Aufräumer erweitern #an/ki',
        'Migration schreiben #An/KI, danach Test',
        'Große KI-Aufgabe'
    ]);
    expect(byAudience(records, 'ich')).toHaveLength(3);
    expect(byAudience(records, 'ki')).toHaveLength(3);
    expect(byAudience(records, 'alle')).toHaveLength(6);
});

it('applies the vault task exclusions by folder name on every level and by path prefix', () => {
    const folders = ['Knowledge', 'Plans', '03 Bereiche/Produktaufbau/Anforderungsmanagement', 'Checklisten'];
    expect(excludedFromTasks('02 Projekte/x/Knowledge/Tools/A.md', folders)).toBe(true);
    expect(excludedFromTasks('02 Projekte/x/Notes/Checklisten/Abnahme.md', folders)).toBe(true);
    expect(excludedFromTasks('03 Bereiche/Produktaufbau/Anforderungsmanagement/Use Cases/UC.md', folders)).toBe(true);
    expect(excludedFromTasks('02 Projekte/x/Notes/Offene Punkte.md', folders)).toBe(false);
    expect(excludedFromTasks('02 Projekte/Plans.md', folders)).toBe(false);
    expect(excludedFromTasks('03 Bereiche/Produktaufbau/Offene Punkte.md', folders)).toBe(false);
});
it('keeps the API that Dataview blocks in vault notes call, although nothing in this repository uses all of it', () => {
    const api = new DashboardApi({} as NotebookNavigatorPlugin);
    const typeOf = (owner: object, name: string): string => typeof Reflect.get(owner, name);
    for (const name of ['pages', 'files', 'tasks', 'taskState', 'taskList', 'classifyBook', 'bookRead', 'coverMap', 'renderTasks']) {
        expect(typeOf(api, name), name).toBe('function');
    }
    expect(typeOf(api.service, 'open'), 'service.open').toBe('function');
    expect(api.bookRead({ gelesen: true })).toBe(true);
});
it('takes the room from the note entry first and maps the older block groups', () => {
    const config = dashboardConfig(cfg());
    expect(roomOf(config, 'Dashboard/Book.md', 'activity')).toBe('sources');
    expect(roomOf(config, 'Dashboard/Fremd.md', 'atlas')).toBe('projects');
    expect(roomOf(config, 'Dashboard/Fremd.md', 'books')).toBe('sources');
    expect(roomOf(config, 'Dashboard/Fremd.md', 'activity')).toBe('care');
    expect(roomOf(config, 'Dashboard/Fremd.md', 'evidence')).toBe('evidence');
});
it('groups the app map by lane and survives a broken map', () => {
    const map = {
        bahnen: [
            { id: 'web', name: 'Web' },
            { id: 'leer', name: 'Leer' }
        ],
        apps: [{ id: 'pf-ai', name: 'pf-ai', lane: 'web', akten: ['pf-ai', 3] }, { name: 'ohne Kennung', lane: 'web' }, null]
    };
    expect(projectChoices(map)).toEqual([
        {
            lane: 'Web',
            apps: [{ id: 'pf-ai', name: 'pf-ai', lane: 'web', notes: ['02 Projekte/pf-ai/Dashboard.md', '02 Projekte/pf-ai/README.md'] }]
        }
    ]);
    for (const broken of [null, 'x', { apps: {}, bahnen: 4 }]) expect(projectChoices(broken)).toEqual([]);
});
