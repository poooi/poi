// Electron's CLI imports this file and can leave its own bootstrap as the CommonJS main module.
if (process.defaultApp && process.mainModule?.filename === 'electron') {
  process.mainModule = module
}

try {
  require('./lib/cli')
} catch (_e) {
  require('./babel-hook')(require('./babel-register.config'))
  require('./lib/cli')
} finally {
  require('./app')
}
