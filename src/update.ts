import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import manifest from '../package.json' with { type: 'json' }
import { isRecord } from './type-guards.ts'

const REPOSITORY = 'meryzennn/herdr-discord-rpc'
const MOD_PATH = 'mods/herdr-discord-rpc'
const DAY_MS = 24 * 60 * 60_000
const REQUEST_MS = 10_000

export const VERSION = `v${manifest.version}`

/** update.json. `version` is the newer release that `current` found, for the button in the mod. */
type Check = { current: string; checkedAt: number; version: string | null }
type Request = (url: string, init: { signal: AbortSignal }) => Promise<Response>

const write = (directory: string, check: Check): void => writeFileSync(join(directory, 'update.json'), JSON.stringify(check))

const parts = (tag: string): number[] | null => /^v\d+\.\d+\.\d+$/.test(tag) ? tag.slice(1).split('.').map(Number) : null

export function isNewer(tag: string, current: string): boolean {
  const [a, b] = [parts(tag), parts(current)]
  if (!a || !b) return false
  const index = a.findIndex((part, i) => part !== b[i])
  return index >= 0 && a[index]! > b[index]!
}

/** Once a day, and at once for a version that was just installed. That one also drops the old answer. */
export function isCheckDue(directory: string, now = Date.now()): boolean {
  try {
    const check: unknown = JSON.parse(readFileSync(join(directory, 'update.json'), 'utf8'))
    if (isRecord(check) && check.current === VERSION && typeof check.checkedAt === 'number') {
      return Math.abs(now - check.checkedAt) >= DAY_MS
    }
  } catch { /* Missing or damaged: write it again. */ }
  write(directory, { current: VERSION, checkedAt: 0, version: null })
  return true
}

async function get(request: Request, url: string): Promise<Response> {
  const response = await request(url, { signal: AbortSignal.timeout(REQUEST_MS) })
    .catch(() => { throw new Error('GitHub cannot be reached') })
  if (!response.ok) throw new Error(`GitHub answered ${response.status}`)
  return response
}

export async function checkForUpdate(directory: string, request: Request = fetch): Promise<void> {
  const release: unknown = await (await get(request, `https://api.github.com/repos/${REPOSITORY}/releases/latest`)).json()
  if (!isRecord(release) || typeof release.tag_name !== 'string') throw new Error('GitHub sent an unknown answer')
  write(directory, { current: VERSION, checkedAt: Date.now(), version: isNewer(release.tag_name, VERSION) ? release.tag_name : null })
}

/** Replaces the files in `folder` with those of a release. Nothing is written before every file is here and complete. */
export async function installUpdate(folder: string, directory: string, tag: string, request: Request = fetch): Promise<void> {
  if (!parts(tag)) throw new Error('This is not a release')
  const list: unknown = await (await get(request, `https://api.github.com/repos/${REPOSITORY}/contents/${MOD_PATH}?ref=${tag}`)).json()
  if (!Array.isArray(list)) throw new Error('GitHub sent an unknown answer')
  const files = await Promise.all(list.map(async (entry: unknown) => {
    if (!isRecord(entry) || entry.type !== 'file' || typeof entry.name !== 'string' || !/^\w[\w.-]*$/.test(entry.name)) {
      throw new Error('This release needs an update by hand')
    }
    const response = await get(request, `https://raw.githubusercontent.com/${REPOSITORY}/${tag}/${MOD_PATH}/${entry.name}`)
    const content = Buffer.from(await response.arrayBuffer())
    // Git's own checksum of a file.
    if (createHash('sha1').update(`blob ${content.length}\0`).update(content).digest('hex') !== entry.sha) {
      throw new Error('The download is damaged. Try again')
    }
    return { path: join(folder, entry.name), name: entry.name, content, old: readOld(join(folder, entry.name)) }
  }))
  if (!['helper.mjs', 'main.js', 'mod.json'].every(name => files.some(file => file.name === name))) throw new Error('The release is incomplete')

  // Someone may have changed the mod for themselves.
  const previous = join(directory, 'previous')
  rmSync(previous, { recursive: true, force: true })
  mkdirSync(previous, { recursive: true })
  for (const file of files) if (file.old) writeFileSync(join(previous, file.name), file.old)

  const done: typeof files = []
  try {
    for (const file of files) {
      done.push(file)
      writeFileSync(file.path, file.content)
    }
  } catch (error) {
    // The last one is the file that refused, so it still has its old content or is put back too.
    for (const { path, old } of done) {
      try { if (old) writeFileSync(path, old); else rmSync(path, { force: true }) } catch { /* `previous` has a copy. */ }
    }
    throw error
  }
}

function readOld(path: string): Buffer | null {
  try { return readFileSync(path) } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return null
    throw error
  }
}
