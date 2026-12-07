# poi Plugin Development Guide

This guide is the reference for writing, building, testing, debugging, and publishing poi plugins on the current host. It replaces the legacy `dev.poi.moe` `.es` / runtime-Babel guides and combines proven practices from modern plugins (`poi-plugin-ship-info`, `poi-plugin-prophet`) with recent host changes (`#2816`, `#2833`, `#2834`, [docs/plugin-installation-design.md](./plugin-installation-design.md)).

Throughout this document, **Host requirement** marks behavior enforced by poi's loader/runtime today, while **Recommended practice** marks authoring, packaging, and QA standards for maintainable plugins.

For the proposed versioned host API intended to replace transitional `views/*` imports, see [RFC #2843](https://github.com/poooi/poi/issues/2843).

---

## 1. Core Principles

1. **Author in TypeScript, publish a precompiled CommonJS bundle (`index.js`).** *(Recommended)* Do not ship `.es` files or rely on poi's runtime Babel hook. Ensure the compiled CJS entry exposes statically detectable top-level named exports (see Section 7).
2. **Zero runtime `dependencies` in the published `package.json`.** *(Recommended)* Externalize only host singletons and host boundary modules; tree-shake and bundle everything else into `index.js`.
3. **Choose externals by shared runtime state AND upgrade cost.** Keep host-coupled singletons, stylesheets, and game-domain modules external; bundle pure utilities so host and plugin can upgrade independently.
4. **Clean unload is mandatory.** Every listener, subscription, IPC registration, timer, and async write queue must stop when the plugin unloads.
5. **Verify the packed `.tgz` artifact, not just source files.** *(Recommended)* Check manifest fields, dynamic-`import()` named exports, `require()` allowlist, translations, and full load/dispose/unload lifecycle against the real tarball.

---

## 2. Host Externals vs. Self-Bundled Dependencies

At runtime, poi prepends its own `node_modules` and root directory to plugin module resolution (`lib/module-path.ts`). That exists for shared runtime state and coordinated host upgrades — **not** as a general dependency pool.

Whether a module should be externalized (`external` / `neverBundle`) or bundled is governed by **two criteria**:

1. **Shared runtime state**: libraries that own a host React Context, global registry, host stylesheet namespace, or Electron native binding **must** come from poi so host and plugin do not split state.
2. **Coordinated upgrade cost**: externalizing packages that move in lockstep with poi's React/Blueprint major or with KanColle game changes lowers upgrade cost for both sides. Conversely, externalizing pure utility libraries (`lodash`, `wanakana`, `fuse.js`, etc.) **raises** upgrade cost by locking poi's `package.json` to legacy packages and pinning plugins to whatever version poi ships.

### 2.1 Externalize to poi (Shared State & Coordinated-Upgrade Boundaries)

Externalize these whenever your plugin imports them:

| Module | Shared state / upgrade reason | Consequence of bundling a private copy |
| --- | --- | --- |
| `react`, `react/jsx-runtime`, `react/jsx-dev-runtime` | React hooks dispatcher and element identity; moves with poi's React major | `Invalid hook call` crashes |
| `react-dom`, `react-dom/client` | Event delegation and portal roots; moves with poi's React major | Broken events and portals |
| `react-redux` | `ReactReduxContext` (`<Provider store={store}>`); stays aligned across React majors | `useSelector` / `useDispatch` cannot see poi's store |
| `@blueprintjs/core` (and `@blueprintjs/select`, `@blueprintjs/datetime` if used) | Shares poi's `<BlueprintProvider>` (`PortalContext`, `OverlaysContext`, `HotkeysContext`, including `portalContainer` in detached `windowMode` windows) and global `bpN-*` CSS namespace | Freezes an old `bpN-` prefix that breaks when poi upgrades Blueprint, splits overlay/portal contexts in detached windows, and duplicates Blueprint JS |
| `styled-components` | `ThemeProvider` (dark/light theme), `StyleSheetManager` (injecting styles into detached `windowMode` `<head>`), and React major alignment | Missing theme context; `windowMode` detached windows render unstyled |
| `react-i18next` | `I18nContext` (`<I18nextProvider>`) carrying active language and plugin namespaces | `useTranslation` / `<Trans>` miss poi's locale and plugin translations |
| `electron` | Native Electron runtime bindings (`ipcRenderer`, `shell`, etc.) | Cannot be bundled |
| Host boundary & game-domain modules (`views/*`, transitional until `@poooi/plugin-api` v1) | Live host contexts/instances (`views/components/etc/window-env`, `views/create-store`, `views/env`, `views/env-parts/i18next`, `views/services/alert`, `views/services/clipboard`) and shared game-domain helpers (`views/utils/selectors`, `views/utils/{equipability,ship-img,game-utils,tools}`, `views/components/etc/{avatar,icon}`) updated centrally when KanColle changes | Duplicates cannot reach host state, and forked game formulas/asset loaders drift when KanColle updates |

> **Blueprint rule:** If your plugin uses Blueprint components, **externalize `@blueprintjs/core` as a whole** and import overlays (`Alert`, `Dialog`, `Overlay`, `Popover`, `Tooltip`) directly from `@blueprintjs/core` — poi's `<BlueprintProvider>` automatically routes portals to the right window (both main window and `windowMode` detached windows). `views/components/etc/overlay` is a deprecated 1-line re-export kept for backwards compatibility with existing plugins; do not rely on it in new plugins. If you want zero coupling to Blueprint's major version, do not import Blueprint at all — bundle your own self-styled components and mount any custom portals into `WindowEnv.mountPoint`.

> **`i18next` note:** poi creates its instance with `createInstance()` in `views/env-parts/i18next.ts` rather than initializing the default `i18next` singleton. In React components, use `useTranslation` / `<Trans>` from `react-i18next`. Outside React, import the host instance from `views/env-parts/i18next` (do not expect a bare `import i18next from 'i18next'` to contain poi's locale or bundles).

### 2.2 Icons (No Host Singleton Needed)

Icons are pure SVG data and do **not** require a host singleton:

- **Recommended:** inline React SVG components (for custom/domain icons), Blueprint `<Icon>` (via externalized `@blueprintjs/core`; poi lazy-loads `@blueprintjs/icons`), or self-bundled explicit SVG icon definitions (e.g. per-icon imports from `@fortawesome/free-solid-svg-icons/fa...` or another SVG set).
- **Avoid in new plugins:** legacy string-name `<FontAwesome name="..." />` (`react-fontawesome`), which relies on poi's global `@fortawesome/fontawesome-svg-core` `library` registry.

### 2.3 Bundle Yourself (Stateless & Private Libraries)

Bundle and tree-shake these into `index.js`:

- Utility, parsing, and search libraries: `lodash`, `classnames`, `fuse.js`, `wanakana`, `zod`, `polished`, `semver`, `poi-lib-battle`
- Plugin-local UI/state libraries (which only need externalized `react`): `jotai`, `@tanstack/react-table`, `@tanstack/react-virtual`, `modern-screenshot`
- Types-only packages: `kcsapi` (`import type` only)
- Monorepo shared packages (e.g. `@poi-plugins/shared`): mark `alwaysBundle` so published tarballs contain zero `workspace:` references

### 2.4 Legacy Host Packages & APIs — Do Not Use in New Plugins

| Legacy API / Package | Replacement |
| --- | --- |
| `react-bootstrap`, `react-virtualized` | `@blueprintjs/core` (external), `@tanstack/react-virtual` (bundled) |
| `views/components/etc/overlay` | Import `Alert`, `Dialog`, `Overlay`, `Popover`, `Tooltip` directly from externalized `@blueprintjs/core` |
| `moment` / `moment-timezone` | Native `Date` / `Intl` (KanColle uses fixed JST `UTC+9` with no DST) |
| `immutable`, `bluebird`, `path-extra`, `i18n-2`, `react-fontawesome` | Plain JS/TS, native `Promise`, `node:path`, `react-i18next`, SVG / Blueprint `<Icon>` |
| `@electron/remote` | Avoid in new plugins; prefer standard Electron / host APIs |
| `window._ships`, `window._slotitems`, `window.i18n`, `window.ipc`, `window.$`, `window._`, `window.log`/`warn`/`error` | Redux selectors (`views/utils/selectors`), `react-i18next`, `import { ipc } from 'views/env'`, `views/services/alert` |
| `redux-observers` (transitional) | Keep minimal; will be replaced by `api.store.subscribe(selector, fn, { signal })` in `@poooi/plugin-api` |

---

## 3. Package Manifest & Directory Layout

### 3.1 `package.json` Metadata

```json
{
  "name": "poi-plugin-example",
  "version": "1.0.0",
  "description": "Short npm description",
  "main": "index.js",
  "files": [
    "index.js",
    "index.js.map",
    "i18n",
    "CHANGELOG.md"
  ],
  "author": {
    "name": "Your Name",
    "url": "https://github.com/your-org"
  },
  "poiPlugin": {
    "title": "Example",
    "description": "Description displayed in poi's plugin list",
    "icon": "fa/compass",
    "priority": 50,
    "apiVer": {
      "11.99.99": "0.9.0"
    }
  },
  "devDependencies": {
    "@blueprintjs/core": "^6.0.0",
    "kcsapi": "^1.260817.0",
    "react": "^18.3.1",
    "react-dom": "^18.3.1",
    "react-i18next": "^17.0.0",
    "react-redux": "^9.0.0",
    "styled-components": "^6.0.0",
    "typescript": "^5.8.0"
  }
}
```

Host requirements vs. publishing recommendations:

- **`name`** *(Host requirement)*: must match `poi-plugin-*` or `@scope/poi-plugin-*`.
- **`version`** *(Host requirement)*: SemVer (`x.y.z` for stable, `x.y.z-beta.n` for beta).
- **`main`** *(Host requirement / Recommended)*: Node resolves the plugin directory using `main` (falling back to `index.js` if omitted); explicitly set `"main": "index.js"` to your precompiled CJS entry.
- **`files` & zero runtime `dependencies`** *(Recommended)*: use an explicit publish allowlist (never ship source trees, tests, Storybook files, or lockfiles) and keep build-time / host-provided packages in `devDependencies`.
- **`author`**: string or `{ name, url }` (`links` is also read for legacy packages).
- **`poiPlugin`**:
  - `title` / `description`: displayed in poi's plugin list and menu; translated automatically if matching keys exist in the plugin's `i18n` bundle.
  - `id`: optional unique identifier (used as the i18n namespace and `plugin.<id>.*` config prefix); defaults to `packageName`.
  - `priority`: menu sort order (smaller values appear earlier; convention: panel plugins < window plugins < background plugins; default `10000`).
  - `icon`: plugin list/tab icon name (e.g. `"fa/compass"`).
  - `i18nDir`: optional path relative to plugin root (defaults to `./i18n`, falling back to `./assets/i18n`).
  - `apiVer`: compatibility map `{ "<poiVer>": "<pluginVer>" }`, meaning plugin versions **above** `<pluginVer>` require poi **above** `<poiVer>`.
    - If an **installed** plugin version is greater than `<pluginVer>` on poi `<= <poiVer>`, poi marks it `state: 'incompatible'` (refuses to load it) and sets `isOutdated: true` with `latestVersion = <pluginVer>` as the rollback candidate. **This does not guarantee automatic rollback**: switching to `<pluginVer>` happens only when the user updates or when startup auto-update runs (and is skipped for `linkedPlugin` / `isExtra`).
    - During remote update checks for compatible installed plugins, poi reads `apiVer` from registry metadata to cap the update candidate to `<pluginVer>` on older poi versions.
    - `<pluginVer>` **must be an exact published version on npm** (e.g. `"11.99.99": "9.1.0"`).

### 3.2 Recommended Repository Layout

```text
.
├── src/
│   ├── index-src.ts        # Entry exports only (side-effect-free)
│   ├── lifecycle.ts        # pluginDidLoad / pluginWillUnload & persistence
│   ├── redux/              # Plugin reducer, actions, selectors
│   └── views/              # React components
├── i18n/
│   ├── en-US.json
│   ├── ja-JP.json
│   ├── ko-KR.json
│   ├── zh-CN.json
│   └── zh-TW.json
├── shims/                  # Local host boundary .d.ts (until @poooi/plugin-api ships)
├── stories/                # Storybook stories
├── tests/                  # Vitest unit & browser tests
├── scripts/
│   └── verify-package.mjs  # Tarball & sandbox lifecycle verification
├── tsdown.config.ts        # (or vite.config.ts with vp pack)
└── package.json
```

---

## 4. Entry Exports & Lifecycle

### 4.1 Entry Module (`src/index-src.ts`)

Keep top-level module evaluation side-effect-free (do not start timers, attach listeners, or write files at import time):

```ts
export { ExampleView as reactClass } from './views'
export { ExampleSettings as settingsClass } from './views/settings' // optional (note plural: settingsClass)
export { reducer } from './redux' // optional; mounted at state.ext[packageName]._
export { pluginDidLoad, pluginWillUnload } from './lifecycle'

// Open as a detached window by default (recommended over windowURL)
export const windowMode = true

// Optional: auto-switch to this plugin tab on matching kcsapi responses (string[] only)
export const switchPluginPath = ['/kcsapi/api_req_map/start', '/kcsapi/api_req_practice/battle']
```

Important host details on exports:

- **`settingsClass` is plural**: older `dev.poi.moe` docs had a `settingClass` typo.
- **`switchPluginPath` must be plain `string[]` on current poi**: `splitPluginModule` (`views/services/plugin-manager/runtime.ts`) classifies an export as Redux record data only if every nested value is serializable. Including an object with a `valid()` function moves the entire `switchPluginPath` array into runtime exports, where `useAutoSwitch` (which reads `plugin.switchPluginPath` from Redux) does not see it.
- **Live exports stay out of Redux (`#2833`)**: poi stores `reactClass`, `settingsClass`, `reducer`, `pluginDidLoad`, `pluginWillUnload`, `handleClick`, and open windows in its runtime registry, not on Redux `state.plugins` records.

### 4.2 Exact Enable / Disable Sequence (`#2833`, `#2834`)

- **Enable (`enablePlugin`)**:
  1. Load entry module (`.js` via cache-busted dynamic `import(fileUrl + '?t=...')`, falling back to `require()`) and optionally re-read `package.json` + `i18n`.
  2. Split serializable data exports (Redux record) from live runtime exports (`splitPluginModule`).
  3. Dispose any prior runtime for this `packageName`.
  4. Create and register the runtime with its `PluginContext`, attach the reducer at `state.ext[packageName]._` if provided, set up any `windowURL` launcher, then await `pluginDidLoad(context)` (each hook is waited on for up to `PLUGIN_HOOK_TIMEOUT_MS` = 3000 ms).
  5. Dispatch the plugin record to Redux, so the relevant tab or settings panel can mount the exported component when displayed.
- **Disable / Unload (`unloadPlugin`)**:
  1. Await `pluginWillUnload(context)` (up to 3000 ms).
  2. Dispose runtime: abort `context.signal`, then await all `onDispose` callbacks in **LIFO order** (each up to 3000 ms), then close plugin windows.
  3. Evict `require.cache` and `Module._pathCache` entries inside the plugin directory.
  4. Clear the plugin reducer (`extendReducer(packageName, undefined)`): `state.ext[packageName]` is reset to `{}` (the slot key itself may remain as an empty object).
  5. Dispatch updated plugin state to Redux (unmounting UI).

### 4.3 Using `PluginContext` (`#2834`)

On poi versions with `#2834`, poi passes a frozen `PluginContext` (`{ packageName, signal, onDispose }`) to `pluginDidLoad` and `pluginWillUnload`:

```ts
import type { PluginContext } from 'views/services/plugin-manager/context'

import { ipc } from 'views/env'

// For hosts with lifecycle context support (#2834).
export const pluginDidLoad = ({ packageName, signal, onDispose }: PluginContext): void => {
  window.addEventListener('game.response', handleBackendEvent, { signal })
  onDispose(subscribeToStore())
  ipc.register(packageName, { ping })
  onDispose(() => ipc.unregisterAll(packageName))
  onDispose(() => stopFileWriter())
}
```

Critical cleanup rules:

- **Timeouts do not cancel background work:** if `pluginWillUnload` or an `onDispose` callback exceeds 3000 ms, poi stops waiting and proceeds, **without** cancelling any still-running promises or disk writes. Your plugin must stop timers/writers cooperatively (checking `signal.aborted` and tearing down in `onDispose` / `pluginWillUnload`) so zero writes occur after unload.
- **Pre-`#2834` compatibility:** older poi versions call `pluginDidLoad()` / `pluginWillUnload()` with no arguments (`context === undefined`). Either guard `context` optionally and keep fallback cleanup in `pluginWillUnload`, or set `poiPlugin.apiVer` so older hosts do not load the new version.

---

## 5. Data, Events, and Host Utilities

### 5.1 Redux Store vs. Game DOM Events

Common slices in the current host's Redux store (these shapes are not a versioned API):

- **`const`**: master game data from `api_start2` (`$ships`, `$shipTypes`, `$equips`, `$equipTypes`, `$mapareas`, `$maps`, `$missions`, `$useitems`, `$shipgraph`).
- **`info`**: admiral/player state (`basic`, `ships`, `fleets`, `equips`, `repairs`, `constructions`, `resources`, `maps`, `quests`, `airbase`, `presets`, `useitems`, `server`).
- **`sortie`**: active sortie state (`combinedFlag`, `sortieStatus`, `escapedPos`).
- **`battle`**: battle simulation result (game APIs evolve; treat defensively).
- **`fcd`** / **`wctf`**: poi FCD data and Who Calls The Fleet database.
- **`config`**: reactive mirror of user configuration.
- **`ext[packageName]._`**: your plugin's own Redux slice (read via `extensionSelectorFactory(packageName)` from `views/utils/selectors`).

Rules for reading and reacting to game data:

1. **Use `useSelector` + memoized selectors in React.** Do not call `window.getStore()` or `config.get()` inside React render; read `state.config` reactively via `useSelector`.
2. **Drive UI state from Redux actions (`@@Response/kcsapi/...`), not `game.response` DOM events.** Updating component state from the DOM event as well as subscribing to Redux can schedule redundant UI work. Reserve `window.addEventListener('game.request' | 'game.response', ..., { signal })` for backend side effects (logging, telemetry/reporting, external sync).
3. **3rd reducer parameter:** during normal dispatch poi passes `(state, action, rootState)` with the pre-dispatch snapshot to plugin reducers; initialization probes can omit the third argument (`#2831` guarantees the root snapshot lock is held cleanly through each reduction). Only import `views/redux/combine-reducers` if a nested sub-reducer actually reads that 3rd `rootState` parameter; otherwise standard `redux` `combineReducers` or RTK `createSlice` is fine.

### 5.2 Host Utilities

- **Config (`import { config } from 'views/env'`):** store plugin settings under `plugin.<id>.*` using `config.get` / `config.set`. Read reactively from Redux `state.config` inside React components.
- **Notifications:**
  - Info bar (preferred import): `import { log, success, warn, error } from 'views/services/alert'`
  - Toast: `window.toast(content, { intent, title, action })`
  - Modal: `window.toggleModal(title, content, footerButtons)`
  - Desktop notification: `window.notify(message)`
- **Inter-Plugin Call (`import { ipc } from 'views/env'` — NOT Electron IPC):**
  - Prefer importing `ipc` from `views/env` (`window.ipc` is marked `@deprecated` in `views/env-parts/ipc.ts`).
  - Register under a unique scope (your `packageName`): `ipc.register(scope, { fn })` and always call `ipc.unregisterAll(scope)` on unload/dispose.
  - Call other plugins defensively (`ipc.access(scope)?.fn?.(...)`); handle a missing scope and follow the registered function’s return type.
- **Local Data Persistence:**
  - Write under `APPDATA_PATH` (`import { APPDATA_PATH } from 'views/env'`, scoped to `<packageName>.json` or `<packageName>/<memberId>.json`).
  - Include a schema `version`, preserve unknown/legacy fields on migration, serialize concurrent writes, handle missing/corrupt files gracefully, and stop all writes on unload.

---

## 6. UI, Windows, Styling, and i18n

- **Prefer `windowMode = true` over `windowURL`:** `windowMode` renders through `PluginWindowWrap` using `ReactDOM.createPortal`, automatically sharing poi's Redux `Provider`, `I18nextProvider`, `ThemeProvider`, `StyleSheetManager` (pointing at the detached window's `<head>`), `BlueprintProvider` (`portalContainer`), and `WindowEnv`.
- **Never hardcode `document.body` or assume global `window` is the plugin window.** Read `useContext(WindowEnv)` (`{ window, mountPoint }`) whenever you need the active window or portal container.
- **Scope your styles:** plugin panels mount inside a host wrapper (`#plugin-name` / `.poi-app-tabpane`); use `styled-components` or prefixed selectors and never mutate global element styles. Follow poi's dark/light theme via Blueprint tokens and CSS variables.
- **Translations (`i18n/`):**
  - *Host behavior:* `readI18nResources` returns `{}` if a locale JSON file is missing (it does not crash poi).
  - *Recommended practice:* ship all 5 poi locales (`en-US`, `ja-JP`, `ko-KR`, `zh-CN`, `zh-TW`) as valid non-empty JSON under `i18n/`. Use `useTranslation(pluginId)` in React and `i18next.getFixedT(null, pluginId)` from `views/env-parts/i18next` outside React.

---

## 7. Build Configuration Templates & Loader Export Constraint

### Critical CJS Named-Export Constraint *(Host requirement)*

poi loads compiled `.js` plugins via Node's ESM dynamic `import()` in `views/services/plugin-manager/lifecycle.ts` and passes the resulting module namespace directly to `splitPluginModule(imported)` **without unwrapping `.default`**.

That means your bundled `index.js` **must emit statically detectable CommonJS named exports** (e.g. `exports.reactClass = ...` or `Object.defineProperty(exports, 'reactClass', ...)` that Node's `cjs-module-lexer` recognizes). If a bundler/minifier hides all exports behind a runtime helper like `__export(exports, { ... })`, dynamic `import()` produces `{ default: { ... } }` with **no top-level named exports**, and poi silently sees none of your exports.

Always verify the built `index.js` by checking `Object.keys(await import(pathToFileURL(entryPath).href))` (see Section 8.1).

### Option A: `tsdown` (`tsdown.config.ts`)

```ts
import { defineConfig } from 'tsdown'

export default defineConfig({
  entry: { index: 'src/index-src.ts' },
  outDir: '.',
  outExtensions: () => ({ js: '.js' }),
  format: ['cjs'],
  deps: {
    neverBundle: [
      // Host singletons (list only what the plugin actually imports)
      'react',
      'react/jsx-runtime',
      'react/jsx-dev-runtime',
      'react-dom',
      'react-dom/client',
      'react-redux',
      '@blueprintjs/core',
      'styled-components',
      'react-i18next',
      'electron',
      // Prefer explicit views/* entries over a broad regex where practical
      /^views\//,
    ],
  },
  dts: false,
  clean: false,
  sourcemap: true,
  treeshake: true,
  minify: true,
  shims: false,
  target: false,
})
```

### Option B: `vite-plus` (`vp pack`, as in `poi-plugin-ship-info`)

```ts
import { defineConfig } from 'vite-plus'

export default defineConfig({
  pack: {
    entry: { index: 'src/index-src.ts' },
    outDir: '.',
    outExtensions: () => ({ js: '.js' }),
    format: ['cjs'],
    deps: {
      alwaysBundle: ['@poi-plugins/shared'], // private workspace packages, if any
      neverBundle: [
        'react',
        'react/jsx-runtime',
        'react/jsx-dev-runtime',
        'react-dom',
        'react-dom/client',
        'react-redux',
        '@blueprintjs/core',
        'styled-components',
        'react-i18next',
        'electron',
        'views/components/etc/window-env',
        'views/create-store',
        'views/env',
        'views/env-parts/i18next',
        'views/utils/selectors',
        // ...other explicitly allowed host views/* modules
      ],
    },
    dts: false,
    clean: false,
    sourcemap: true,
    treeshake: true,
    minify: true,
    shims: false,
    target: false,
  },
})
```

Prefer an **explicit allowlist of `views/*` paths** over `/^views\//` so accidental imports into internal poi modules fail loudly during build/verification.

---

## 8. Testing, Local Debugging, and Publishing

### 8.1 Recommended Automated Checks & Tarball Verification

Adopted from `poi-plugin-ship-info` and `poi-plugin-prophet` *(Recommended author workflow)*:

1. **Strict Type Check (`tsc --noEmit`)**: declare transitional `views/*` boundaries in local `shims/*.d.ts` (until `@poooi/plugin-api` ships) without weakening strictness or hiding errors with `any`.
2. **Standalone Unit Tests (Vitest)**: in `jsdom` tests, map `views/*` imports to virtual empty modules via a test-only Vite resolver plugin and inject deterministic mocks with `vi.mock`.
3. **Storybook & Browser Tests**: cover empty/populated states, dark/light themes, and narrow/wide viewports; enforce **silent console** (`console.warn` / `console.error` fail tests unless explicitly declared).
4. **Tarball Sandbox Smoke Verification (`verify-package.mjs` pattern)**: unpack the real `npm pack` / `pnpm pack` `.tgz` into a temp directory and assert:
   - `package.json`: `name`, `version`, `main === 'index.js'`, `poiPlugin` metadata, all `files` entries present, zero private/`workspace:` references, and zero runtime `dependencies`.
   - `i18n/`: all 5 locale JSON files exist, parse cleanly, and are non-empty.
   - `index.js`: valid JS (`new vm.Script(...)`), no `workspace:` or private-package leaks, every `require('...')` call is a Node builtin, a package-local relative path, or in the **explicit host-external allowlist**, AND **statically detectable CJS named exports** match what Node's `await import(pathToFileURL(entryPath).href)` exposes (so `splitPluginModule` sees `reactClass`, `reducer`, `pluginDidLoad`, `windowMode`, etc. at top level, not buried under `.default`).
   - **Lifecycle smoke in `vm`**: load `index.js` in an isolated `vm` context with a minimal Redux store and temp `APPDATA_PATH`, pass a simulated host `PluginContext` (`{ packageName, signal, onDispose }`), run `pluginDidLoad(context)`, dispatch actions to verify persistence/migrations, run `pluginWillUnload(context)` **followed by host disposal** (abort `signal` + run `onDispose` callbacks LIFO), dispatch again, and assert **zero writes occur after unload**.

### 8.2 Local Development & Live Debugging in poi

1. Build your plugin (`npm run build` / `pnpm run build`).
2. From the poi source checkout, start poi once with an **isolated profile** so test data and Chromium storage do not touch your live profile (both flags must be absolute paths):
   ```sh
   electron . --dev \
     --app-data-dir=/absolute/path/to/test-appdata \
     --user-data-dir=/absolute/path/to/test-userdata
   ```
   Useful CLI flags (`lib/cli.ts`, `lib/env.ts`, Chromium):
   - `--dev` (`-d`): developer debug mode (opens DevTools, enables `dbg`).
   - `--dev-extra gameResponse i18next`: extra debug channels (`gameResponse` logs API packets, `i18next` logs translation lookups).
   - `--safe` (`-s`): disables all plugins on startup.
   - `--app-data-dir=<absolute-path>`: redirects Electron `appData` (poi's `APPDATA_PATH` becomes `<dir>/poi`).
   - `--user-data-dir=<absolute-path>`: isolates Electron/Chromium profile storage (`Local Storage`, cache, cookies).
3. Quit the isolated poi instance. Link your plugin inside the **active profile's** `plugins` directory (for the isolated profile above, `<test-appdata>/poi/plugins`; for the default profile, `<APPDATA_PATH>/plugins`):
   ```sh
   # In your plugin directory
   npm link
   # In <active-APPDATA_PATH>/plugins
   npm link poi-plugin-example
   ```
   (`APPDATA_PATH` defaults to `%AppData%/poi` on Windows, `~/Library/Application Support/poi` on macOS, `~/.config/poi` on Linux.)

   How poi treats linked plugins (`linkedPlugin: true`):
   - Startup auto-update and manual Update skip linked plugins.
   - `safePhysicallyRemove` refuses to delete a real directory containing `.git`, and unlinks symlinks without deleting the target source directory.
   - **Note on "Repair plugins" (`gracefulRepair`)**: repair wipes `plugins/node_modules`, which **removes the symlink** (leaving your source directory intact) and skips reinstalling `linkedPlugin` entries — you will need to re-run `npm link poi-plugin-example` after a repair.
4. Start poi again with the same two profile flags so it discovers the newly linked plugin. After subsequent rebuilds of `index.js`, reload without restarting poi via DevTools:
   ```js
   await window.reloadPlugin('poi-plugin-example')
   ```
   (Note: in Settings → Plugins, the Reload icon only appears when a plugin is in the `broken` state; for a healthy enabled plugin, use `window.reloadPlugin(...)` in DevTools or toggle Disable → Enable.)

### 8.3 Publishing & Release Channels

- **npm registry only (`docs/plugin-installation-design.md`)** *(Host requirement)*: poi's plugin installer accepts only npm registry packages (`poi-plugin-*` or `@scope/poi-plugin-*`) and rejects Git URLs, tarballs, and `npm:` aliases. Do not instruct users to install offline `.tar.gz` archives.
- **Stable release**: publish `x.y.z` under the default `latest` dist-tag (`npm publish`).
- **Beta release**: publish `x.y.z-beta.n` under the `beta` dist-tag (`npm publish --tag beta`); poi checks `beta` when users enable beta plugin checks. Never move `latest` backwards.
- **Compatibility guard**: if a release drops support for older poi versions, populate `poiPlugin.apiVer` with exact published rollback versions before publishing so older poi installations stay on or can roll back to the last compatible version.

---

## 9. Migration Checklist for Legacy Plugins

1. Convert `.es` / JS sources to TypeScript (`src/index-src.ts`) and build `index.js` + `index.js.map` with `tsdown` or `vp pack`, verifying CJS named exports are visible to Node dynamic `import()`.
2. Audit `external` / `neverBundle` against Section 2: keep host singletons and host boundaries external, and bundle stateless utilities (`lodash`, `classnames`, `wanakana`, etc.).
3. Remove runtime `dependencies` from `package.json`, add `"files"`, use plain `string[]` for `switchPluginPath`, and verify `settingsClass` (plural) and `poiPlugin` fields.
4. Migrate overlays to externalized `@blueprintjs/core` (moving off deprecated `views/components/etc/overlay`), replace `react-bootstrap` / `react-fontawesome` / `moment` as views are touched, and replace `window.*` globals (`window.ipc` → `import { ipc } from 'views/env'`, `window.log` → `views/services/alert`).
5. Adopt `PluginContext` (`signal` / `onDispose`) in `pluginDidLoad`, unregister `ipc` scopes on unload, guard optional `context` if supporting pre-`#2834` hosts, and verify zero post-unload writes.
6. Add `tsc --noEmit`, Vitest, Storybook, and a `.tgz` tarball verification script (including `import()` export checks and simulated host `dispose()`) to CI.
