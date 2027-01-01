import type CSON from 'cson'

// CSON is a Node-only format and its parser pulls in CoffeeScript. It is kept
// off the renderer startup path: compiled hosts read the generated
// questgoal2.json, and source development / quest tracking load it on demand.
let loaded: typeof CSON | undefined

export function loadCSON(): typeof CSON {
  if (loaded) return loaded
  const cson: typeof CSON = require('cson')
  loaded = cson
  return cson
}
