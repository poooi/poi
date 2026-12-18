import { Card, Tag, Tooltip } from '@blueprintjs/core'
import { css, styled } from 'styled-components'
import { Avatar } from 'views/components/etc/avatar'
import ScrollShadow from 'views/components/etc/scroll-shadow'

import { ExpBar } from './gauges'

// White right-aligned text rendered over a ship/equip avatar. The main ship
// panel uses the default soft 10px shadow; the mini panel uses a tight 3px one.
export const overAvatarText = ({
  fontWeight,
  shadowBlur = '10px',
}: { fontWeight?: number; shadowBlur?: string } = {}) => css`
  text-align: end;
  padding-right: 6px;
  color: white;
  ${
    fontWeight != null &&
    css`
      font-weight: ${fontWeight};
    `
  }
  text-shadow: #000 0 0 ${shadowBlur};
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
      /*
       * the fleet stat bar stays laid out (it is cheap) so its height is known before the
       * deck slides in: every bar is held to the tallest one (FleetStatHeightScope)
       */
      & > :not(.fleet-stat) {
        content-visibility: hidden;
      }
    `}
`

export const ShipDetails = styled(ScrollShadow)`
  overflow: scroll;
  flex: 1;
  margin: 0 -2px -2px;
  padding: 0 2px 2px;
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
    const fbWidth = isLBAC ? 0 : '16px'
    return css`
      grid-template-columns:
        ${avatarWidth} ${nameWidth} minmax(60px, 4fr)
        18px 42px ${fbWidth} 192px;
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
  grid-row: 2 / 5;

  /* centered between the speed text and the HP bar (6px, at the bottom of row 4); the -3px
     makes up for the speed text sitting above its row's bottom edge */
  align-self: center;
  margin: -3px 0 6px;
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
  grid-row: 2 / 5;

  /* centered between the speed text and the HP bar (6px, at the bottom of row 4); the -3px
     makes up for the speed text sitting above its row's bottom edge */
  align-self: center;
  margin: -3px 0 6px;
`

export const StatusLabelContainer = styled.div`
  grid-column: 4 / 5;
  grid-row: 2 / 5;

  /* centered between the speed text and the HP bar (6px, at the bottom of row 4); the -3px
     makes up for the speed text sitting above its row's bottom edge */
  align-self: center;
  margin: -3px 0 6px;
  z-index: 101;

  /* same height and corners as the cond pill beside it (its line box plus padding) */
  .bp6-tag {
    height: 22.8px;
    border-radius: 6px;
  }
`

export const ShipStatusContainer = styled.div`
  grid-column: 5 / 6;
  grid-row: 2 / 5;

  /* centered between the speed text and the HP bar (6px, at the bottom of row 4); the -3px
     makes up for the speed text sitting above its row's bottom edge */
  place-self: center end;
  margin: -3px 0 6px;
  z-index: 101;
`

export const ShipHPProgress = styled.div`
  grid-column: 3 / 6;
  grid-row: 4 / 5;
  align-self: end;
`

// fuel and ammo as two thin vertical gauges, side by side, ending level with the HP bar
export const ShipFB = styled.span`
  grid-column: 6 / 7;
  grid-row: 2 / 5;
  align-self: stretch;
  display: flex;
  gap: 4px;
  padding-top: 4px;

  > * {
    display: flex;
    height: 100%;
  }
`

// level progress along the bottom edge of the avatar (or the name column without one)
export const ShipExpBar = styled(ExpBar)<{ $avatar?: boolean }>`
  z-index: 3;
  grid-column: ${({ $avatar }) => ($avatar ? '1 / 3' : '2 / 3')};
  grid-row: 4 / 5;
  align-self: end;
  pointer-events: none;
`

// padding-bottom keeps the onslot badge, which hangs below each cell, inside the row:
// ShipItem clips its overflow
export const ShipSlot = styled.div`
  grid-column: 7 / 8;
  grid-row: 2 / 5;
  align-self: flex-end;
  padding-bottom: 4px;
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

export const SlotItems = styled.div`
  display: flex;
`

// One equipment slot as a fixed cell: the icon centered, the onslot count as a badge at
// the bottom right, improvement level at the top right. The reinforcement-expansion slot
// sits apart behind a divider and is dashed while unlocked but empty.
export const SlotItemContainer = styled.div.withConfig({
  shouldForwardProp: (prop) => !['showOnslot', 'warning'].includes(prop),
})<{ showOnslot?: boolean; warning?: boolean }>`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  position: relative;
  box-sizing: border-box;
  width: 28px;
  height: 28px;
  margin-right: 3px;
  border: 1px solid rgb(128 128 128 / 0.3);
  border-radius: 6px;
  background-color: rgb(128 128 128 / 0.14);
  color: ${(props) => props.warning && props.theme.ORANGE3};

  &.empty {
    background-color: transparent;

    .slotitem-img {
      opacity: 0.35;
    }
  }

  &.exslot {
    margin-left: 8px;

    &::before {
      content: '';
      position: absolute;
      left: -7px;
      top: 4px;
      bottom: 4px;
      width: 1px;
      background-color: rgb(128 128 128 / 0.45);
    }
  }

  &.exslot.empty {
    border-style: dashed;
  }

  &::after {
    content: attr(data-onslot);
    position: absolute;
    right: -3px;
    bottom: -4px;
    box-sizing: border-box;
    min-width: 15px;
    height: 14px;
    padding: 0 3px;
    border-radius: 7px;
    background-color: ${(props) => props.theme.slotBg};
    font-size: 10px;
    font-weight: 600;
    line-height: 14px;
    text-align: center;
    font-variant-numeric: tabular-nums;
    display: ${(props) => (props.showOnslot ? 'inline-block' : 'none')};
  }

  .png,
  .reconstructed {
    width: 30px;
    height: 30px;
    margin: -2px;
  }

  .svg:not(.reconstructed) {
    width: 22px;
    height: 22px;
  }
`

export const SlotItemLevel = styled.span`
  position: absolute;
  top: -6px;
  right: -4px;
  font-size: 9px;
  font-weight: 700;
  line-height: 1;
  color: #45a9a5;
  text-shadow:
    0 0 2px ${(props) => props.theme.slotBg},
    0 0 2px ${(props) => props.theme.slotBg};
  pointer-events: none;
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
