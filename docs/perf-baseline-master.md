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
