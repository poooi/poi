const React = require('react')
const { useSelector } = require('react-redux')

exports.reactClass = function SmokeFixture() {
  const resources = useSelector((state) => state.info.resources)
  return React.createElement('div', null, `Resources: ${JSON.stringify(resources)}`)
}
