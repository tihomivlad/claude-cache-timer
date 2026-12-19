import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

/** The prompt cache in this session lives one hour after its last use. */
const TTL_MS = 60 * 60 * 1000
/** Turn amber when this little time is left. */
const WARN_MS = 10 * 60 * 1000

const lastTurnAt = atom({ plugin: 'cache-timer', key: 'lastTurnAt' } as const, null)
const isBusy = atom({ plugin: 'cache-timer', key: 'isBusy' } as const, false)
const tick = atom({ plugin: 'cache-timer', key: 'tick' } as const, 0)

export function describe(last: number | null, busy: boolean, now: number): { text: string; tone: 'ok' | 'warn' | 'expired' | 'idle' } {
  if (busy) return { text: 'Cache: in use', tone: 'ok' }
  if (last === null) return { text: 'Cache: starts with your first message', tone: 'idle' }
  const left = last + TTL_MS - now
  if (left <= 0) return { text: 'Cache expired: your next message re-reads the whole conversation', tone: 'expired' }
  const minutes = Math.ceil(left / 60000)
  return { text: `Cache: ${minutes} min left`, tone: left <= WARN_MS ? 'warn' : 'ok' }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const result = await next(e)
    // Redraw once a minute so the countdown moves on its own.
    $.clock.every(60 * 1000, () => update($, tick, n => n + 1))
    return result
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
    const { text, tone } = describe(await read($, lastTurnAt), await read($, isBusy), await $.clock.now())
    const { Box, Text } = $.ui.resolve(e)
    const color = tone === 'expired' ? 'error' : tone === 'warn' ? 'warning' : undefined

    return (
      <Box gap="sm">
        <Text color={color} dimColor={color === undefined}>
          {text}
        </Text>
      </Box>
    )
  })
}
