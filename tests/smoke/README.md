# Electron smoke tests

Run `npm run test:smoke:dev` from the repository root. For the compiled target, build
`app_compiled` from a commit that includes `--app-data-dir` support using `npx gulp build`,
then run `npm run test:smoke:compiled`. Gulp compiles the Git HEAD snapshot. A compiled
app inside the checkout may resolve dependencies from the root `node_modules`.

For the packaged target, set `POI_PACKAGED_BIN` to the unpacked executable built
from a revision with `--app-data-dir` support and run `npm run test:smoke:packaged`.
On macOS use the executable inside `poi.app/Contents/MacOS/`. On Linux without a
display, run under `xvfb-run -a`.
