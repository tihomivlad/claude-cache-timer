declare module 'claude-code' {
  interface PluginState {
    'cache-timer': {
      /** Epoch ms when the last turn ended (the cache was last refreshed), or null before any turn. */
      lastTurnAt: number | null
      /** True while a turn is running (the cache is in use). */
      isBusy: boolean
      /** Minute tick, bumped once a minute so the band redraws. */
      tick: number
    }
  }
}

export {}
