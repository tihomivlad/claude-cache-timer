import { expect, mock, test } from 'claude-code/testing'

const BAND = {
  plugin: 'cache-timer',
  component: 'AbovePrompt',
  requestId: 'above-prompt',
  props: { hasSurvey: false },
} as const

/** The last request of a real 1M-window session before it auto-compacted: 368,917 tokens in all. */
const LAST = { input_tokens: 2, cache_creation_input_tokens: 4746, cache_read_input_tokens: 361818, output_tokens: 2351 }
/** A request from the middle of the same window: 183,500 tokens in all, half of the limit. */
const HALF = { input_tokens: 500, cache_creation_input_tokens: 1000, cache_read_input_tokens: 180000, output_tokens: 2000 }

const usageOf = (apiUsage: typeof LAST | null, isAutoCompactEnabled = true): any => ({
  startedAt: 0,
  rateLimits: [{ kind: 'five_hour', percentUsed: 12 }],
  context: {
    window: 1_000_000,
    ...(apiUsage ? { tokens: 366_566, percent: 37 } : {}),
    breakdown: {
      rawMaxTokens: 400_000,
      isAutoCompactEnabled,
      ...(isAutoCompactEnabled ? { autoCompactThreshold: 367_000 } : {}),
      apiUsage,
    },
  },
})

const world = (on: any, first: any) => {
  const held = { usage: first, reads: 0 }
  mock.clock(on)
  on('session.usage', () => (held.reads++, { value: held.usage }))
  on('session.start', (_: any, e: any) => ({ cwd: e.cwd }))
  on('session.measure', (_: any, e: any) => ({ changed: e.changed }))
  return held
}
const START = { cwd: '/', surface: 'desktop', isInteractive: true } as const

const label = async ($: any, surface = 'desktop') => {
  const ui = await $.ui.mount({ ...BAND, surface })
  const text = (await ui.find({ type: 'Text', text: /^Context/ }))?.text
  await ui.unmount()
  return text
}

const step = async ($: any, index: number, agentId?: string) => {
  const call = $.turn.step({ turnId: 't', index, model: 'claude-opus-5-6', messageCount: 1, ...(agentId ? { agentId } : {}) })
  for await (const _ of call);
  return call.result
}

test('a session about to auto-compact reads as full, on every surface', async ($, on) => {
  world(on, usageOf(LAST))
  await $.session.start(START)
  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile']) {
    expect(await label($, surface)).toBe('Context · 100% · 369k of 367k to auto-compact')
  }
})

test('with auto-compact off, the window itself is the limit', async ($, on) => {
  world(on, usageOf(LAST, false))
  await $.session.start(START)
  expect(await label($)).toBe('Context · 92% · 369k of 400k tokens')
})

test('a new session has no reading', async ($, on) => {
  world(on, usageOf(null))
  await $.session.start(START)
  expect(await label($)).toBe('Context · – · no reading yet')
})

test('the end of a turn measures against the auto-compact limit', async ($, on) => {
  const held = world(on, usageOf(null))
  await $.session.start(START)
  held.usage = usageOf(HALF)
  const { context, rateLimits } = usageOf(HALF)
  const { breakdown, ...bare } = context
  await $.session.measure({ context: bare, rateLimits, changed: ['context'] } as any)
  expect(await label($)).toBe('Context · 50% · 184k of 367k to auto-compact')
})

test('the meter moves inside a turn, and a subagent does not move it', async ($, on) => {
  const held = world(on, usageOf(null))
  let answer = HALF
  on('turn.step', async function* (_: any, e: any) {
    return { turnId: e.turnId, index: e.index, answer: '', toolUses: [], stopReason: 'tool_use', usage: { ...answer, model: e.model } }
  } as any)
  await $.session.start(START)
  await step($, 0)
  expect(await label($)).toBe('Context · 50% · 184k of 367k to auto-compact')

  const reads = held.reads
  answer = LAST
  await step($, 0, 'agent-1')
  expect(await label($)).toBe('Context · 50% · 184k of 367k to auto-compact')
  await step($, 1)
  expect(await label($)).toBe('Context · 100% · 369k of 367k to auto-compact')
  // Later steps of a turn reuse the limit.
  expect(held.reads).toBe(reads)
})

test('compacting clears the old count; a precompute or a skip does not', async ($, on) => {
  world(on, usageOf(LAST))
  const messages = [{ role: 'user', text: 'hi', toolUses: [] }]
  let result: any = { messages }
  on('session.compact', () => result)
  await $.session.start(START)
  await $.session.compact({ trigger: 'precompute', messages } as any)
  result = { skip: 'no' }
  await $.session.compact({ trigger: 'auto', messages } as any)
  expect(await label($)).toBe('Context · 100% · 369k of 367k to auto-compact')
  result = { messages }
  await $.session.compact({ trigger: 'auto', messages } as any)
  expect(await label($)).toBe('Context · – · no reading yet')
})
