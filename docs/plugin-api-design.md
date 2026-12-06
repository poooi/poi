# Versioned Plugin API (proposal)

Status: **proposal, for discussion with plugin authors.** Nothing here is implemented
beyond the lifecycle context it builds on. Background: [#2815](https://github.com/poooi/poi/issues/2815).

## 1. Problem

poi has no defined plugin API. A plugin reaches the host through whatever happens to be
reachable:

- **~35 `window` globals** set by `views/env.ts` and `views/env-parts/**`: `getStore`,
  `dispatch`, `config`, `ipc`, `toast`, `notify`, `i18n` helpers, path constants,
  `POI_VERSION`, `$` / `$$`, `_` (lodash), and more.
- **Deep imports of host modules** (`views/utils/selectors`, `views/components/...`,
  `views/env`, `lib/...`), which resolve only because `lib/module-path.ts` puts poi's own
  `node_modules` and root on every plugin's lookup path.
- **The whole Redux store**, including slices whose shape is an implementation detail.
- **`@electron/remote`** and full Node access in the renderer.
- **DOM events** `game.request` / `game.response` (`views/env-parts/data-resolver.ts`).

Consequences:

- Every internal refactor (the `.es` → TypeScript migration, moving reducers to RTK,
  #2816 / #2833) is a potential breaking change for plugins, and nobody can tell which.
  The compatibility shims accumulate (`views/polyfills/module-patches.ts`, the record getters
  in `views/services/plugin-manager/record.ts`).
- Compatibility is declared per **poi version** (`poiPlugin.apiVer` maps a poi version to
  the last plugin version that works with it), so it can only be declared after something
  broke.
- Plugin authors have no types and no documentation of what is safe to use.

## 2. Goals and non-goals

Goals:

- A small, documented, typed surface that poi commits to keeping stable within a major
  version.
- An API version independent of poi's app version, so poi can refactor freely behind it.
- No flag day: every existing plugin keeps working while the API is adopted.

Non-goals:

- Sandboxing or a permission model. Plugins keep full Node access; this is about stability,
  not security.
- Replacing React, Redux or Blueprint as what plugin UIs are built with.

## 3. Proposal

### 3.1 One entry point: the lifecycle context

The change that introduces this document adds `PluginContext`
(`views/services/plugin-manager/context.ts`), passed to `pluginDidLoad(context)` and `pluginWillUnload(context)`, with a `signal` and `onDispose`
that are cleaned up on unload. The API hangs off that context, so everything a plugin
registers is scoped to its lifetime by construction:

```ts
export const pluginDidLoad = ({ api, signal }: PluginContext) => {
  api.game.onResponse('/kcsapi/api_port/port', handlePort, { signal })
  api.store.subscribe(selectFleets, handleFleets, { signal })
}
```

React components get the same object from a hook, `usePluginApi()`, provided by poi around
each plugin's tab, settings panel and window-mode panel.

### 3.2 Surface (first version)

| Area   | API                                                                                                                             | Replaces                                        |
| ------ | ------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| Game   | `game.onRequest(path, fn)`, `game.onResponse(path, fn)`                                                                         | `game.request` / `game.response` DOM events     |
| State  | `store.getState()`, `store.subscribe(selector, fn)`, `selectors.*`                                                              | `window.getStore`, deep `views/utils/selectors` |
| Config | `config.get(key)`, `config.set(key, value)`, `config.onChange(key, fn)`, scoped to `plugin.<id>.*`; read-only `config.poi(key)` | `window.config` with arbitrary paths            |
| i18n   | `i18n.t(key)` in the plugin's namespace, `i18n.language`, `i18n.onChange`                                                       | `window.i18n.*`, `react-i18next` from host      |
| UI     | `ui.toast`, `ui.notify`, `ui.openPluginWindow()`                                                                                | `window.toast`, `window.notify`                 |
| IPC    | `ipc.register(handlers)`, `ipc.access(scope)`                                                                                   | `window.ipc`                                    |
| Meta   | `poi.version`, `poi.apiVersion`, `poi.language`, `poi.isSafeMode`                                                               | `window.POI_VERSION`, `window.language`         |

What the store exposes is the stable part only: `info`, `sortie`, `battle`, `const`,
`fcd`, and the plugin's own `ext` slice. Selector functions are the supported way to read it;
the raw shape is documented but may evolve within a major version only additively.

### 3.3 Versioning

- The API has its own semver, starting at `1.0.0`, published as a types-only package
  (`@poi/plugin-api`) generated from the same source poi uses.
- A plugin declares the range it needs in `package.json`:
  `"poiPlugin": { "apiVersion": "^1.2.0" }`.
- poi loads a plugin only when its range is satisfied, and shows the plugin as
  `incompatible` (the state added in this change) otherwise, with the required version.
- Additions bump the minor version; removals and incompatible changes bump the major. poi
  supports the current major and the previous one, so a breaking API change gives plugin
  authors a full major cycle.
- `poiPlugin.apiVer` keeps working for plugins that don't declare `apiVersion`.

### 3.4 Migration and deprecation

1. **Measure.** In development builds, log (once per plugin and name) every `window` global
   read and every deep `views/*` / `lib/*` import from a plugin path. Run the 27 bundled
   plugins through it to learn the real surface before freezing v1.
2. **Ship v1** covering what step 1 shows the bundled plugins need, plus `usePluginApi()`.
3. **Migrate the bundled plugins** (most are maintained under the poooi organization).
4. **Deprecate**, never remove within a poi major: development builds warn when a plugin
   that declares `apiVersion` still uses a global or deep import the API covers.
5. Only in a later poi major, consider making deep imports opt-in.

## 4. Open questions for plugin authors

1. Which globals and deep imports does your plugin use today that the table above misses?
2. Is `store.subscribe(selector, fn)` enough, or do you need middleware-level access to
   actions (some plugins listen to `@@Response/*` actions in their reducer)?
3. Should plugin reducers keep living under `ext.<packageName>`, or move behind
   `api.store.registerReducer` so poi can type and isolate them?
4. Window plugins (`windowURL`) run in their own renderer. Should they get the same API
   over IPC, or stay out of scope for v1?
5. Is a types-only package enough, or do you want a runtime shim package so a plugin can
   feature-detect the API on older poi versions?

## 5. Relation to the rest of #2815

- #2816 and step 1 (#2833) moved live objects out of Redux and kept compatibility getters on
  the stored records; the API lets those getters be deprecated eventually.
- Step 2 (this change) replaces the status booleans with `state` / `operation`, which gives
  `incompatible` a single meaning that `apiVersion` can reuse.
- Step 3 (this change) adds the lifecycle context the API is built on.
- Step 4 is this document.
