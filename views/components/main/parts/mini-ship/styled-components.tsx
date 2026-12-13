import { Tag } from '@blueprintjs/core'
import { css, styled } from 'styled-components'
import { Avatar } from 'views/components/etc/avatar'
import { ExpBar } from 'views/components/ship-parts/gauges'
import { Gradient, overAvatarText } from 'views/components/ship-parts/styled-components'

export const SlotItemContainerMini = styled.div`
  align-items: center;
  display: flex;
  flex-flow: row;
  margin-top: 4px;

  .png,
  .reconstructed {
    height: 32px;
    margin-bottom: -8px;
    margin-top: -8px;
    width: 32px;
  }

  .svg:not(.reconstructed) {
    height: 20px;
    width: 20px;
  }
`

export const ItemName = styled.div.withConfig({ shouldForwardProp: (prop) => prop !== 'hide' })<{
  hide?: boolean
}>`
  display: flex;
  flex-flow: column;
  margin-bottom: 5px;
  ${({ hide }) =>
    hide &&
    css`
      display: none;
    `}
`

export const SlotItemName = styled.span`
  flex: 1;
  text-align: left;
  overflow: hidden;
  text-overflow: ellipsis;
`

export const Level = styled.strong`
  color: #45a9a5;
  margin-left: 1em;
  margin-right: 1em;
`

export const OnSlot = styled(Tag).withConfig({ shouldForwardProp: (prop) => prop !== 'hide' })<{
  hide?: boolean
}>`
  width: 3em;
  text-align: center;
  display: flex;
  align-items: center;
  margin-left: 1ex;
  ${({ hide }) =>
    hide &&
    css`
      display: none;
    `}
`

export const ShipTooltip = styled.div`
  font-size: 13px;
  white-space: nowrap;

  .material-icon {
    margin-right: auto;
  }
`

// The compact 2-row grid of the mini panel; intentionally distinct from the
// 4-row ship-parts ShipItem.
export const MiniShipItem = styled.div.withConfig({
  shouldForwardProp: (prop) => !['avatar', 'shipName', 'isLBAC'].includes(prop),
})<{
  avatar?: boolean
  shipName?: boolean
  isLBAC?: boolean
}>`
  align-items: start;
  display: grid;
  flex: 1;
  flex-flow: row nowrap;
  overflow: hidden;
  position: relative;
  white-space: nowrap;
  ${({ avatar = true, shipName = true, isLBAC = false }) => {
    const avatarWidth = avatar ? '50px' : '0'
    const nameWidth = shipName ? 'minmax(35px, 95px)' : isLBAC ? '1fr' : '15px'
    const dataWidth = isLBAC ? '32px 128px' : 'minmax(70px, 5fr) 18px 42px'
    return css`
      grid-template-columns: ${avatarWidth} ${nameWidth} ${dataWidth};
      grid-template-rows: 20px 13px;
      gap: 5px 6px;
    `
  }}
`

export const ShipLvAvatar = styled.div`
  grid-row: 2 / 3;
  grid-column: 1 / 2;
  z-index: 99;
  display: flex;
  filter: drop-shadow(0 0 2px black);
  font-size: 70%;
  line-height: 1;
  text-shadow: 0 0 2px rgb(0 0 0 / 1);
  white-space: nowrap;
`

export const ShipInfo = styled.div`
  grid-row: 1 / 3;
  grid-column: 1 / 3;
  z-index: 100;
  height: 100%;

  & > div {
    height: 100%;
    width: 100%;
  }
`

export const MiniShipName = styled.div.withConfig({
  shouldForwardProp: (prop) => prop !== 'avatar',
})<{ avatar?: boolean }>`
  z-index: 2;
  grid-row: 1 / 2;
  grid-column: 2 / 3;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  ${({ avatar }) => avatar && overAvatarText({ fontWeight: 600, shadowBlur: '3px' })}
`

