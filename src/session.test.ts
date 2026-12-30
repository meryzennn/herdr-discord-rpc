import { it } from 'node:test'
import assert from 'node:assert/strict'
import { createAgentRegistry } from './agent-registry.ts'
import type { HerdrState } from './herdr-state.ts'
import type { PresenceActivity } from './presence.ts'
import { createSession, type Lookup } from './session.ts'

const T0 = 1_798_000_000_000
const AGENT = { id: 'omp', name: 'oh-my-pi', status: 'working', since: T0, tool: true }
const STATE: HerdrState = {
  enabled: true, incognito: false, closed: false, agent: AGENT, cwd: '/home/me/secret-app', project: 'secret-app', agentCount: 3, spaceCount: 2
}
const FILES: Lookup = {
  mode: null, effort: 'high', tokens: 42_000, prompts: 11, model: 'Claude Opus 5.6', repoUrl: 'https://github.com/owner/secret-app'
}

function harness() {
  const h = {
    state: STATE as HerdrState | null, now: T0, online: true, sent: [] as PresenceActivity[], cleared: 0, lookups: 0,
    /** Runs between building an activity and sending it, like a slow Discord login. */
    beforeSend: () => {},
    tick: () => session.tick()
  }
  let shown = false
  const session = createSession({
    readState: () => h.state,
    lookup: async () => { h.lookups += 1; return FILES },
    registry: createAgentRegistry(),
    now: () => h.now,
    transport: {
      async apply(activity, canPublish) {
        h.beforeSend()
        shown = h.online && canPublish?.() !== false
        if (shown) h.sent.push(activity)
        return shown
      },
      async clear() { h.cleared += 1; shown = false; return true },
      async destroy() { shown = false },
      connectionGeneration: () => 0,
      isConnected: () => shown,
      lastError: () => h.online ? null : 'Discord RPC login failed (code: 2)'
    }
  })
  return h
}

it('builds the full card from the state and the files on this computer', async () => {
  const h = harness()
  assert.deepEqual(await h.tick(), { state: 'connected', error: null })
  const card = h.sent[0]!
  assert.equal(card.details, 'Oh My Pi · 3 agents · Working')
  assert.equal(card.state, '📁 secret-app · 2 spaces')
  assert.equal(card.largeImageText, 'This session: 11 prompts · 42k tokens')
  assert.equal(card.smallImageText, 'Claude Opus 5.6 · high')
  assert.equal(card.buttons?.[0]?.url, 'https://github.com/owner/secret-app')
})

it('sends at most one update per 4 seconds, and then the newest state', async () => {
  const h = harness()
  await h.tick()
  for (const agentCount of [4, 5, 6]) {
    h.now += 1000
    h.state = { ...STATE, agentCount }
    await h.tick()
  }
  assert.equal(h.sent.length, 1)
  h.now += 1000
  await h.tick()
  assert.deepEqual(h.sent.map(card => card.details), ['Oh My Pi · 3 agents · Working', 'Oh My Pi · 6 agents · Working'])
})

it('applies Incognito at once, without folder, space count or repository, and keeps the timer', async () => {
  const h = harness()
  await h.tick()
  h.now += 1000
  h.state = { ...STATE, incognito: true }
  await h.tick()
  assert.equal(h.sent.length, 2)
  assert.deepEqual([h.sent[1]!.details, h.sent[1]!.state], ['Working on Herdr', 'Oh My Pi · 3 agents · Working'])
  assert.doesNotMatch(JSON.stringify(h.sent[1]), /secret|spaces/)
  assert.deepEqual(h.sent[1]!.startTimestamp, h.sent[0]!.startTimestamp)
})

it('drops an activity when the user turns on Incognito or pauses while it is on its way', async () => {
  for (const change of [{ incognito: true }, { enabled: false }]) {
    const h = harness()
    h.beforeSend = () => { h.state = { ...STATE, ...change } }
    await h.tick()
    assert.deepEqual(h.sent, [])
  }
})

it('clears at once on pause, stays paused through an Incognito change, and starts a new timer', async () => {
  const h = harness()
  await h.tick()
  h.now += 1000
  h.state = { ...STATE, enabled: false }
  assert.deepEqual(await h.tick(), { state: 'paused', error: null })
  h.state = { ...STATE, enabled: false, incognito: true }
  await h.tick()
  assert.deepEqual([h.cleared, h.sent.length], [1, 1])
  h.now += 1000
  h.state = { ...STATE, incognito: true }
  await h.tick()
  assert.equal(h.sent[1]!.details, 'Working on Herdr')
  assert.equal(h.sent[1]!.startTimestamp?.getTime(), h.now)
})

it('shows a bare card with the same timer when the space has no agent', async () => {
  const h = harness()
  await h.tick()
  h.now += 5000
  h.state = { ...STATE, agent: null }
  await h.tick()
  assert.deepEqual(h.sent[1], { details: '', state: '', startTimestamp: h.sent[0]!.startTimestamp })
})

it('does not look for files of an agent on another machine', async () => {
  const h = harness()
  h.state = { ...STATE, cwd: null }
  await h.tick()
  assert.equal(h.lookups, 0)
  assert.equal(h.sent[0]!.smallImageText, 'Oh My Pi')
  assert.equal(h.sent[0]!.buttons, undefined)
})

it('reads the files again every 10 seconds, or when the agent changes', async () => {
  const h = harness()
  for (let second = 0; second < 10; second++) { await h.tick(); h.now += 1000 }
  assert.equal(h.lookups, 1)
  await h.tick()
  assert.equal(h.lookups, 2)
  h.state = { ...STATE, agent: { ...AGENT, tool: false } }
  await h.tick()
  assert.equal(h.lookups, 3)
})

it('reads the files of an agent at rest once a minute', async () => {
  const h = harness()
  h.state = { ...STATE, agent: { ...AGENT, status: 'done' } }
  for (let second = 0; second < 60; second++) { await h.tick(); h.now += 1000 }
  assert.equal(h.lookups, 1)
  await h.tick()
  assert.equal(h.lookups, 2)
})

it('reports a missing Discord and tries again after 10 seconds', async () => {
  const h = harness()
  h.online = false
  assert.deepEqual(await h.tick(), { state: 'waiting', error: 'Discord RPC login failed (code: 2)' })
  h.online = true
  h.now += 9000
  assert.equal((await h.tick()).state, 'waiting')
  h.now += 1000
  assert.equal((await h.tick()).state, 'connected')
})

it('turns Your turn into Idle by itself after 2 minutes', async () => {
  const h = harness()
  h.state = { ...STATE, agent: { ...AGENT, status: 'done' } }
  await h.tick()
  h.now += 2 * 60_000
  await h.tick()
  assert.deepEqual(h.sent.map(card => card.details.split(' · ').at(-1)), ['Your turn', 'Idle'])
})
