// Exercises the real CJS polyfill: per-icon registrations, lazy pack loading,
// alias lookup, and the legacy react-fontawesome component after inject.
const fs = require('fs')
const path = require('path')

const root = process.cwd()
require(path.join(root, 'babel-hook'))(require(path.join(root, 'babel-register.config')))

require(path.join(root, 'views', 'polyfills', 'react-fontawesome'))

const { findIconDefinition, library } = require('@fortawesome/fontawesome-svg-core')
const { FontAwesomeIcon } = require('@fortawesome/react-fontawesome')
const React = require('react')
const { renderToStaticMarkup } = require('react-dom/server')
const FontAwesome = require('react-fontawesome')

const packEntries = {
  fas: require.resolve('@fortawesome/free-solid-svg-icons'),
  far: require.resolve('@fortawesome/free-regular-svg-icons'),
  fab: require.resolve('@fortawesome/free-brands-svg-icons'),
}

const packLoaded = (prefix) =>
  Object.prototype.hasOwnProperty.call(require.cache, packEntries[prefix])
const rendersSvg = (element) => renderToStaticMarkup(element).includes('<svg')

const legacyIcons = [
  'angle-left',
  'angle-right',
  'ban',
  'bars',
  'bath',
  'calendar',
  'cloud-download',
  'cog',
  'database',
  'dot-circle-o',
  'download',
  'ellipsis-h',
  'file-alt',
  'fill',
  'gamepad',
  'gear',
  'home',
  'inbox',
  'industry',
  'link',
  'lock',
  'pause',
  'plane-departure',
  'play',
  'puzzle-piece',
  'question-circle',
  'refresh',
  'reply',
  'sitemap',
  'spinner',
  'star',
  'tag',
  'television',
  'times',
  'trash',
  'trash-o',
  'user',
  'wrench',
]

const pluginData = JSON.parse(
  fs.readFileSync(path.join(root, 'assets', 'data', 'plugin.json'), 'utf8'),
)
const metadataIcons = Object.values(pluginData)
  .map((plugin) => plugin && plugin.icon)
  .filter((icon) => typeof icon === 'string')
const hostRenders = [...legacyIcons, ...metadataIcons, 'th-large'].every((name) =>
  rendersSvg(React.createElement(FontAwesome, { name })),
)
const packsBeforeCold = {
  fas: packLoaded('fas'),
  far: packLoaded('far'),
  fab: packLoaded('fab'),
}

const pluginCoffee = {
  prefix: 'fas',
  iconName: 'coffee',
  icon: [640, 512, [], 'f0f4', 'M0 0h640v512H0z'],
}
library.add(pluginCoffee)

const dragon = findIconDefinition({ prefix: 'fas', iconName: 'dragon' })
const alias = findIconDefinition({ prefix: 'fas', iconName: 'times' })
const override = findIconDefinition({ prefix: 'fas', iconName: 'coffee' })
const mugSaucer = findIconDefinition({ prefix: 'fas', iconName: 'mug-saucer' })

process.stdout.write(
  JSON.stringify({
    hostRenders,
    packsBeforeCold,
    coldIconFound: Boolean(dragon),
    coldIconRenders:
      rendersSvg(React.createElement(FontAwesomeIcon, { icon: ['fas', 'dragon'] })) &&
      rendersSvg(React.createElement(FontAwesome, { name: 'dragon' })),
    aliasResolved: alias && alias.iconName === 'xmark',
    pluginOverridePreserved: override && override.icon === pluginCoffee.icon,
    nonOverlappingNamePreserved: mugSaucer && mugSaucer.icon !== pluginCoffee.icon,
    fasLoadedAfterCold: packLoaded('fas'),
    farLoadedAfterCold: packLoaded('far'),
    fabLoadedAfterCold: packLoaded('fab'),
  }),
)