export const ShipLvText = styled.div.withConfig({
  shouldForwardProp: (prop) => prop !== 'avatar',
})<{ avatar?: boolean }>`
  z-index: 2;
  grid-row: 2 / 3;
  grid-column: 2 / 3;
  font-size: 70%;
  line-height: 1;
  overflow: hidden;
  align-items: center;
  ${({ avatar }) => avatar && overAvatarText({ shadowBlur: '3px' })}
`

export const ShipStateText = styled.div`
  display: flex;
`

export const MiniShipHP = styled.span`
  white-space: nowrap;
  grid-row: 1 / 2;

  /* centered between the tile's top edge and the HP bar below (margins measured in Storybook) */
  align-self: center;
  margin: 3px 0 -4px;
  grid-column: 3 / 4;
`

export const MiniStatusLabelContainer = styled.div`
  grid-row: 1 / 2;

  /* centered between the tile's top edge and the HP bar below (margins measured in Storybook) */
  align-self: center;
  margin: 3px 0 -4px;
  grid-column: 4 / 5;
  position: relative;
  text-align: center;
  vertical-align: middle;
  z-index: 101;

  /* same height and corners as the cond pill beside it (its line box plus padding) */
  .bp6-tag {
    height: 18.4px;
    border-radius: 5px;
  }
`

export const MiniShipCond = styled.div`
  grid-row: 1 / 2;

  /* centered between the tile's top edge and the HP bar below (margins measured in Storybook) */
  align-self: center;
  margin: 3px 0 -4px;
  grid-column: 5 / 6;
  text-align: right;
  white-space: nowrap;
`

export const HPProgress = styled.div`
  grid-row: 2 / 3;
  grid-column: 3 / 6;

  .hp-bar {
    margin-top: 4px;
  }
`

// level progress along the bottom edge of the avatar (or the name column without one)
export const MiniExpBar = styled(ExpBar)<{ $avatar?: boolean }>`
  z-index: 3;
  grid-row: 2 / 3;
  grid-column: ${({ $avatar }) => ($avatar ? '1 / 3' : '2 / 3')};
  align-self: end;
  pointer-events: none;
`

export const MiniShipAvatar = styled(Avatar)`
  pointer-events: none;
  align-items: end;
  align-self: center;
  grid-row: 1 / 3;
  grid-column: 1 / 3;
`

// Same per-ship gradient as the main panel, spanning the mini grid's 2 rows.
//
// The main panel fades the gradient in across the name column alone, which works
// there because that column is 95-150px. Here it collapses to ~35px in a narrow
// panel, so the same fade never reaches full colour before the HP figures start
// and the rarity tint is effectively invisible. Span the avatar column as well and
// hold the ramp off until past the art, so the fade has room to arrive.
export const MiniGradient = styled(Gradient)`
  grid-row: 1 / 3;
  grid-column: 2 / 3;
  mask-image: linear-gradient(to right, transparent, rgb(0 0 0 / 1));
`

export const ShipTile = styled.div`
  align-items: center;
  display: flex;
  justify-content: space-between;
  margin: 4px 0;
  position: relative;
  width: 100%;

  .ship-item-wrapper {
    width: 100%;
  }

  &:first-child {
    margin-top: 0;
  }

  &:last-child {
    margin-bottom: 0;
  }
`

export const LandBaseStatTag = styled(Tag)`
  grid-column: 3 / 4;
  grid-row: 2 / 3;
  font-size: 63% !important;
  text-align: center;
`

export const LandBaseState = styled.div`
  grid-column: 4 / 5;
  grid-row: 1 / 3;
  display: flex;
  flex-flow: column nowrap;
  font-size: 14px;
  justify-content: space-between;
  align-self: end;
`

export const ShipFP = styled.div.withConfig({ shouldForwardProp: (prop) => prop !== 'avatar' })<{
  avatar?: boolean
}>`
  grid-column: 2 / 3;
  grid-row: 2 / 3;
  font-size: 70%;
  z-index: 2;
  ${({ avatar }) => avatar && overAvatarText({ shadowBlur: '3px' })}
`
