import { ButtonGroup, Card, Tag, Tooltip } from '@blueprintjs/core'
import { css, styled } from 'styled-components'
import { Avatar } from 'views/components/etc/avatar'
import ScrollShadow from 'views/components/etc/scroll-shadow'

// White right-aligned text rendered over a ship/equip avatar. The main ship
// panel uses the default soft 10px shadow; the mini panel uses a tight 3px one.
export const overAvatarText = ({
  fontWeight,
  shadowBlur = '10px',
}: { fontWeight?: number; shadowBlur?: string } = {}) => css`
  text-align: end;
  padding-right: 6px;
  color: white;
  ${fontWeight != null &&
  css`
    font-weight: ${fontWeight};
  `}
  text-shadow: #000 0 0 ${shadowBlur};
`

// Blueprint styles an intent button as a solid chip but a no-intent one as a
// light surface (and assets/css/blueprint-vibrant.css makes that surface
// translucent on top), so an `Intent.NONE` fleet sat visibly "unpressed" next
// to its neighbours and the state colors read as selection instead. Patch the
// no-intent buttons only, with blueprint's own solid `bp6-intent-default`
// colors, so every state shares one shape and only `.bp6-active` looks pressed.
// The `!important` matches the theme's own `!important` background rules.
const plainFleetSwitchButton = `.bp6-button:not([class*='bp6-intent-'], :disabled, .bp6-disabled)`

export const fleetSwitchButtonStyle = css`
  ${plainFleetSwitchButton} {
    background-color: var(--bp-intent-default-rest) !important;
    box-shadow:
      inset 0 0 0 var(--bp-surface-border-width)
        color-mix(in oklch, var(--bp-surface-border-color-strong) 90%, var(--bp-palette-black)),
      0 1px 2px color-mix(in oklch, var(--bp-palette-black) 10%, transparent);
    color: var(--bp-intent-default-foreground);
  }
  ${plainFleetSwitchButton}:hover {
    background-color: var(--bp-intent-default-hover) !important;
    box-shadow:
      inset 0 0 0 var(--bp-surface-border-width)
        color-mix(in oklch, var(--bp-surface-border-color-strong) 90%, var(--bp-palette-black)),
      0 1px 2px color-mix(in oklch, var(--bp-palette-black) 20%, transparent);
  }
  ${plainFleetSwitchButton}:active,
  ${plainFleetSwitchButton}.bp6-active {
    background-color: var(--bp-intent-default-active) !important;
    box-shadow:
      inset 0 0 0 var(--bp-surface-border-width)
        color-mix(in oklch, var(--bp-surface-border-color-strong) 90%, var(--bp-palette-black)),
      0 1px 2px color-mix(in oklch, var(--bp-palette-black) 20%, transparent);
  }
`

export const ShipCard = styled(Card)`
  display: flex;
  flex-direction: column;
  height: 100%;
  padding: 2px;
  overflow: hidden;
`

export const ShipWrapper = styled.div`
  height: 100%;
  padding: 2px 2px 7px;
  overflow: auto;
`

export const ShipTabContainer = styled.div`
  flex: 1;
  overflow: visible;
`

export const ShipTabContent = styled.div`
  display: flex;
  flex-flow: row;
  height: 100%;
  flex: 1;
  position: relative;
  overflow: visible;
  contain: layout;
`

export const ShipDeck = styled.div.withConfig({
  shouldForwardProp: (prop) => !['transition', 'left', 'right', 'active'].includes(prop),
})<{
  transition?: boolean
  left?: boolean
  right?: boolean
  active?: boolean
}>`
  height: 100%;
  width: 100%;
  position: absolute;
  display: flex;
  flex-direction: column;

  /* no paint containment: ShipDetails' negative margins draw 2px past the deck */
  contain: layout style;
  transform: translateX(0);
  ${({ transition }) =>
    transition &&
    css`
      /* same timing as the main tab slide, with no start delay */
      transition: transform 0.25s cubic-bezier(0.4, 0, 0.2, 1);
    `}
  ${({ left, right }) =>
    left
      ? css`
          transform: translateX(calc(-100% - 10px));
        `
      : right &&
        css`
          transform: translateX(calc(100% + 10px));
        `}
  ${({ active }) =>
    !active &&
    css`
      content-visibility: hidden;
    `}
`

export const ShipDetails = styled(ScrollShadow)`
  overflow: scroll;
  flex: 1;
  margin: 0 -2px -2px;
  padding: 0 2px 2px;
`

export const FleetNameButtonContainer = styled.div`
  overflow: scroll;
  display: flex;
  flex-flow: row;
`

