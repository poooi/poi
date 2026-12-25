import type { RootState } from 'views/redux/reducer-factory'

import { Button, Callout, Classes, Intent } from '@blueprintjs/core'
import { shell } from 'electron'
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import { useTranslation } from 'react-i18next'
import { useSelector } from 'react-redux'
import { styled } from 'styled-components'
import { toggleModal } from 'views/env-parts/modal'
import {
  isStartupPluginUpdateRunning,
  subscribeStartupPluginUpdate,
} from 'views/services/plugin-auto-update'
import pluginManager, { type Plugin } from 'views/services/plugin-manager'
import { getPluginDisplayText } from 'views/services/plugin-manager/display'
import { describeError, summarizeFailures } from 'views/services/plugin-update-errors'

import { Section, SettingsPage } from '../components/section'
import { RowDescription } from '../components/setting-row'
import { NameInput } from './name-input'
import {
  canUpdatePlugin,
  countPluginFilters,
  matchesPluginFilter,
  matchesPluginQuery,
  type PluginFilter,
} from './plugin-filter'
import { PluginItem } from './plugin-item'
import { PluginOptions } from './plugin-options'
import { PluginToolbar } from './plugin-toolbar'
import { getRecommendedTexts, RecommendedItem } from './recommended-item'

/** Banners and the toolbar sit between groups, so they take a group's bottom margin. */
const Banner = styled(Callout)`
  margin-bottom: 12px;
`

const BannerBody = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px 12px;
  align-items: center;

  > :first-child {
    flex: 1;
    min-width: 0;
  }
`

const ToolbarFrame = styled.div`
  margin-bottom: 12px;
`

const AddPanelBody = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
`

const EmptyState = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  align-items: center;
  text-align: center;
`

const EmptyActions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: center;
`

const npmSearchUrl = (query: string) =>
  `https://www.npmjs.com/search?q=${encodeURIComponent(`poi-plugin ${query}`.trim())}`

