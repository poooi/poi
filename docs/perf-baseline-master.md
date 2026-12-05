# Electron performance baseline

This baseline records the modules poi loads, which processes own its memory, and what the main renderer retains after game updates at `7a05f5d90133206a98da9eeb0049cd676e56863c`. Fixed-fixture module observations can be checked on the same build. The memory and timing snapshots below are specific to the recorded environment. Later optimization work is tracked in [#2797](https://github.com/poooi/poi/issues/2797).

Five empty-profile launches loaded the same 3,422 third-party CommonJS entries by the time all six panels appeared, including Babel Core and three FontAwesome packages. With plugins enabled, the portal shared the main renderer process. The two standalone plugin renderers retained 9.7 MiB and 37.7 MiB of JavaScript heap after garbage collection, depending on whether the page loaded `views/env`.

In each of two roster stress runs, the main renderer retained 786 event listeners before and after 36 game API responses. Its post-GC heap grew by 1.16 MiB and 1.53 MiB respectively. Each burst produced one observed storage write after it settled. Every return to the main window triggered a resize event.

## Reference build

| Property | Observed value |
| --- | --- |
| Host | macOS 27.2.1 (Darwin 27.2.0), arm64, Apple M4, 10 CPU cores, 16 GiB RAM |
| Application runtime | Electron 44.11.5, Node 24.22.3, V8 15.2.124.45-electron.0 |
| Build tools | Node 22.23.2, electron-builder 26.16.1 |
| Application | poi 12.0.1, repository production build, unpacked arm64 macOS application |
| ASAR | 118,639,508 bytes, 30,085 file entries and 4,952 directory entries |

The host was busy. Batches that sampled system load flagged it above the harness threshold of 7.5 on this ten-core machine. Earlier roster and plugin batches predate that sampler. Treat the latency and memory figures as observations under these conditions. Compare builds in one batch on one machine.

The archive manifest contains the reference commit above. Two S1 control pairs used the same package with separate stable profiles for the baseline and candidate. All four launches started with an empty store cache and reported identical archive sizes and file counts. The development, compiled and packaged smoke tests each launched an isolated profile and opened a plugin backed by the host Redux store.

## S1 module loading

These observations come from the main renderer of the packaged build with an empty configuration and no plugins. The counts refer to CommonJS cache entries at the first observation of all six main panels. Plugin readiness has a separate endpoint because the panels can appear while plugins are still loading.

| Module or group | Observed in the main renderer |
| --- | --- |
| `@babel/core` | Loaded |
| `react-bootstrap` | Loaded |
| `@blueprintjs/icons` path modules | 1,412 |
| `@blueprintjs/icons` generated component modules | 705 |
| FontAwesome free solid, regular and brands packages | All three loaded |

All five S1 samples had 276 cache entries outside `node_modules` and 3,422 inside it at first visibility.

## Packaged macOS arm64 measurements

### S1 · Empty profile

Five fresh-profile launches followed one discarded startup. Updates were disabled and the game page was offline. No plugins were installed. From process spawn to the first external observation of all six panels, P50 was **1,804.9 ms**, P75 **1,830.5 ms** and P90 **1,841.7 ms**. The harness polled visibility at 100 ms intervals.

| Median per launch | After first visibility (T0) | After 10 s idle (T1) | After target GC (T2) |
| --- | ---: | ---: | ---: |
| Browser working set, MiB | 224.8 | 233.6 | 234.3 |
| Main renderer working set, MiB | 353.2 | 365.9 | 291.9 |
| GPU working set, MiB | 94.5 | 94.7 | 94.7 |
| Utility working sets combined, MiB | 47.1 | 94.0 | 94.2 |
| Game webview working set, MiB | — | 137.8 | 137.9 |
| Whole process tree working set, MiB | 723.2 | 925.7 | 852.8 |
| Main renderer JS heap used, MiB | 80.1 | 82.9 | 54.0 |
| Main renderer DOM nodes | 3,678 | 3,686 | 3,451 |
| Main renderer JS event listeners | 504 | 505 | 490 |

T0 collection starts after the harness observes the six panels. It queries the process tree and renderer targets in sequence, so their values describe a sampling interval. The T0 process-tree samples preceded the game webview’s appearance in the Electron process metrics. Every T1 and T2 sample included its PID. Working sets include shared pages and macOS did not supply private bytes. Each row is the median of its own samples.

### S2 and S3 · Populated roster and plugin windows

S2 restored a 3,026,463-byte synthetic store cache with 1,681 master ship records, 300 player ships and 1,200 equipment items. S3 loaded a modern JavaScript plugin, a legacy JSX `.es` plugin, a portal and two standalone plugins. Each scenario used one discarded startup followed by three fresh-profile launches.

| Endpoint from spawn | P50, ms | P75, ms | P90, ms |
| --- | ---: | ---: | ---: |
| S2 six panels visible | 1,531.6 | 1,653.1 | 1,653.1 |
| S3 six panels visible | 1,735.9 | 1,979.8 | 1,979.8 |
| S3 all five plugin markers observed | 2,832.6 | 3,214.5 | 3,214.5 |

The upper percentiles both select the largest of three observations. In S3 the idle interval started after all plugin markers appeared. The portal rendered into a second document in the main renderer PID. The two `windowURL` pages each had their own renderer PID by T1.

| Median per launch | S2 T0 | S2 T1 | S2 T2 | S3 T0 | S3 T1 | S3 T2 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Browser working set, MiB | 241.3 | 241.4 | 241.6 | 228.1 | 237.9 | 239.9 |
| Main renderer working set, MiB | 387.2 | 393.7 | 320.0 | 373.0 | 381.1 | 310.5 |
| GPU working set, MiB | 101.6 | 97.6 | 97.5 | 98.9 | 93.8 | 93.8 |
| Utility working sets combined, MiB | 50.5 | 94.8 | 95.0 | 90.7 | 94.5 | 94.5 |
| Game webview working set, MiB | 137.7 | 137.7 | 136.5 | 137.8 | 137.8 | 136.5 |
| Preload-only plugin working set, MiB | — | — | — | — | 164.3 | 155.2 |
| Plugin loading `views/env` working set, MiB | — | — | — | — | 302.9 | 226.1 |
| Unattributed Tab working set, MiB | 99.7 | 0 | 0 | 99.2 | 0 | 0 |
| Whole process tree working set, MiB | 1,029.2 | 963.0 | 888.5 | 1,024.6 | 1,412.9 | 1,256.5 |
| Main renderer JS heap used, MiB | 88.4 | 93.4 | 66.3 | 99.2 | 103.2 | 65.3 |
| Main renderer DOM nodes | 6,100 | 6,200 | 5,669 | 4,007 | 4,012 | 3,756 |
| Main renderer JS event listeners | 801 | 801 | 786 | 701 | 701 | 644 |

The whole-tree totals include any transient Tab that Electron reported before its webContents could be mapped. Those processes had disappeared by T1.

After target GC in S3, the preload-only renderer had a 9.7 MiB JS heap, 16 DOM nodes and 3 JS event listeners. The renderer that imported `views/env` had a 37.7 MiB JS heap, 21 nodes and 8 listeners.

Two additional S3 launches reused the same application profile after a discarded warm-up. All 12 plugin files retained their modification times. Both launches loaded `@babel/core`, and the baseline produced zero Babel transform-cache files. In two diagnostic warm launches, the legacy plugin's Babel transform count was zero at first visibility and one by the time all five plugin markers appeared in each launch. The main renderer reported no active Node compile-cache directory. Chromium produced four code-cache files. The reference build has no persistent Babel transform cache or active Node compile cache. The positive hit checks for those caches belong to the implementations tracked in #2797.

### S4 · API dispatch, persistence and focus

Each of two launches restored the S2 roster, idled for 10 seconds and collected the main renderer heap before applying stress. Each launch dispatched three batches of 12 API responses. The ship roster reached 340 and fell to 260, and the equipment inventory reached 1,400 and fell to 1,000. Each 5.4-second quiet interval produced one observed `_storeCache` write.

| Observation | Run 1 | Run 2 |
| --- | ---: | ---: |
| Tree working set at T0 / T1 / T2, MiB | 940.6 / 828.8 / 732.0 | 956.2 / 853.5 / 729.4 |
| Main renderer JS heap after GC, before / after stress, MiB | 66.38 / 67.54 | 66.27 / 67.80 |
| Main renderer JS listener count after GC, before / after stress | 786 / 786 | 786 / 786 |
| Window focus switches / resulting main-window resize events | 10 / 5 | 10 / 5 |
| Dispatch P95, ms | 18.0 | 17.7 |
| JSON serialization per batch, ms | 12.8 / 6.4 / 11.6 | 11.8 / 7.7 / 7.1 |
| Synchronous storage call per batch, ms | 5.2 / 4.5 / 6.3 | 5.7 / 7.8 / 4.9 |
| Long tasks during dispatch and quiet intervals, ms | 160 / 132 / 140 | 160 / 136 / 132 |

The storage measurement covers the synchronous `localStorage.setItem` call on the renderer thread. Chromium controls subsequent disk persistence. The long-task observer includes the dispatch burst. The post-stress heap grew by 1.16 MiB and 1.53 MiB on the same renderer PID within each run.

In a separate focus-only run, all five returns to the main window triggered a synchronous resize event followed by a write to the custom stylesheet link. The median resize dispatch took 6.1 ms. From its return to the final stylesheet update in the theme handler, the median interval was 0.1 ms.

### Compiled A/A control

Ten S1 pairs compared two directories containing the same reference build, using fresh profiles. Each build ran first in five pairs. The median within-pair difference from spawn to six panels was **+20.0 ms (+0.96%)**. The conservative 95% interval spanned **−269.1 to +159.9 ms**. Five differences were positive and five negative (two-sided sign test, p = 1.0). The main renderer’s post-GC JS heap was higher in the candidate directory in all ten pairs. Its median paired difference was +0.13 MiB (+0.25%), with a conservative 95% interval of +0.037 to +0.206 MiB and a two-sided sign-test p of 0.00195. The application code was identical. The source of this directional difference is unresolved. Differences of this size require another control before attribution.

### Startup attribution

For each scenario, a diagnostic launcher opened the reference ASAR in Electron 44.11.5 after one discarded startup. It installed a main-process probe before the application entry and a frame preload before the document scripts. The renderer froze its counters when all six panels appeared. Each cell below is one instrumented observation in milliseconds, with its share of that run's spawn-to-visible time in parentheses.

| Stage | S1 | S2 | S3 | S4 |
| --- | ---: | ---: | ---: | ---: |
| Spawn to renderer preload | 758 (43%) | 858 (45%) | 861 (46%) | 800 (44%) |
| Preload to first `views/env` require | 101 (6%) | 114 (6%) | 105 (6%) | 88 (5%) |
| `views/env` | 460 (26%) | 503 (27%) | 472 (25%) | 502 (28%) |
| `views/app` | 117 (7%) | 111 (6%) | 117 (6%) | 119 (7%) |
| `views/services` | 10 (1%) | 10 (1%) | 11 (1%) | 8 (<1%) |
| Services loaded to six visible panels | 288 (17%) | 285 (15%) | 303 (16%) | 299 (16%) |

The S1 `views/env` require included 200 ms in `./polyfills/blueprint-measurement`, including 199 ms in `@blueprintjs/core`. The raw records rank the 20 slowest requires by inclusive duration. Nested require times overlap.

| Main renderer work up to six panels | S1 | S2 | S3 | S4 |
| --- | ---: | ---: | ---: | ---: |
| Synchronous IPC, calls / ms | 737 / 64.1 | 832 / 67.7 | 745 / 60.8 | 991 / 73.7 |
| `remote.getGlobal`, calls / ms | 12 / 2.7 | 60 / 13.7 | 12 / 2.2 | 60 / 11.1 |
| Config clone, ms | 33.3 | 31.1 | 32.7 | 42.1 |
| Constants clone, ms | 8.9 | 7.3 | 7.8 | 7.0 |
| Wrapped synchronous FS operations, calls / ms | 16,000 / 50.9 | 15,992 / 67.2 | 16,000 / 58.1 | 16,053 / 59.1 |
| `_storeCache` read, ms | 0.14 | 7.63 | 0.14 | 7.30 |
| Populated `_storeCache` parse, ms | — | 6.07 | — | 5.98 |

Each renderer made one observed store read. S2 and S4 each parsed the populated cache once. Clone times include synchronous remote calls, and FS hooks count nested JavaScript API calls. The rows therefore describe overlapping work.

## Reproducing the measurements

Use the repository's Node version and install dependencies with `npm ci`. Build a compiled app with `npx gulp build`. For a packaged run, also build an unpacked distribution with `npx electron-builder --dir --config electron-builder.config.js` and point `POI_PACKAGED_BIN` at its runnable executable. Use an unlocked graphical session for S4.

```sh
node scripts/perf-baseline.mjs --target=packaged --scenario=all --runs=3
node scripts/perf-baseline.mjs --target=packaged --scenario=S3 --cache=warm --runs=3
node scripts/perf-baseline.mjs --target=packaged --scenario=S2 --mode=profile --runs=1
node scripts/perf-baseline.mjs --baseline=compiled:build-a/app_compiled \
  --candidate=compiled:build-b/app_compiled --scenario=S1 --pairs=10
```

The report combines measurements taken as the harness was developed. Earlier records can omit later fields such as per-target snapshot intervals. The runtime and application revision above apply throughout.

The default output is a new temporary directory. `visible.csv` contains the observations from spawn to first visibility. `runs.json` contains individual process and target samples, and `summary.json` includes percentiles and paired statistics. Use comparable builds in the same batch to assess a change. The absolute times above describe this reference machine.