export const FleetNameButton = styled(ButtonGroup)`
  white-space: nowrap;
  display: flex;
  padding: 5px 5px 1px;
  width: 100%;

  .bp6-button {
    flex: 1;
    overflow: hidden;
  }

  ${fleetSwitchButtonStyle}
`

export const AirbaseArea = styled.div`
  padding-left: 8px;
  text-align: left;
  white-space: nowrap;
  margin-top: 5px;
  width: 100%;
`

export const ShipItem = styled.div.withConfig({
  shouldForwardProp: (prop) => !['avatar', 'shipName', 'isLBAC'].includes(prop),
})<{
  avatar?: boolean
  shipName?: boolean
  isLBAC?: boolean
}>`
  align-items: center;
  display: grid;
  flex: 1;
  flex-flow: row nowrap;
  overflow: hidden;
  padding-left: 3px;
  padding-top: 7px;
  position: relative;
  white-space: nowrap;
  ${({ avatar = true, shipName = true, isLBAC = false }) => {
    const avatarWidth = avatar ? '70px' : 0
    const nameWidth = shipName ? 'minmax(95px, 150px)' : '32px'
    const fbWidth = isLBAC ? 0 : 'minmax(30px, 3fr)'
    return css`
      grid-template-columns:
        ${avatarWidth} ${nameWidth} minmax(60px, 4fr)
        18px 42px ${fbWidth} 172px;
      grid-template-rows: 16px 10px 16px 16px;
      column-gap: 6px;
    `
  }}

  .bp6-progress-bar {
    height: 7px;
  }
`

export const ShipAvatar = styled(Avatar)`
  grid-column: 1 / 3;
  grid-row: 1 / 5;
  pointer-events: none;
`

// background is applied via inline style so per-ship colors don't each mint a
// class; the left-to-right fade-in comes from the mask so `color` can be any
// CSS background — a solid color or the rarity mock gradient
export const Gradient = styled.div.attrs<{ color: string }>(({ color }) => ({
  style: { background: color },
}))`
  z-index: 1;
  grid-row: 1 / 5;
  grid-column: 2 / 3;
  height: 100%;
  mask-image: linear-gradient(to right, transparent, rgb(0 0 0 / 1));
`

export const ShipBasic = styled.div.withConfig({ shouldForwardProp: (prop) => prop !== 'avatar' })<{
  avatar?: boolean
}>`
  z-index: 2;
  font-size: 80%;
  width: 0;
  opacity: 0.8;
  grid-column: 2 / 3;
  grid-row: 1 / 2;
  vertical-align: bottom;
  ${({ avatar }) =>
    avatar &&
    css`
      width: auto;
      text-align: end;
      padding-right: 6px;
      font-weight: 500;
      color: white;
      opacity: 1;
      text-shadow: #000 0 0 10px;
    `}
`

export const ShipIndicators = styled.div`
  font-size: 80%;
  opacity: 0.8;
  grid-column: 3 / 6;
  grid-row: 1 / 2;
  vertical-align: bottom;
`

export const ShipSubText = styled.div.withConfig({
  shouldForwardProp: (prop) => prop !== 'avatar',
})<{ avatar?: boolean }>`
  z-index: 2;
  grid-column: 2 / 3;
  grid-row: 4 / 5;
  font-size: 75%;
  opacity: 0.8;
  overflow: hidden;
  text-overflow: ellipsis;
  vertical-align: bottom;
  ${({ avatar }) =>
    avatar &&
    css`
      text-align: end;
      padding-right: 6px;
      font-weight: 500;
      color: white;
      opacity: 1;
      text-shadow: #000 0 0 10px;
    `}
`

export const ShipName = styled.span.withConfig({ shouldForwardProp: (prop) => prop !== 'avatar' })<{
  avatar?: boolean
}>`
  z-index: 2;
  grid-column: 2 / 3;
  grid-row: 2 / 4;
  font-size: 120%;
  overflow: hidden;
  text-overflow: ellipsis;
  ${({ avatar }) =>
    avatar &&
    css`
      text-align: end;
      padding-right: 6px;
      font-weight: 600;
      color: white;
      text-shadow: #000 0 0 10px;
    `}
`

export const LBACName = styled.span.withConfig({ shouldForwardProp: (prop) => prop !== 'avatar' })<{
  avatar?: boolean
}>`
  z-index: 2;
  grid-column: 2 / 3;
  grid-row: 1 / 3;
  font-size: 120%;
  overflow: hidden;
  text-overflow: ellipsis;
  ${({ avatar }) =>
    avatar &&
    css`
      text-align: end;
      padding-right: 6px;
      font-weight: 600;
      color: white;
      text-shadow: #000 0 0 10px;
    `}
`

