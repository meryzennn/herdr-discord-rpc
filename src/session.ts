import type { AgentRegistry } from './agent-registry.ts'
import { agentStatus } from './agent-status.ts'
import type { DiscordPresence } from './discord.ts'
import type { HerdrState } from './herdr-state.ts'
import type { AgentDetails } from './model-resolvers/types.ts'
import { createPresenceController, type PresenceState } from './presence-controller.ts'
import { buildActivity } from './presence.ts'

/** Discord allows about 5 updates per 20 seconds. */
const PUSH_GAP_MS = 4_000
/** Wait after a failed update; usually Discord is not running. */
const RETRY_MS = 10_000
/** Session logs are read again this often while nothing else changes. An agent at rest writes nothing. */
const LOOKUP_MS = 10_000
const LOOKUP_AT_REST_MS = 60_000

/** What the files on this computer say about the agent and its folder. */
export type Lookup = AgentDetails & { model: string | null; repoUrl: string | null }

export type SessionStatus = { state: 'connected' | 'waiting' | 'paused'; error: string | null }

export type SessionOptions = {
  /** The newest state the mod wrote; null before the first one. Called again right before a send. */
  readState(): HerdrState | null
  lookup(agentId: string, cwd: string): Promise<Lookup>
  transport: DiscordPresence
  registry: AgentRegistry
  now?: () => number
}

const NO_AGENT: PresenceState = { projectName: null, agentType: null, runningAgentCount: 0, activeWorkspaceCount: 0 }

/** Turns the mod's state into Discord updates. Call `tick` about once a second, one at a time. */
export function createSession(options: SessionOptions): { tick(): Promise<SessionStatus> } {
  const { transport, registry } = options
  const now = options.now ?? Date.now
  let nextPushAt = 0
  let incognito: boolean | null = null
  let enabled = false
  let found: { key: string; at: number; value: Lookup } | null = null

  const lookup = async ({ agent, cwd }: HerdrState): Promise<Lookup | null> => {
    if (agent === null || cwd === null) return null
    const key = JSON.stringify([agent.id, cwd, agent.status, agent.tool])
    if (found?.key !== key || now() - found.at >= (agent.status === 'working' ? LOOKUP_MS : LOOKUP_AT_REST_MS)) {
      found = { key, at: now(), value: await options.lookup(agent.id, cwd) }
    }
    return found.value
  }

  const presenceState = async (): Promise<PresenceState | null> => {
    const state = options.readState()
    enabled = state?.enabled === true
    if (state === null || !enabled) return null
    if (state.incognito !== incognito) {
      incognito = state.incognito
      // A privacy change does not wait for the gap between updates.
      nextPushAt = 0
    }
    const { agent } = state
    if (agent === null) return NO_AGENT
    const files = await lookup(state)
    return {
      incognito: state.incognito,
      projectName: state.incognito ? null : state.project,
      repoUrl: state.incognito ? null : files?.repoUrl ?? null,
      agentType: agent.id,
      reportedName: agent.name,
      runningAgentCount: state.agentCount,
      activeWorkspaceCount: state.incognito ? 0 : state.spaceCount,
      status: agentStatus(agent, files?.mode ?? null, now()),
      model: files?.model ?? null,
      effort: files?.effort ?? null,
      tokens: files?.tokens ?? null,
      prompts: files?.prompts ?? null
    }
  }

  const controller = createPresenceController({
    readState: presenceState,
    buildActivity: input => buildActivity({ ...input, registry }),
    // Refusing an early update is enough: the controller offers the newest state again on the next tick.
    apply: async activity => {
      if (now() < nextPushAt) return false
      const built = incognito
      const sent = await transport.apply(activity, () => {
        const latest = options.readState()
        return latest !== null && latest.enabled && latest.incognito === built
      })
      nextPushAt = now() + (sent ? PUSH_GAP_MS : RETRY_MS)
      return sent
    },
    clear: async () => {
      // Closing the socket removes the activity when Discord does not confirm a clear.
      if (!await transport.clear()) await transport.destroy()
      nextPushAt = 0
      return true
    },
    connectionEpoch: transport.connectionGeneration,
    now: () => new Date(now())
  })

  return {
    async tick(): Promise<SessionStatus> {
      await controller.poll()
      return {
        state: !enabled ? 'paused' : transport.isConnected() ? 'connected' : 'waiting',
        error: enabled ? transport.lastError?.() ?? null : null
      }
    }
  }
}
