import { readFileSync } from 'node:fs'
import { isRecord } from './type-guards.ts'

/** A Discord application id is a public identifier, not a secret. */
export const DEFAULT_CLIENT_ID = '1587734792005226640'

export type AppConfig = {
  clientId: string
  /** False hides the token count. */
  showTokens: boolean
  /** The raw `agents` map; the agent registry validates it. */
  agents?: unknown
}

/** Reads config.json. A missing file is normal; an unreadable or malformed one is logged and ignored. */
export function loadConfig(path: string, log: (message: string) => void = () => {}): AppConfig {
  let file: Record<string, unknown> = {}
  try {
    const value: unknown = JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''))
    if (isRecord(value)) file = value
    else log('config.json must contain a JSON object; using defaults.')
  } catch (error) {
    if (error instanceof SyntaxError) log('config.json is not valid JSON; using defaults.')
    else if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) log('config.json could not be read; using defaults.')
  }
  return {
    clientId: typeof file.clientId === 'string' && /^\d{17,20}$/.test(file.clientId) ? file.clientId : DEFAULT_CLIENT_ID,
    showTokens: file.showTokens !== false,
    agents: file.agents
  }
}