export const LBACRange = styled.div.withConfig({ shouldForwardProp: (prop) => prop !== 'avatar' })<{
  avatar?: boolean
}>`
  z-index: 2;
  grid-column: 2 / 3;
  grid-row: 3 / 4;
  font-size: 75%;
  opacity: 0.8;
  overflow: hidden;
  text-overflow: ellipsis;
  vertical-align: bottom;
  ${({ avatar }) =>
    avatar &&
    css`
      text-align: end;
      padding-right: 6px;
      font-weight: 500;
      color: white;
      opacity: 1;
      text-shadow: #000 0 0 10px;
    `}
`

export const LBACFP = ShipSubText

export const ShipSubTextTooltip = styled(Tooltip)`
  grid-column: 2 / 3;
  grid-row: 4 / 5;
  z-index: 2;
`

export const ShipHPTooltip = styled(Tooltip)`
  grid-column: 3 / 4;
  grid-row: 2 / 4;
  align-self: flex-end;
  z-index: 101;
`

export const ShipStatWToolTip = styled(Tooltip)`
  grid-column: 3 / 6;
  grid-row: 2 / 5;
  z-index: 100;
  height: 100%;

  & > div {
    height: 100%;
    width: 100%;
  }
`

export const ShipHP = styled.span`
  grid-column: 3 / 4;
  grid-row: 2 / 4;
  align-self: flex-end;
`

export const StatusLabelContainer = styled.div`
  grid-column: 4 / 5;
  grid-row: 2 / 4;
  z-index: 101;
  align-self: flex-end;
`

export const ShipStatusContainer = styled.div`
  grid-column: 5 / 6;
  grid-row: 2 / 4;
  place-self: flex-end flex-end;
  z-index: 101;
`

export const ShipHPProgress = styled.div`
  grid-column: 3 / 6;
  grid-row: 4 / 5;
`

export const ShipFB = styled.span`
  grid-column: 6 / 7;
  grid-row: 3 / 5;
  display: flex;
  flex-direction: column;

  > * {
    margin-top: 4px;
  }
`

export const ShipSlot = styled.div`
  grid-column: 7 / 8;
  grid-row: 2 / 5;
  align-self: flex-end;
`

export const ShipLabel = styled.span.withConfig({ shouldForwardProp: (prop) => prop !== 'isTag' })<{
  isTag?: boolean
}>`
  height: 1em;

  &:not(:first-child) {
    margin-left: 5px;
  }

  &:not(:last-child) {
    margin-right: 5px;
  }

  ${({ isTag }) =>
    isTag &&
    css`
      position: relative;
      top: -1px;

      .bp6-tag {
        overflow: visible;
        max-width: initial;
        font-size: 80%;
        padding: 0.125em 0.6em;
        min-height: 10px;
      }
    `}
`

export const ShipCond = styled.span`
  display: table;
  margin-left: auto;
  text-align: right;
  width: 30px;
`

export const SlotItems = styled.div`
  display: flex;
`

export const SlotItemContainer = styled.div.withConfig({
  shouldForwardProp: (prop) => !['showOnslot', 'warning'].includes(prop),
})<{ showOnslot?: boolean; warning?: boolean }>`
  display: inline;
  margin-right: 2px;
  position: relative;
  vertical-align: bottom;

  &::after {
    background-color: ${(props) => props.theme.slotBg};
    border-radius: 9px;
    bottom: -3px;
    content: attr(data-onslot);
    font-size: 12px;
    height: 18px;
    left: -3px;
    line-height: 18px;
    padding-left: 2px;
    padding-right: 2px;
    position: absolute;
    text-align: center;
    width: 18px;
    display: ${(props) => (props.showOnslot ? 'inline' : 'none')};
  }

  color: ${(props) => props.warning && props.theme.ORANGE1};

  .png,
  .reconstructed {
    height: 32px;
    margin-bottom: -3px;
    margin-left: -5px;
    margin-top: -5px;
    width: 32px;
  }

  .svg:not(.reconstructed) {
    transform: scale(1.25);
    transform-origin: bottom left;
    height: 23px;
    width: 26px;
  }
`

export const OnSlotMini = styled(Tag).withConfig({ shouldForwardProp: (prop) => prop !== 'hide' })<{
  hide?: boolean
}>`
  font-size: 90%;
  margin-left: 2px;
  padding: 3px 6px 3px 5px;
  ${({ hide }) =>
    hide &&
    css`
      display: none;
    `}
`

export const AACITypeName = styled.div`
  &:first-child::before {
    content: ' - ';
  }

  &::after {
    content: ' / ';
  }

  &:last-child::after {
    content: '';
  }
`

export const ALevel = styled.img`
  height: 14px;
  margin-bottom: 2px;
`
