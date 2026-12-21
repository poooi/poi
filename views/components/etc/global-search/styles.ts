import { Button, SegmentedControl, Tag } from '@blueprintjs/core'
import { css, styled } from 'styled-components'
import { Avatar } from 'views/components/etc/avatar'
import { SlotitemIcon } from 'views/components/etc/icon'
import { MODAL_CLOSE_ROOM } from 'views/components/etc/panel-modal'
import ScrollShadow from 'views/components/etc/scroll-shadow'
import { ALevel, Gradient, overAvatarText } from 'views/components/ship-parts/styled-components'

export const Row = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
`

export const FilterRow = styled(Row)`
  flex-wrap: wrap;
  font-size: 12px;

  /* The eight-tab strip wraps onto another line rather than squeezing labels */
  .bp6-button-group {
    flex-wrap: wrap;
  }
`

/**
 * The search box is the only thing here that should give up width. Everything
 * else holds its natural size, because CJK labels wrap between characters
 * (艦娘 → 艦/娘) the moment a flex item is squeezed below its content.
 */
export const SearchRow = styled(Row)`
  flex-wrap: wrap;
  /* Room for the close button, which is pinned to the panel corner rather than
     riding along in the flow — see PanelModal. */
  padding-right: ${MODAL_CLOSE_ROOM};

  > * {
    flex: 0 0 auto;
    white-space: nowrap;
  }
