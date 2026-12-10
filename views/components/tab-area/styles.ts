import type React from 'react'

import { Classes, Colors, Button, Card, Menu, NonIdealState, Tabs } from '@blueprintjs/core'
import { IconNames } from '@blueprintjs/icons'
import { styled, css, keyframes } from 'styled-components'
import ScrollShadow from 'views/components/etc/scroll-shadow'

/**
 * Horizontal inset shared by every pane and by the headers above them, so a header's edges line
 * up with its pane's cards in both the single and the double layout.
 */
export const PANE_INSET = 7

export const PoiAppTabpane = styled.div`
  flex: 1;
  height: 100%;
  overflow-y: scroll;
  width: 100%;
  padding: 1px ${PANE_INSET}px;
`

export const ShipViewTabpanel = styled(PoiAppTabpane)`
  font-size: 15px;
  margin-top: -2px;
`

export const PluginAppTabpane = styled(PoiAppTabpane)`
  height: 100%;
  padding-bottom: 8px;

  & > .bp6-card {
    padding: 4px;
    height: 100%;
    display: flex;
    flex-direction: column;
    overflow: auto;
  }
`

export const PoiTabsContainer = styled.div.withConfig({
  shouldForwardProp: (prop) => !['double', 'vertical'].includes(prop),
})<{ double?: boolean; vertical?: boolean }>`
  display: flex;
  height: 100%;
  ${({ double: d, vertical }) =>
    d &&
    vertical &&
    css`
      flex-direction: column;
    `}
`

export const PoiTabContainer = styled.div`
  display: flex;
  flex: 1;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
`

/**
 * Opens the plugin drawer. In the double layout it is the plugin panel's whole header; in the
 * single layout (`$compact`) it is a chevron next to the plugin tab.
 */
export const PluginDropdownButton = styled(Button)<{ $compact?: boolean }>`
  flex: none;
  margin-inline: ${PANE_INSET}px;
  border-bottom-left-radius: 0;
  border-bottom-right-radius: 0;
  background: transparent !important;

  svg[data-icon=${IconNames.CHEVRON_DOWN}] {
    transform: rotate(0);
    transition: transform 0.3s;
  }

  &:hover,
  &.${Classes.ACTIVE} {
    color: ${Colors.BLUE2} !important;

    svg {
      color: ${Colors.BLUE2};
    }

    .${Classes.DARK} & {
      color: ${Colors.BLUE5} !important;

      svg {
        color: ${Colors.BLUE5};
      }
    }
  }

  &.${Classes.ACTIVE} {
    svg[data-icon=${IconNames.CHEVRON_DOWN}] {
      transform: rotate(180deg);
    }
  }

  /* inside the tab list the button shrinks to its icon and the list provides the spacing */
  ${({ $compact }) =>
    $compact &&
    css`
      margin-inline: 0;
    `}
`

export const PluginNonIdealState = styled(NonIdealState)`
  height: 400px;
  max-height: 100%;
  padding: 50px;
`

export const PluginDropdownMenu = styled(Menu)`
  overflow: auto;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  grid-auto-rows: 72px;
  align-content: start;
  background: transparent !important;

  > ${PluginNonIdealState} {
    grid-column: 1 / -1;
    height: auto;
  }
`

/**
 * Density levels of the main nav, roomiest first. The nav measures itself and steps down until
 * it fits: full spacing, then tight spacing, then icons alone (tooltips carry the labels) with
 * the plugin's name, the one label an icon cannot stand in for, cut short with an ellipsis.
 */
export type NavDensity = 'inline' | 'tight' | 'icon'
export const NAV_DENSITIES: readonly [NavDensity, ...NavDensity[]] = ['inline', 'tight', 'icon']

export const NavTabs = styled(Tabs as React.ComponentType<React.ComponentProps<typeof Tabs>>)`
  flex: none;
  padding-inline: ${PANE_INSET}px;

  & > .${Classes.TAB_LIST} {
    gap: 20px;

    &[data-density='tight'],
    &[data-density='icon'] {
      gap: 4px;
    }

    & > .${Classes.TAB} {
      flex: 1 1 0;
      min-width: max-content;
      margin-right: 0;
      padding-inline: 4px;
      align-items: center;
      justify-content: center;
      display: flex;
      gap: 8px;
      white-space: nowrap;

      svg {
        transform: rotate(0);
        transition: 0s;
      }

      &[aria-selected='true'] {
        svg {
          transform: rotate(360deg);
          transition: 0.75s;
        }
      }
    }

    /* in the single layout settings is an icon slot at the trailing end */
    & > .${Classes.TAB}.poi-nav-utility {
      flex: none;
      padding-inline: 10px;
    }

    &[data-density='icon'] .poi-nav-label {
      display: none;
    }

    &[data-density='icon'] > .${Classes.TAB}.poi-nav-plugin {
      min-width: 0;

      .poi-nav-plugin-label {
        overflow: hidden;
        text-overflow: ellipsis;
      }
    }
  }
`

export const PluginNameContainer = styled.div`
  align-items: center;
  justify-content: center;
  display: flex;
  gap: 8px;
`

export const PinButton = styled(Button)`
  align-self: center;
  -webkit-app-region: no-drag;
`

const drawerReveal = keyframes`
  from { opacity: 0; transform: scale(1.12); }
  to   { opacity: 1; transform: scale(1);    }
`

const drawerDismiss = keyframes`
  from { opacity: 1; transform: scale(1);    }
  to   { opacity: 0; transform: scale(1.12); }
`

export const PluginContentArea = styled.div`
  flex: 1 0 0;
  height: 100%;
  position: relative;
  overflow: hidden;
  min-height: 0;
  display: flex;
  flex-direction: column;
`

export const PluginDrawerCard = styled(Card)<{ $closing?: boolean; $noAnimation?: boolean }>`
  position: absolute;
  inset: 8px;
  z-index: 10;
  padding: 0;
  border-radius: 8px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  will-change: transform, opacity;
  animation: ${({ $closing, $noAnimation }) =>
    $noAnimation
      ? 'none'
      : $closing
        ? css`
            ${drawerDismiss} 0.15s cubic-bezier(0.4, 0, 1, 1) forwards
          `
        : css`
            ${drawerReveal} 0.2s cubic-bezier(0, 0, 0.2, 1) forwards
          `};
`

export const DrawerScrollShadow = styled(ScrollShadow)`
  flex: 1;
  overflow-y: auto;
  padding: 4px;
`

export const PluginDrawerOverlay = styled(PluginDropdownMenu)`
  background: transparent;
  overflow: visible;
  grid-auto-rows: 72px;

  .bp6-context-menu {
    align-content: center;
  }
`

/* Permanent wrapper — never conditionally unmounted so TabContentsUnion ref stays stable. */
export const PluginContentWrapper = styled.div<{ $dimmed?: boolean; $noAnimation?: boolean }>`
  flex: 1 0 0;
  height: 100%;
  display: flex;
  flex-direction: column;
  transition: ${({ $noAnimation }) => ($noAnimation ? 'none' : 'opacity 0.2s ease')};
  ${({ $dimmed, $noAnimation }) =>
    $dimmed &&
    css`
      opacity: 0;
      /* once faded out, stop painting the plugin under the drawer; visibility flips at the
         end of the fade, and back at once when the drawer closes */
      visibility: hidden;
      transition: ${$noAnimation ? 'none' : 'opacity 0.2s ease, visibility 0s 0.2s'};
    `}
`
