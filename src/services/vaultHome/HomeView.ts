import { MarkdownRenderChild, TFile } from 'obsidian';
import type NotebookNavigatorPlugin from '../../main';
import { getCurrentLanguage } from '../../i18n';
import { showNotice } from '../../utils/noticeUtils';
import { careService } from '../vaultCare/service';
import { GROUPS, projectChoices, type DashboardConfig, type TaskRecord } from '../vaultDashboards/model';
import { isOpenReading } from '../vaultDashboards/books';
import { APP_MAP, roomNav, type DashboardApi } from '../vaultDashboards/VaultDashboards';
import {
    daysBetween,
    dueLabel,
    homeConfig,
    homeHeading,
    localDate,
    nextStep,
    plainText,
    readableName,
    safeHomeFolder,
    taskTitle,
    type HomeConfig,
    type ModuleId
} from './config';

const STORE = 'pf-start-stand';
const STORE_VERSION = 1;
const CARE_MAX_AGE = 10 * 60000;
const WEEK_LIMIT = 7;

interface Row {
    path: string;
    title: string;
    sub?: string;
    note?: string;
    line?: number;
}
interface Due extends Row {
    due: string;
    ai: boolean;
}
/** Everything the page shows. Stored per device, so the next start can draw before anything is read. */
interface Snapshot {
    version: number;
    time: number;
    careTime: number;
    hero: (Row & { points?: string }) | null;
    recent: Row[];
    focus: { path: string; title: string; folder: string; open: number | null }[];
    inbox: Row[];
    inboxTotal: number;
    reading: (Row & { cover: string })[];
    week: Row[];
    due: Due[];
    figures: Partial<Record<string, string>>;
}
const scalar = (v: unknown): string => (typeof v === 'string' || typeof v === 'number' ? String(v) : '');
const german = (): boolean => getCurrentLanguage() === 'de';
const t = (de: string, en: string): string => (german() ? de : en);
const active = (v: unknown): boolean => ['aktiv', 'active', 'in-arbeit'].includes(scalar(v));
const isoDate = (v: unknown): string => /^\d{4}-\d{2}-\d{2}/.exec(scalar(v))?.[0] ?? '';
const shortDate = (iso: string): string => (german() ? `${iso.slice(8, 10)}.${iso.slice(5, 7)}.` : iso.slice(5, 10));

export class HomeView extends MarkdownRenderChild {
    private revision = 0;
    private timer: number | null = null;
    /** Project folder to display name, filled from the app map and the project notes. */
    private names = new Map<string, string>();
    private audience: 'ich' | 'ki' = 'ich';
    private allDue = false;
    private drawn = '';
    private errors = new Map<string, string>();
    private loading = new Set<string>(['projects', 'tasks']);

    constructor(
        private plugin: NotebookNavigatorPlugin,
        private file: TFile,
        element: HTMLElement,
        private configure: () => void
    ) {
        super(element);
    }
    onload(): void {
        void this.refresh();
        this.registerEvent(
            this.plugin.app.metadataCache.on('changed', () => {
                if (this.timer !== null) window.clearTimeout(this.timer);
                this.timer = window.setTimeout(() => {
                    this.timer = null;
                    void this.refresh();
                }, 1500);
            })
        );
        this.register(() => {
            this.revision++;
            if (this.timer !== null) window.clearTimeout(this.timer);
        });
    }

    private meta(file: TFile): Record<string, unknown> {
        return this.plugin.app.metadataCache.getFileCache(file)?.frontmatter ?? {};
    }
    private stored(): Snapshot | null {
        const raw: unknown = this.plugin.app.loadLocalStorage(STORE);
        const value = raw && typeof raw === 'object' ? (raw as Snapshot) : null;
        return value?.version === STORE_VERSION && Array.isArray(value.due) && Array.isArray(value.recent) ? value : null;
    }

