import { spawn } from 'node:child_process'
import { mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { findAgentDetails, findAgentModel } from './agent-model.ts'
import { createAgentRegistry } from './agent-registry.ts'
import { loadConfig } from './config.ts'
import { createDiscordPresence } from './discord.ts'
import { readRepoUrl } from './git-remote.ts'
import { parseHerdrState, type HerdrState } from './herdr-state.ts'
import { createSession } from './session.ts'
import { isRecord } from './type-guards.ts'
import { checkForUpdate, installUpdate, isCheckDue } from './update.ts'

/**
 * node helper.mjs --start <data folder>            run by the mod: makes sure one helper runs, then exits
 * node helper.mjs --run <data folder> <Herdr pid>  the helper itself; run it by hand to see its log
 * node helper.mjs --check <data folder>            looks for a newer release; started once a day by --start
 * node helper.mjs --update <data folder> <tag>     run by the mod on a click: installs that release over this one
 */

const HELPER = fileURLToPath(import.meta.url)
const TICK_MS = 1_000
/** A mod reload closes the controls for a moment; the card stays up that long. */
const CLOSED_GRACE_MS = 5_000
const CLEAR_TIMEOUT_MS = 1_000
/** Each look at the origin starts a git process, and the origin hardly ever changes. */
const REPO_MS = 5 * 60_000

/** The running helper. The newest one owns the file; any other sees that and exits. */
type Owner = { pid: number; herdr: number; build: number }
const ownerPath = (directory: string): string => join(directory, 'helper.json')

function readOwner(directory: string): Owner | null {
  try {
    const value: unknown = JSON.parse(readFileSync(ownerPath(directory), 'utf8'))
    return isRecord(value) && typeof value.pid === 'number' && typeof value.herdr === 'number' && typeof value.build === 'number'
      ? { pid: value.pid, herdr: value.herdr, build: value.build } : null
  } catch { return null }
}

function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return error instanceof Error && 'code' in error && error.code === 'EPERM'
  }
}

/** Changes with every installed version, so an update replaces a helper that still runs the old code. */
const buildId = (): number => statSync(HELPER).mtimeMs

// Why cwd: Windows locks a process's folder, and the mod's folder must stay replaceable.
const detach = (directory: string, args: string[]): void =>
  spawn(process.execPath, args, { cwd: directory, detached: true, stdio: 'ignore', windowsHide: true }).unref()

function start(directory: string): void {
  // In a process of its own, so the mod does not wait for the network and the helper does not keep the memory.
  if (isCheckDue(directory)) detach(directory, [HELPER, '--check', directory])
  // shortcut: the parent is Herdr only if `node` is the real executable. A launcher shim (Volta) needs Herdr's pid passed in.
  const herdr = process.ppid
  const owner = readOwner(directory)
  if (owner && owner.herdr === herdr && owner.build === buildId() && isAlive(owner.pid)) return
  // Why the flag: a small nursery makes Node free short-lived memory early instead of growing.
  detach(directory, ['--max-semi-space-size=1', HELPER, '--run', directory, String(herdr)])
}

async function run(directory: string, herdr: number): Promise<void> {
  const log = (message: string): void => console.error(message)
  writeFileSync(ownerPath(directory), JSON.stringify({ pid: process.pid, herdr, build: buildId() } satisfies Owner))

  const config = loadConfig(join(directory, 'config.json'), log)
  const registry = createAgentRegistry({ overrides: config.agents, log })
  const transport = createDiscordPresence(config.clientId)

  let state: HerdrState | null = null
  let present = false
  const readState = (): HerdrState | null => {
    let source: string
    try { source = readFileSync(join(directory, 'state.json'), 'utf8') }
    catch (error) {
      // Any other error is the mod replacing the file right now.
      if (error instanceof Error && 'code' in error && error.code === 'ENOENT') present = false
      return state
    }
    present = true
    return state = parseHerdrState(source) ?? state
  }

  let repo: { cwd: string; at: number; url: string | null } | null = null
  const session = createSession({
    readState, transport, registry,
    lookup: async (agentId, cwd) => {
      if (repo?.cwd !== cwd || Date.now() - repo.at >= REPO_MS) repo = { cwd, at: Date.now(), url: await readRepoUrl(cwd) }
      return {
        ...findAgentDetails(agentId, cwd, undefined, registry, config.showTokens),
        model: findAgentModel(agentId, cwd, undefined, registry),
        repoUrl: repo.url
      }
    }
  })

  let written = ''
  const writeStatus = (status: object): void => {
    const next = JSON.stringify(status)
    if (next === written) return
    const temporary = join(directory, `status-${process.pid}.tmp`)
    try {
      writeFileSync(temporary, next)
      renameSync(temporary, join(directory, 'status.json'))
      written = next
      log(next)
    } catch {
      // Windows refuses while the mod reads the file; the next tick tries again.
      rmSync(temporary, { force: true })
    }
  }

  let asked = false
  for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => { asked = true })
  const owns = (): boolean => readOwner(directory)?.pid === process.pid
  let closedAt: number | null = null
  while (!asked && owns() && isAlive(herdr)) {
    const status = await session.tick()
    if (!owns()) break
    writeStatus(status)
    if (present && !readState()?.closed) closedAt = null
    else if (Date.now() - (closedAt ??= Date.now()) >= CLOSED_GRACE_MS) break
    await delay(TICK_MS)
  }

  await Promise.race([transport.clear(), delay(CLEAR_TIMEOUT_MS)])
  await transport.destroy().catch(() => {})
  if (owns()) {
    writeStatus({ state: 'stopped', error: null })
    rmSync(ownerPath(directory), { force: true })
  }
  process.exit(0)
}

const [, , command, directory, argument = ''] = process.argv
if (directory) {
  mkdirSync(directory, { recursive: true })
  if (command === '--start') start(directory)
  else if (command === '--run') await run(directory, Number(argument))
  else if (command === '--check' || command === '--update') {
    try { await (command === '--check' ? checkForUpdate(directory) : installUpdate(dirname(HELPER), directory, argument)) }
    catch (error) {
      // One line, because the mod shows the last one.
      console.error(error instanceof Error ? error.message : String(error))
      process.exitCode = 1
    }
  }
}
