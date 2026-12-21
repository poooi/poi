import type { BundlePluginMeta } from 'views/services/plugin-manager/types'

import { Button, Intent, Spinner, Tag } from '@blueprintjs/core'
import FontAwesome from '@skagami/react-fontawesome'
import React from 'react'
import { useTranslation } from 'react-i18next'

import { pluginRowAnchor } from '../navigation'
import { Highlight } from './highlight'
import {
  PluginActions,
  PluginIcon,
  PluginName,
  PluginRowFrame,
  PluginRowHeader,
  PluginSubline,
  PluginText,
  PluginTitle,
} from './plugin-item'

/** The texts the filter box searches in a plugin poi offers but that is not installed. */
export const getRecommendedTexts = (
  meta: BundlePluginMeta,
  packageName: string,
  language: string,
): string[] => [
  meta.name[language] ?? meta.name['en-US'],
  packageName,
  meta.author,
  meta.description[language] ?? meta.description['en-US'],
]

interface Props {
  meta: BundlePluginMeta
  packageName: string
  query?: string
  installing?: boolean
  npmWorking?: boolean
  onInstall?: () => void
}

/** A plugin poi offers that is not installed yet, with its Install button. */
export const RecommendedItem = ({
  meta,
  packageName,
  query = '',
  installing,
  npmWorking,
  onInstall,
}: Props) => {
  const { t, i18n } = useTranslation('setting')
  const name = meta.name[i18n.language] ?? meta.name['en-US']
  const description = meta.description[i18n.language] ?? meta.description['en-US']

  return (
    <PluginRowFrame
      id={pluginRowAnchor(packageName)}
      className="plugin-item plugin-recommended"
      data-plugin-id={packageName}
    >
      <PluginRowHeader>
        <PluginIcon aria-hidden>
          <FontAwesome name={meta.icon.split('/')[1] || meta.icon} />
        </PluginIcon>
        <PluginText>
          <PluginTitle>
            <PluginName className="plugin-name">
              <Highlight text={name} query={query} />
            </PluginName>
          </PluginTitle>
          <PluginSubline title={description}>
            <Highlight text={description} query={query} />
          </PluginSubline>
        </PluginText>
        <PluginActions className="plugin-control">
          {installing ? (
            <Tag minimal intent={Intent.PRIMARY} icon={<Spinner size={12} />}>
              {t('Installing')}
            </Tag>
          ) : (
            <Button
              size="small"
              variant="outlined"
              intent={Intent.PRIMARY}
              icon="download"
              disabled={npmWorking}
              onClick={onInstall}
              aria-label={t('plugin-install-name', { name })}
            >
              {t('Install')}
            </Button>
          )}
        </PluginActions>
      </PluginRowHeader>
    </PluginRowFrame>
  )
}
