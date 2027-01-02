import { Modal, Setting, TFile, type MarkdownPostProcessorContext } from 'obsidian';
import { showNotice } from '../../utils/noticeUtils';
import type NotebookNavigatorPlugin from '../../main';
import { homeConfig, safeHomeFolder, type HomeConfig } from './config';
import { HomeView } from './HomeView';
import { getCurrentLanguage } from '../../i18n';
import { DashboardSettings } from '../vaultDashboards/VaultDashboards';

const text = () =>
    getCurrentLanguage() === 'de'
        ? {
              name: 'Name für die Begrüßung',
              configureShort: 'Anpassen',
              configure: 'Startseite anpassen',
              tasks: 'Diese Woche und Fällig',
              recent: 'Nächster Schritt und zuletzt bearbeitet',
              projects: 'Fokus-Projekte',
              inbox: 'Inbox',
              reading: 'Leseliste',
              freshness: 'Prüfstand in der Pflege',
              loose: 'Lose Enden in der Pflege',
              dashboards: 'Räume',
              sources: 'Quellen',
              limit: 'Einträge je Modul',
              density: 'Dichte',
              standard: 'Standard',
              compact: 'Kompakt',
              startup: 'Beim Vault-Start öffnen',
              enabled: 'Anzeigen',
              up: 'Nach oben',
              down: 'Nach unten',
              save: 'Speichern',
              cancel: 'Abbrechen',
              scope: 'Ein Ordner je Zeile. Nur ausdrücklich einbezogene Bereiche werden gelesen.',
              invalid: 'Ungültiger oder gesperrter Quellenbereich.'
          }
        : {
              name: 'Name for your greeting',
              configureShort: 'Customize',
              configure: 'Configure homepage',
              tasks: 'This week and due',
              recent: 'Next step and recently edited',
              projects: 'Focus projects',
              inbox: 'Inbox',
              reading: 'Reading list',
              freshness: 'Review state in care',
              loose: 'Loose ends in care',
              dashboards: 'Rooms',
              sources: 'Sources',
              limit: 'Entries per module',
              density: 'Density',
              standard: 'Standard',
              compact: 'Compact',
              startup: 'Open when Vault starts',
              enabled: 'Show',
              up: 'Move up',
              down: 'Move down',
              save: 'Save',
              cancel: 'Cancel',
              scope: 'One folder per line. Only explicitly selected folders are read.',
              invalid: 'Invalid or restricted source folder.'
          };

