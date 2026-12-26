const lintScripts = [
  'oxlint --fix --no-error-on-unmatched-pattern',
  'oxfmt --no-error-on-unmatched-pattern',
]

module.exports = {
  '*.{js,mjs,ts,mts}': lintScripts,
  '*.tsx': [...lintScripts, 'stylelint'],
  '*.css': ['stylelint'],
  '*.md': ['oxfmt'],
}