export const PluginConfig = (): React.ReactElement => {
  const { t, i18n } = useTranslation(['setting', 'others'])

  const plugins = useSelector((state: RootState) => state.plugins)
  // A startup auto-update may already be running when this page is opened.
  const startupUpdateRunning = useSyncExternalStore(
    subscribeStartupPluginUpdate,
    isStartupPluginUpdateRunning,
    isStartupPluginUpdateRunning,
  )

  const [checkingUpdate, setCheckingUpdate] = useState(false)
  const [npmWorking, setNpmWorking] = useState(false)
  const [installingAll, setInstallingAll] = useState(false)
  const [installingPluginNames, setInstallingPluginNames] = useState<string[]>([])
  const [updatingAll, setUpdatingAll] = useState(false)
  const [manuallyInstallStatus, setManuallyInstallStatus] = useState(0)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<PluginFilter>('all')

  const checkingUpdateBusy = checkingUpdate || startupUpdateRunning
  const npmWorkingBusy = npmWorking || startupUpdateRunning

  const batchOperationRef = useRef(false)
  const prevManuallyInstallStatus = useRef(manuallyInstallStatus)
  useEffect(() => {
    if (
      prevManuallyInstallStatus.current > 1 &&
      prevManuallyInstallStatus.current === manuallyInstallStatus
    ) {
      setManuallyInstallStatus(0)
    }
    prevManuallyInstallStatus.current = manuallyInstallStatus
  }, [manuallyInstallStatus])

  const reportFailure = useCallback(
    (names: string[], error?: unknown) => {
      const detail = describeError(error)
      const label = names.length > 0 ? names.join(' / ') : t('plugin-install-failed-message')
      window.toast(detail ? `${label}: ${detail}` : label, {
        intent: 'danger',
        title: t('setting:Plugin error'),
      })
    },
    [t],
  )

  const updatePlugin = useCallback(async (plugin: Plugin) => {
    if (plugin.linkedPlugin || plugin.isExtra) return
    await pluginManager.installPlugin(plugin.packageName, plugin.latestVersion)
  }, [])

  const gracefulRepair = useCallback(async () => {
    setNpmWorking(true)
    batchOperationRef.current = true
    try {
      const result = await pluginManager.gracefulRepair()
      if (result.failed.length > 0) {
        const summary = summarizeFailures(
          result.failed.map((failed) => ({ name: failed.packageName, error: failed.error })),
        )
        reportFailure([summary])
      }
    } catch (error) {
      reportFailure([], error)
    } finally {
      batchOperationRef.current = false
      setNpmWorking(false)
    }
  }, [reportFailure])

  const handleGracefulRepair = useCallback(() => {
    toggleModal(t('Repair plugins'), t('repair-plugins-confirmation'), [
      { name: t('others:Confirm'), func: gracefulRepair, style: 'warning' },
    ])
  }, [t, gracefulRepair])

  const showGracefulRepairToast = useCallback(
    (packageName?: string, error?: unknown) => {
      if (isStartupPluginUpdateRunning() || batchOperationRef.current) return
      const detail = describeError(error)
      const label = packageName ? `${packageName}: ` : ''
      window.toast(`${label}${detail || t('plugin-install-failed-message')}`, {
        action: { onClick: handleGracefulRepair, text: t('Repair plugins') },
        intent: 'danger',
      })
    },
    [t, handleGracefulRepair],
  )

  const handleUpdate = useCallback(
    async (plugin: Plugin) => {
      setNpmWorking(true)
      try {
        await updatePlugin(plugin)
      } catch {
        // The plugin manager's 'installfailed' listener reports this once.
      } finally {
        setNpmWorking(false)
      }
    },
    [updatePlugin],
  )

  const handleInstall = useCallback(async (name: string) => {
    setInstallingPluginNames((prev) => [...prev, name])
    try {
      await pluginManager.installPlugin(name)
    } finally {
      setInstallingPluginNames((prev) => prev.filter((n) => n !== name))
    }
  }, [])

  useEffect(() => {
    pluginManager.on('installfailed', showGracefulRepairToast)

    return () => {
      pluginManager.off('installfailed', showGracefulRepairToast)
    }
    // eslint-disable-next-line react-hooks-js/exhaustive-deps
  }, [])

  const checkUpdate = async () => {
    setCheckingUpdate(true)
    setNpmWorking(true)
    try {
      await pluginManager.getOutdatedPlugins()
    } catch (error) {
      reportFailure([], error)
    } finally {
      setCheckingUpdate(false)
      setNpmWorking(false)
    }
  }

  const doInstallAll = async () => {
    setInstallingAll(true)
    setNpmWorking(true)
    const failures: Array<{ name: string; error: unknown }> = []
    batchOperationRef.current = true
    try {
      const settings = pluginManager.getUninstalledPluginSettings()
      for (const name of Object.keys(settings)) {
        try {
          await handleInstall(name)
        } catch (error) {
          failures.push({ name, error })
        }
      }
    } finally {
      batchOperationRef.current = false
      setInstallingAll(false)
      setNpmWorking(false)
    }
    if (failures.length > 0) {
      reportFailure([summarizeFailures(failures)])
    }
  }

  const handleInstallAll = () => {
    toggleModal(t('Install all'), t('install-all-confirmation'), [
      { name: t('others:Confirm'), func: doInstallAll, style: 'warning' },
    ])
  }

  const handleUpdateAll = async () => {
    setUpdatingAll(true)
    setNpmWorking(true)
    const failures: Array<{ name: string; error: unknown }> = []
    batchOperationRef.current = true
    try {
      const installedPlugins = pluginManager.getInstalledPlugins()
      for (const plugin of installedPlugins) {
        if (!canUpdatePlugin(plugin)) continue
        try {
          await updatePlugin(plugin)
        } catch (error) {
          failures.push({ name: plugin.packageName, error })
        }
      }
    } finally {
      batchOperationRef.current = false
      setUpdatingAll(false)
      setNpmWorking(false)
    }
    if (failures.length > 0) {
      reportFailure([summarizeFailures(failures)])
    }
  }

  const handleInstallByName = async (name: string) => {
    setManuallyInstallStatus(1)
    setNpmWorking(true)
    try {
      await handleInstall(name)
      setManuallyInstallStatus(2)
    } catch {
      setManuallyInstallStatus(3)
      // The Callout and the plugin manager's 'installfailed' listener report this.
    } finally {
      setNpmWorking(false)
    }
  }

  const handleRemove = useCallback(
    async (plugin: Plugin) => {
      setNpmWorking(true)
      try {
        await pluginManager.uninstallPlugin(plugin)
      } catch (error) {
        reportFailure([plugin.packageName], error)
      } finally {
        setNpmWorking(false)
      }
    },
    [reportFailure],
  )

  const confirmRemove = useCallback(
    (plugin: Plugin) => {
      toggleModal(
        t('plugin-remove-title', { name: getPluginDisplayText(plugin) }),
        t('plugin-remove-confirmation'),
        [{ name: t('Remove'), func: () => void handleRemove(plugin), intent: Intent.DANGER }],
      )
    },
    [t, handleRemove],
  )

  const uninstalledPluginSettings = pluginManager.getUninstalledPluginSettings()
  const uninstalledNames = Object.keys(uninstalledPluginSettings)

  const entries = useMemo(
    () => plugins.map((plugin) => ({ plugin, status: pluginManager.getStatusOfPlugin(plugin) })),
    [plugins],
  )
  const counts = useMemo(() => countPluginFilters(entries), [entries])
  const shownPlugins = entries
    .filter(
      ({ plugin, status }) =>
        matchesPluginFilter(plugin, status, filter) &&
        matchesPluginQuery(
          [
            getPluginDisplayText(plugin),
            plugin.name,
            plugin.packageName,
            plugin.author,
            typeof plugin.description === 'string' ? plugin.description : undefined,
          ],
          query,
        ),
    )
    .map(({ plugin }) => plugin)
  const shownRecommended =
    filter === 'all'
      ? uninstalledNames.filter((name) =>
          matchesPluginQuery(
            getRecommendedTexts(uninstalledPluginSettings[name], name, i18n.language),
            query,
          ),
        )
      : []
  const outdatedPlugins = plugins.filter(canUpdatePlugin)
  const filtering = query.trim() !== '' || filter !== 'all'

  const clearFilter = () => {
    setQuery('')
    setFilter('all')
  }

  let installStatusIntent: Intent
  let installStatusText: React.ReactNode
  switch (manuallyInstallStatus) {
    case 1:
      installStatusIntent = Intent.NONE
      installStatusText = <>{t('setting:Installing')}...</>
      break
    case 2:
      installStatusIntent = Intent.SUCCESS
      installStatusText = t('setting:Plugins are installed successfully')
      break
    case 3:
      installStatusIntent = Intent.DANGER
      installStatusText = t('setting:InstallFailedMsg')
      break
    default:
      installStatusIntent = Intent.WARNING
      installStatusText = ''
  }

  let installedBody: React.ReactNode
  if (shownPlugins.length > 0) {
    installedBody = shownPlugins.map((plugin) => (
      <PluginItem
        key={plugin.id}
        plugin={plugin}
        query={query}
        npmWorking={npmWorkingBusy}
        onUpdate={() => {
          void handleUpdate(plugin)
        }}
        onEnable={async () => {
          switch (pluginManager.getStatusOfPlugin(plugin)) {
            case pluginManager.DISABLED:
              await pluginManager.enablePlugin(plugin)
              break
            case pluginManager.VALID:
              await pluginManager.disablePlugin(plugin)
              break
          }
        }}
        onRemove={() => confirmRemove(plugin)}
        onReload={() => pluginManager.reloadPlugin(plugin)}
      />
    ))
  } else if (!filtering) {
    installedBody = (
      <EmptyState className="plugin-list-empty">
        <div>{t('setting:No plugin found')}</div>
      </EmptyState>
    )
  } else {
    const text = query.trim()
    installedBody = (
      <EmptyState className="plugin-list-empty">
        <div>
          {text
            ? t('setting:plugin-no-match', { query: text })
            : t('setting:plugin-no-match-filter')}
        </div>
        {text && filter === 'all' && shownRecommended.length === 0 && (
          <RowDescription>{t('setting:plugin-no-match-hint')}</RowDescription>
        )}
        <EmptyActions>
          {text && (
            <Button
              size="small"
              variant="outlined"
              intent={Intent.PRIMARY}
              icon="share"
              onClick={() => void shell.openExternal(npmSearchUrl(text))}
            >
              {t('setting:plugin-search-npm-for', { query: text })}
            </Button>
          )}
          <Button size="small" onClick={clearFilter}>
            {t('setting:plugin-clear-filter')}
          </Button>
        </EmptyActions>
      </EmptyState>
    )
  }

  const addPanel = (
    <AddPanelBody className="install-plugin-by-name">
      <NameInput
        onInstall={handleInstallByName}
        status={manuallyInstallStatus}
        npmWorking={npmWorkingBusy}
      />
      {manuallyInstallStatus > 0 && (
        <Callout intent={installStatusIntent}>{installStatusText}</Callout>
      )}
      <RowDescription>
        {t('setting:plugin-add-hint')}{' '}
        <a
          href="https://www.npmjs.com/search?q=poi-plugin"
          onClick={(e) => {
            e.preventDefault()
            void shell.openExternal('https://www.npmjs.com/search?q=poi-plugin')
          }}
        >
          {t('setting:Search for plugins')}
        </a>
      </RowDescription>
    </AddPanelBody>
  )

  return (
    <SettingsPage columns={false}>
      {window.isSafeMode && (
        <Banner intent={Intent.WARNING} icon="warning-sign">
          {t('setting:poi is running in safe mode, plugins are not enabled automatically')}
        </Banner>
      )}
      {startupUpdateRunning && (
        <Banner intent={Intent.PRIMARY} icon="refresh" className="plugin-startup-update">
          {t('setting:plugin-startup-updating')}
        </Banner>
      )}
      <ToolbarFrame>
        <PluginToolbar
          query={query}
          onQueryChange={setQuery}
          filter={filter}
          onFilterChange={setFilter}
          counts={counts}
          shown={shownPlugins.length}
          checking={checkingUpdateBusy}
          checkDisabled={checkingUpdateBusy}
          onCheckUpdate={() => void checkUpdate()}
          onRepair={handleGracefulRepair}
          addPanel={addPanel}
          optionsPanel={<PluginOptions />}
        />
      </ToolbarFrame>
      {outdatedPlugins.length > 0 && (
        <Banner intent={Intent.PRIMARY} icon="cloud-download" className="plugin-update-banner">
          <BannerBody>
            <div>
              <strong>
                {t('setting:plugin-updates-available', { count: outdatedPlugins.length })}
              </strong>
              <div className={Classes.TEXT_SMALL}>
                {outdatedPlugins
                  .map((plugin) => `${getPluginDisplayText(plugin)} ${plugin.latestVersion}`)
                  .join(' · ')}
              </div>
            </div>
            <Button
              intent={Intent.PRIMARY}
              size="small"
              loading={updatingAll}
              disabled={npmWorkingBusy || checkingUpdateBusy || !pluginManager.getUpdateStatus()}
              onClick={() => void handleUpdateAll()}
            >
              {t('setting:Update all')}
            </Button>
          </BannerBody>
        </Banner>
      )}

      <Section
        title={t('setting:plugin-installed')}
        className="plugin-list"
        actions={
          counts.problems > 0 && (
            <Button
              size="small"
              variant="minimal"
              icon="wrench"
              disabled={npmWorkingBusy}
              onClick={handleGracefulRepair}
            >
              {t('setting:plugin-repair-ellipsis')}
            </Button>
          )
        }
      >
        {installedBody}
      </Section>

      {shownRecommended.length > 0 && (
        <Section
          title={t('setting:plugin-recommended')}
          className="plugin-recommended-list"
          actions={
            !filtering && (
              <Button
                size="small"
                icon="download"
                loading={installingAll}
                disabled={npmWorkingBusy}
                onClick={handleInstallAll}
              >
                {t('setting:Install all')}
              </Button>
            )
          }
        >
          {shownRecommended.map((name) => (
            <RecommendedItem
              key={name}
              meta={uninstalledPluginSettings[name]}
              packageName={name}
              query={query}
              npmWorking={npmWorkingBusy}
              installing={installingPluginNames.includes(name)}
              onInstall={() => {
                void handleInstallByName(name)
              }}
            />
          ))}
        </Section>
      )}
    </SettingsPage>
  )
}
