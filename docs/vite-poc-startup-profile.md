# Electron startup profile

## Why bundling five utilities barely changed startup

The renderer spent a median of 3.49 ms inside synchronous CommonJS requests for
the five utilities with dependencies external, and 0.20 ms with them bundled.
The main process spent 2.46 ms in both builds. The main process still requested
semver through electron-updater. In the renderer, Babel itself imports semver,
and external packages including npm-package-arg still request it. Embedding the
host's semver import does not remove those paths. Code embedded in host chunks
also still has to execute, so the 3.29 ms difference in require time is not a
prediction of an equal end-to-end saving.

For scale, loading the renderer environment took 428 ms with external utilities
and 422 ms with them bundled. The inclusive Blueprint core loads took 208 and
198 ms, respectively. Its icon package alone accounted for 159 and 156 ms.
These nested wall times must not be added together. The uninstrumented 60-pair
test put the median end-to-end change in a conservative 95% interval spanning
−27 to +64 ms. A change on the scale of the five imports fits inside that
uncertainty. [Paired startup benchmark](vite-poc-benchmarks.md#selective-dependency-bundling)

## Does ASAR remove the cost of many small modules?

Electron 44.11.5's local fs.readFileSync wrapper dispatches packed files to
readFileFromArchiveSync. Reading semver/package.json from the external control
with Electron's Node runtime issued a 1,350-byte synchronous read at archive
offset 112,055,855. Separately, a macOS mincore snapshot during the experiment
reported all 7,314 pages of the external ASAR and all 7,320 pages of the utility
ASAR resident (16 KiB per page). Building and repeatedly launching the archives
warms the OS cache. This snapshot describes that moment and says nothing about
first use after a reboot. A read at an archive offset can be served from cache.

To test whether module count still matters with that cache, the experiment
changed only the two generated Blueprint path indexes (16 px and 20 px) in a
temporary copy of the external Vite build. Each index and its relative JS
imports were bundled to one CommonJS file with esbuild, with tslib external.
The original leaf files remained installed. All 705 named exports and their
path values matched at each size. The same experiment ran on extracted
directories and packed ASARs. Each of eight blocks included all four conditions
with launch position balanced.

| Layout | Original icon path load | Merged icon path load | Median within-block saving |
| --- | ---: | ---: | ---: |
| ASAR | 54.8 ms | 17.4 ms | 35.6 ms |
| Extracted directory | 95.1 ms | 25.3 ms | 68.2 ms |

Both layouts improved **in all eight blocks** on the timed require('./allPaths')
call. At six-panel visibility the renderer had 1,412 generated path modules in
its CJS cache in the originals and two in the merged variants. Within that call
the original ASAR made 1,444 observable fs.readSync calls (1.98 ms in total);
the merged ASAR made 34 (0.26 ms). This timer covers only the JS-visible read
operation. The inclusive module timer also covers resolution, other filesystem
operations, compilation, module initialization and the probe itself. The
experiment does not separate those remaining costs. Bundling also changes the
generated JS, so the comparison measures the combined effect of consolidating
and executing these modules. The diagnostic timing applies to this synchronous
startup stage; it does not establish an end-to-end release speedup.

## Original master and Vite archives

A separate probe timed only the main entry points and watched the six panel
bounds using a DOM observer. Avoiding a cache enumeration on every nested
import matters here because the unbundled host makes many more require calls.
Eight paired launches used the original two Babel-enabled archives from the
60-pair migration benchmark.

| Renderer stage | Master median | Vite median | Median paired change (Vite minus master) |
| --- | ---: | ---: | ---: |
| Synchronous views/env load | 401.7 ms | 448.7 ms | +39.7 ms |
| Synchronous views/app load | 123.0 ms | 102.2 ms | −19.5 ms |

Those two directions held in every pair. After the services entry returned,
the renderer cache contained 266 host paths and 3,411 dependency paths on
master, versus 31 host paths and 3,410 dependency paths on Vite. In both builds,
45 semver paths were already cached when Babel core finished loading, before
the host's plugin manager started. Module consolidation helped the app entry;
environment initialization and the external dependency graph remained costly.
These stage differences alone cannot account exactly for the earlier 42.4 ms
end-to-end estimate. The process launch and post-entry work also vary.

### Isolating the plugin resolver

A four-condition crossover used the same original Vite ASAR, fresh empty plugin
profiles and a lightweight renderer preload. During plugin host installation
the preload could suppress the Node registerHooks registration, restore the
prior Module._load wrapper after installation, or do both. The remaining host
setup, Babel, ASAR contents and panel criterion were identical. The probe verified
each requested bypass. All four conditions mounted in each of eight balanced
blocks. These bypasses are temporary interventions; real plugins rely on the
host to resolve shared instances.

With the CJS wrapper present, suppressing registerHooks shortened views/env by
a paired median of 32.5 ms, faster in 8/8 blocks. Without the CJS wrapper it
saved 27.4 ms, faster in 7/8. Removing the CJS wrapper alone produced no
consistent improvement (4/8 faster with registerHooks present). A separate
counting launch recorded 8,839 resolver calls up to the visibility probe,
including 8,332 during views/env. All 8,839 forwarded the original specifier.
Thus registering the plugin resolver imposes a measurable host startup cost
even when no plugins are installed. The intervention measures the whole
registration effect, including Node's resolution path; it does not attribute
the entire difference to time spent inside the callback body.

[Module profiling samples](vite-poc-module-profile.csv) ·
[Entry timing and hook intervention samples](vite-poc-entry-profile.csv)

## Measurement

Each launch used the same Electron, isolated profile, offline launcher and
six-panel visibility criterion as the original benchmark. A main-process
launcher and renderer preload timed synchronous Module._load calls against
the monotonic process clock. For the five-package comparison, eight pairs ran
with launch order balanced. The package total counts nested matches only once.
For the Blueprint experiment, the fs.readSync counter was active only inside
the path-index load. Loose-file reads can bypass this JS hook. No disk-cold
condition or physical I/O counter was used. Use the uninstrumented runs for
release comparisons and these diagnostic runs for attribution.

## Delaying registration and simplifying resolution

The Vite main renderer now installs a single synchronous Node resolve hook
immediately before resolving the first enabled plugin entry. Discovery reads
metadata without installing it. Detached plugin windows install it in preload
before their own scripts run. CommonJS and native ESM requests use the same
canonical host file URL. This replaces the private Module._load override.
The matcher first checks whole shared package names in a Set and scans for
the subpath boundary when needed. The two canonical plugin directory prefixes
are computed once.

A replay of 7,107 observed main-renderer resolution requests while loading the
18-plugin profile produced the same 752 routing decisions for the old and new
predicates. Under Electron's Node runtime the median time per full replay was
1.24 ms for the previous array and split-based predicates and 0.42 ms with
package matching first. The replay used 12 batches of 80 repetitions per
predicate, balanced their execution order and omitted module resolution and
evaluation. This measures comparison cost only.

In 60 fresh-profile pairs (30 in each launch order), time to the six visible
main panels fell from a median of 1,689.7 ms to 1,621.6 ms. The new build
was faster in 42/60 pairs. The paired median saving was 67.7 ms (conservative
95% interval 27.1 to 115.1 ms; exact two-sided sign-test p = 0.00267).
P75 fell from 1,779.6 ms to 1,701.0 ms. An ESLint run overlapped early pairs;
excluding the first four pairs gave the same paired median saving. The new
resolver is never needed in that empty plugin profile, so this comparison
measures deferred startup work, not savings from faster predicate evaluation.

With all 18 maintained plugins installed, eight further balanced pairs used
fresh copies of the same plugin profile. The endpoint required visible panels
and all 18 plugins read, enabled and free of load errors. Every launch reached
it. The old and new medians were 3,239.3 and 3,211.9 ms respectively. The
new version was faster in 5/8 pairs (median paired saving 92.1 ms); this
sample does not establish a consistent improvement with all plugins enabled.
The two 8-check smoke runs (development and packaged) also exercised a native
ESM plugin with a conflicting local React package, its CommonJS module, a
React subpath and a detached window.

[All 68 pairs with profile and launch order](vite-poc-resolver-launches.csv)
