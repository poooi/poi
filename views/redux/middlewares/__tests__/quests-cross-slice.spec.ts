import { applyMiddleware, createStore } from 'redux'
import {
  createAPIReqKaisouPowerupResponseAction,
  createAPIReqKousyouDestroyitem2ResponseAction,
  createAPIReqMapNextResponseAction,
  createAPIReqMissionResultResponseAction,
  createAPIReqPracticeResultResponseAction,
  createInfoQuestsApplyProgressAction,
} from 'views/redux/actions'
import { createBattleResultAction } from 'views/redux/battle'
import powerupFixture from 'views/redux/info/__tests__/__fixtures__/api_req_kaisou_powerup_consumes_material_ships.json'
import destroyItemFixture from 'views/redux/info/__tests__/__fixtures__/api_req_kousyou_destroyitem2_multiple_slots.json'
import mapNextFixture from 'views/redux/info/__tests__/__fixtures__/api_req_map_next_with_itemget.json'
import missionResultFixture from 'views/redux/info/__tests__/__fixtures__/api_req_mission_result_success.json'
import practiceResultFixture from 'views/redux/info/__tests__/__fixtures__/api_req_practice_battle_result_rank_a.json'
import { describe, it, expect } from 'vitest'

import { questsCrossSliceMiddleware } from '../quests-cross-slice'

type PayloadOf<AC> = AC extends (payload: infer P) => unknown ? P : never

type ApplyProgressAction = ReturnType<typeof createInfoQuestsApplyProgressAction>

function isApplyProgressAction(action: unknown): action is ApplyProgressAction {
  return (
    typeof action === 'object' &&
    action !== null &&
    'type' in action &&
    action.type === createInfoQuestsApplyProgressAction.type
  )
}

function createCaptureStore(preloadedState: unknown) {
  const seen: unknown[] = []
  const captureMiddleware = () => (next: (a: unknown) => unknown) => (action: unknown) => {
    seen.push(action)
    return next(action)
  }

  const store = createStore(
    // middleware reads store.getState(); reducer can be a noop
    (state = preloadedState) => state,
    preloadedState,
    applyMiddleware(questsCrossSliceMiddleware, captureMiddleware),
  )

  return {
    store,
    seen,
  }
}

