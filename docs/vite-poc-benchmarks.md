# Vite PoC production benchmarks

Candidate: `904efce636853d70d408512f200d1565eaffbe1b` (2026-12-02). The Vite
outputs were rebuilt from this checkout for both Babel modes. All production
packages were produced with `electron-builder --dir` for arm64, Electron
44.11.5, electron-builder 26.16.1, and the repository's builder config. The
benchmark scratch, signed apps, compressed archives, and screenshots were kept
outside the checkout.

Host: macOS 27.2.1, arm64, Node 22.23.2.

## Results

| Mode                 | `app.asar` bytes | `.app` tree bytes | `.app` 7z bytes | Production deps | Dev deps | Cold start median |
| -------------------- | ---------------: | ----------------: | --------------: | --------------: | -------: | ----------------: |
| Master with Babel    |      118,627,163 |       373,891,930 |      93,898,413 |              88 |        0 |        1,619.3 ms |
| Master without Babel |      108,572,030 |       363,836,797 |      92,718,742 |              73 |        0 |        1,492.2 ms |
| Vite with Babel      |      118,401,939 |       373,666,706 |      93,872,958 |              88 |        0 |        1,943.1 ms |
| Vite without Babel   |      108,346,741 |       363,611,508 |      92,688,479 |              73 |        0 |        1,547.5 ms |

The `.app` tree is the actual `electron-builder --dir` bundle; the 7z contains
that `.app` directory, not an installer. Each 7z contained 72 folders and 134
files (206 total entries). For each Babel mode, the master and Vite archive
`dependencies` maps were identical, with no `devDependencies` in any packaged
manifest. Their package counts were 88 with Babel and 73 without Babel.

The 7z size changes are small because the Electron runtime dominates each
bundle: Vite is 25,455 bytes smaller with Babel and 30,263 bytes smaller
without Babel. The corresponding Vite `app.asar` files are 225,224 and 225,289
bytes smaller.

## Cold start method and samples

Each timing is process spawn to `#poi` mounted with the main panels visible.
The five-run sets used the same local Electron 44.11.5 binary and the actual
`app.asar` from each builder output. Every run had a separate working directory
and app-data, user-data, and cache profile. CDP also queried
`@electron/remote.app.getAppPath()` on each run and required it to match that
run's archive path. All four controlled five-run sets passed this check.

The local Electron binary and the signed `.app` are distinct launch paths. The
timings above come from the local Electron binary loading each actual archive;
they are not measurements of LaunchServices starting a `.app` bundle. The
external scratch launcher sets `app.setAppPath()` and maps only
`process.mainModule.require('./lib/...')` to a `createRequire` rooted at that
same archive. It leaves the `app.asar` contents unchanged. For the no-Babel
master control, the staging package's Babel hook calls were removed before
packaging, including the compiled call in `views/env.js`.

| Mode                 | Five launch samples (ms)                    |
| -------------------- | ------------------------------------------- |
| Master with Babel    | 1,723.4; 1,882.5; 1,616.9; 1,619.3; 1,429.3 |
| Master without Babel | 1,380.1; 1,639.4; 1,804.3; 1,492.2; 1,394.0 |
| Vite with Babel      | 2,413.1; 2,681.2; 1,832.7; 1,730.3; 1,943.1 |
| Vite without Babel   | 1,614.0; 1,547.5; 1,369.3; 1,372.3; 1,670.4 |

### Follow-up with 60 randomized launch pairs

The 2026-12-03 run reused both Babel-enabled archives above, the Electron binary,
the controlled launcher and the six-panel visibility check. Each launch had a
fresh process, working directory and application profile. The OS file cache was
retained. The sample size was set before measurement. A random shuffle assigned
30 pairs to each launch order. All 120 launches mounted and reported the expected
archive. The earlier five-run sets were excluded.

Master and Vite took 1,641.6 and 1,676.6 ms respectively by their individual
medians. The median **within-pair** difference (Vite minus master) was +42.4 ms.
Vite was slower in 39 pairs and faster in 21. The exact two-sided sign test gave
p = 0.02734. The distribution-free interval for the median difference was
[+8.1, +85.5] ms (ordered differences 22 and 39 of 60, with 97.27% coverage
for a nominal 95% interval). The two launch orders gave median differences of
+42.3 ms with master first and +42.7 ms with Vite first.

[All 60 pairs in run order (CSV)](vite-poc-paired-launches.csv)

The original Vite build marked every direct production dependency as external.
Counting JS files at the root and under `lib/` and `views/` in these archives gives
303 files (1,347,209 bytes) for master and 67 (1,171,802 bytes) for Vite.
Both archives contain 22,730 JS files under `node_modules/`. These figures
describe archive contents. The benchmark did not trace modules loaded before
mount or compare loose files against ASAR. The 60-pair result therefore covers
host bundling with external dependencies only.

