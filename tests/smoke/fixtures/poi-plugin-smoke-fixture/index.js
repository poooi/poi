const React = require('react')
const { useSelector } = require('react-redux')

exports.reactClass = function SmokeFixture() {
  const resources = useSelector((state) => state.info.resources)
  const [legacy, setLegacy] = React.useState(null)
  return React.createElement(
    'div',
    null,
    React.createElement('span', null, `Resources: ${JSON.stringify(resources)}`),
    React.createElement(
      'button',
      {
        onClick: () => {
          const loadLegacy = require('./lazy.es')
          setLegacy(loadLegacy())
        },
        type: 'button',
      },
      'Load legacy .es',
    ),
    legacy == null ? null : React.createElement('div', null, `Legacy: ${legacy}`),
  )
}
