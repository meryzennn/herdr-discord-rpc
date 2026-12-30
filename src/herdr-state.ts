import { isRecord } from './type-guards.ts'

/** The agent on the card, as the mod reads it from Herdr. */
export type HerdrAgent = {
  /** Herdr's program key, such as "claude", or the agent's own `app` when Herdr has no entry for it. */
  id: string
  /** What Herdr calls it. */
  name: string | null
  /** working, blocked, done or idle. */
  status: string
  /** When the status last changed, in epoch milliseconds. */
  since: number | null
  /** Whether it has used a tool in this turn. True for an agent that does not tell. */
  tool: boolean
}

/** What the mod writes to state.json. */
export type HerdrState = {
  enabled: boolean
  incognito: boolean
  /** The controls are gone: a mod reload, a layout switch, or the user closed them. */
  closed: boolean
  /** Null when the selected space has no agent. */
  agent: HerdrAgent | null
  /** Folder of the agent; null when it runs on another machine, where its files are out of reach. */
  cwd: string | null
  /** Name of the selected space. */
  project: string | null
  /** Open agents and the spaces holding them, across Herdr. */
  agentCount: number
  spaceCount: number
}

const text = (value: unknown): string | null => typeof value === 'string' && value.trim() ? value : null
const number = (value: unknown): number | null => typeof value === 'number' && Number.isFinite(value) ? value : null

function parseAgent(value: unknown): HerdrAgent | null {
  if (!isRecord(value)) return null
  const id = text(value.id)
  return id === null ? null : {
    id, name: text(value.name), status: text(value.status) ?? 'idle', since: number(value.since), tool: value.tool !== false
  }
}

/** Null when the text is not a state file. A missing privacy field hides, it never shows. */
export function parseHerdrState(source: string): HerdrState | null {
  let value: unknown
  try { value = JSON.parse(source) } catch { return null }
  if (!isRecord(value) || value.version !== 1) return null
  return {
    enabled: value.enabled === true,
    incognito: value.incognito !== false,
    closed: value.closed === true,
    agent: parseAgent(value.agent),
    cwd: text(value.cwd),
    project: text(value.project),
    agentCount: number(value.agentCount) ?? 0,
    spaceCount: number(value.spaceCount) ?? 0
  }
}
