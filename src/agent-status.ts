import type { HerdrAgent } from './herdr-state.ts'
import type { AgentStatus } from './presence-format.ts'

/** A finished turn counts as the user's turn for this long; after that the agent is idle. */
export const YOUR_TURN_MS = 2 * 60_000

export function agentStatus(agent: HerdrAgent, mode: AgentStatus | null, now: number): AgentStatus {
  if (agent.status === 'blocked') return 'waiting'
  if (agent.status === 'working') return mode ?? (agent.tool ? 'working' : 'thinking')
  // Why idle counts too: Herdr turns done into idle once the user looks, and keeps the time.
  return agent.since !== null && now - agent.since < YOUR_TURN_MS ? 'waiting' : 'idle'
}
