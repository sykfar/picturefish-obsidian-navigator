# Integration von Notebook Navigator 3.6.2

Übernimmt alle Änderungen des Originals zwischen 3.4.3 und 3.6.2, mit den unten genannten Ausnahmen. Die Fassung trägt die Version 0.8.0.

## Herkunft

- Picturefish-Ausgangspunkt: `1cead6633a61545891f7672498ae59db86023682`, Version 0.7.1.
- Bisher übernommen: Notebook Navigator 3.4.3, Commit `202330738cf7afeedbf3990f623b44eea992233b`.
- Übernahmeziel: [Notebook Navigator 3.6.2](https://github.com/johansan/notebook-navigator/releases/tag/3.6.2), Commit `af3d8285a49ed35947f82efc2cc4523f993e0b21`.
- Drei-Wege-Merge mit 3.4.3 als gemeinsamer Basis, 26 Konflikte einzeln gelöst.

## Nicht übernommen

| Bereich | Umsetzung |
|---|---|
| Banner für MarkdownPoint | Banner, Schalter, Symbole, Texte, Styles und Link sind entfernt. |
| Release-Bilder und -Videos | Die Dateien zu 3.5.0 bis 3.6.2 (rund 27 MB) fehlen. Die eigenen Release Notes verweisen nicht darauf. |
| Workflows | `.github` bleibt der Stand des Forks. |
| Sprachen | Deutsch und Englisch bleiben gebündelt, kein Sprachdownload. Übersetzte Namen für migrierte Farbthemen kommen aus den gebündelten Texten. |
| Farbige Listentitel | Weiter ohne Einstellungsregler. |
| Versionsprüfung und externe Vorschaubilder | Bleiben ab Werk aus. |

Die Anzeige von MarkdownPoint-Präsentationen in der Notizliste ist enthalten. Sie liest nur lokale Dateien.

## Zu beachten

- Obsidian 1.13 ist die neue Mindestversion. Die Einstellungsseiten für ältere Versionen sind entfallen.
- Regenbogenfarben ziehen beim ersten Laden in das neue Themenformat um. Ältere Fassungen kennen dieses Format nicht. Vor einem Rückweg deshalb `data.json` sichern.
- Die Einstellungen `rootFolderOrder` und `skipAutoScroll` entfallen. Die Reihenfolge der Ordner liegt jetzt in `folderChildOrder`.
- `yaml` steht mit eigenem ISC-Lizenztext in den Lizenzhinweisen unter „Erweitert“.

## Prüfung

- 2.622 Tests, ESLint, Stylelint, tsc, Knip, Prettier und Produktionsbuild.
- Obsidian 1.16.2 auf macOS mit eigenem Profil und künstlichem Test-Vault: Navigator hell und dunkel, Startseite, „Lose Enden“, Dialog für neue Notizen, Einstellungen. Nach einem Neustart keine externen Anfragen. Beim allerersten Start lädt der Willkommensdialog wie bisher ein Vorschaubild von YouTube.
- Echtes iPad mit Obsidian 1.13, geprüft am 29.12.2026 nach dem Merge: Navigator im Quer- und Hochformat, Startseite, Dashboards und „Lose Enden“, Dialog für neue Notizen mit Bildschirmtastatur, Notiz aus Vorlage, Einstellungen.
- Echtes iPhone mit Obsidian 1.13 im Hochformat, geprüft am 29.12.2026: Navigator mit einer Spalte, Startseite, Dashboards und „Lose Enden“, Dialog für neue Notizen mit Bildschirmtastatur, Notiz aus Vorlage, Einstellungen. Fehlt die Ansicht in der Seitenleiste, öffnet sie der Befehl „Öffnen“.
