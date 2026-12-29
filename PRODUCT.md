# Picturefish Obsidian Navigator

Picturefish Obsidian Navigator is a security-first workspace navigator for Obsidian. It builds on Notebook Navigator's
fast folder, tag, property, preview, keyboard, drag-and-drop, and mobile experience while adding safe workflows and
local structure intelligence.

## Status in 0.7.1

Available:

- a configurable vault homepage, see [docs/vault-home.md](docs/vault-home.md);
- a shared dashboard entry point, see [docs/dashboard-consolidation.md](docs/dashboard-consolidation.md);
- vault care with rule-based findings and previewed changes to a note type, see
  [docs/vault-care.md](docs/vault-care.md);
- folder templates and template commands with a preview of the target path;
- local HTML files and explicitly allowed web addresses as web resources.

Not built yet: the shared operation lifecycle with journal and undo, declarative workflows, working modes, and the
integration platform. The product pillars below describe the direction, not the current feature set.

## Product thesis

Notebook Navigator helps people find notes. Picturefish Obsidian Navigator additionally aims to help them classify,
review, change, and protect the structure of a vault.

Markdown files, frontmatter, links, and folders remain the source of truth. The plugin must not create a proprietary
second knowledge store.

## Product pillars

### Safe operations

Mutating actions will follow a shared lifecycle:

1. plan the operation without changing files;
2. calculate conflicts and impact;
3. evaluate vault policies;
4. show a concrete preview;
5. execute deterministic steps;
6. verify and journal the result;
7. offer undo where it can be reliable.

The first supported undo operations will be moves, renames, and frontmatter changes. Deletion will continue to rely on
the Obsidian or system trash and will not be advertised as transactionally reversible.

### Workflow navigator

Declarative workflows will support recurring note lifecycles without `eval`, arbitrary JavaScript, or shell commands.
Initial workflows are:

- inbox triage;
- project creation;
- archival review;
- publication readiness.

### Structure intelligence

Local, rule-based diagnostics will identify missing or inconsistent properties, orphaned notes, dead links, stale inbox
items, incomplete projects, tasks in archived contexts, duplicate candidates, and unsafe external resources. A finding
never changes a file by itself.

Version 0.7.1 covers note types, YAML errors, required fields, review dates, evidence, entry points, old inbox notes,
and link candidates. The other diagnostics are planned.

### Working modes

Vault profiles will evolve into working modes combining visibility, layout, actions, quality rules, protected paths, and
explicit indexing policy. Hiding, excluding from search, and excluding from the local index will be separate choices.

### Integration platform

Optional adapters will integrate Obsidian Bases, Tasks, Dataview, Folder Colors Plus, Templater, Kanban, TaskForge,
ObsidianUI, and other Picturefish plugins. The core must remain functional when an integration is missing or
incompatible.

## Security defaults

In place:

- local-first and no telemetry;
- no secret storage;
- no automatic remote AI;
- icon packs disabled by default;
- release check and external feature images disabled by default (after version 0.7.1; existing installations keep their
  stored choice);
- release artifacts built and attested by GitHub Actions.

Targets that 0.7.1 does not meet yet:

- no external request in the default configuration. The welcome dialog still loads a YouTube thumbnail on first launch;
  see section 11 of the [README](README.md#11-network-and-diagnostics-disclosure);
- protected-path policy for every mutation entry point;
- optional `do-not-index` paths for the Picturefish index;
- preview for every batch change;
- local, bounded operation journal.

A protected or non-indexed path is a self-restriction of this plugin, not an operating-system security boundary. Truly
confidential material belongs in a separate vault or stronger isolation boundary.

## Identity

| Field        | Value                                                                          |
| ------------ | ------------------------------------------------------------------------------ |
| Product name | Picturefish Obsidian Navigator                                                 |
| Plugin ID    | `picturefish-obsidian-navigator`                                               |
| Repository   | `sykfar/picturefish-obsidian-navigator`                                        |
| License      | GPL-3.0-or-later                                                               |
| Upstream     | `johansan/notebook-navigator`                                                  |
| Versioning   | Picturefish versions start at `0.1.0`; upstream baseline is tracked separately |

The runtime namespace separates the runtime name, plugin and view IDs, command prefix, local-storage keys, IndexedDB
names, drag payloads, browser events, API path, and release URLs. A Picturefish root class and separate Style Settings
ID are present, but inherited `nn-*` CSS remains a known coexistence boundary. See
[docs/m1-runtime-namespacing.md](docs/m1-runtime-namespacing.md). The latest packaged GitHub release is 0.2.3; newer
versions up to 0.7.1 are built from source.

## Delivery sequence

1. establish attribution, governance, test vault, and upstream baseline (done);
2. atomically namespace the fork while preserving upstream behavior (done);
3. build the safety kernel;
4. deliver inbox, project, and archive workflows;
5. add structure intelligence (started with vault care in 0.5.0);
6. add integrations and a Picturefish public API;
7. complete desktop, mobile, sync, migration, and recovery testing before beta.

The homepage, dashboards, and folder templates were added outside this original sequence. The full product and
implementation plan and the decision records are maintained in the associated Obsidian project vault.