class HomeSettings extends Modal {
    constructor(
        private plugin: NotebookNavigatorPlugin,
        private file: TFile
    ) {
        super(plugin.app);
    }
    onOpen(): void {
        this.contentEl.addClass('pf-home-settings');
        this.contentEl.createEl('h2', { text: text().configure });
        const config = homeConfig(this.app.metadataCache.getFileCache(this.file)?.frontmatter?.pf_home);
        new Setting(this.contentEl)
            .setName(text().name)
            .addText(t => t.setValue(config.name).onChange(v => (config.name = v.trim().slice(0, 80))));
        let startup = this.plugin.settings.homepage.source === 'file' && this.plugin.settings.homepage.file === this.file.path;
        new Setting(this.contentEl).setName(text().limit).addDropdown(d => {
            for (const n of [3, 5, 10]) d.addOption(String(n), String(n));
            d.setValue(String(config.limit)).onChange(v => (config.limit = Number(v)));
        });
        new Setting(this.contentEl).setName(text().density).addDropdown(d =>
            d
                .addOption('standard', text().standard)
                .addOption('compact', text().compact)
                .setValue(config.density)
                .onChange(v => (config.density = v as HomeConfig['density']))
        );
        new Setting(this.contentEl).setName(text().startup).addToggle(t => t.setValue(startup).onChange(v => (startup = v)));
        const list = this.contentEl.createDiv();
        const render = (): void => {
            list.empty();
            config.modules.forEach((module, index) => {
                const group = list.createDiv({ cls: 'pf-home-config-module' });
                new Setting(group)
                    .setName(text()[module.id])
                    .addToggle(t =>
                        t
                            .setTooltip(text().enabled)
                            .setValue(module.enabled)
                            .onChange(v => (module.enabled = v))
                    )
                    .addButton(b =>
                        b
                            .setButtonText('↑')
                            .setTooltip(text().up)
                            .setDisabled(index === 0)
                            .onClick(() => {
                                [config.modules[index - 1], config.modules[index]] = [config.modules[index], config.modules[index - 1]];
                                render();
                            })
                    )
                    .addButton(b =>
                        b
                            .setButtonText('↓')
                            .setTooltip(text().down)
                            .setDisabled(index === config.modules.length - 1)
                            .onClick(() => {
                                [config.modules[index + 1], config.modules[index]] = [config.modules[index], config.modules[index + 1]];
                                render();
                            })
                    );
                if (module.id === 'tasks' || module.id === 'dashboards') {
                    new Setting(group)
                        .setName(text().sources)
                        .setDesc(
                            getCurrentLanguage() === 'de'
                                ? 'Gemeinsame Konfiguration in der Dashboard-Übersicht.'
                                : 'Shared configuration in the dashboard overview.'
                        )
                        .addButton(b =>
                            b.setButtonText(text().configureShort).onClick(() => {
                                if (this.plugin.dashboard) new DashboardSettings(this.plugin.dashboard).open();
                            })
                        );
                } else if (module.id !== 'loose') {
                    new Setting(group)
                        .setName(text().sources)
                        .setDesc(text().scope)
                        .addTextArea(t =>
                            t.setValue(module.folders.join('\n')).onChange(
                                v =>
                                    (module.folders = v
                                        .split('\n')
                                        .map(s => s.trim())
                                        .filter(Boolean))
                            )
                        );
                }
            });
        };
        render();
        const error = this.contentEl.createEl('p', { attr: { role: 'alert' } });
        new Setting(this.contentEl)
            .addButton(b => b.setButtonText(text().cancel).onClick(() => this.close()))
            .addButton(b =>
                b
                    .setButtonText(text().save)
                    .setCta()
                    .onClick(async () => {
                        if (config.modules.some(module => module.folders.some(folder => !safeHomeFolder(folder)))) {
                            error.setText(text().invalid);
                            return;
                        }
                        b.setDisabled(true);
                        try {
                            await this.app.fileManager.processFrontMatter(this.file, fm => {
                                const fields = fm as Record<string, unknown>;
                                fields.pf_home = {
                                    ...(fields.pf_home && typeof fields.pf_home === 'object' ? fields.pf_home : {}),
                                    ...config
                                };
                            });
                            if (startup) {
                                this.plugin.settings.homepage = { ...this.plugin.settings.homepage, source: 'file', file: this.file.path };
                            } else if (this.plugin.settings.homepage.file === this.file.path) {
                                this.plugin.settings.homepage = { ...this.plugin.settings.homepage, source: 'none', file: null };
                            }
                            await this.plugin.saveSettingsAndUpdate();
                            this.close();
                        } catch (e) {
                            error.setText(String(e instanceof Error ? e.message : e));
                            b.setDisabled(false);
                        }
                    })
            );
    }
    onClose(): void {
        this.contentEl.empty();
    }
}

export function registerVaultHome(plugin: NotebookNavigatorPlugin): void {
    plugin.registerMarkdownCodeBlockProcessor('pf-home', (_source: string, el: HTMLElement, ctx: MarkdownPostProcessorContext) => {
        const file = plugin.app.vault.getAbstractFileByPath(ctx.sourcePath);
        if (file instanceof TFile && safeHomeFolder(file.parent?.path ?? '')) {
            ctx.addChild(new HomeView(plugin, file, el, () => new HomeSettings(plugin, file).open()));
        }
    });
    plugin.addCommand({
        id: 'configure-vault-home',
        name: text().configure,
        callback: () => {
            const path = plugin.settings.homepage.file ?? 'Dashboard/Startseite.md';
            const file = plugin.app.vault.getAbstractFileByPath(path);
            if (file instanceof TFile) new HomeSettings(plugin, file).open();
            else showNotice('Dashboard/Startseite.md fehlt.');
        }
    });
}
