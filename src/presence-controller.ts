import { sessionText } from './presence-format.ts'
import { buildActivity, type PresenceActivity, type PresenceInput } from './presence.ts'

export type PresenceState = Omit<PresenceInput, 'startedAt' | 'registry'>

export type PresenceControllerDeps = {
  readState: () => Promise<PresenceState | null>
  /** Resolves false when the update did not reach Discord (not running yet), so the next tick retries. */
  apply: (activity: PresenceActivity) => Promise<boolean>
  clear: () => Promise<boolean>
  /** Bumps on every socket drop, so a restarted Discord gets the current state re-pushed. */
  connectionEpoch?: () => number
  buildActivity?: (input: PresenceInput) => PresenceActivity
  now?: () => Date
}

export type PresenceController = {
  poll: () => Promise<void>
}

/** New session totals alone are sent at most this often: Discord allows about 5 updates per 20 seconds. */
const TOTALS_REFRESH_MS = 10_000

/**
 * Dedups polling into Discord updates while keeping the elapsed session clock.
 *
 * A failed apply is deliberately not remembered: Discord is often started after Herdr,
 * and a remembered failure would leave the profile blank until the state changed.
 */
export function createPresenceController(deps: PresenceControllerDeps): PresenceController {
  const now = deps.now ?? (() => new Date())
  let lastKey: string | null = null
  let lastTotals = ''
  let lastPushAt = 0
  let sessionStartedAt: Date | null = null
  let lastEpoch = deps.connectionEpoch?.() ?? 0

  return {
    async poll(): Promise<void> {
      // Why: after a reconnect the activity Discord holds is gone, so the same state must count as new.
      const epoch = deps.connectionEpoch?.() ?? lastEpoch
      if (epoch !== lastEpoch) {
        lastEpoch = epoch
        lastKey = null
      }

      let state: PresenceState | null
      try {
        state = await deps.readState()
      } catch {
        // Why swallowed: a session log or repository may be unreadable for a moment; the next tick retries.
        return
      }

      if (!state) {
        if (lastKey === '__none__') {
          return
        }
        if (await deps.clear().catch(() => false)) {
          lastKey = '__none__'
          sessionStartedAt = null
        }
        return
      }

      // The totals have their own, slower refresh.
      const { prompts: _prompts, tokens: _tokens, ...shown } = state
      const key = JSON.stringify(shown)
      const totals = sessionText(state)
      if (key === lastKey && (totals === lastTotals || now().getTime() - lastPushAt < TOTALS_REFRESH_MS)) {
        return
      }

      const startedAt = sessionStartedAt ?? now()
      const activity = (deps.buildActivity ?? buildActivity)({ ...state, startedAt })
      if (await deps.apply(activity).catch(() => false)) {
        lastKey = key
        lastTotals = totals
        lastPushAt = now().getTime()
        sessionStartedAt = startedAt
      }
    }
  }
}
