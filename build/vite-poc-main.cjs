// Electron 44's synthetic entry is named "electron" and resolves relative
// requests from the working directory. @electron/remote uses its require()
// to service existing plugins and renderer calls such as './lib/config'.
const entry = process.mainModule
if (entry?.id === 'electron') {
  const originalRequire = entry.require.bind(entry)
  entry.require = (id) => (/^\.\/lib\/[\w-]+$/.test(id) ? require(id) : originalRequire(id))
}

require('./lib/cli')
require('./app')
