# Maintained plugin compatibility

On 2026-12-02 the public GitHub API returned 53 repositories for the poooi organization. We selected poi plugins in repositories with a push since 2023-12-02, including archived or renamed packages if they met that criterion. The 17 matching repositories maintain 18 installable plugins. The ship-info workspace publishes both ship-info and navy-staff. Its shared workspace package is private. The separate plugin-quest repository last had a push in 2021 and was tested separately.

The test used macOS arm64, Electron 44.11.5, separate poi and Chromium profiles, the repository's master-data fixture and a test fleet with one Fubuki. For the master comparison the source checkout was `aaa9eacc`. Electron loaded plugins through poi's directory discovery and enable lifecycle. We opened plugin tabs and inspected the contents of detached windows. No game login or public API reporting was exercised. The plugin distribution files were unmodified.

Packages were installed from npm except for poi-plugin-server 0.2.0. That name returned HTTP 404 from npm and its repository had no GitHub Release. Its main branch at `b5c43407c4b3be1ad2f92e4404949fdf3a2cec57` built using the official pnpm lockfile. We installed the resulting npm tarball into the same plugin directory.

| npm package (omit poi-plugin- prefix) | Tested version | With plugin Babel hook | Without hook |
| --- | --- | --- | --- |
| akashic-records | 8.3.2 | Detached log window rendered filters and sortie columns with the test fleet. With an empty profile, its forced initial log read receives an undefined nickname ID. | Loaded |
| anchorage-repair | 1.0.7 | Repair and morale queues displayed Fubuki. | Loaded |
| battle-detail | 6.0.7 | In the packaged app, the detached Battle Overview showed both fleets, equipment and damage. A 1-5 sortie replay wrote the compressed battle record and a CSV index entry for node 4. With no battle selected the plugin logs a caught exception reading stages, also observed on master. | Loaded |
| exp-calc | 6.0.0 | Tab displayed level, remaining experience and the attack table. | Loaded |
| ezexped | 1.9.2 | Tab displayed the test fleet. Its legacy config migration attempts to mutate frozen config data and logs an error on master and Vite. Its own migration can persist enable=false for an empty config. | Entry parse failed |
| hensei-nikki | 5.0.5 | In the packaged app, selected the test fleet in the Add dialog, entered a title and saved. Its JSON contained the matching title, ship ID 9 and level 5. The plugin chose undefined.json because it computed the member-specific path before login. | Loaded |
| leveling | 2.0.5 | Detached Goals, Ships and Templates views mounted with master data. Without master data its selector calls Object.keys on an undefined value. | Entry parse failed |
| map-hp | 6.3.0 | Map panel displayed its sortie prompt and cleared-EO option through the legacy translation alias. | Loaded via index.js |
| navy-album | 1.7.21 | Detached album rendered ship and equipment categories with master data. Without master data its ship selector fails. | Entry parse failed |
| navy-staff | 2.0.0 | Detached planning workspace rendered Plan, Reference and Share. | Loaded |
| new-window | 5.0.2 | The browser window opened. Changing poi zoom from 1 to 1.25 updated the outer plugin window’s actual webContents zoom factor in the packaged app. Its game guest preload failed to resolve @electron/remote on both master and Vite. In a separate dependency-resolution control, supplying that package exposed a second failure calling the removed webFrame.setLayoutZoomLevelLimits API. Guest zoom failed. | Loaded, same guest limitation |
| prophet | 9.3.3 | Through the packaged host’s normal game API broadcaster, a 1-5 battle replay displayed four allied ships, both enemy submarines at 0/34 HP and their damage. The result updated the panel with the dropped ship. | Loaded |
| report | 9.0.0 | Its opt-in remodel recorder settings rendered with three controls. External submission was not exercised. | Loaded |
| secretary | 3.1.1 | Secretary panel displayed Fubuki. Clicking its Construction audition button in the packaged app played the loopback MP3. The media element emitted playing, its play promise resolved and playback time advanced to 0.72 s with the test window muted. | Loaded via index.js |
| senka-calc | 5.6.2 | Ranking panel displayed the in-game ranking-page prompt. A local ranking response for the test admiral set the packaged plugin reducer’s currentRank to 77. Live ranking retrieval was not exercised. | Loaded |
| server | 0.2.0 | Its settings rendered. In separate development and final packaged runs a bearer-authenticated loopback request returned HTTP 200, dataset ships, available=true and one test ship. The same plugin failed to resolve its React peer on master. | Loaded |
| ship-info | 10.0.0 | Detached fleet table displayed its ship-stat columns. | Loaded |
| translator | 3.9.0 | The host's English name lookup returned Fubuki for 吹雪 with the plugin installed. | Loaded |

**All 18 plugins loaded with Babel; 15 loaded without it.** EZExped, Leveling and Navy Album ship ES module syntax in `.es` entries and require a transform. Removing the runtime hook would require plugin-side precompilation and a new release for each. Map HP and Secretary still declare index.es, but their published packages supply index.js and Node's package-main fallback selected it. New Window would need an updated guest preload or controls using supported Electron zoom APIs. These observations support retaining Babel for the maintained ecosystem. Loading a plugin does not establish every feature works.

## Host API coverage

A static scan of literal imports and requires in the 18 installed distributions found 14 plugins using views/utils/selectors, 12 using views/components/etc/overlay, 11 using views/create-store, six using views/components/etc/icon and four using views/env-parts/i18next. Dynamic requests added a dependency on views/env-parts/theme in New Window. Common package imports included React (17 plugins), React Redux (14), Blueprint core (14), styled-components (13), lodash (13), react-fontawesome (12) and react-i18next (11). Counts are per distribution, excluding its nested node_modules.

The Vite build emits CommonJS entries for the host modules these plugins address by name or path. The renderer bridge shares host library instances and resolves native ESM peers from the host. The react-i18next compatibility shim patches the exported object that legacy plugins receive. The three uncompiled plugins, a plugin which registers a reducer, modern precompiled plugins and both detached-window mechanisms are represented above.

[GitHub organization inventory](https://api.github.com/orgs/poooi/repos?per_page=100&type=all) · [Ship plugin workspace](https://github.com/poooi/plugin-ship-info) · [Server source tested](https://github.com/poooi/plugin-server/tree/b5c43407c4b3be1ad2f92e4404949fdf3a2cec57)

A second run launched the packaged macOS executable with its own isolated profile and the same 18 installed distributions. Electron reported the application path inside the bundle as `Contents/Resources/app.asar`. With Babel enabled all 18 were discovered, read and enabled. Eight in-app tabs became visible. Six host-managed detached windows rendered their plugin UI (Akashic Records, Leveling, Battle Detail, Ship Info, Navy Album and Navy Staff). New Window opened its separate browser window. The game service was offline in this run. The settings and service checks in the table above were performed separately on the directory build.

The battle replay used the official Prophet test corpus, fixture `bulk/recent/1615636100080.json`, with its fleet, equipment and battle/result packets. A local map-start response set the matching node before the battle. [Fixture source](https://github.com/poooi/plugin-prophet/blob/e0deeca67b831544d9cdc7bc7acd1bcbfc3c8d0f/test/fixtures/poi-lib-battle/battle-detail-corpus.json)

The final development matrix exercised the same 18 installed distributions in the file-origin main window. All 18 were read and enabled with plugin Babel. Before installing the common host bridge in development, Server alone failed to resolve its React peer.