    /** Draws the last known state at once, then replaces it step by step. A failing source only affects its own section. */
    private async refresh(force = false): Promise<void> {
        const revision = ++this.revision;
        const live = () => revision === this.revision;
        const config = homeConfig(this.meta(this.file).pf_home);
        const api = this.plugin.dashboard;
        const known = this.stored();
        const snap: Snapshot = known ?? {
            version: STORE_VERSION,
            time: 0,
            careTime: 0,
            hero: null,
            recent: [],
            focus: [],
            inbox: [],
            inboxTotal: 0,
            reading: [],
            week: [],
            due: [],
            figures: {}
        };
        if (known) this.loading.clear();
        let rooms: DashboardConfig | null = null;
        const step = async (name: string, work: () => Promise<void>): Promise<void> => {
            try {
                await work();
                this.errors.delete(name);
            } catch (e) {
                this.errors.set(name, e instanceof Error ? e.message : String(e));
            }
            this.loading.delete(name);
            if (live()) this.draw(config, snap, rooms, true);
        };
        try {
            rooms = api ? await api.service.config() : null;
        } catch (e) {
            this.errors.set('rooms', e instanceof Error ? e.message : String(e));
        }
        if (!live()) return;
        this.draw(config, snap, rooms, true);
        await step('projects', () => this.loadNotes(config, snap, api));
        if (!live()) return;
        if (api) {
            await step('tasks', async () => {
                const result = await api.service.tasks();
                this.applyTasks(snap, result.records);
            });
        }
        if (!live()) return;
        if (config.modules.some(m => m.enabled && (m.id === 'loose' || m.id === 'freshness'))) {
            if (force || Date.now() - snap.careTime > CARE_MAX_AGE) {
                await step('care', async () => {
                    const scan = await careService(this.plugin).scan();
                    const notes = new Set(
                        scan.findings.filter(f => !f.exception && ['review', 'stale'].includes(f.rule)).map(f => f.note.path)
                    );
                    snap.figures.care = t(`${notes.size} Notizen zu prüfen`, `${notes.size} notes to review`);
                    snap.careTime = Date.now();
                });
            }
        } else delete snap.figures.care;
        if (!live()) return;
        snap.time = Date.now();
        this.plugin.app.saveLocalStorage(STORE, snap);
        this.draw(config, snap, rooms, false);
    }

    private async loadNotes(config: HomeConfig, snap: Snapshot, api: DashboardApi | null | undefined): Promise<void> {
        const app = this.plugin.app;
        const names = new Map<string, string>();
        try {
            for (const a of projectChoices(JSON.parse(await app.vault.adapter.read(APP_MAP))).flatMap(l => l.apps)) {
                for (const note of a.notes) if (!names.has(note)) names.set(note, a.name.replace(/ \(.*\)$/, ''));
            }
        } catch {
            // Without the app map the headings of the project notes name the projects.
        }
        const files = app.vault.getMarkdownFiles().filter(f => safeHomeFolder(f.parent?.path ?? ''));
        const folders = (id: ModuleId): string[] => config.modules.find(m => m.id === id)?.folders ?? [];
        const within = (f: TFile, roots: string[]) => roots.some(root => f.path.startsWith(`${root}/`));
        const nameOf = (f: TFile): string => {
            const heading = app.metadataCache.getFileCache(f)?.headings?.find(h => h.level === 1)?.heading ?? '';
            return names.get(f.path) || readableName(plainText(heading).split(/ [–—·] /)[0] || (f.parent?.name ?? f.basename));
        };

        const readmes = files.filter(f => f.basename === 'README' && /^02 Projekte\/[^/]+\/README\.md$/.test(f.path));
        this.names = new Map(readmes.map(f => [f.parent?.path ?? '', nameOf(f)]));
        const running = readmes.filter(f => active(this.meta(f).status));
        snap.figures.projects = t(`${running.length} aktive Projekte`, `${running.length} active projects`);

        const pages = running
            .filter(f => within(f, folders('recent')))
            .map(readme => {
                const page = app.vault.getAbstractFileByPath(`${readme.parent?.path}/Dashboard.md`);
                const target = page instanceof TFile ? page : readme;
                const day = isoDate(this.meta(target).updated) || localDate(new Date(target.stat.mtime));
                return { readme, target, day };
            })
            .sort((a, b) => b.day.localeCompare(a.day) || b.target.stat.mtime - a.target.stat.mtime)
            .slice(0, config.limit + 4);
        const rows = await Promise.all(
            pages.map(async p => ({
                path: p.target.path,
                title: nameOf(p.readme),
                sub: nextStep(await app.vault.cachedRead(p.target)),
                note: shortDate(p.day)
            }))
        );
        const hero = rows.find(r => r.sub) ?? null;
        const points = hero ? hero.path.replace(/[^/]+$/, 'Notes/Offene Punkte.md') : '';
        snap.hero = hero ? { ...hero, points: app.vault.getAbstractFileByPath(points) instanceof TFile ? points : undefined } : null;
        snap.recent = rows.filter(r => r !== hero).slice(0, config.limit);

        const open = new Map(snap.focus.map(f => [f.folder, f.open]));
        snap.focus = files
            .filter(f => this.meta(f).fokus === true)
            .map(f => {
                const folder = f.parent?.path ?? '';
                const isReadme = f.basename === 'README';
                return {
                    path: f.path,
                    title: isReadme ? nameOf(f) : (f.parent?.name ?? f.basename),
                    folder,
                    open: open.get(folder) ?? null
                };
            })
            .sort((a, b) => a.title.localeCompare(b.title, 'de'));

        const inbox = files.filter(f => within(f, folders('inbox')) && f.basename !== 'README').sort((a, b) => b.stat.mtime - a.stat.mtime);
        snap.inboxTotal = inbox.length;
        snap.inbox = inbox
            .slice(0, config.limit)
            .map(f => ({ path: f.path, title: f.basename, note: shortDate(localDate(new Date(f.stat.mtime))) }));

        const today = localDate();
        const delivered = files.filter(f => {
            if (!f.basename.startsWith('DLV-')) return false;
            const day = isoDate(this.meta(f).released_at);
            return !!day && day <= today && daysBetween(day, today) < 7;
        }).length;
        snap.figures.evidence = t(`${delivered} Auslieferungen in 7 Tagen`, `${delivered} deliveries in 7 days`);

        const books = files.filter(f => this.meta(f).type === 'buch').length;
        snap.figures.sources = t(`${books} Bücher in der Bibliothek`, `${books} books in the library`);
        const reading = files
            .filter(f => within(f, folders('reading')) && isOpenReading(this.meta(f)))
            .sort((a, b) => b.stat.mtime - a.stat.mtime)
            .slice(0, 4);
        snap.reading = await Promise.all(
            reading.map(async f => {
                const data = this.meta(f);
                const cover = await api?.bookCover({ ...data, file: { path: f.path, name: f.basename, folder: f.parent?.path ?? '' } });
                return { path: f.path, title: scalar(data.titel ?? data.title) || f.basename, cover: cover?.path ?? '' };
            })
        );
    }

