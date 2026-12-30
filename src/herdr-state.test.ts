import { it } from 'node:test'
import assert from 'node:assert/strict'
import { agentStatus, YOUR_TURN_MS } from './agent-status.ts'
import { parseHerdrState } from './herdr-state.ts'

const NOW = 1_798_000_000_000
const agent = { id: 'omp', name: null, status: 'working', since: NOW, tool: true }

it('reads a state file and rejects anything else', () => {
  const state = { enabled: true, incognito: false, closed: false, agent, cwd: '/app', project: 'app', agentCount: 1, spaceCount: 1 }
  assert.deepEqual(parseHerdrState(JSON.stringify({ version: 1, ...state })), state)
  for (const source of ['', '{', '[]', 'null', '{}', '{"version":2}']) assert.equal(parseHerdrState(source), null, source)
})

it('hides rather than shows when a field is missing or wrong', () => {
  assert.deepEqual(parseHerdrState('{"version":1,"agent":{"status":"working"},"cwd":7,"agentCount":"3"}'), {
    enabled: false, incognito: true, closed: false, agent: null, cwd: null, project: null, agentCount: 0, spaceCount: 0
  })
})

it('maps what Herdr reports to one status', () => {
  for (const [change, expected] of [
    [{}, 'working'],
    [{ tool: false }, 'thinking'],
    [{ status: 'blocked' }, 'waiting'],
    [{ status: 'done', since: NOW - YOUR_TURN_MS + 1 }, 'waiting'],
    [{ status: 'idle', since: NOW - YOUR_TURN_MS + 1 }, 'waiting'],
    [{ status: 'done', since: NOW - YOUR_TURN_MS }, 'idle'],
    [{ status: 'idle', since: null }, 'idle']
  ] as const) assert.equal(agentStatus({ ...agent, ...change }, null, NOW), expected, JSON.stringify(change))
})

it('shows a mode only while the agent works', () => {
  assert.equal(agentStatus({ ...agent, tool: false }, 'ultracode', NOW), 'ultracode')
  assert.equal(agentStatus({ ...agent, status: 'blocked' }, 'ultracode', NOW), 'waiting')
})
