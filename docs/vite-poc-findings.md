# Vite migration PoC findings

[研究总报告](vite-migration-research.md) · [实施路线图](vite-migration-roadmap.md)

## Decision

**Partial Go for opt-in developer use. Hold the production migration and retain plugin Babel.**
Editing a component or stylesheet updated the real main window in place while preserving the
game webview and Redux state. The first React edit exceeded the 200 ms requirement on each
measured run. The full migration therefore misses a stated acceptance criterion. On the tested
Mac, 60 randomized launch pairs gave a median cold-start difference of 42.4 ms slower
for Vite with Babel. The compressed benchmark archive saved 25,455 bytes.

A separate 60-pair experiment bundling five host JS utilities found no measurable
startup benefit over the Vite external-dependency control (median paired difference
+25.8 ms, conservative 95% interval −27.2 to +64.1 ms).

Profiling traced a startup cost to the global plugin resolver. Bypassing its
registration in the same empty-profile Vite ASAR saved a paired median of 32.5 ms
during renderer environment initialization. Delaying registration until the first plugin
entry and sharing one resolver across CJS and ESM improved empty-profile startup over
the eager Vite control by a paired median of 67.7 ms (60 pairs). All 18 maintained
plugins loaded with the new resolver. [Startup attribution](vite-poc-startup-profile.md)

The same eight smoke checks passed on the Babel-enabled master archive (with its documented
launcher control), the Vite dev renderer, the Vite directory build and the Vite archive.
The checks exercise real plugin discovery, a reducer dispatch, singleton identity, stylesheet
loading, a guest preload and a detached plugin window. The maintained-plugin inventory and the
legacy/no-hook experiment are separate from those synthetic checks. The final quiet HMR run measured 531.0, 159.0 and 130.9 ms for React and 24.6, 42.3 and 171.1 ms for CSS.
[Smoke suite](../build/smoke/README.md) · [HMR samples](vite-poc-hmr.md) · [Four packaged builds](vite-poc-benchmarks.md)

## Scope of the comparison

The baseline is poi master at `aaa9eacc` on macOS arm64 with Electron 44.11.5. The spike bundles the main process and renderer with Vite and preserves the synchronous Electron and plugin entry points at their existing paths. Core Redux logic and UI components are unchanged. The working production variant keeps the runtime Babel hook for community plugins.

The measured four-way production candidate was `904efce6`. The delivered app includes the host
changes in `01b833fb`. Its signed arm64 application and archive are in
`dist/vite-poc-macos-arm64/`. The final archive was extracted and the application signature
verified. The final executable again enabled all 18 plugins with Babel, and the final no-Babel
directory build reproduced the same three failures.

## Developer edit baseline

A disposable master checkout used the same Electron version and locally installed dependencies. For each sample an AdmiralPanel edit introduced a new visible label. The timer started immediately before the source write and included shutting down the previous Electron process, relaunching the ordinary master source entry and waiting for the new label to have visible bounds in the renderer. The three edit/restart samples were 5088.4, 4927.1 and 5087.1 ms (median **5087.1 ms**). The initial launch with no preceding shutdown took 8449.3 ms and is excluded. This is a source development measurement, separate from the packaged startup benchmark.

## Module paths on master

There were five executable references to `__dirname` and zero to `__filename` in `app.ts`, `lib/` and `views/` at the baseline. The layout-preserving bundle and explicit host paths cover them as follows.

| Baseline site | Runtime use | Spike behavior |
| --- | --- | --- |
| app.ts | Load the main HTML file | The built app entry and HTML remain in the app root. |
| lib/constant.ts | Locate assets/data/constant.cson | The emitted module remains under lib and the assets tree is copied. |
| lib/env.ts | Set the main-process ROOT global | The emitted module remains under lib, including inside ASAR. |
| lib/module-path.ts | Find host node_modules | Resolve lodash from the installed host dependencies to identify their actual directory. |
| views/env-parts/const.ts | Set the renderer ROOT global | Use the main process's ROOT through Electron remote. |

## Maintained plugins

The inventory covers the full three-year selection of 17 poooi repositories and 18 installable plugins. All 18 loaded in the Vite dev renderer, Vite directory build and macOS packaged application with Babel. Three published legacy entries failed to parse with the hook removed. New Window's guest zoom failed on master as well as the spike. Real UI interactions, settings, endpoints and limitations are recorded per plugin. [Compatibility matrix](vite-poc-plugins.md)

## Babel syntax audit

Parsed all 395 tracked JS, JSX, ES, TS and TSX files under `lib/` and `views/` at `aaa9eacc` with the Babel parser, enabling TypeScript or JSX according to the file extension and the six syntax proposals enabled in the repository's Babel configuration. All 395 parsed. The AST contained zero decorators, do expressions, default-from export specifiers, bind expressions, function.sent meta properties or throw expressions. The three plugin entry failures therefore concern published plugin source. Core syntax does not require those proposal transforms.

## Test environment

The migration plan references `electron_smoke_test_plan.md`, which was absent from the checkout. The spike implements the eight observable checks described by the migration plan and records their actual scope in [the smoke suite](../build/smoke/README.md). The full Vitest run passed 539 of 541 tests. Both failures also reproduced on unmodified master on this arm64 machine in `arm64-translation-warning.spec.ts`. The plugin manager's focused suite passed all 23 tests.

## Vibrant SVG rendering

The macOS ASAR renderer loaded the packaged vibrant stylesheet and rendered a Blueprint dialog over a fixed gradient. CDP captured the window at 1920 × 965. A 922 × 347 crop within the dialog, starting at (499, 309), contained 319,934 pixels. The master and Vite builds retaining Babel matched at every RGB pixel in this crop. Overriding the Vite dialog's backdrop-filter to none changed 318,944 pixels with the same geometry. The comparison therefore detects an actual visible filter effect in this Electron version.

The three crops below show master with the external SVG filter, Vite with the filter and Vite with the filter disabled, in that order.

![Packaged Blueprint dialogs with the three filter settings](vite-poc-vibrant.png)