`

/**
 * The land base tabs, whose five captions are the widest labels in the panel.
 * Clipped rather than wrapped: a two-line caption would set the height of the
 * whole strip for the sake of one tab.
 */
export const PillControl = styled(SegmentedControl)`
  min-width: 0;

  .bp6-button {
    min-width: 0;
  }

  .bp6-button-text {
    display: flex;
    align-items: center;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
`

export const SearchField = styled.div`
  flex: 1 1 12em;
  min-width: 8em;
`

/**
 * Filter toggles read as pressed rather than merely hovered: Blueprint's
 * minimal active state is too faint against the panel, so selected tabs get a
 * filled background and unselected ones are dimmed.
 */
export const TabButton = styled(Button)<{ $selected: boolean }>`
  && {
    flex: 0 0 auto;
    white-space: nowrap;
    opacity: ${({ $selected }) => ($selected ? 1 : 0.45)};
    font-weight: ${({ $selected }) => ($selected ? 600 : 400)};
    background: ${({ $selected }) => ($selected ? 'rgb(45 114 210 / 0.85)' : 'transparent')};
    color: ${({ $selected }) => ($selected ? '#fff' : 'inherit')};
    border: 1px solid ${({ $selected }) => ($selected ? 'transparent' : 'rgb(128 128 128 / 0.4)')};
  }
`

/**
 * The scrolling result list. Rows are full-width block siblings already, so
 * ScrollShadow's sentinels sit directly among them.
 *
 * The negative margin pulls the box out over the panel's padding and the
 * matching padding puts the rows back where they were, so the shadow is drawn
 * on the panel's own edge rather than floating short of it — the same trick the
 * task panel uses. Only the sides and bottom: the top edge of this list is not
 * the top of the panel, the search row is.
 */
export const Results = styled(ScrollShadow)`
  flex: 1 1 auto;
  min-height: 140px;
  margin: 0 -10px -10px;
  padding: 0 10px 10px;
  overflow-y: auto;
`

export const ResultRow = styled.div<{ $active?: boolean }>`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 2px 6px;
  border-bottom: 1px solid rgb(128 128 128 / 0.2);
  transition: background-color 0.15s ease;
  scroll-margin: 4px;

  /* Rounded so the highlight reads as a row, not a full-bleed band, and inset
     slightly since the list is pulled out over the panel's padding. */
  &:hover {
    border-radius: 3px;
    background: rgb(128 128 128 / 0.14);
  }

  /* Keyboard navigation keeps the caret in the search box, so this is the only
     cue for which row Enter will use. It has to outrank the hover tint. */
  ${({ $active }) =>
    $active &&
    css`
      border-radius: 3px;
      background: rgb(45 114 210 / 0.34);
      box-shadow: inset 0 0 0 1px rgb(45 114 210 / 0.7);
    `}

  &:last-child {
    border-bottom: none;
  }
`

/**
 * The ship tile, mirroring the mini ship panel's grid so the two read
 * identically: avatar, then the name and level stacked over it, then HP and the
 * status label. Only the trailing columns differ, since a search row ends with
 * the per-ship button and the position tag instead of morale and an HP bar.
 */
export const ShipTile = styled.div<{ $avatar?: boolean }>`
  align-items: start;
  display: grid;
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  position: relative;
  white-space: nowrap;

  /* Avatar plus name is capped at 140px, as in the mini panel, so the art does
     not stretch across the row. The spacer column then holds HP and the status
     label flush right, aligned all the way down the list. */
  grid-template-columns:
    ${({ $avatar = true }) => ($avatar ? '50px' : '0')} minmax(35px, 90px)
    1fr 74px 32px;
  grid-template-rows: 20px 13px;
  gap: 2px 6px;
`

export const RowAvatar = styled(Avatar)`
  pointer-events: none;
  align-items: end;
  align-self: center;
  grid-row: 1 / 3;
  grid-column: 1 / 3;
`

// Same treatment as MiniGradient: span the avatar column too, so the ramp has
// room to reach full colour before the name starts.
export const TileGradient = styled(Gradient)`
  grid-row: 1 / 3;
  grid-column: 2 / 3;
  mask-image: linear-gradient(to right, transparent, rgb(0 0 0 / 1));
`

export const TileName = styled.div<{ $avatar?: boolean }>`
  z-index: 2;
  grid-row: 1 / 2;
  grid-column: 2 / 3;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  ${({ $avatar }) => $avatar && overAvatarText({ fontWeight: 600, shadowBlur: '3px' })}
`

export const TileLevel = styled.div<{ $avatar?: boolean }>`
  z-index: 2;
  grid-row: 2 / 3;
  grid-column: 2 / 3;
  font-size: 70%;
  line-height: 1;
  overflow: hidden;
  align-items: center;
  ${({ $avatar }) => $avatar && overAvatarText({ shadowBlur: '3px' })}
`

/**
 * The "other form of" tag, in the spacer column so it sits just left of HP and
 * gives way to the name when the row is narrow.
 */
export const TileFormTag = styled.div`
  grid-row: 1 / 3;
  grid-column: 3 / 4;
  align-self: center;
  justify-self: end;
  min-width: 0;
  max-width: 100%;
  overflow: hidden;

  .bp6-tag {
    max-width: 100%;
  }
`

export const TileHP = styled.span`
  font-size: 110%;
  grid-row: 1 / 3;
  grid-column: 4 / 5;
  align-self: center;
  text-align: right;
`

/**
 * Wide enough for the tag Blueprint draws inside it — at the mini panel's 18px
 * the icon is clipped, since that column carries no tag of its own.
 */
export const TileStatusLabel = styled.div`
  grid-row: 1 / 3;
  grid-column: 5 / 6;
  align-self: center;
  display: flex;
  justify-content: center;
  position: relative;
  z-index: 101;

  .bp6-tag {
    padding: 2px 4px;
  }
`

/**
 * Equipment leads with the game's own gear icon rather than the item artwork:
 * it is the glyph the picker itself shows, and it honours the SVG/PNG icon
 * setting.
 */
export const RowIcon = styled(SlotitemIcon)`
  flex: 0 0 auto;
  width: 26px;
  height: 26px;
  object-fit: contain;
  pointer-events: none;
`

/** The same glyph in a dropdown option, which needs its own gap from the label. */
export const OptionIcon = styled(SlotitemIcon)`
  width: 20px;
  height: 20px;
  margin-right: 6px;
  vertical-align: middle;
  object-fit: contain;
`

/** And in a segmented-control pill, where Blueprint supplies the gap. */
export const PillIcon = styled(SlotitemIcon)`
  width: 18px;
  height: 18px;
  object-fit: contain;
`

/** Aircraft proficiency chevrons, as the ship panel draws them. */
export const RowALevel = styled(ALevel)`
  flex: 0 0 auto;
  margin-bottom: 0;
`

export const Name = styled.div`
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`

/**
 * Every column right of the name is fixed-width so the rows line up: the
 * metadata, the per-ship button and the tags all vary in length ("行 1" vs
 * "行 10", "Lv.9" vs "Lv.178"), which otherwise leaves the column edges ragged.
 */
export const Meta = styled.div`
  flex: 0 0 auto;
  width: 11em;
  font-size: 11px;
  text-align: right;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  opacity: 0.75;
`

/**
 * Fixed width, like Meta above — a tag that resized to its own content made
 * neighboring rows' icons drift out of column. Two segments ("Page 10 · Row
 * 10", "Fleet 4 · Row 6") is what every mode but one shows, and 9.5em is the
 * long-standing width that already fit that case comfortably in every shipped
 * locale, so it stays the default.
 *
 * `$wide` is for the one exception: the remodel scene's その他 tag carries a
 * third segment ("Other · Page 10 · Row 10"), which is the longest tag any
 * mode produces in every shipped locale (checked en/ja/zh-CN/zh-TW/ko —
 * full-width CJK glyphs cost more per character than they save by being
 * shorter words). A tag that still overflows either width — three-digit page
 * numbers, which only a very large single-category inventory would reach —
 * degrades to Blueprint's built-in ellipsis rather than breaking the row.
 */
export const PositionTagEl = styled(Tag)<{ $wide?: boolean }>`
  && {
    flex: 0 0 auto;
    width: ${({ $wide }) => ($wide ? '16em' : '9.5em')};
    justify-content: center;
    text-align: center;
  }
`

export const ListModeTagEl = styled(Tag)`
  && {
    flex: 0 0 auto;
    width: 8em;
    justify-content: center;
    text-align: center;
  }
`

export const Empty = styled.div`
  padding: 16px;
  text-align: center;
  opacity: 0.7;
`

export const ScopeBar = styled(Row)`
  padding: 4px 6px;
  border-radius: 4px;
  background: rgb(45 114 210 / 0.18);
  font-size: 12px;
  /* Ship name + a slot per equipment slot + the count outgrow one line on the
     wider hulls, so let the row break rather than clip inside the panel. */
  flex-wrap: wrap;
`