### Selective dependency bundling

Run `npm run build:vite -- --mode bundle-utilities` to build the Babel-enabled
variant in `dist/vite-bundle-utilities`. It bundles five host imports:
`fast-memoize`, `memoize-one`, `polished`, `reduce-reducers` and `semver`.
The default `npm run build:vite` still produces the external-dependency control
in `dist-vite`. Both retain the same runtime manifest so external packages and
plugins can continue to resolve their own imports.

The control and experiment were both built from the same host implementation
at `a828d83d` and packed with `@electron/asar`, using identical dependency trees
extracted from the delivered application and unpacking native `.node` files.
These experimental ASARs used the same packing settings as each other and
differ from the earlier electron-builder archives. The bundled archive was
97,836 bytes larger with the runtime dependencies retained.

All 120 launches in a fresh 60-pair comparison passed the same mount and
archive-path checks. The order was randomized, with 30 pairs in each direction.

| Startup statistic | External control | Five utilities bundled |
| --- | ---: | ---: |
| Median | 1,498.3 ms | 1,497.0 ms |
| P75 (nearest rank) | 1,537.5 ms | 1,562.9 ms |

Within pairs, bundling was faster 27 times and slower 33 times. The median
paired difference (bundled minus external) was +25.8 ms, with an exact
conservative 95% interval of [−27.2, +64.1] ms and two-sided sign-test
p = 0.519. Its P75 was +82.0 ms. The data do not establish a speedup or a
slowdown from bundling this set of utilities.

In one separate diagnostic launch per build, the main renderer's CommonJS
cache at the six-panel visibility check contained 3,423 dependency paths for
the control and 3,413 for the bundled build. The semver count stayed at 45 in
both. These counts cover cached renderer modules and do not measure physical
disk reads. The bundled ASAR passed all eight Electron smoke checks and read
and enabled all 18 plugins in the maintained-plugin test profile.

[Startup phase and module profiling follow-up](vite-poc-startup-profile.md) ·
[All 60 utility-bundling pairs in run order (CSV)](vite-poc-utility-launches.csv)

### Raw master failure and control

Without the scratch launcher, the master archive opened `index.html` but did
not mount the UI from an isolated working directory. The renderer error was:

```text
Error: Cannot find module './lib/config'
Require stack:
- electron
```

The separately supplied `extracted-master` diagnostic also reproduced the
original relative-resolution failure as a second `electron-log` registration:

```text
Error: Attempted to register a second handler for '__ELECTRON_LOG__'
```

The control launcher resolves those relative `./lib/...` requests from the
archive being measured. It does not modify the packaged app code. The first
master no-Babel package additionally failed because its `views/env.js` still
called the removed `../babel-hook`; the temporary `remove-babel.mjs` control
script was updated to remove that compiled call, then the package was rebuilt,
signed, and measured again. The normal theme startup then registered the CSS
loader before `views/app.js` loaded its CSS imports.

### Reproduce the controlled launches

The temporary launcher used for the controlled set is shown in full below. It
sets isolated profile paths, sets the app path to the measured archive, and
redirects only the relative `./lib/...` calls through a `createRequire` rooted
at that archive:

```js
const { app } = require('electron')
const fs = require('node:fs')
const path = require('node:path')
const { createRequire } = require('node:module')

const asar = path.resolve(process.env.POI_APP_ASAR)
const profile = path.resolve(process.env.POI_BENCH_PROFILE)
for (const key of ['appData', 'userData', 'cache']) {
  const directory = path.join(profile, key)
  fs.mkdirSync(directory, { recursive: true })
  app.setPath(key, directory)
}
app.setAppPath(asar)

const entry = process.mainModule
const fallback = entry.require.bind(entry)
const appRequire = createRequire(path.join(asar, 'index.js'))
entry.require = (id) => (/^\.\/lib\/[\w-]+$/.test(id) ? appRequire(id) : fallback(id))

app.commandLine.appendSwitch('host-resolver-rules', 'MAP * ~NOTFOUND, EXCLUDE 127.0.0.1')
require(path.join(asar, 'index.js'))
```

With the four `--dir` outputs and that launcher under an owner-private scratch
directory, the five-run command set is:

