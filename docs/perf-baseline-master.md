# Electron performance baseline

This report measures poi at `7a05f5d90133206a98da9eeb0049cd676e56863c`. The startup endpoint is the first observation of all six main panels. Plugin readiness has its own endpoint because the built-in panels can appear while plugins are still loading.

## Reference build

| Property | Observed value |
| --- | --- |
| Host | macOS 27.2.1, arm64, Apple M4, 10 CPU cores, 16 GiB RAM |
| Application runtime | Electron 44.11.5, Node 24.22.3, V8 15.2.124.45-electron.0 |
| Build tools | Node 22.23.2, electron-builder 26.16.1 |
| Application | poi 12.0.1, repository production build, unpacked arm64 macOS application |
| ASAR | 118,639,508 bytes, 30,085 file entries and 4,952 directory entries |

The archive manifest contains the reference commit above. The development, compiled and packaged smoke tests each launched an isolated profile and opened a plugin backed by the host Redux store.

## S1 module loading

These observations come from the main renderer of the packaged build with an empty configuration and no plugins. The counts refer to CommonJS cache entries. They can be reproduced against the same build and fixture without comparing startup times across machines.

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

Five launches on December 5, 2026 used fresh profiles with updates disabled, an offline game page and no plugins. A discarded launch preceded each sample. From process spawn to the first external observation of all six panels, P50 was **1,479.6 ms**, P75 **1,584.1 ms** and P90 **1,705.5 ms**. The harness polled visibility at 100 ms intervals.

| Median per launch | First visible (T0) | After 10 s idle (T1) | After target GC (T2) |
| --- | ---: | ---: | ---: |
| Browser working set, MiB | 222.3 | 229.2 | 229.9 |
| Main renderer working set, MiB | 354.5 | 365.1 | 290.7 |
| GPU working set, MiB | 97.8 | 94.8 | 94.8 |
| Utility working sets combined, MiB | 87.2 | 94.1 | 94.3 |
| Game webview working set, MiB | 137.7 | 137.8 | 136.7 |
| Whole process tree working set, MiB | 995.6 | 921.1 | 846.2 |
| Main renderer JS heap used, MiB | 80.2 | 82.7 | 54.1 |
| Main renderer DOM nodes | 3,683 | 3,686 | 3,451 |
| Main renderer JS event listeners | 505 | 505 | 490 |

The T0 tree total includes a transient Electron Tab PID without a matching live webContents. All five T1 and T2 samples mapped the surviving renderer PIDs. Working sets include shared pages and macOS did not supply private bytes. Each row is the median of its own samples.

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
| Whole process tree working set, MiB | 1,029.2 | 963.0 | 888.5 | 1,024.6 | 1,412.9 | 1,256.5 |
| Main renderer JS heap used, MiB | 88.4 | 93.4 | 66.3 | 99.2 | 103.2 | 65.3 |
| Main renderer DOM nodes | 6,100 | 6,200 | 5,669 | 4,007 | 4,012 | 3,756 |
| Main renderer JS event listeners | 801 | 801 | 786 | 701 | 701 | 644 |

After target GC in S3, the preload-only renderer had a 9.7 MiB JS heap, 16 DOM nodes and 3 JS event listeners. The renderer that imported `views/env` had a 37.7 MiB JS heap, 21 nodes and 8 listeners.

### S4 · API dispatch, persistence and focus

Each of two launches restored the S2 roster, idled for 10 seconds and collected the main renderer heap before applying stress. Each launch dispatched three batches of 12 API responses. The ship roster reached 340 and fell to 260, and the equipment inventory reached 1,400 and fell to 1,000. Each 5.4-second quiet interval produced one observed `_storeCache` write.

| Observation | Run 1 | Run 2 |
| --- | ---: | ---: |
| Dispatch P95, ms | 18.0 | 17.7 |
| JSON serialization per batch, ms | 12.8 / 6.4 / 11.6 | 11.8 / 7.7 / 7.1 |
| Synchronous storage call per batch, ms | 5.2 / 4.5 / 6.3 | 5.7 / 7.8 / 4.9 |
| Long tasks during dispatch and quiet intervals, ms | 160 / 132 / 140 | 160 / 136 / 132 |
| Tree working set at T0 / T1 / T2, MiB | 940.6 / 828.8 / 732.0 | 956.2 / 853.5 / 729.4 |
| Main renderer JS heap after GC, before / after stress, MiB | 66.38 / 67.54 | 66.27 / 67.80 |
| Main renderer JS listener count after GC, before / after stress | 786 / 786 | 786 / 786 |
| Window focus switches / resulting main-window resize events | 10 / 5 | 10 / 5 |

The storage measurement covers the synchronous `localStorage.setItem` call on the renderer thread. Chromium controls subsequent disk persistence. The long-task observer includes the dispatch burst. The post-stress heap grew by 1.16 MiB and 1.53 MiB on the same renderer PID within each run.
