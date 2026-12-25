import type { SettingsTabSchema } from './schema-types'

import { createAboutSchema } from './about/schema'
import { createAdvancedSchema } from './advanced/schema'
import { createDisplaySchema } from './display/schema'
import { createGamingSchema } from './gaming/schema'
import { createGeneralSchema } from './main/schema'
import { createNetworkSchema } from './network/schema'
import { createPluginsSchema } from './plugin/schema'

export {
  type ScalarConfigPath,
  type SettingsEntry,
  type SettingsSectionSchema,
  type SettingsTabSchema,
  settingEntryAnchor,
} from './schema-types'

export const getSettingsSchema = (
  platform: NodeJS.Platform = process.platform,
): readonly SettingsTabSchema[] => [
  createGeneralSchema(platform),
  createGamingSchema(),
  createDisplaySchema(platform),
  createNetworkSchema(),
  createPluginsSchema(),
  createAdvancedSchema(platform),
  createAboutSchema(),
]
