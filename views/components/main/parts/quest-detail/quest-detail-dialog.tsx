import type { RootState } from 'views/redux/reducer-factory'

import { Intent, ProgressBar, Tag } from '@blueprintjs/core'
import React, { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useSelector } from 'react-redux'
import { css, styled } from 'styled-components'
import { FleetMark } from 'views/components/etc/fleet-mark'
import { openShipSearch } from 'views/components/etc/global-search/event'
import {
  MODAL_CLOSE_ROOM,
  PanelModal,
  type PanelModalState,
} from 'views/components/etc/panel-modal'
import { progressSteps } from 'views/redux/info/quests'
import { escapeI18nKey } from 'views/utils/tools'

import {
  buildQuestRequirements,
  formatCount,
  questPeriod,
  type QuestPeriod,
  type RequirementLine,
} from './requirements'

const Header = styled.div`
  align-items: center;
  display: flex;
  flex: none;
  font-size: 14px;
  font-weight: 600;
  gap: 8px;
  min-height: 30px;
  min-width: 0;

  /* room for the close button pinned to the panel corner */
  padding-right: ${MODAL_CLOSE_ROOM};
`

const Body = styled.div`
  min-height: 0;
  overflow-y: auto;
`

const CatIndicator = styled.span`
  align-self: stretch;
  flex: none;
  width: 4px;
`

const Title = styled.span`
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`

const Section = styled.section`
  & + & {
    border-top: 1px solid rgb(128 128 128 / 0.25);
    margin-top: 10px;
    padding-top: 10px;
  }
`

const SectionLabel = styled.div`
  font-size: 12px;
  margin-bottom: 6px;
  opacity: 0.65;
`

const Detail = styled.div`
  white-space: pre-line;
`

const Lines = styled.dl<{ $compact?: boolean }>`
  display: grid;
  gap: 2px 12px;
  grid-template-columns: max-content minmax(0, 1fr);
  margin: 0;

  dt {
    opacity: 0.7;
  }

  dd {
    margin: 0;
  }

  ${({ $compact }) =>
    $compact &&
    css`
      font-size: 12px;
      grid-column: 1 / -1;
      padding-left: 12px;
    `}
`

const SubgoalRow = styled.div<{ $wide: boolean }>`
  align-items: center;
  display: grid;
  gap: 2px 10px;
  grid-template-columns: minmax(0, 1fr) 80px ${({ $wide }) => ($wide ? '112px' : '56px')};
  padding: 3px 0;
`

const SubgoalCount = styled.span`
  font-variant-numeric: tabular-nums;
  text-align: right;
`

const Fleets = styled.dd`
  align-items: center;
  display: flex;
  gap: 0.35em;

  svg {
    height: 1.3em;
  }
`

const ShipLink = styled.button`
  background: none;
  border: 0;
  color: inherit;
  cursor: pointer;
  font: inherit;
  padding: 0;
  text-decoration: underline dotted rgb(128 128 128 / 0.8);
  text-underline-offset: 3px;

  &:hover {
    text-decoration: underline;
  }
`

const RequirementLines = ({
  lines,
  compact,
  children,
}: {
  lines: RequirementLine[]
  compact?: boolean
  /** extra rows (dt/dd pairs) sharing the same columns */
  children?: React.ReactNode
}) => (
  <Lines $compact={compact}>
    {lines.map(({ label, parts }, i) => (
      <React.Fragment key={i}>
        <dt>{label}</dt>
        <dd>
          {parts.map((part, j) =>
            typeof part === 'string' ? (
              part
            ) : (
              // opens over this dialog, which stays up underneath
              <ShipLink key={j} type="button" onClick={() => openShipSearch(part.ship)}>
                {part.text}
              </ShipLink>
            ),
          )}
        </dd>
      </React.Fragment>
    ))}
    {children}
  </Lines>
)

const periodKey = (period: QuestPeriod) => `main:QuestPeriod_${period.kind}`

export interface QuestDetailDialogProps {
  modal: PanelModalState
  questNo: number
  title: string
  detail: string
  bulletColor: string
  /** see `makeQualifyingFleetsSelector` in task-panel: null when the quest has no fleet rule */
  qualifyingFleets: string | null
}

type QuestDetailContentProps = Omit<QuestDetailDialogProps, 'modal'>

