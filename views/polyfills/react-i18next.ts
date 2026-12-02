/**
 * FIXME: remove this polyfill when plugins begin to use react-i18next@>10
 */

import type * as I18next from 'react-i18next'

// Plugins patch and consume the same CommonJS exports object.
const ReactI18next: typeof I18next = require('react-i18next')

const alias = (key: string, value: unknown) => {
  Object.defineProperty(ReactI18next, key, { value, writable: true, configurable: true })
}
alias('translate', ReactI18next.withTranslation)
alias('withNamespaces', ReactI18next.withTranslation)
alias('reactI18nextModule', ReactI18next.initReactI18next)
alias('NamespacesConsumer', ReactI18next.Translation)
alias('Interpolate', ReactI18next.Trans)
