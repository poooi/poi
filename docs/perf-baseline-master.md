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
