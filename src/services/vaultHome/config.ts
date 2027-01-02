import { safePath } from '../vaultCare/model';
/** The home note is the only configuration source. */
export const MODULES = ['tasks', 'recent', 'projects', 'inbox', 'reading', 'freshness', 'loose', 'dashboards'] as const;
export type ModuleId = (typeof MODULES)[number];
export interface HomeModule {
    id: ModuleId;
    enabled: boolean;
    folders: string[];
}
export interface HomeConfig {
    name: string;
    limit: number;
    density: 'standard' | 'compact';
    modules: HomeModule[];
}
const defaults: Record<ModuleId, string[]> = {
    tasks: ['05 Daily Notes', '02 Projekte'],
    recent: ['02 Projekte', '01 Inbox'],
    projects: ['02 Projekte'],
    inbox: ['01 Inbox'],
    reading: ['04 Ressourcen/Bücher', '04 Ressourcen/Zeitschriften'],
    freshness: ['02 Projekte', '04 Ressourcen/Software-Entwicklung'],
    dashboards: [],
    loose: []
};
export function safeHomeFolder(path: string): boolean {
    const parts = path.split('/');
    return ['01 Inbox', '02 Projekte', '03 Bereiche', '04 Ressourcen', '05 Daily Notes', 'Dashboard'].includes(parts[0]) && safePath(path);
}
export function homeConfig(raw: unknown): HomeConfig {
    const data = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
    const input = Array.isArray(data.modules) ? data.modules : MODULES.map(id => ({ id }));
    const seen = new Set<string>();
    const modules: HomeModule[] = [];
    for (const value of input) {
        if (!value || typeof value !== 'object') continue;
        const module = value as Record<string, unknown>;
        const id = module.id as ModuleId;
        if (!MODULES.includes(id) || seen.has(id)) continue;
        seen.add(id);
        const folders = Array.isArray(module.folders)
            ? module.folders.filter((folder): folder is string => typeof folder === 'string' && safeHomeFolder(folder))
            : [...defaults[id]];
        modules.push({ id, enabled: module.enabled !== false, folders });
    }
    for (const id of MODULES) if (!seen.has(id)) modules.push({ id, enabled: false, folders: [...defaults[id]] });
    return {
        name: typeof data.name === 'string' ? data.name.trim().slice(0, 80) : '',
        limit: [3, 5, 10].includes(Number(data.limit)) ? Number(data.limit) : 5,
        density: data.density === 'compact' ? 'compact' : 'standard',
        modules
    };
}
export function localDate(date = new Date()): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** Presentation uses local time; task due dates keep the ISO calendar helper. */
export function homeHeading(name: string, language: string, date = new Date()): { date: string; greeting: string } {
    const hour = date.getHours();
    const german = language === 'de';
    const greeting = german
        ? hour >= 5 && hour < 11
            ? 'Guten Morgen'
            : hour >= 11 && hour < 18
              ? 'Guten Tag'
              : 'Guten Abend'
        : hour >= 5 && hour < 11
          ? 'Good morning'
          : hour >= 11 && hour < 18
            ? 'Good afternoon'
            : 'Good evening';
    return {
        date: date.toLocaleDateString(german ? 'de-DE' : 'en-US', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
        greeting: `${greeting}${name ? `, ${name}` : ''}.`
    };
}

/** Plain text of a Markdown fragment: link labels stay, brackets, emphasis and code marks go. */
export function plainText(value: string): string {
    return value
        .replace(/!?\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1')
        .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/\*\*|__|~~|==|`/g, '')
        .replace(/\s+/g, ' ')
        .trim();
}
/** Task line without the metadata the homepage shows separately (dates, priority, recurrence, tags). */
export function taskTitle(value: string): string {
    const text = plainText(value)
        .replace(/(?:📅|⏳|🛫|➕|✅|❌)\uFE0F?\s*\d{4}-\d{2}-\d{2}/gu, '')
        .replace(/🔁\uFE0F?[^📅⏳🛫➕✅❌🔺⏫🔼🔽⏬#]*/gu, '')
        .replace(/(?:🔺|⏫|🔼|🔽|⏬)\uFE0F?/gu, '')
        .replace(/(^|\s)#[\p{L}\d_/-]*\p{L}[\p{L}\d_/-]*/gu, '$1')
        .replace(/\s+/g, ' ')
        .trim();
    return text || plainText(value);
}
/** "Nächster Schritt" from the status header of a project page; empty if the page names none. */
export function nextStep(body: string): string {
    const content = body
        .replace(/^---\r?\n[\s\S]*?\r?\n---/, '')
        .normalize('NFC')
        .replace(/^>\s?/gm, '');
    const match = /(?:nächster schritt|next step)\**:\**\s*(.+)/i.exec(content);
    const sentence = match ? plainText(match[1]) : '';
    // A full stop ends the step, unless it belongs to a date such as "01.01. bis" or "3. Januar".
    let end = sentence.length;
    for (const stop of sentence.matchAll(/\.(?=\s|$)/g)) {
        const dated = /(?:^|\D)\d{1,2}$/.test(sentence.slice(0, stop.index));
        const rest = sentence.slice(stop.index + 1).trim();
        if (dated && /^(?:[\p{Ll}\d(]|Jan|Feb|März|Apr|Mai|Jun|Jul|Aug|Sep|Okt|Nov|Dez)/u.test(rest)) continue;
        end = stop.index;
        break;
    }
    const text = sentence.charAt(0).toLocaleUpperCase('de') + sentence.slice(1, end);
    return text.length > 180 ? `${text.slice(0, 180).replace(/\s+\S*$/, '')} …` : text;
}
/** Calendar days between two ISO dates, independent of daylight saving time. */
export function daysBetween(from: string, to: string): number {
    return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);
}
export function dueLabel(due: string, today: string, german: boolean): string {
    const days = daysBetween(due, today);
    if (days <= 0) return german ? 'heute' : 'today';
    if (days === 1) return german ? 'seit gestern' : 'since yesterday';
    if (days <= 60) return german ? `seit ${days} Tagen` : `${days} days ago`;
    const months = Math.round(days / 30.4);
    return german ? `seit ${months} Monaten` : `${months} months ago`;
}
/** Folder slug as a readable name; names that already carry capitals stay as they are. */
export function readableName(name: string): string {
    if (/\p{Lu}/u.test(name)) return name;
    return name
        .split(/[-\s]+/)
        .map(word => word.charAt(0).toLocaleUpperCase('de') + word.slice(1))
        .join(' ');
}
/** Entries of one module: only from its source folders, sorted, at most `limit`. No folders means no entries. */
export function selectEntries<T extends { path: string }>(
    items: readonly T[],
    folders: readonly string[],
    limit: number,
    compare: (a: T, b: T) => number
): T[] {
    return items
        .filter(item => folders.some(folder => item.path.startsWith(`${folder}/`)))
        .sort(compare)
        .slice(0, limit);
}
