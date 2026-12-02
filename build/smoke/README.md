# Electron smoke suite

`run.mjs` launches poi through Electron's normal app entry, connects to the main renderer over
CDP, and removes its temporary profile on exit. It creates two local fixture plugins in that
profile; no installed plugins, game login, or user configuration are used. `ELECTRON_RUN_AS_NODE`
is cleared for the child process.

The suite checks the mounted overview panels, the host Redux store and a plugin reducer installed
by poi's plugin lifecycle, React and `views/*` plugin APIs, theme and Blueprint stylesheets, the
live `<webview>` and its isolated preload bridge, a plugin-owned detached window with
`plugin-preload.js`, and contained plugin load errors. The Vite fixture starts through a native ESM entry with a conflicting local React package.
It checks that static React and JSX-runtime imports share the host instances with its CommonJS module.
The guest webview is navigated to a local
`data:` page after attachment, so the test does not need a game server or external network access.
Electron runs with its default security and rendering flags. The harness isolates user data in a
temporary profile and limits host name resolution to loopback.

## Run

Build the standard production app first, then run the suite against an app directory that includes
the Babel bootstrap and packaged `node_modules`:

```sh
node build/smoke/run.mjs --candidate master --app-root /path/to/master-stage
```

Build and exercise the Vite candidate. Use the real package stage, including its `node_modules`,
for packaging verification. The repository `dist-vite` build is also supported when run from the
repository checkout:

```sh
npm run build:vite
node build/smoke/run.mjs --candidate vite --app-root /path/to/vite-package-stage
# A packaged build may point directly at Resources/app.asar:
node build/smoke/run.mjs --candidate vite --app-root /path/to/poi.app/Contents/Resources/app.asar
# Or: npm run test:smoke:compiled
```

The runner starts an `.asar` candidate through Electron itself. Fixture host dependencies are
resolved inside the Electron process from that candidate, so the Node process running the harness
does not need to open the archive.

Run the development smoke suite with `npm run test:smoke:dev`. It starts and closes its own Vite server by default. The runner
uses the repository's normal Electron `index.js`/`app.ts` main entry and passes `--dev`. It provides
the Vite server URL through `POI_VITE_DEV_SERVER`; Electron still loads the separate
`file://.../build/vite-poc-dev.html` page, while that page loads the Vite client and renderer from
the loopback server. The runner selects that file page in CDP and checks `window.isMain`, the
Vite-injected `app.css` style, and computed CSS effects on the app and theme tokens. Production
runs verify the local theme and Blueprint stylesheet links.

```sh
# With the Vite dev server running at the required port:
POI_SMOKE_RENDERER_URL=http://127.0.0.1:5175 npm run test:smoke:dev
```

The `dev:hmr` command also launches Electron. For the smoke runner, use its existing Vite server
or start Vite by itself with `npx vite --config build/vite-poc-dev.config.mjs --host 127.0.0.1
--port 5175 --strictPort`. `--renderer-url` may be omitted when `POI_SMOKE_RENDERER_URL` is set in
the environment.

`--timeout-ms N` changes the startup and CDP timeout. `--keep-profile` preserves the generated
profile and fixture plugins for diagnosis. Otherwise, all generated data is removed on exit.

For a compiled master baseline, run `npm run test:smoke:master` after producing an
`app_compiled` master stage, or supply its archive path with the direct Node invocation above.
The final JSON report includes the selected page URL, the eight checks and their failures.
