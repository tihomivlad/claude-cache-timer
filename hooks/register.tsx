import { atom, read, update } from 'claude-code'
import type { Register, SessionContextUsage, SessionRateLimit } from 'claude-code'

import type { Meter, UsageSnapshot } from '../types'

/** The prompt cache in this session lives one hour after its last use. */
const TTL_MS = 60 * 60 * 1000
/** Turn amber when this little time is left. */
const WARN_MS = 10 * 60 * 1000

const lastTurnAt = atom({ plugin: 'cache-timer', key: 'lastTurnAt' } as const, null)
const isBusy = atom({ plugin: 'cache-timer', key: 'isBusy' } as const, false)
const tick = atom({ plugin: 'cache-timer', key: 'tick' } as const, 0)
const usage = atom({ plugin: 'cache-timer', key: 'usage' } as const, null)

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function describe(last: number | null, busy: boolean, now: number): { text: string; tone: 'ok' | 'warn' | 'expired' | 'idle' } {
  if (busy) return { text: 'Cache: in use', tone: 'ok' }
  if (last === null) return { text: 'Cache: starts with your first message', tone: 'idle' }
  const left = last + TTL_MS - now
  if (left <= 0) return { text: 'Cache expired: your next message re-reads the whole conversation', tone: 'expired' }
  const minutes = Math.ceil(left / 60000)
  return { text: `Cache: ${minutes} min left`, tone: left <= WARN_MS ? 'warn' : 'ok' }
}

/** 97000 → "97k", 1000000 → "1M". */
export function formatTokens(n: number): string {
  if (n >= 1_000_000) {
    const m = n / 1_000_000
    return `${Number.isInteger(m) ? m : m.toFixed(1)}M`
  }
  if (n >= 1000) return `${Math.round(n / 1000)}k`
  return `${n}`
}

/** "resets in 1h 44m" when under a day away, else "resets Oct 26". */
export function formatReset(resetsAt: string | undefined, now: number): string {
  if (!resetsAt) return ''
  const at = Date.parse(resetsAt)
  if (!Number.isFinite(at)) return ''
  const left = at - now
  if (left <= 0) return 'resetting now'
  if (left < 24 * 60 * 60 * 1000) {
    const totalMin = Math.ceil(left / 60000)
    const h = Math.floor(totalMin / 60)
    const m = totalMin % 60
    return h > 0 ? `resets in ${h}h ${m}m` : `resets in ${m}m`
  }
  const d = new Date(at)
  return `resets ${MONTHS[d.getMonth()]} ${d.getDate()}`
}

export function snapshot(context: SessionContextUsage, limits: SessionRateLimit[]): UsageSnapshot {
  const limit = (kind: string): Meter | null => {
    const r = limits.find(l => l.kind === kind)
    return r ? { percent: r.percentUsed, resetsAt: r.resetsAt } : null
  }
  return {
    context:
      context.percent === undefined
        ? null
        : { percent: context.percent, tokens: context.tokens, window: context.window },
    fiveHour: limit('five_hour'),
    weekly: limit('seven_day'),
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const result = await next(e)
    // Redraw once a minute so the countdowns move on their own.
    $.clock.every(60 * 1000, () => update($, tick, n => n + 1))
    const u = await $.session.usage()
    await update($, usage, () => snapshot(u.context, u.rateLimits))
    return result
  })

  on('session.measure', async ($, e, next) => {
    await update($, usage, () => snapshot(e.context, e.rateLimits))
    return next(e)
  })

  on('turn.start', async ($, e, next) => {
    await update($, isBusy, () => true)
    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    const now = await $.clock.now()
    await update($, lastTurnAt, () => now)
    await update($, isBusy, () => false)
    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)

    await read($, tick)
    const now = await $.clock.now()
    const { text, tone } = describe(await read($, lastTurnAt), await read($, isBusy), now)
    const u = await read($, usage)
    const { Box, Text } = $.ui.resolve(e)
    const color = tone === 'expired' ? 'error' : tone === 'warn' ? 'warning' : undefined
    const isTerminal = e.surface === 'terminal'

    const meter = (key: string, label: string, m: Meter | null, sub: string) => {
      const pct = m === null ? 0 : Math.max(0, Math.min(100, Math.round(m.percent)))
      // Translucent tints: the text on top keeps its own color and stays readable.
      const fill = isTerminal
        ? pct >= 90 ? 'diffRemoved' : pct >= 75 ? 'warning' : 'diffAdded'
        : pct >= 90 ? 'rgba(220, 60, 60, 0.38)' : pct >= 75 ? 'rgba(230, 160, 20, 0.42)' : 'rgba(40, 170, 90, 0.38)'
      const parts = [label, m === null ? '–' : `${pct}%`, m === null ? 'no reading yet' : sub].filter(Boolean)
      // One line per meter: the label itself is the bar, its background filling up.
      return (
        <Box
          key={key}
          position="relative"
          flexGrow={1}
          minWidth={0}
          overflow="hidden"
          paddingX={1}
          backgroundColor={isTerminal ? 'userMessageBackground' : 'rgba(128, 128, 128, 0.16)'}
        >
          {pct > 0 ? (
            <Box position="absolute" top={0} left={0} bottom={0} width={`${pct}%`} backgroundColor={fill} />
          ) : null}
          <Text wrap="truncate-end">{parts.join(' · ')}</Text>
        </Box>
      )
    }

    const ctx = u?.context ?? null
    const ctxSub =
      ctx && ctx.tokens !== undefined && ctx.window !== undefined
        ? `${formatTokens(ctx.tokens)} of ${formatTokens(ctx.window)} tokens`
        : ''

    return (
      <Box flexDirection="column" gap="xs">
        <Box gap="sm">
          {meter('context', 'Context', ctx, ctxSub)}
          {meter('five', '5-hour limit', u?.fiveHour ?? null, formatReset(u?.fiveHour?.resetsAt, now))}
          {meter('week', 'Weekly limit', u?.weekly ?? null, formatReset(u?.weekly?.resetsAt, now))}
        </Box>
        <Text color={color} dimColor={color === undefined}>
          {text}
        </Text>
      </Box>
    )
  })
}