/** Only rendered while the modal is up, so a closed one costs its row nothing. */
const QuestDetailContent = ({
  questNo,
  title,
  detail,
  bulletColor,
  qualifyingFleets,
}: QuestDetailContentProps) => {
  const { t } = useTranslation(['main', 'resources', 'data'])
  const goal = useSelector((state: RootState) => state.info?.quests?.questGoals?.[questNo])
  const record = useSelector((state: RootState) => state.info?.quests?.records?.[questNo])
  const $ships = useSelector((state: RootState) => state.const?.$ships)
  const $shipTypes = useSelector((state: RootState) => state.const?.$shipTypes)
  const $equips = useSelector((state: RootState) => state.const?.$equips)
  const $equipTypes = useSelector((state: RootState) => state.const?.$equipTypes)

  const view = useMemo(
    () =>
      buildQuestRequirements(goal, record, {
        $ships,
        $shipTypes,
        $equips,
        $equipTypes,
        name: (raw) => t(`resources:${raw}`, { keySeparator: 'chiba' }),
        t: (key, options) => t(key, options),
      }),
    [goal, record, $ships, $shipTypes, $equips, $equipTypes, t],
  )
  const period = questPeriod(goal)
  const steps = view.subgoals.map((subgoal) => progressSteps(subgoal.key, subgoal))
  const count = steps.reduce((sum, [done]) => sum + done, 0)
  const required = steps.reduce((sum, [, all]) => sum + all, 0)
  // every row is a grid of its own, so they have to agree on the width of the counts
  const wide = view.subgoals.some((subgoal) => subgoal.required >= 1000)

  return (
    <>
      <Header>
        <CatIndicator style={{ backgroundColor: bulletColor }} />
        <Title>{title}</Title>
        <Tag minimal intent={Intent.PRIMARY}>
          {t(periodKey(period), period.kind === 'yearly' ? { month: period.month } : undefined)}
        </Tag>
        {goal?.resetInterval ? <Tag minimal>{t('main:QuestPeriod_resetsDaily')}</Tag> : null}
      </Header>
      <Body>
        {detail && (
          <Section>
            <Detail>{detail}</Detail>
          </Section>
        )}
        {(view.shared.length > 0 || qualifyingFleets !== null) && (
          <Section>
            <SectionLabel>{t('main:QuestReq_requirements')}</SectionLabel>
            <RequirementLines lines={view.shared}>
              {qualifyingFleets !== null && (
                <>
                  <dt>{t('main:QuestReq_qualifying')}</dt>
                  {qualifyingFleets === '' ? (
                    <dd>{t('main:No fleet meets composition requirements')}</dd>
                  ) : (
                    <Fleets>
                      {qualifyingFleets.split(', ').map((fleetId) => (
                        <FleetMark key={fleetId} fleetId={Number(fleetId)} />
                      ))}
                    </Fleets>
                  )}
                </>
              )}
            </RequirementLines>
          </Section>
        )}
        <Section>
          <SectionLabel>
            {t('main:QuestReq_progress')} {count} / {required}
          </SectionLabel>
          {view.subgoals.map((subgoal) => {
            const done = subgoal.count >= subgoal.required
            const description = t(`data:${escapeI18nKey(subgoal.description)}`)
            return (
              <SubgoalRow key={subgoal.key} className="quest-subgoal" $wide={wide}>
                <span>{description}</span>
                <ProgressBar
                  aria-label={description}
                  animate={false}
                  stripes={false}
                  intent={done ? Intent.SUCCESS : Intent.PRIMARY}
                  value={subgoal.required ? subgoal.count / subgoal.required : 0}
                />
                <SubgoalCount>
                  {formatCount(subgoal.count)} / {formatCount(subgoal.required)}
                </SubgoalCount>
                {subgoal.conditions.length > 0 && (
                  <RequirementLines lines={subgoal.conditions} compact />
                )}
              </SubgoalRow>
            )
          })}
        </Section>
      </Body>
    </>
  )
}

export const QuestDetailDialog = ({ modal, ...props }: QuestDetailDialogProps) => (
  <PanelModal
    modal={modal}
    className="quest-detail-backdrop"
    panelClassName="quest-detail-dialog"
    maxWidth={560}
    aria-label={props.title}
  >
    <QuestDetailContent {...props} />
  </PanelModal>
)
