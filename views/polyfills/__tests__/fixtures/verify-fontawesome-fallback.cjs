// Verifies the eager fallback when the runtime refuses to replace
// library.definitions with the lazy proxy.
const path = require('path')

const root = process.cwd()
require(path.join(root, 'babel-hook'))(require(path.join(root, 'babel-register.config')))

const { library } = require('@fortawesome/fontawesome-svg-core')
const React = require('react')
const { renderToStaticMarkup } = require('react-dom/server')

// library.add() still mutates this object, but Reflect.set on the property fails.
Object.defineProperty(library, 'definitions', {
  value: {},
  writable: false,
  configurable: true,
})

require(path.join(root, 'views', 'polyfills', 'react-fontawesome'))

const FontAwesome = require('react-fontawesome')
const packEntries = {
  fas: require.resolve('@fortawesome/free-solid-svg-icons'),
  far: require.resolve('@fortawesome/free-regular-svg-icons'),
  fab: require.resolve('@fortawesome/free-brands-svg-icons'),
}
const packLoaded = (prefix) =>
  Object.prototype.hasOwnProperty.call(require.cache, packEntries[prefix])

process.stdout.write(
  JSON.stringify({
    packsLoaded: {
      fas: packLoaded('fas'),
      far: packLoaded('far'),
      fab: packLoaded('fab'),
    },
    coldIconRenders: renderToStaticMarkup(
      React.createElement(FontAwesome, { name: 'dragon' }),
    ).includes('<svg'),
  }),
)
