# Changelog

## v0.16.0

[compare changes](https://github.com/AntelopeJS/dms-lang/compare/v0.15.0...v0.16.0)

### 🚀 Enhancements

- Move to dms 0.34, with the corrections of the review ([#284](https://github.com/AntelopeJS/dms-lang/pull/284))

### 🔥 Performance

- **import:** Read the project files of a language once per import ([#268](https://github.com/AntelopeJS/dms-lang/pull/268))
- **translations:** Check a text without message syntax without parsing it ([#269](https://github.com/AntelopeJS/dms-lang/pull/269))
- **public:** Keep the tag of a public file until it changes ([#270](https://github.com/AntelopeJS/dms-lang/pull/270))
- **registry:** Stamp the project files and the module files apart ([#271](https://github.com/AntelopeJS/dms-lang/pull/271))
- **matrix:** Read the workspace once when many keys change ([#272](https://github.com/AntelopeJS/dms-lang/pull/272))
- **modules:** Keep the module rows when only the project files change ([#276](https://github.com/AntelopeJS/dms-lang/pull/276))
- **workspaces:** Parse and rewrite the manifest of a workspace less on a key write ([#273](https://github.com/AntelopeJS/dms-lang/pull/273))

### 🩹 Fixes

- Repair the defects a full review of dms-lang found ([#262](https://github.com/AntelopeJS/dms-lang/pull/262))
- **workspaces:** Refuse writes that would leave stored translations broken ([#265](https://github.com/AntelopeJS/dms-lang/pull/265))
- **deps:** Update non-major dependencies ([#267](https://github.com/AntelopeJS/dms-lang/pull/267))
- **files:** Replace a language file in one step ([#274](https://github.com/AntelopeJS/dms-lang/pull/274))
- **frontend:** Keep a text in its workspace, and say what the panels will do ([#277](https://github.com/AntelopeJS/dms-lang/pull/277))
- Name the text that stops a backup, and correct nine other answers ([#278](https://github.com/AntelopeJS/dms-lang/pull/278))
- **matrix:** Keep the text of a cell in conflict, sent twice or on a deleted key ([#275](https://github.com/AntelopeJS/dms-lang/pull/275))
- **import:** Restore a backup of up to 32 MiB ([#280](https://github.com/AntelopeJS/dms-lang/pull/280))
- **snippets:** Load the texts with i18next-http-backend 3 and 4 ([#281](https://github.com/AntelopeJS/dms-lang/pull/281))
- **keys:** Open one dialog for a double press on Add key or Rename ([#282](https://github.com/AntelopeJS/dms-lang/pull/282))

### ✅ Tests

- **e2e:** Fail when a write tells nobody or a sign-in is refused ([#279](https://github.com/AntelopeJS/dms-lang/pull/279))
- Remove 57 redundant tests and split the browser suite by time ([#283](https://github.com/AntelopeJS/dms-lang/pull/283))

### 🤖 CI

- **e2e:** Run the full suite in eight balanced shards ([#263](https://github.com/AntelopeJS/dms-lang/pull/263))
- **e2e:** Share the module cache between the e2e runs ([#264](https://github.com/AntelopeJS/dms-lang/pull/264))

#### ⚠️ Breaking Changes

- Move to dms 0.34, with the corrections of the review ([#284](https://github.com/AntelopeJS/dms-lang/pull/284))

  - **Update this module together with `@antelopejs/dms` 0.34**,
  `@antelopejs/interface-dms` 0.24 and `@antelopejs/core` 1.27.2.

### ❤️ Contributors

- Antony Rizzitelli

## v0.15.0

[compare changes](https://github.com/AntelopeJS/dms-lang/compare/v0.14.0...v0.15.0)

### 🚀 Enhancements

- Run on dms 0.33.0 and interface-dms 0.23.0 ([#260](https://github.com/AntelopeJS/dms-lang/pull/260))

### 🩹 Fixes

- Copy the @antelopejs/dms-lang entry from the read-only banner ([#254](https://github.com/AntelopeJS/dms-lang/pull/254))
- **docs:** Pass the Helio demo onboarding in the capture script ([#257](https://github.com/AntelopeJS/dms-lang/pull/257))
- Set limits on key levels and linked messages ([#259](https://github.com/AntelopeJS/dms-lang/pull/259))

### 💅 Refactors

- Use the shared automation registration lifecycle ([#251](https://github.com/AntelopeJS/dms-lang/pull/251))

### 📖 Documentation

- Cut the Translation docs from 10 pages to 5 ([#252](https://github.com/AntelopeJS/dms-lang/pull/252))

### 📦 Build

- Give test:frontend a 3 GB heap ([#256](https://github.com/AntelopeJS/dms-lang/pull/256))

### 🏡 Chore

- Check the locales with antelopejs-check-locales ([#253](https://github.com/AntelopeJS/dms-lang/pull/253))

#### ⚠️ Breaking Changes

- Run on dms 0.33.0 and interface-dms 0.23.0 ([#260](https://github.com/AntelopeJS/dms-lang/pull/260))

### ❤️ Contributors

- Antony Rizzitelli

## v0.14.0

[compare changes](https://github.com/AntelopeJS/dms-lang/compare/v0.13.1...v0.14.0)

### 🚀 Enhancements

- Run on dms 0.32.0 and interface-dms 0.22.0 ([#250](https://github.com/AntelopeJS/dms-lang/pull/250))

### 🔥 Performance

- Reuse parsed translations, draw lighter matrix cells and render the queue on the server ([#248](https://github.com/AntelopeJS/dms-lang/pull/248))

### 🏡 Chore

- **deps:** Update antelopejs packages ([#244](https://github.com/AntelopeJS/dms-lang/pull/244))
- **deps:** Update pnpm to v10.34.10 ([#246](https://github.com/AntelopeJS/dms-lang/pull/246))
- **deps:** Update node.js types ([#245](https://github.com/AntelopeJS/dms-lang/pull/245))
- **deps:** Update antelopejs packages ([#247](https://github.com/AntelopeJS/dms-lang/pull/247))
- **deps:** Update antelopejs packages ([#249](https://github.com/AntelopeJS/dms-lang/pull/249))

#### ⚠️ Breaking Changes

- Run on dms 0.32.0 and interface-dms 0.22.0 ([#250](https://github.com/AntelopeJS/dms-lang/pull/250))

### ❤️ Contributors

- Antony Rizzitelli

## v0.13.1

[compare changes](https://github.com/AntelopeJS/dms-lang/compare/v0.13.0...v0.13.1)

### 🩹 Fixes

- **deps:** Lock @antelopejs/dms 0.31.9 for @antelopejs/dms-design 0.0.3 ([#242](https://github.com/AntelopeJS/dms-lang/pull/242))

### 🏡 Chore

- **deps:** Update antelopejs packages ([#239](https://github.com/AntelopeJS/dms-lang/pull/239))
- **frontend:** Design systems that restyle shape, type, shell and… ([#241](https://github.com/AntelopeJS/dms-lang/pull/241))
- **deps:** Update antelopejs packages ([#243](https://github.com/AntelopeJS/dms-lang/pull/243))

### ❤️ Contributors

- Antony Rizzitelli

## v0.13.0

[compare changes](https://github.com/AntelopeJS/dms-lang/compare/v0.12.0...v0.13.0)

### 🩹 Fixes

- **deps:** Accept interface-dms 0.21.0 and dms 0.31.0 ([#237](https://github.com/AntelopeJS/dms-lang/pull/237))

### 🏡 Chore

- **deps:** Update dependency @antelopejs/tooling-configs to v0.11.9 ([#235](https://github.com/AntelopeJS/dms-lang/pull/235))
- **deps:** Update antelopejs packages ([#234](https://github.com/AntelopeJS/dms-lang/pull/234))

### ❤️ Contributors

- Antony Rizzitelli

## v0.12.0

[compare changes](https://github.com/AntelopeJS/dms-lang/compare/v0.11.0...v0.12.0)

### 🏡 Chore

- **deps:** Update dependency @antelopejs/tooling-configs to v0.11.7 ([#228](https://github.com/AntelopeJS/dms-lang/pull/228))
- **deps:** Update dependency @antelopejs/tooling-configs to v0.11.8 ([#231](https://github.com/AntelopeJS/dms-lang/pull/231))
- **deps:** Dms, dms-frontend and api ready to release together on… ([#233](https://github.com/AntelopeJS/dms-lang/pull/233))

### ✅ Tests

- Declare that Lang keeps no user data with the shared contract ([#230](https://github.com/AntelopeJS/dms-lang/pull/230))

### ❤️ Contributors

- Antony Rizzitelli

## v0.11.0

[compare changes](https://github.com/AntelopeJS/dms-lang/compare/v0.10.1...v0.11.0)

### 🩹 Fixes

- **deps:** Bump interface-dms to ~0.19.0 and dms to ~0.28.0 ([#227](https://github.com/AntelopeJS/dms-lang/pull/227))

### ❤️ Contributors

- Antony Rizzitelli

## v0.10.1

[compare changes](https://github.com/AntelopeJS/dms-lang/compare/v0.10.0...v0.10.1)

### 💅 Refactors

- **knip:** Check frontend-vue through the tooling-configs 0.11 preset ([#222](https://github.com/AntelopeJS/dms-lang/pull/222))

### 📖 Documentation

- Trim AGENTS.md Tests section ([#223](https://github.com/AntelopeJS/dms-lang/pull/223))

### 📦 Build

- **deps:** Depend on the stable tooling-configs 0.11.1 ([#224](https://github.com/AntelopeJS/dms-lang/pull/224))
- **deps:** Bump tooling-configs to 0.11.4 (wbb78fabd-81) ([#226](https://github.com/AntelopeJS/dms-lang/pull/226))

### 🏡 Chore

- **deps:** Update dependency @antelopejs/tooling-configs to v0.10.23 ([#221](https://github.com/AntelopeJS/dms-lang/pull/221))
- **deps:** Update dependency @antelopejs/core to v1.25.4 ([#220](https://github.com/AntelopeJS/dms-lang/pull/220))

### ✅ Tests

- Use a JWT test secret of at least 32 bytes ([#225](https://github.com/AntelopeJS/dms-lang/pull/225))

### ❤️ Contributors

- Antony Rizzitelli

## v0.10.0

[compare changes](https://github.com/AntelopeJS/dms-lang/compare/v0.9.3...v0.10.0)

### 🚀 Enhancements

- Automation triggers, actions and data nodes for translation workspaces ([#170](https://github.com/AntelopeJS/dms-lang/pull/170))

### 🩹 Fixes

- Promote work/2026-12-06-fix-the-bugs-and-gaps-found-in-the-2026-93556d1c to main ([#215](https://github.com/AntelopeJS/dms-lang/pull/215))
- **automation:** Pin interface-dms-automation 0.7.5-next.265.gf36c2eb and name test procedure origins ([#216](https://github.com/AntelopeJS/dms-lang/pull/216))
- **playground:** Pin dms-automation 0.12.1-next.266.g77ac820 ([#217](https://github.com/AntelopeJS/dms-lang/pull/217))

### 🏡 Chore

- **deps:** Update antelopejs packages ([#200](https://github.com/AntelopeJS/dms-lang/pull/200))
- **deps:** Update antelopejs packages ([#201](https://github.com/AntelopeJS/dms-lang/pull/201))
- **deps:** Update antelopejs tooling configs to 0.10.20 ([#203](https://github.com/AntelopeJS/dms-lang/pull/203))
- **deps:** Update antelopejs tooling configs to 0.10.21 ([#204](https://github.com/AntelopeJS/dms-lang/pull/204))
- **deps:** Update antelopejs tooling configs ([#206](https://github.com/AntelopeJS/dms-lang/pull/206))
- **deps:** Update dependency @antelopejs/dms-automation to ~0.12.0 ([#211](https://github.com/AntelopeJS/dms-lang/pull/211))
- Promote work/2026-12-04-design-system-rollout-land-alessaloisio-63196624 to main ([#207](https://github.com/AntelopeJS/dms-lang/pull/207))

### ❤️ Contributors

- Antony Rizzitelli
- Thomas

## v0.9.3

[compare changes](https://github.com/AntelopeJS/dms-lang/compare/v0.9.2...v0.9.3)

### 🩹 Fixes

- **lint:** Satisfy antelopejs(no-inherited-key-lookup) ([#197](https://github.com/AntelopeJS/dms-lang/pull/197))

### 🏡 Chore

- **deps:** Update dependency @antelopejs/tooling-configs to v0.10.19 ([#192](https://github.com/AntelopeJS/dms-lang/pull/192))
- **deps:** Update antelopejs packages ([#196](https://github.com/AntelopeJS/dms-lang/pull/196))

### 🤖 CI

- Run the e2e suite through the shared ci-node workflow ([#195](https://github.com/AntelopeJS/dms-lang/pull/195))

### ❤️ Contributors

- Antony Rizzitelli

## v0.9.2

[compare changes](https://github.com/AntelopeJS/dms-lang/compare/v0.9.1...v0.9.2)

### 📦 Build

- **deps:** Move to @antelopejs/dms 0.25.2 ([#188](https://github.com/AntelopeJS/dms-lang/pull/188))
- **deps:** Move to @antelopejs/tooling-configs 0.10.15 ([#189](https://github.com/AntelopeJS/dms-lang/pull/189))
- **deps:** Move to tooling-configs 0.10.18, core 1.25 and dms 0.25.7 ([#194](https://github.com/AntelopeJS/dms-lang/pull/194))

### 🏡 Chore

- **deps:** Update dependency @antelopejs/tooling-configs to v0.10.16 ([#191](https://github.com/AntelopeJS/dms-lang/pull/191))
- **deps:** Update dependency @antelopejs/core to v1.24.12 ([#190](https://github.com/AntelopeJS/dms-lang/pull/190))
- **deps:** Update non-major dependencies ([#181](https://github.com/AntelopeJS/dms-lang/pull/181))
- **deps:** Update non-major dependencies ([#193](https://github.com/AntelopeJS/dms-lang/pull/193))

### 🤖 CI

- **e2e:** Balance the three shards by recorded journey time ([#187](https://github.com/AntelopeJS/dms-lang/pull/187))

### ❤️ Contributors

- Antony Rizzitelli

## v0.9.1

[compare changes](https://github.com/AntelopeJS/dms-lang/compare/v0.9.0...v0.9.1)

### 📦 Build

- **deps:** Adopt tooling-configs 0.10.7 and pnpm 10.34.9 with a 24 hour release age ([#172](https://github.com/AntelopeJS/dms-lang/pull/172))
- **deps:** Pin dms 0.24.3 and interface-dms 0.17.2 stable ranges ([#176](https://github.com/AntelopeJS/dms-lang/pull/176))
- **ci:** Sync tooling-configs 0.10.12 ([#179](https://github.com/AntelopeJS/dms-lang/pull/179))
- **deps:** Move to @antelopejs/dms 0.25.0 ([#184](https://github.com/AntelopeJS/dms-lang/pull/184))

### 🏡 Chore

- **deps:** Update dependency @antelopejs/api to v1.7.10 ([#174](https://github.com/AntelopeJS/dms-lang/pull/174))
- **deps:** Pin dependencies ([#173](https://github.com/AntelopeJS/dms-lang/pull/173))
- **deps:** Update dependency @antelopejs/core to v1.24.9 ([#178](https://github.com/AntelopeJS/dms-lang/pull/178))
- **deps:** Update antelopejs tooling configs ([#180](https://github.com/AntelopeJS/dms-lang/pull/180))
- **deps:** Update dependency @vueuse/core to v15 ([#182](https://github.com/AntelopeJS/dms-lang/pull/182))
- **deps:** Update dependency eslint to v10 ([#183](https://github.com/AntelopeJS/dms-lang/pull/183))
- **deps:** Move to @antelopejs/tooling-configs 0.10.14 ([#186](https://github.com/AntelopeJS/dms-lang/pull/186))

### ✅ Tests

- **e2e:** Assert dms refusal keys and move to dms-frontend 0.11.11 and vite 8.4 ([#175](https://github.com/AntelopeJS/dms-lang/pull/175))

### 🤖 CI

- **e2e:** Run the full suite in three shards of two workers ([#185](https://github.com/AntelopeJS/dms-lang/pull/185))

### ❤️ Contributors

- Antony Rizzitelli

## v0.9.0

[compare changes](https://github.com/AntelopeJS/dms-lang/compare/v0.8.0...v0.9.0)

### 📦 Build

- **deps:** Move to @antelopejs/dms 0.24 and interface-dms 0.17 ([#171](https://github.com/AntelopeJS/dms-lang/pull/171))

#### ⚠️ Breaking Changes

- **deps:** Move to @antelopejs/dms 0.24 and interface-dms 0.17 ([#171](https://github.com/AntelopeJS/dms-lang/pull/171))

### ❤️ Contributors

- Antony Rizzitelli

## v0.8.0

[compare changes](https://github.com/AntelopeJS/dms-lang/compare/v0.7.2...v0.8.0)

### 📦 Build

- **deps:** Move to @antelopejs/dms 0.23, interface-dms 0.16 and zod 4 ([#168](https://github.com/AntelopeJS/dms-lang/pull/168))

### 🏡 Chore

- Adopt tooling-configs 0.10 and lint frontend-vue ([#169](https://github.com/AntelopeJS/dms-lang/pull/169))

### 🤖 CI

- Drop the dms-control cache names ([#165](https://github.com/AntelopeJS/dms-lang/pull/165))
- Re-sync the AntelopeJS pack for the release app ([#166](https://github.com/AntelopeJS/dms-lang/pull/166))
- Stop forwarding the retired RELEASE_GITHUB_TOKEN ([#167](https://github.com/AntelopeJS/dms-lang/pull/167))

#### ⚠️ Breaking Changes

- **deps:** Move to @antelopejs/dms 0.23, interface-dms 0.16 and zod 4 ([#168](https://github.com/AntelopeJS/dms-lang/pull/168))

### ❤️ Contributors

- Antony Rizzitelli

## v0.7.2

[compare changes](https://github.com/AntelopeJS/dms-lang/compare/v0.7.1...v0.7.2)

### 🩹 Fixes

- **test:** Read the packed tarball from its folder on Windows ([#161](https://github.com/AntelopeJS/dms-lang/pull/161))

### 📦 Build

- **deps:** Depend on the interface-dms 0.15 preview for the release train ([#162](https://github.com/AntelopeJS/dms-lang/pull/162))
- **deps:** Move the dms previews to the released stable versions ([#164](https://github.com/AntelopeJS/dms-lang/pull/164))

### 🏡 Chore

- Promote next to main ([#154](https://github.com/AntelopeJS/dms-lang/pull/154))
- Promote next to main ([#155](https://github.com/AntelopeJS/dms-lang/pull/155))
- Delete the verify harness skills ([#159](https://github.com/AntelopeJS/dms-lang/pull/159))

### ✅ Tests

- **e2e:** Cover the remaining flows and run the suite in the merge queue ([#156](https://github.com/AntelopeJS/dms-lang/pull/156))
- Port the dms-lang inventory lines off dms-control ([#157](https://github.com/AntelopeJS/dms-lang/pull/157))
- Run the e2e suite and the node tests without the verify harness ([#158](https://github.com/AntelopeJS/dms-lang/pull/158))

### 🤖 CI

- Export and cache both the dms-control and dms-e2e names ([#160](https://github.com/AntelopeJS/dms-lang/pull/160))

### ❤️ Contributors

- Antony Rizzitelli

## v0.7.1

[compare changes](https://github.com/AntelopeJS/dms-lang/compare/v0.7.0...v0.7.1)

### 💅 Refactors

- **lint:** Use the shared assertDmsComponents check of @antelopejs/dms ([#148](https://github.com/AntelopeJS/dms-lang/pull/148))

### 📦 Build

- Move to @antelopejs/tooling-configs 0.8 and the three-tier CI ([#150](https://github.com/AntelopeJS/dms-lang/pull/150))

### 🏡 Chore

- **deps:** Move to the batch-cursor mongodb driver and the 15 November releases ([#149](https://github.com/AntelopeJS/dms-lang/pull/149))

### ❤️ Contributors

- Antony Rizzitelli

## v0.7.0

[compare changes](https://github.com/AntelopeJS/dms-lang/compare/v0.6.0...v0.7.0)

### 🩹 Fixes

- **deps:** Accept any zod 3.x from 3.24.2 so the project shares one zod copy ([#146](https://github.com/AntelopeJS/dms-lang/pull/146))
- **frontend:** Use the component names of DMS 0.20 ([#147](https://github.com/AntelopeJS/dms-lang/pull/147))

### 💅 Refactors

- **frontend:** Lint auto-imported names against the DMS globals ([#141](https://github.com/AntelopeJS/dms-lang/pull/141))
- **frontend:** Lint frontend-vue with the AntelopeJS Nuxt preset ([#142](https://github.com/AntelopeJS/dms-lang/pull/142))

### 📖 Documentation

- **changelog:** Breaking changes of dms-lang 0.6.0 ([#140](https://github.com/AntelopeJS/dms-lang/pull/140))

### 📦 Build

- **deps:** ⚠️  Move to DMS 0.20, interface-dms 0.14 and tooling-configs 0.7 ([#145](https://github.com/AntelopeJS/dms-lang/pull/145))

### 🤖 CI

- **frontend:** Check Prettier formatting in format:check ([#144](https://github.com/AntelopeJS/dms-lang/pull/144))
- Run CI on Windows beside Linux ([#143](https://github.com/AntelopeJS/dms-lang/pull/143))

#### ⚠️ Breaking Changes

- **deps:** ⚠️  Move to DMS 0.20, interface-dms 0.14 and tooling-configs 0.7 ([#145](https://github.com/AntelopeJS/dms-lang/pull/145))

### ❤️ Contributors

- Antony Rizzitelli ([@Upd4ting](http://github.com/Upd4ting))

## v0.6.0

[compare changes](https://github.com/AntelopeJS/dms-lang/compare/v0.5.3...v0.6.0)

### 💅 Refactors

- **lint:** Fix the code behind nine eslint rule-offs and the one ts-expect-error ([#138](https://github.com/AntelopeJS/dms-lang/pull/138))

### 📦 Build

- **deps:** ⚠️  Move to DMS 0.19, interface-dms 0.13 and interface-api 0.3 ([#139](https://github.com/AntelopeJS/dms-lang/pull/139))

### ⚠️ Breaking changes

- Requires `@antelopejs/dms` 0.19 (`>=0.19.0 <1.0.0`), `@antelopejs/interface-dms` `>=0.13.0 <1.0.0`, `@antelopejs/interface-api` `>=0.3.1 <1.0.0` and `@antelopejs/interface-database-decorators` `>=0.3.1 <1.0.0`. Projects on DMS 0.18 must stay on 0.5.3 ([#139](https://github.com/AntelopeJS/dms-lang/pull/139)).
- A query parameter given without a value, such as `?workspace` or `?workspace=`, counts as absent. It used to fail with a 500 ([#139](https://github.com/AntelopeJS/dms-lang/pull/139)).

### ❤️ Contributors

- Antony Rizzitelli ([@Upd4ting](http://github.com/Upd4ting))

## v0.5.3

[compare changes](https://github.com/AntelopeJS/dms-lang/compare/v0.5.2...v0.5.3)

### 🔥 Performance

- **message-check:** Keep message verdicts for workspaces past 50,000 texts ([#133](https://github.com/AntelopeJS/dms-lang/pull/133))
- **message-check:** Parse messages without generating their code ([#135](https://github.com/AntelopeJS/dms-lang/pull/135))
- **public:** Parse a served language file once until it changes ([#134](https://github.com/AntelopeJS/dms-lang/pull/134))

### 🩹 Fixes

- **registry:** Follow a module's layers layout while it runs ([#137](https://github.com/AntelopeJS/dms-lang/pull/137))

### 📦 Build

- **deps:** Bump @antelopejs/tooling-configs to 0.5.0 ([#132](https://github.com/AntelopeJS/dms-lang/pull/132))
- **deps:** Bump @antelopejs/tooling-configs to 0.5.1 ([#136](https://github.com/AntelopeJS/dms-lang/pull/136))

### ❤️ Contributors

- Antony Rizzitelli ([@Upd4ting](http://github.com/Upd4ting))

## v0.5.2

[compare changes](https://github.com/AntelopeJS/dms-lang/compare/v0.5.1...v0.5.2)

### 🚀 Enhancements

- **skills:** Add the verify-dms-lang verification skill ([#84](https://github.com/AntelopeJS/dms-lang/pull/84))

### 🩹 Fixes

- **verify:** Run every feature when a shared file changes ([#122](https://github.com/AntelopeJS/dms-lang/pull/122))
- **knip:** Give the root workspace the AntelopeJS rules ([#125](https://github.com/AntelopeJS/dms-lang/pull/125))
- **matrix:** Open the base-text clear confirmation above the key panel ([#127](https://github.com/AntelopeJS/dms-lang/pull/127))
- **workspaces:** Keep a card's Switch button inside the card when its URL is long ([#128](https://github.com/AntelopeJS/dms-lang/pull/128))
- **workspace:** Keep the first Type click after typing a description ([#124](https://github.com/AntelopeJS/dms-lang/pull/124))
- **lang:** Stop the workspace name hint from reserving all ([#123](https://github.com/AntelopeJS/dms-lang/pull/123))
- **matrix:** Count every language under Every language, whatever columns are shown ([#131](https://github.com/AntelopeJS/dms-lang/pull/131))

### 📖 Documentation

- **usage:** Describe the To review state and Mark as reviewed ([#126](https://github.com/AntelopeJS/dms-lang/pull/126))
- **readme:** Open with the AntelopeJS DMS module kit ([#130](https://github.com/AntelopeJS/dms-lang/pull/130))

### 📦 Build

- **deps:** Bump @antelopejs packages to the 2026-11-06 releases ([#121](https://github.com/AntelopeJS/dms-lang/pull/121))
- **deps:** Bump @antelopejs/dms to 0.18.2 and drop verify publish ([#129](https://github.com/AntelopeJS/dms-lang/pull/129))

### 🏡 Chore

- Remove the .amp directory ([#117](https://github.com/AntelopeJS/dms-lang/pull/117))
- **verify:** Remove seeded runs from the verification skill ([#118](https://github.com/AntelopeJS/dms-lang/pull/118))
- **ci:** Remove the weekly mutation caller ([#119](https://github.com/AntelopeJS/dms-lang/pull/119))

### 🤖 CI

- Call ci-node.yml@v1 ([#120](https://github.com/AntelopeJS/dms-lang/pull/120))

### ❤️ Contributors

- Antony Rizzitelli ([@Upd4ting](http://github.com/Upd4ting))

## v0.5.1

[compare changes](https://github.com/AntelopeJS/dms-lang/compare/v0.5.0...v0.5.1)

### 📖 Documentation

- **github:** Send questions and ideas to Discord ([#107](https://github.com/AntelopeJS/dms-lang/pull/107))

### 🏡 Chore

- Land the cleanup campaign on main ([#116](https://github.com/AntelopeJS/dms-lang/pull/116))

### ❤️ Contributors

- Antony Rizzitelli ([@Upd4ting](http://github.com/Upd4ting))

## v0.5.0

[compare changes](https://github.com/AntelopeJS/dms-lang/compare/v0.4.1...v0.5.0)

### 🚀 Enhancements

- **frontend:** Enforce the backend boundary in production builds ([#60](https://github.com/AntelopeJS/dms-lang/pull/60))

### 🩹 Fixes

- **playground:** Declare the frontend, and run the layer's scripts from the playground ([#53](https://github.com/AntelopeJS/dms-lang/pull/53))
- **frontend:** Use the core API error presenter ([#103](https://github.com/AntelopeJS/dms-lang/pull/103))

### 💅 Refactors

- Clean up the tests, comments, types and oversize files ([#59](https://github.com/AntelopeJS/dms-lang/pull/59))
- Clear the residual ratchet findings ([#63](https://github.com/AntelopeJS/dms-lang/pull/63))
- **amp:** Narrow the forwarded location header with a JSDoc type guard ([#66](https://github.com/AntelopeJS/dms-lang/pull/66))

### 📖 Documentation

- **changelog:** Breaking changes of dms-lang 0.4.1 ([#52](https://github.com/AntelopeJS/dms-lang/pull/52))
- **readme:** Link the DMS in the opening line ([#83](https://github.com/AntelopeJS/dms-lang/pull/83))
- **readme:** Use one Discord invite ([#81](https://github.com/AntelopeJS/dms-lang/pull/81))

### 📦 Build

- Adopt the AntelopeJS guardrail pack ([#54](https://github.com/AntelopeJS/dms-lang/pull/54))
- **deps:** Bump @antelopejs/tooling-configs to 0.2.17 ([#67](https://github.com/AntelopeJS/dms-lang/pull/67))

### 🏡 Chore

- Configure Renovate with the shared preset ([#55](https://github.com/AntelopeJS/dms-lang/pull/55))

### ✅ Tests

- **skills:** Add eval cases for dms-lang skills ([#58](https://github.com/AntelopeJS/dms-lang/pull/58))

### 🤖 CI

- Cache the test harness modules and MongoDB binary ([#57](https://github.com/AntelopeJS/dms-lang/pull/57))

### ❤️ Contributors

- Antony Rizzitelli ([@Upd4ting](http://github.com/Upd4ting))
- Alessandro Aloisio ([@alessaloisio](http://github.com/alessaloisio))

## v0.4.1

[compare changes](https://github.com/AntelopeJS/dms-lang/compare/v0.4.0...v0.4.1)

### ⚠️ Breaking changes

This patch release contains breaking changes. Ranges such as `^0.4.0` resolve to it.

- Requires `@antelopejs/dms` 0.11 (`>=0.11.0 <1.0.0`), `@antelopejs/interface-dms` `>=0.9.0 <1.0.0` and the renderer `@antelopejs/dms-frontend` 0.9 (`>=0.9.0 <0.10.0`). Projects on DMS 0.10 must stay on 0.4.0.
- The workspace page declares its record through interface-dms 0.9's `record` option: when the workspace is deleted, the DMS shows a "Deleted" toast and opens the workspace list ([#50](https://github.com/AntelopeJS/dms-lang/pull/50)).

### 🚀 Enhancements

- **workspace:** Declare the workspace page's record and its list ([#50](https://github.com/AntelopeJS/dms-lang/pull/50))

### 📦 Build

- Run on @antelopejs/dms 0.11, interface-dms 0.9 and dms-frontend 0.9 ([#51](https://github.com/AntelopeJS/dms-lang/pull/51))

### ❤️ Contributors

- Antony Rizzitelli <rizzitelli.antony@pm.me>

## v0.4.0

[compare changes](https://github.com/AntelopeJS/dms-lang/compare/v0.3.1...v0.4.0)

### 🚀 Enhancements

- **frontend:** The frontend registration as a pure function, declared as dmsFrontend ([#47](https://github.com/AntelopeJS/dms-lang/pull/47))
- **matrix:** Open the key panel in the DMS drawer ([#45](https://github.com/AntelopeJS/dms-lang/pull/45))

### 🩹 Fixes

- **i18n:** Name workspaces by their label and finish the French wording ([#41](https://github.com/AntelopeJS/dms-lang/pull/41))
- **registry:** Follow late frontend modules on FrontendModulesChanged, not a 2 s poll ([#46](https://github.com/AntelopeJS/dms-lang/pull/46))

### 📦 Build

- Run on @antelopejs/dms 0.10 and @antelopejs/dms-frontend 0.8 ([#49](https://github.com/AntelopeJS/dms-lang/pull/49))

### ✅ Tests

- Render secret for dms 0.10, api 1.4.0 and core 1.17.0 in the test stack ([#48](https://github.com/AntelopeJS/dms-lang/pull/48))

### ❤️ Contributors

- Maxime Westhoven ([@mwesto](http://github.com/mwesto))
- Antony Rizzitelli <rizzitelli.antony@pm.me>

## v0.3.1

[compare changes](https://github.com/AntelopeJS/dms-lang/compare/v0.3.0...v0.3.1)

### 🩹 Fixes

- **frontend:** Run on @antelopejs/dms-frontend 0.7 ([#44](https://github.com/AntelopeJS/dms-lang/pull/44))

### 📖 Documentation

- Clarify learning paths and illustrate real outcomes ([#40](https://github.com/AntelopeJS/dms-lang/pull/40))

### 🤖 CI

- Add the ubuntu job required by the branch rulesets ([#42](https://github.com/AntelopeJS/dms-lang/pull/42))

### ❤️ Contributors

- Antony Rizzitelli <rizzitelli.antony@pm.me>

## v0.3.0

[compare changes](https://github.com/AntelopeJS/dms-lang/compare/v0.2.1...v0.3.0)

### 🩹 Fixes

- Discover late frontend modules and write project keys to their own file ([#39](https://github.com/AntelopeJS/dms-lang/pull/39))

### ❤️ Contributors

- Maxime Westhoven ([@mwesto](http://github.com/mwesto))

## v0.2.1

[compare changes](https://github.com/AntelopeJS/dms-lang/compare/v0.2.0...v0.2.1)

### 📖 Documentation

- Add user guide, screenshots and dms-lang skill ([#31](https://github.com/AntelopeJS/dms-lang/pull/31))
- Streamline agent guidance ([#35](https://github.com/AntelopeJS/dms-lang/pull/35))
- Clarify the supported Lang integration boundary ([#36](https://github.com/AntelopeJS/dms-lang/pull/36))
- Make dense guide sections easier to scan ([#37](https://github.com/AntelopeJS/dms-lang/pull/37))

### ❤️ Contributors

- Antony Rizzitelli <rizzitelli.antony@pm.me>

## v0.2.0

[compare changes](https://github.com/AntelopeJS/dms-lang/compare/v0.1.1...v0.2.0)

### 🚀 Enhancements

- ⚠️  Migrate to DMS 0.9 and renderer 0.6 ([#33](https://github.com/AntelopeJS/dms-lang/pull/33))

#### ⚠️ Breaking Changes

- ⚠️  Migrate to DMS 0.9 and renderer 0.6 ([#33](https://github.com/AntelopeJS/dms-lang/pull/33))

### ❤️ Contributors

- Antony Rizzitelli <rizzitelli.antony@pm.me>

## v0.1.1

[compare changes](https://github.com/AntelopeJS/dms-lang/compare/v0.1.0...v0.1.1)

### 📦 Build

- **deps:** Bump @antelopejs/dms to 0.8.0 and interface-dms to 0.6.0 ([#30](https://github.com/AntelopeJS/dms-lang/pull/30))

### 🤖 CI

- Speed up pipeline ([#29](https://github.com/AntelopeJS/dms-lang/pull/29))

### ❤️ Contributors

- Antony Rizzitelli <rizzitelli.antony@pm.me>

## v0.1.0

[compare changes](https://github.com/AntelopeJS/dms-lang/compare/v0.0.7...v0.1.0)

### 🚀 Enhancements

- **lang:** ⚠️  Port the v2 design on DMS 0.7 ([#26](https://github.com/AntelopeJS/dms-lang/pull/26))

### 🏡 Chore

- **playground:** Run api ^1.3.1 and open module source ranges ([#24](https://github.com/AntelopeJS/dms-lang/pull/24))

#### ⚠️ Breaking Changes

- **lang:** ⚠️  Port the v2 design on DMS 0.7 ([#26](https://github.com/AntelopeJS/dms-lang/pull/26))

### ❤️ Contributors

- Antony Rizzitelli <rizzitelli.antony@pm.me>

## v0.0.7

[compare changes](https://github.com/AntelopeJS/dms-lang/compare/v0.0.6...v0.0.7)

### 🚀 Enhancements

- **frontend-vue:** Declare the @antelopejs/dms-frontend releases the layer supports ([#21](https://github.com/AntelopeJS/dms-lang/pull/21))

### 🏡 Chore

- **lint:** Check @antelopejs/interface-* ranges ([#23](https://github.com/AntelopeJS/dms-lang/pull/23))

### ❤️ Contributors

- Alessandro Aloisio ([@alessaloisio](http://github.com/alessaloisio))
- Antony Rizzitelli <rizzitelli.antony@pm.me>

## v0.0.6

[compare changes](https://github.com/AntelopeJS/dms-lang/compare/v0.0.5...v0.0.6)

### 🩹 Fixes

- **deps:** Accept compatible 0.x versions of the interface packages ([#20](https://github.com/AntelopeJS/dms-lang/pull/20))

### ❤️ Contributors

- Alessandro Aloisio ([@alessaloisio](http://github.com/alessaloisio))

## v0.0.5

[compare changes](https://github.com/AntelopeJS/dms-lang/compare/v0.0.4...v0.0.5)

### 🩹 Fixes

- **deps:** Accept @antelopejs/interface-api 0.0.14 and later 0.x ([#17](https://github.com/AntelopeJS/dms-lang/pull/17))

### 💅 Refactors

- **build:** Merge tsconfig.build.json into tsconfig.json ([#13](https://github.com/AntelopeJS/dms-lang/pull/13))

### 🏡 Chore

- Update DMS CLI commands ([#8](https://github.com/AntelopeJS/dms-lang/pull/8))
- Add orb playground setup ([#9](https://github.com/AntelopeJS/dms-lang/pull/9))
- **playground:** Use dms frontend 0.2.1 ([#10](https://github.com/AntelopeJS/dms-lang/pull/10))
- **agents:** Install Node 24 in setup script ([#11](https://github.com/AntelopeJS/dms-lang/pull/11))

### 🤖 CI

- **release:** Release next from a dedicated branch and restore requireCommits ([#14](https://github.com/AntelopeJS/dms-lang/pull/14))
- **release:** Reference the shared release workflows through v1 ([#15](https://github.com/AntelopeJS/dms-lang/pull/15))

### ❤️ Contributors

- Antony Rizzitelli <rizzitelli.antony@pm.me>

## v0.0.4

[compare changes](https://github.com/AntelopeJS/dms-lang/compare/v0.0.3...v0.0.4)

### 💅 Refactors

- **frontend:** Import the SDK through #dms/frontend-module ([#7](https://github.com/AntelopeJS/dms-lang/pull/7))

### 🏡 Chore

- Require @antelopejs/core 1.7 ([#5](https://github.com/AntelopeJS/dms-lang/pull/5))
- Align community files with the organization defaults ([#6](https://github.com/AntelopeJS/dms-lang/pull/6))

### ❤️ Contributors

- Antony Rizzitelli <rizzitelli.antony@pm.me>

## v0.0.3

[compare changes](https://github.com/AntelopeJS/dms-lang/compare/v0.0.2...v0.0.3)

## v0.0.2

[compare changes](https://github.com/AntelopeJS/dms-lang/compare/v0.0.1...v0.0.2)

### 🏡 Chore

- Regenerate lockfiles against the published DMS packages ([#1](https://github.com/AntelopeJS/dms-lang/pull/1))
- **release:** Skip the npm auth pre-flight for trusted publishing ([#2](https://github.com/AntelopeJS/dms-lang/pull/2))

### ❤️ Contributors

- Antony Rizzitelli <rizzitelli.antony@pm.me>