describe('questsCrossSliceMiddleware', () => {
  it('dispatches practice progress events with fleet meta', () => {
    const { store, seen } = createCaptureStore({
      sortie: { sortieStatus: [true] },
      info: {
        fleets: { 0: { api_ship: [1] } },
        ships: { 1: { api_ship_id: 1 } },
      },
      const: {
        $ships: { 1: { api_id: 1, api_name: 'A', api_stype: 1, api_ctype: 1 } },
      },
    })

    store.dispatch(
      createAPIReqPracticeResultResponseAction(
        practiceResultFixture satisfies PayloadOf<typeof createAPIReqPracticeResultResponseAction>,
      ),
    )

    const dispatched = seen.filter(isApplyProgressAction)
    expect(dispatched).toHaveLength(3)

    const payloads = dispatched.map((a) => a.payload)
    expect(payloads.map((p) => p.event)).toEqual(['practice', 'practice_win', 'practice_win_a'])
    payloads.forEach((p) => {
      expect(p.delta).toBe(1)
      expect(p.options).toEqual({
        shipname: ['A'],
        shiptype: [1],
        shipclass: [1],
        // the ids this ship counts as; no remodels in this fixture
        shipIds: [[1]],
        flagshipLevel: 0,
        flagshipEquips: [null],
      })
    })
  })

  it('dispatches mission_success with mission name', () => {
    const { store, seen } = createCaptureStore({})

    store.dispatch(
      createAPIReqMissionResultResponseAction(
        missionResultFixture satisfies PayloadOf<typeof createAPIReqMissionResultResponseAction>,
      ),
    )

    const dispatched = seen.filter(isApplyProgressAction)
    expect(dispatched).toHaveLength(1)
    expect(dispatched[0].payload).toEqual({
      event: 'mission_success',
      options: { mission: '長距離練習航海' },
      delta: 1,
    })
  })

  it('dispatches destroy_item by type2 counts, slotitemId, and times', () => {
    const { store, seen } = createCaptureStore({
      info: {
        equips: {
          46555: { api_slotitem_id: 10 },
          46569: { api_slotitem_id: 10 },
          46597: { api_slotitem_id: 10 },
          46624: { api_slotitem_id: 10 },
          46546: { api_slotitem_id: 10 },
          46357: { api_slotitem_id: 10 },
        },
      },
      const: {
        $equips: {
          10: { api_type: [0, 0, 2] },
        },
      },
    })

    store.dispatch(
      createAPIReqKousyouDestroyitem2ResponseAction(
        destroyItemFixture satisfies PayloadOf<
          typeof createAPIReqKousyouDestroyitem2ResponseAction
        >,
      ),
    )

    const dispatched = seen.filter(isApplyProgressAction)
    expect(dispatched).toHaveLength(4)

    expect(dispatched[0].payload).toEqual({
      event: 'destory_item',
      options: expect.objectContaining({ slotitemType2: 2 }),
      delta: 6,
    })
    expect(dispatched[1].payload).toEqual({
      event: 'destory_item',
      options: expect.objectContaining({ slotitemId: 10 }),
      delta: 6,
    })
    expect(dispatched[2].payload).toEqual({
      event: 'destory_item',
      options: expect.objectContaining({ times: 1 }),
      delta: 1,
    })
    expect(dispatched[3].payload).toEqual({
      event: 'destory_item',
      options: expect.objectContaining({ pieces: 1 }),
      delta: 6,
    })
  })

  it('dispatches remodel_ship with times and materialShipTypes built from material ships', () => {
    const { store, seen } = createCaptureStore({
      info: {
        ships: {
          28343: { api_stype: 3 }, // CL - material ship 1
          28338: { api_stype: 3 }, // CL - material ship 2
        },
      },
    })

    store.dispatch(
      createAPIReqKaisouPowerupResponseAction(
        powerupFixture satisfies PayloadOf<typeof createAPIReqKaisouPowerupResponseAction>,
      ),
    )

    const dispatched = seen.filter(isApplyProgressAction)
    expect(dispatched).toHaveLength(1)
    expect(dispatched[0].payload).toEqual({
      event: 'remodel_ship',
      options: { times: 1, materialShipTypes: [3, 3] },
      delta: 1,
    })
  })

  it('dispatches reach_mapcell with map meta and fleet meta', () => {
    const { store, seen } = createCaptureStore({
      battle: { result: { deckShipId: [1] } },
      info: {
        ships: { 1: { api_ship_id: 1 } },
      },
      const: {
        $ships: { 1: { api_id: 1, api_name: 'A', api_stype: 1, api_ctype: 1 } },
      },
    })

    store.dispatch(
      createAPIReqMapNextResponseAction(
        mapNextFixture satisfies PayloadOf<typeof createAPIReqMapNextResponseAction>,
      ),
    )

    const dispatched = seen.filter(isApplyProgressAction)
    expect(dispatched).toHaveLength(1)

    expect(dispatched[0].payload).toEqual({
      event: 'reach_mapcell',
      options: {
        mapcell: 1,
        maparea: 22,
        shipname: ['A'],
        shiptype: [1],
        shipclass: [1],
        shipIds: [[1]],
        flagshipLevel: 0,
        flagshipEquips: [null],
      },
      delta: 1,
    })
  })

  it.each([
    ['the first fleet', [true, false, false, false], 1],
    ['another fleet', [false, false, true, false], 3],
    ['a combined fleet', [true, true, false, false], 1],
  ])('says that %s fought', (_, sortieStatus, fleetId) => {
    const { store, seen } = createCaptureStore({ sortie: { sortieStatus } })
    store.dispatch(
      createBattleResultAction({ valid: true, rank: 'S', boss: true, map: 23, mapCell: 1 }),
    )
    const dispatched = seen.filter(isApplyProgressAction)
    expect(dispatched.map(({ payload }) => payload.event)).toContain('battle_boss_win_rank_s')
    dispatched.forEach(({ payload }) => expect(payload.options).toMatchObject({ fleetId }))
  })
})
