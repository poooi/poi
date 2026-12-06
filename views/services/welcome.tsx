import type { ReactNode } from 'react'
import type { ButtonData } from 'views/components/etc/modal'

import { config } from 'views/env'
import i18next from 'views/env-parts/i18next'
import { toggleModal } from 'views/env-parts/modal'

const dontShowAgain = () => config.set('poi.update.lastversion', window.POI_VERSION)

const footer: ButtonData[] = [
  {
    name: String(i18next.t('others:OK')),
    func: dontShowAgain,
    style: 'success',
  },
]

export const toggleWelcomeDialog = () => {
  // The dialog body imports the settings widgets (including the whole Network
  // subpage). Load it only when the welcome UI is actually shown, so ordinary
  // startup does not pull Settings modules in.
  const {
    renderWelcomeContent,
  }: { renderWelcomeContent: () => ReactNode } = require('./welcome-content')
  toggleModal(String(i18next.t('others:Welcome')), renderWelcomeContent(), footer)
}

// using setTimeout to avoid disturbing the magic being cast in layout.ts
if (config.get('poi.update.lastversion', '0.0.0') != window.POI_VERSION) {
  setTimeout(toggleWelcomeDialog, 5000)
}

declare global {
  interface Window {
    /** @deprecated Use `import { toggleWelcomeDialog } from 'views/services/welcome'` instead */
    toggleWelcomeDialog: () => void
  }
}

if (window.dbg?.isEnabled?.()) {
  window.toggleWelcomeDialog = toggleWelcomeDialog
}
