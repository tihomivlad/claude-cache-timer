/** One usage meter as the band draws it: a percentage and the line beneath it. */
export type Meter = {
  /** 0 to 100, as reported by the engine. */
  percent: number
  /** For context: tokens used. */
  tokens?: number
  /** For context: the model's window, in tokens. */
  window?: number
  /** For rate limits: when the window resets, as an ISO 8601 timestamp. */
  resetsAt?: string
}

/** The latest figures `session.measure` reported. */
export type UsageSnapshot = {
  context: Meter | null
  fiveHour: Meter | null
  weekly: Meter | null
}

declare module 'claude-code' {
  interface PluginState {
    'cache-timer': {
      /** Epoch ms when the last turn ended (the cache was last refreshed), or null before any turn. */
      lastTurnAt: number | null
      /** True while a turn is running (the cache is in use). */
      isBusy: boolean
      /** Minute tick, bumped once a minute so the band redraws. */
      tick: number
      /** Context, 5-hour and weekly usage, or null before the first reading. */
      usage: UsageSnapshot | null
    }
  }
}
