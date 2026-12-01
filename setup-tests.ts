import path from 'node:path'

process.env.FORCE_COLOR = '1'

// to make path related results consistent across different OS
const rootDir = import.meta.dirname
global.ROOT = rootDir
global.EXROOT = path.join(rootDir, 'exroot')
// only has to be a valid path: tests that read from it stub the file access
global.APPDATA_PATH = path.join(rootDir, 'appdata')