    private applyTasks(snap: Snapshot, records: TaskRecord[]): void {
        const today = localDate();
        const open = records.filter(r => !r.done && !r.parked);
        const now = new Date();
        const limit = localDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 8));
        // The folder names the source reliably; `project` may hold a link or a subfolder such as "Notes".
        const project = (r: TaskRecord) => {
            const parts = r.path.split('/');
            return this.names.get(parts.slice(0, 2).join('/')) ?? (parts.length > 2 ? parts[1] : parts[0].replace(/^\d+ /, ''));
        };
        const row = (r: TaskRecord): Row => ({ path: r.path, line: r.line, title: taskTitle(r.text), sub: project(r) });
        const due = open.filter(r => r.due && r.due <= today).sort((a, b) => a.due.localeCompare(b.due) || a.path.localeCompare(b.path));
        const dueIds = new Set(due.map(r => r.id));
        snap.due = due.map(r => ({ ...row(r), due: r.due, ai: r.forAi }));
        snap.week = open
            .filter(r => !r.forAi && r.scheduled && r.scheduled < limit && !dueIds.has(r.id))
            .sort((a, b) => a.scheduled.localeCompare(b.scheduled) || a.path.localeCompare(b.path))
            .slice(0, WEEK_LIMIT)
            .map(r => ({ ...row(r), note: `${t('geplant', 'planned')} ${shortDate(r.scheduled)}` }));
        const mine = snap.due.filter(r => !r.ai).length;
        snap.figures.tasks = t(`${mine} fällig für dich`, `${mine} due for you`);
        for (const f of snap.focus) f.open = open.filter(r => r.path.startsWith(`${f.folder}/`)).length;
    }

    private open(path: string, event: MouseEvent, line?: number): void {
        const file = this.plugin.app.vault.getAbstractFileByPath(path);
        if (!(file instanceof TFile)) {
            showNotice(t(`Notiz fehlt: ${path}`, `Note missing: ${path}`));
            return;
        }
        void this.plugin.app.workspace
            .getLeaf(event.ctrlKey || event.metaKey)
            .openFile(file, line === undefined ? undefined : { eState: { line } });
    }
    private link(parent: HTMLElement, path: string, cls: string, text = '', line?: number): HTMLAnchorElement {
        const a = parent.createEl('a', { cls: `internal-link ${cls}`, href: path, text });
        a.onclick = event => {
            event.preventDefault();
            this.open(path, event, line);
        };
        return a;
    }
    private row(parent: HTMLElement, row: Row, noteClass = ''): void {
        const a = this.link(parent, row.path, 'pf-start-row', '', row.line);
        const text = a.createSpan({ cls: 'pf-start-text' });
        text.createSpan({ cls: 'pf-start-title', text: row.title });
        if (row.sub) text.createSpan({ cls: 'pf-start-sub', text: row.sub });
        if (row.note) a.createSpan({ cls: `pf-start-note ${noteClass}`, text: row.note });
    }
    private section(parent: HTMLElement, title: string, color: string): { head: HTMLElement; body: HTMLElement } {
        const section = parent.createEl('section', { attr: { 'data-farbe': color } });
        const head = section.createDiv({ cls: 'pf-start-head' });
        head.createEl('h2', { text: title });
        return { head, body: section.createDiv() };
    }
    private placeholder(parent: HTMLElement, lines: number): void {
        for (let i = 0; i < lines; i++) parent.createDiv({ cls: 'pf-start-wait', attr: { 'aria-hidden': 'true' } });
    }
    private failure(parent: HTMLElement, title: string, detail: string): void {
        const box = parent.createDiv({ cls: 'pf-start-error', attr: { role: 'alert' } });
        box.createEl('strong', { text: title });
        box.createSpan({ text: ` ${detail} ` });
        box.createEl('button', { text: t('Erneut versuchen', 'Try again') }).onclick = () => void this.refresh(true);
    }

    private draw(config: HomeConfig, snap: Snapshot, rooms: DashboardConfig | null, busy: boolean): void {
        const time = snap.time
            ? new Date(snap.time).toLocaleTimeString(german() ? 'de-DE' : 'en-US', { hour: '2-digit', minute: '2-digit' })
            : '';
        const status = !time
            ? t('Wird zum ersten Mal eingelesen', 'Reading for the first time')
            : `${t('Stand', 'As of')} ${time}${german() ? ' Uhr' : ''}${busy ? t(', wird aktualisiert', ', updating') : ''}`;
        const key = JSON.stringify([
            localDate(),
            config,
            { ...snap, time: 0, careTime: 0 },
            rooms,
            [...this.errors],
            [...this.loading],
            this.audience,
            this.allDue
        ]);
        this.redraw = () => this.draw(config, snap, rooms, busy);
        if (key === this.drawn) {
            this.containerEl.querySelector('.pf-start-stand')?.setText(status);
            return;
        }
        this.drawn = key;
        const activeElement = this.containerEl.ownerDocument.activeElement;
        const focused =
            activeElement?.instanceOf(HTMLElement) && this.containerEl.contains(activeElement) ? activeElement.dataset.taste : undefined;
        const on = (id: ModuleId) => config.modules.some(m => m.id === id && m.enabled);
        const root = createDiv({ cls: `pf-start pf-start-${config.density}` });
        const api = this.plugin.dashboard;
        if (api && rooms) roomNav(api, root, rooms, '', this.file.path);

        const top = root.createDiv({ cls: 'pf-start-top' });
        const intro = top.createDiv();
        const heading = homeHeading(config.name, getCurrentLanguage());
        intro.createEl('h1', { text: heading.date.replace(/,? \d{4}$/, '') });
        const line = intro.createEl('p', { cls: 'pf-start-sub' });
        line.createSpan({ text: `${heading.greeting} ` });
        line.createSpan({ cls: 'pf-start-stand', text: status, attr: { role: 'status' } });
        const actions = top.createDiv({ cls: 'pf-start-actions' });
        const command = (label: string, id: string, missing: string) => {
            const commands = (this.plugin.app as unknown as { commands: { executeCommandById(id: string): boolean } }).commands;
            actions.createEl('button', { text: label }).onclick = () => {
                if (!commands.executeCommandById(id)) showNotice(missing);
            };
        };
        command('Daily Note', 'daily-notes', t('Bitte Daily Notes in Obsidian aktivieren.', 'Please enable Daily Notes in Obsidian.'));
        const quotes = t('Picturefish Zitate aktivieren.', 'Enable Picturefish Zitate.');
        command(t('Magazinartikel', 'Article'), 'picturefish-zitate:capture-article', quotes);
        command(t('Zitat', 'Quote'), 'picturefish-zitate:capture-quote', quotes);
        actions.createEl('button', { text: t('Anpassen', 'Customize'), cls: 'pf-start-quiet' }).onclick = this.configure;
        for (const name of ['rooms', 'projects']) {
            const error = this.errors.get(name);
            if (error) {
                const title =
                    name === 'rooms'
                        ? t('Räume nicht lesbar.', 'Rooms not readable.')
                        : t('Projekte nicht lesbar.', 'Projects not readable.');
                this.failure(root, title, error);
            }
        }

        const grid = root.createDiv({ cls: 'pf-start-grid' });
        const left = grid.createDiv({ cls: 'pf-start-column' });
        const right = grid.createDiv({ cls: 'pf-start-column' });
        const waiting = this.loading.has('projects');
        if (on('recent')) this.drawHero(left, snap, waiting);
        if (on('tasks')) this.drawTasks(left, snap);
        for (const module of config.modules.filter(m => m.enabled)) {
            if (module.id === 'projects') {
                const { body } = this.section(right, t('Fokus-Projekte', 'Focus projects'), 'projects');
                if (waiting) this.placeholder(body, 4);
                for (const f of snap.focus) {
                    this.row(body, { path: f.path, title: f.title, note: f.open === null ? '' : `${f.open} ${t('offen', 'open')}` });
                }
                if (!waiting && !snap.focus.length) {
                    body.createEl('p', {
                        cls: 'pf-start-empty',
                        text: t('Kein Projekt trägt „fokus: true“.', 'No project has "fokus: true".')
                    });
                }
            } else if (module.id === 'recent') {
                const { body } = this.section(right, t('Zuletzt bearbeitet', 'Recently edited'), 'projects');
                if (waiting) this.placeholder(body, 4);
                snap.recent.forEach(r => this.row(body, r));
                if (!waiting && !snap.recent.length) {
                    body.createEl('p', { cls: 'pf-start-empty', text: t('Keine weiteren Projekte.', 'No further projects.') });
                }
            } else if (module.id === 'inbox') {
                const { head, body } = this.section(right, 'Inbox', 'inbox');
                if (!waiting) head.createSpan({ cls: 'pf-start-note', text: `${snap.inboxTotal} ${t('Notizen', 'notes')}` });
                if (waiting) this.placeholder(body, 3);
                snap.inbox.slice(0, 3).forEach(r => this.row(body, r));
                if (!waiting && !snap.inboxTotal) {
                    body.createEl('p', { cls: 'pf-start-empty', text: t('Die Inbox ist leer.', 'The inbox is empty.') });
                }
            }
        }
        const doors = root.createDiv({ cls: 'pf-start-doors' });
        if (on('dashboards') && rooms) this.drawDoors(doors, snap, rooms);
        if (on('reading') && snap.reading.length) this.drawReading(doors, snap);

        this.containerEl.empty();
        this.containerEl.appendChild(root);
        if (focused) this.containerEl.querySelector<HTMLElement>(`[data-taste="${focused}"]`)?.focus({ preventScroll: true });
    }
    private redraw: () => void = () => {};

    private drawHero(parent: HTMLElement, snap: Snapshot, waiting: boolean): void {
        const card = parent.createEl('section', { cls: 'pf-start-hero' });
        const hero = snap.hero;
        if (!hero) {
            if (waiting) this.placeholder(card, 3);
            else {
                card.createEl('p', {
                    cls: 'pf-start-empty',
                    text: t('In den Akten steht kein nächster Schritt.', 'No project names a next step.')
                });
            }
            return;
        }
        card.createEl('p', { cls: 'pf-start-sub', text: `${t('Weiter mit', 'Continue with')} ${hero.title}` });
        card.createEl('p', { cls: 'pf-start-step', text: hero.sub });
        const actions = card.createDiv({ cls: 'pf-start-actions' });
        actions.createEl('button', { text: t('Akte öffnen', 'Open project'), cls: 'mod-cta' }).onclick = e => this.open(hero.path, e);
        const points = hero.points;
        if (points) actions.createEl('button', { text: t('Offene Punkte', 'Open items') }).onclick = e => this.open(points, e);
    }

    private drawTasks(parent: HTMLElement, snap: Snapshot): void {
        const waiting = this.loading.has('tasks');
        const error = this.errors.get('tasks');
        const week = this.section(parent, t('Diese Woche', 'This week'), 'tasks');
        this.link(week.head, 'Dashboard/23-Aufgaben.md', 'pf-start-more', t('Woche öffnen', 'Open week'));
        if (error) this.failure(week.body, t('Aufgaben nicht lesbar.', 'Tasks not readable.'), error);
        else if (waiting) this.placeholder(week.body, 3);
        else if (!snap.week.length) {
            week.body.createEl('p', {
                cls: 'pf-start-empty',
                text: t('Für diese Woche ist nichts eingeplant.', 'Nothing planned for this week.')
            });
        }
        if (error) return;
        snap.week.forEach(r => this.row(week.body, r));

        const due = this.section(parent, t('Fällig', 'Due'), 'tasks');
        const switcher = due.head.createDiv({ cls: 'pf-start-switch', attr: { role: 'group', 'aria-label': t('Für wen', 'For whom') } });
        for (const [id, label] of [
            ['ich', t('Ich', 'Me')],
            ['ki', t('KI', 'AI')]
        ] as const) {
            const count = snap.due.filter(r => r.ai === (id === 'ki')).length;
            const button = switcher.createEl('button', {
                text: waiting ? label : `${label} ${count}`,
                attr: { 'aria-pressed': String(this.audience === id), 'data-taste': id }
            });
            button.onclick = () => {
                this.audience = id;
                this.allDue = false;
                this.redraw();
            };
        }
        if (waiting) {
            this.placeholder(due.body, 4);
            return;
        }
        const list = snap.due.filter(r => r.ai === (this.audience === 'ki'));
        const today = localDate();
        for (const r of this.allDue ? list : list.slice(0, 4)) {
            this.row(due.body, { ...r, note: dueLabel(r.due, today, german()) }, 'pf-start-late');
        }
        if (!list.length) due.body.createEl('p', { cls: 'pf-start-empty', text: t('Nichts fällig.', 'Nothing due.') });
        if (list.length > 4) {
            const more = due.body.createEl('button', {
                cls: 'pf-start-more',
                text: this.allDue ? t('Weniger zeigen', 'Show less') : t(`Alle ${list.length} zeigen`, `Show all ${list.length}`),
                attr: { 'data-taste': 'alle' }
            });
            more.onclick = () => {
                this.allDue = !this.allDue;
                this.redraw();
            };
        }
    }

    private drawDoors(parent: HTMLElement, snap: Snapshot, rooms: DashboardConfig): void {
        for (const g of GROUPS.filter(g => rooms.visible.includes(g.id))) {
            const entries = rooms.entries.filter(e => e.area === g.id && !e.legacy);
            const favorites = entries.filter(e => rooms.favorites.includes(e.path));
            const views = [...new Set([...entries.filter(e => e.lead), ...favorites, ...entries])].slice(0, 3);
            const door = parent.createEl('section', { cls: 'pf-start-door', attr: { 'data-farbe': g.id } });
            door.createEl('h3', { text: g.label });
            door.createEl('p', { cls: 'pf-start-sub', text: snap.figures[g.id] ?? g.question });
            for (const e of views) this.link(door, e.path, '', e.label);
        }
    }

    private drawReading(parent: HTMLElement, snap: Snapshot): void {
        const section = parent.createEl('section', { cls: 'pf-start-reading', attr: { 'data-farbe': 'sources' } });
        section.createEl('h3', { text: t('Leseliste', 'Reading list') });
        const covers = section.createDiv({ cls: 'pf-start-covers' });
        for (const book of snap.reading) {
            const a = this.link(covers, book.path, '');
            a.setAttribute('aria-label', book.title);
            const file = this.plugin.app.vault.getAbstractFileByPath(book.cover);
            if (file instanceof TFile) {
                a.createEl('img', { attr: { src: this.plugin.app.vault.getResourcePath(file), alt: '', loading: 'lazy' } });
            } else a.createSpan({ text: book.title });
        }
    }
}
