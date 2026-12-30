import { builtinRegistry, type AgentRegistry } from './agent-registry.ts'
import { sanitizeRepoWebUrl } from './git-remote.ts'
import { composeText, FORMAT, statusArt, type TextInput } from './presence-format.ts'

export type PresenceInput = Omit<TextInput, 'agentName'> & {
  /** Id of the agent on the card; null when no agent is open. */
  agentType: string | null
  /** What Herdr calls that agent; used when the registry has no name for it. */
  reportedName?: string | null
  repoUrl?: string | null
  startedAt: Date
  /** Names, images and model lookup for agent ids; the built-in entries when absent. */
  registry?: AgentRegistry
}

export type PresenceActivity = {
  details: string
  state: string
  startTimestamp?: Date
  largeImageUrl?: string
  largeImageText?: string
  smallImageUrl?: string
  smallImageText?: string
  buttons?: { label: string; url: string }[]
}

/** The status scene with the session totals on the large image and the status badge with the model on the small one. */
export function buildActivity(input: PresenceInput): PresenceActivity {
  const agent = input.agentType === null ? null
    : (input.registry ?? builtinRegistry).resolve(input.agentType, input.reportedName)
  const text = composeText({ ...input, agentName: agent?.name ?? null })
  if (agent === null) return { details: text.details, state: text.state, startTimestamp: input.startedAt }
  const art = statusArt(input.status ?? 'working')
  const activity: PresenceActivity = {
    details: text.details, state: text.state, startTimestamp: input.startedAt,
    largeImageUrl: art.scene, largeImageText: text.sessionText || FORMAT.brand,
    // An image the user set for the agent wins over the status badge.
    smallImageUrl: agent.imageUrl ?? art.badge, smallImageText: text.iconText
  }
  const repoUrl = input.incognito ? null : sanitizeRepoWebUrl(input.repoUrl)
  if (repoUrl) activity.buttons = [{ label: FORMAT.repositoryButton, url: repoUrl }]
  return activity
}
