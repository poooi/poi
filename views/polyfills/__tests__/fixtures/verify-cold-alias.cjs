// One clean process per (mode, scenario) so the first alias lookup is genuinely
// cold. MODE=lazy exercises poi's polyfill; MODE=eager reproduces the original
// full-pack library used as the baseline.
const path = require('path')

const root = process.cwd()
const mode = process.env.MODE
const scenario = process.env.SCENARIO

if (mode === 'lazy') {
  require(path.join(root, 'babel-hook'))(require(path.join(root, 'babel-register.config')))
  require(path.join(root, 'views', 'polyfills', 'react-fontawesome'))
} else {
  const core = require('@fortawesome/fontawesome-svg-core')
  core.library.add(require('@fortawesome/free-solid-svg-icons').fas)
  require('@skagami/react-fontawesome/inject')
}

const { library } = require('@fortawesome/fontawesome-svg-core')
const { FontAwesomeIcon } = require('@fortawesome/react-fontawesome')
const React = require('react')
const { renderToStaticMarkup } = require('react-dom/server')
const FontAwesome = require('react-fontawesome')

// Plugin registration happens before the cold alias lookup in lazy mode.
library.add({
  prefix: 'fas',
  iconName: 'coffee',
  icon: [640, 512, [], 'f0f4', 'M0 0h640v512H0z'],
})

const htmlOf = (value) => {
  if (typeof value === 'string') return value
  if (Array.isArray(value)) return value.join('')
  return String(value)
}
const dataIcon = (html) => /data-icon="([^"]+)"/.exec(html)?.[1] ?? null
const pathData = (html) => /\sd="([^"]+)"/.exec(html)?.[1] ?? null

const custom = {
  prefix: 'fas',
  iconName: 'custom-probe',
  icon: [512, 512, [], 'ffff', 'M0 0h512v512H0z'],
}

const run = {
  find() {
    const definition = require('@fortawesome/fontawesome-svg-core').findIconDefinition({
      prefix: 'fas',
      iconName: 'automobile',
    })
    return { iconName: definition?.iconName ?? null }
  },
  icon() {
    const html = htmlOf(
      require('@fortawesome/fontawesome-svg-core').icon({
        prefix: 'fas',
        iconName: 'automobile',
      }).html,
    )
    return { dataIcon: dataIcon(html), path: pathData(html) }
  },
  official() {
    const html = renderToStaticMarkup(
      React.createElement(FontAwesomeIcon, { icon: ['fas', 'automobile'] }),
    )
    return { dataIcon: dataIcon(html), path: pathData(html) }
  },
  legacy() {
    const html = renderToStaticMarkup(React.createElement(FontAwesome, { name: 'automobile' }))
    return { dataIcon: dataIcon(html), path: pathData(html) }
  },
  mask() {
    const html = htmlOf(
      require('@fortawesome/fontawesome-svg-core').icon(
        { prefix: 'fas', iconName: 'automobile' },
        { mask: { prefix: 'fas', iconName: 'circle' } },
      ).html,
    )
    return { dataIcon: dataIcon(html), path: pathData(html), mask: html.includes('<mask') }
  },
  custom() {
    const html = htmlOf(require('@fortawesome/fontawesome-svg-core').icon(custom).html)
    return { dataIcon: dataIcon(html), path: pathData(html) }
  },
  officialCustom() {
    const html = renderToStaticMarkup(React.createElement(FontAwesomeIcon, { icon: custom }))
    return { dataIcon: dataIcon(html), path: pathData(html) }
  },
}

process.stdout.write(JSON.stringify(run[scenario]()))
