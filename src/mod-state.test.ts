import { it } from 'node:test'
import assert from 'node:assert/strict'
// @ts-expect-error The mod is plain JavaScript, because Herdr loads it as it is.
import { buildState } from '../mods/herdr-discord-rpc/state.js'
import { parseHerdrState } from './herdr-state.ts'

const agent = (address: string, space: string, change: object = {}) => ({
  address, space, app: 'omp', status: 'working', since: 1000, seq: 1, focused: false,
  program: { key: 'omp', name: 'oh-my-pi' }, title: 'private title', ...change
})
const input = {
  focus: { space: 's1' }, enabled: true, incognito: false,
  spaces: [{ id: 's1', name: 'app', machine: null, active: true }, { id: 's2', name: 'server', machine: 'vps', active: false }],
  agents: [agent('t1', 's1'), agent('t2', 's1', { seq: 5 }), agent('vps/t3', 's2')],
  panes: [{ terminal: 't1', cwd: '/one' }, { terminal: 't2', cwd: '/two' }, { terminal: 'vps/t3', cwd: '/three' }],
  terminals: [{ address: 't2', report: { msg: 'private activity' } }]
}
const build = (change: object = {}) => parseHerdrState(JSON.stringify(buildState({ ...input, ...change })))

it('writes a state the helper reads, without titles or messages', () => {
  assert.deepEqual(build(), {
    enabled: true, incognito: false, closed: false, cwd: '/two', project: 'app', agentCount: 3, spaceCount: 2,
    agent: { id: 'omp', name: 'oh-my-pi', status: 'working', since: 1000, tool: true }
  })
  assert.doesNotMatch(JSON.stringify(buildState(input)), /private/)
})

it('prefers the focused agent and sees that Oh My Pi has not used a tool yet', () => {
  const state = build({ agents: [agent('t1', 's1', { focused: true }), agent('t2', 's1', { seq: 5 })] })
  assert.equal(state?.cwd, '/one')
  assert.equal(state?.agent?.tool, false)
})

it('names an agent Herdr has no entry for after its own report, and assumes it uses tools', () => {
  const state = build({ agents: [agent('t1', 's1', { app: 'newagent', program: { key: 'agent', name: 'newagent' } })] })
  assert.deepEqual([state?.agent?.id, state?.agent?.tool], ['newagent', true])
})

it('keeps the folder of another machine to itself', () => {
  const state = build({ focus: { space: 's2' } })
  assert.deepEqual([state?.project, state?.cwd, state?.agent?.id], ['server', null, 'omp'])
})

it('has no agent in an empty space, or without any space', () => {
  assert.equal(build({ agents: [agent('vps/t3', 's2')] })?.agent, null)
  assert.deepEqual([build({ focus: null, spaces: [], agents: [] })?.agent, build({ focus: null, spaces: [], agents: [] })?.project], [null, null])
})
