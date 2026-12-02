# Vite Dev HMR PoC

## Run

- `npm run dev:hmr` starts the Electron app against the Vite renderer with a fresh temporary
  Electron user-data profile and poi data directory. The profile is removed when the process exits.
- `npm run test:hmr` starts the same app, makes temporary edits to
  `views/components/main/parts/admiral-panel.tsx` and `assets/css/app.css`, measures three real
  edit/update cycles per file with the renderer's `performance.now()` after an 8-second startup
  settle, then restores the edits. It checks the attached `<webview>` element and guest contents ID,
  the Redux store object, and a dispatched Redux layout value after all updates.

Electron's existing `nodeIntegration`, `contextIsolation`, and webview settings are unchanged.
The production Vite configuration is separate from this dev-only setup.

## Measurements

The final file-origin main window loaded the local theme, Bootstrap, Blueprint and icon
stylesheets before the test. A Redux action set the layout width to 917. After three alternating
React and CSS edits, the renderer still held the same Redux store and width, the same webview
element, and the same attached Electron guest (webContents ID 3).

| Run | React edit to DOM, ms | CSS edit to computed style, ms |
| --- | --- | --- |
| After unifying the menu and plugin stores | 885.4, 147.5, 68.8 | 95.7, 87.9, 32.5 |
| Final host bridge | 464.8, 163.8, 110.4 | 129.4, 143.1, 96.3 |
| Repeat during packaging | 350.5, 216.4, 165.4 | 165.0, 93.5, 154.5 |
| Final run after packaging and unit tests ended | 531.0, 159.0, 130.9 | 24.6, 42.3, 171.1 |

**The strict <200 ms target failed for React.** The final run had a React median of
159.0 ms and a CSS median of 42.3 ms. Its first React edit took 531.0 ms. The test prints every sample, checks webview and Redux identity, then returns failure
if *any* sample misses the target. Master source edits followed by restart took 5087.1 ms
at the median. [Baseline method](vite-poc-findings.md)

## Development plugin checks

The dev smoke suite passed all eight checks through the real file-origin main window. A late
plugin manager import now initializes when the DOM is already available. The Vite facade handles
both store import paths, including the one used by the menu and settings. This keeps the normal
plugin lifecycle, host dispatch and UI on the same store. Both the main and detached development
windows install the host module bridge. With Babel, all 18 maintained distributions loaded in
development, including the ESM Server plugin. [Per-plugin observations](vite-poc-plugins.md)
