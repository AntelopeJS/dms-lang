---
name: dms-lang
description: Manages translations with the @antelopejs/dms-lang module of the AntelopeJS DMS. Use when installing or configuring dms-lang, adding or translating i18n keys of a DMS project (its i18n/locales/*-xx-XX.json files), overriding a module's texts, creating a translation workspace served as public JSON to another app (website, mobile), or debugging read-only, missing or 404 translations.
icon: i-lucide-languages
category: i18n
tags: [i18n, translations, locales, workspaces, dms-module]
---

# dms-lang

Translation management for the DMS, under `/modules/lang` (owner-only, like every module page).
User docs: https://dms.antelopejs.com/docs/modules/lang/introduction (the package does not ship them).

## When to reach for it

- A project needs its dashboard texts (`$app.*` keys) translated or edited without touching JSON by hand.
- Another app (website, mobile app) needs translation files hosted and edited in the DMS.
- A module's built-in text must read differently in one project: override the key, never edit the module's files.

## Setup

```bash
ajs project modules add @antelopejs/dms-lang
```

- `config.editable: true` in `antelope.config.ts` allows every write. Default `false`: writes fail with a read-only error.
- The project's own frontend module needs `options: { dmsI18nAppLayer: true }` in `AddFrontendModule`; its `<name>-<xx-XX>.json` files become the writable **Project files** workspace. Lang scans `i18n/locales` recursively, or `layers/*/i18n/locales` instead when `layers` exists (the root locale folder is then ignored). `app-` is a convention, not a requirement: one file per domain (`crm-en-GB.json`, `team-en-GB.json`) works. A file without the `-xx-XX` region suffix (`app-it.json`) is ignored.
- Writes to the project files go to the file defining the key; a new key goes to the file holding its longest namespace, else to `app-<xx-XX>.json`, else to the last file of the language. A rename stays in the key's file.
- Frontend modules registered or removed after Lang started (in their own `construct`/`start`) are picked up as soon as they register (the DMS fires `FrontendModulesChanged`), no restart; file edits show on the next read.
- With `@antelopejs/dms-automation` installed, Lang registers `lang.*` procedure nodes: reads (`lang.translate`, `lang.missing-keys`…), writes with test runs (`lang.set-translation`, `lang.import-language`…), triggers (`lang.translations-changed`, `lang.language-completed`…) and data nodes. Their `workspace` port is a Lang translation workspace, never a tenant; writes fail with `read_only` where `editable` is off. Reference: https://dms.antelopejs.com/docs/modules/lang/extending#automation-nodes.
- `config.workspacesDir` stores the created workspaces outside the module's install folder (default `i18n-workspaces/` inside it, wiped by a reinstall).
- The requirements table of the package's README gives the supported `@antelopejs/interface-dms` range, which decides the DMS releases that work. Upgrade the backend, the interface and the renderer together.

## Workspaces

| Id | Kind | Editable | Public |
| --- | --- | --- | --- |
| `default` | Project files (`*-xx-XX.json` of the flagged module) | yes, with `editable` | no |
| `modules` | Files shipped by the DMS and installed modules | no, override into `default` | no |
| any other | Created in the UI or by `POST /api/lang/translations/workspace` / `import` | yes, with `editable` | `GET <apiBaseUrl>/i18n/<id>/<locale>.json`, any origin |

Created workspaces live in `<workspacesDir>/<id>/` (default: the module's `i18n-workspaces/` folder, wiped by a reinstall): set `workspacesDir` or back them up (Download backup) before reinstalling.

## Pages and links

Overview, Translation matrix (`translations`), Translation queue (`language?locale=`), Workspaces, Workspace settings (`workspace`). Every page takes `?workspace=<id>`; `?action=add-key|add-language|new-workspace` opens the dialog, `?filter=missing` filters the matrix.

## Gotchas

- Messages use the vue-i18n format: `{name}` placeholders, `one | many` plurals, a literal `@` written `{'@'}`. A placeholder that differs from the base text is flagged as an issue.
- In `default`, a key a module already translates counts as translated ("From a module"); writing a value overrides it.
- Deleting, clearing or renaming a key changes only its winning project-file definition per language; an older duplicate can become visible again. See https://dms.antelopejs.com/docs/modules/lang/configuration#project-files before removing layered overrides.
- Write routes check page-action permissions (`modules.lang.translate.translations.scoped.matrix.edit`, `….keys`, `modules.lang.manage.workspaces.list.create`, …) on top of `@AuthOwnerOnly`.
- Writes publish on the realtime topic `dms-lang.translations`.
- Pages render on the server (`useApiData`); a page without `?workspace=` is redirected server-side to the remembered workspace or `default`.
- The public files are declared to the frontend server (`backendProxies: [{ path: "/i18n/**", auth: "none" }]`), so they answer on the dashboard origin as well as the backend's.
- Labels of a page or custom block you write stay i18n keys (`$app.my_page.title`) in the project files (`app-en-GB.json`, …); Lang is where people translate them, never a reason to hard-code text.
