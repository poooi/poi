import { createSlice } from '@reduxjs/toolkit'
import { unset } from 'lodash'
import { type Config, config } from 'views/env'
import { remoteConfigSnapshot } from 'views/env-parts/remote-snapshot'
import { reduxSet } from 'views/utils/tools'

import { createConfigAction } from '../actions'
import { createConfigDeleteAction } from '../actions/config'

const configSlice = createSlice({
  name: 'config',
  initialState: remoteConfigSnapshot(config.get('')) satisfies Config,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(createConfigAction, (state, { payload }) => {
        const { path, value } = payload
        return reduxSet(state, path.split('.'), value)
      })
      .addCase(createConfigDeleteAction, (state, { payload }) => {
        const { path } = payload
        const next = reduxSet(state, path.split('.'), undefined)
        unset(next, path)
        return next
      })
  },
})

export const reducer = configSlice.reducer