```sh
SCRATCH=/path/to/owner-private-scratch
ELECTRON_BIN=/path/to/electron/dist/Electron.app/Contents/MacOS/Electron
LAUNCHER="$SCRATCH/metrics/asar-launcher.cjs"

for mode in master-with-babel master-no-babel vite-with-babel vite-no-babel; do
  archive="$SCRATCH/out-$mode/mac-arm64/poi.app/Contents/Resources/app.asar"
  cwd="$SCRATCH/launch-cwd/$mode"
  mkdir -p "$cwd"
  node scripts/vite-poc-benchmarks.mjs \
    --runs=5 \
    --electron="$ELECTRON_BIN" \
    --launcher="$LAUNCHER" \
    --app-asar="$archive" \
    --expected-app-path="$archive" \
    --cwd="$cwd" \
    --output="$SCRATCH/metrics/control-$mode"
done
```

Replace the first two paths with the scratch directory containing the four
`out-*` bundles and the local Electron executable. To recapture the visual
controls separately from timing, run:

```sh
for mode in master-with-babel master-no-babel vite-with-babel vite-no-babel; do
  archive="$SCRATCH/out-$mode/mac-arm64/poi.app/Contents/Resources/app.asar"
  cwd="$SCRATCH/launch-cwd/$mode"
  for visual in positive negative; do
    node scripts/vite-poc-benchmarks.mjs \
      --runs=1 \
      --electron="$ELECTRON_BIN" \
      --launcher="$LAUNCHER" \
      --app-asar="$archive" \
      --expected-app-path="$archive" \
      --cwd="$cwd" \
      --visual="$visual" \
      --screenshot="$SCRATCH/metrics/$mode-svg-$visual.png" \
      --output="$SCRATCH/metrics/visual-$mode-$visual"
  done
done
```

The no-Babel master stage must first remove the hook calls from `index.js`,
`index.html`, `assets/js/plugin-preload.js`, and compiled `views/env.js`, then be
packaged and signed again. The benchmark command itself never edits the archive.

## Package integrity

All four arm64 `.app` outputs were signed locally with an ad-hoc signature and
passed `codesign --verify --deep --strict`. Each final bundle contains
`Contents/Resources/app.asar.unpacked/node_modules/electron-drag-click/build/Release/electron_drag_click.node`.
The native file is a Mach-O arm64 bundle, SHA256
`066647dcf44f49409c0702509ee1c20857e5f034826e0768ab42c04cae3fb306`, matching
the local known-good addon.

The Vite stage was refreshed with `dist-vite` and `dist/vite-no-babel` built
from the candidate before packaging. Their manifests and `node_modules` trees
were preserved, including the native addon. No production build config or
`package.json` was changed for these benchmarks.

The final delivery build includes the subsequent host initialization changes. Its
`app.asar` is 118,402,279 bytes and its macOS arm64 archive is 93,872,904 bytes.
The delivered archive extracted successfully and its application passed
`codesign --verify --deep --strict`. The SHA256 of `dist/vite-poc-macos-arm64/poi.app.7z`
is `9a53612d88af8f48cb4307aa92f906f24c04aaa4a10c143aa3ef7bb8d6db4302`.
The four-way table above uses the benchmark revision named at the top of this report.

## Vibrant SVG visual check

The positive case loads `assets/css/blueprint-vibrant.css` and verifies the
computed backdrop filter points to the packaged SVG's `#blur` filter. The
negative case overrides that filter to `none`. Each screenshot was captured
separately from the timing set using CDP `Page.captureScreenshot`; both cases
were captured for all four modes. The Vite screenshots show the same vibrant
filter asset loading from `app.asar` in both Babel modes. The offline
`play.games.dmm.com` webview error is visible behind the fixture; it does not
affect the mounted app panels or the SVG filter check.

Screenshot files in the owner-specific scratch directory:

- `master-with-babel-svg-positive.png`, `master-with-babel-svg-negative.png`
- `master-no-babel-svg-positive.png`, `master-no-babel-svg-negative.png`
- `vite-with-babel-svg-positive.png`, `vite-with-babel-svg-negative.png`
- `vite-no-babel-svg-positive.png`, `vite-no-babel-svg-negative.png`

The report graphic is [vite-poc-vibrant.png](vite-poc-vibrant.png):

![Vibrant SVG filter comparison](vite-poc-vibrant.png)

## Static compatibility audit

The AST audit parsed 396 master-source files and 396 Vite-source files with no
parse errors. It found no decorator, do-expression, bind-expression,
throw-expression, export-default-from, or `function.sent` syntax.

The candidate has three `__dirname` expressions: `app.ts`, `lib/constant.ts`,
and `lib/env.ts`. `lib/module-path.ts` resolves its root with
`require.resolve('lodash/package.json')`; it has no `__dirname`. There are no
`__dirname` hits under `views/`. The Vite renderer constant gets `ROOT` from
`remote.getGlobal('ROOT')`; the three remaining main/lib expressions preserve
their existing directory semantics in the Vite output.
