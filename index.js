// Electron's CLI imports this file and can leave its own bootstrap as the CommonJS main module.
if (process.defaultApp && process.mainModule?.filename === 'electron') {
  process.mainModule = module
}

try {
  // Probe for the compiled entry instead of treating any startup exception as
  // "the source hook is missing". A runtime error in lib/cli must not install
  // Babel and execute the entry a second time.
  if (!require('fs').existsSync(require('path').join(__dirname, 'lib', 'cli.js'))) {
    require('./babel-hook')(require('./babel-register.config'))
  }
  require('./lib/cli')
} finally {
  require('./app')
}
