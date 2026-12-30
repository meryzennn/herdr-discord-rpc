import { afterEach, beforeEach, it } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawn, type ChildProcess } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { VERSION } from './update.ts'

const HELPER = fileURLToPath(new URL('./helper.ts', import.meta.url))
let directory = ''
let herdr: ChildProcess

/** Paused, so no test ever talks to the Discord on this computer. */
const writeState = (change: object = {}): void =>
  writeFileSync(join(directory, 'state.json'), JSON.stringify({ version: 1, enabled: false, incognito: true, ...change }))
const run = (): ChildProcess => spawn(process.execPath, [HELPER, '--run', directory, String(herdr.pid)], { stdio: 'ignore', windowsHide: true })
const json = (name: string): Record<string, unknown> | null => {
  try { return JSON.parse(readFileSync(join(directory, name), 'utf8')) as Record<string, unknown> } catch { return null }
}
/** Real time on purpose: these tests watch separate processes, so a fake clock cannot reach them. */
async function until(done: () => boolean, what: string, ms = 10_000): Promise<void> {
  for (const end = Date.now() + ms; !done(); await delay(50)) assert.ok(Date.now() < end, `timed out: ${what}`)
}

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), 'herdr-helper-'))
  // Stands in for Herdr: the helper lives as long as this process.
  herdr = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore', windowsHide: true })
  writeState()
  // Checked just now, so no test asks GitHub.
  writeFileSync(join(directory, 'update.json'), JSON.stringify({ current: VERSION, checkedAt: Date.now(), version: null }))
})
afterEach(async () => {
  herdr.kill()
  await until(() => !existsSync(join(directory, 'helper.json')), 'helper exit')
  rmSync(directory, { recursive: true, force: true, maxRetries: 5 })
})

it('reports its status and exits with Herdr', async () => {
  const helper = run()
  await until(() => json('status.json')?.state === 'paused', 'status')
  herdr.kill()
  await until(() => helper.exitCode === 0, 'exit')
  assert.equal(json('status.json')?.state, 'stopped')
})

it('survives a short close and exits after a long one', async () => {
  const helper = run()
  await until(() => json('status.json') !== null, 'status')
  writeState({ closed: true })
  await delay(2500)
  writeState()
  await delay(4000)
  assert.equal(helper.exitCode, null)
  writeState({ closed: true })
  await until(() => helper.exitCode === 0, 'exit')
})

it('gives way to a newer helper', async () => {
  const old = run()
  await until(() => json('helper.json')?.pid === old.pid, 'first owner')
  const next = run()
  await until(() => old.exitCode === 0, 'old exit')
  assert.equal(json('helper.json')?.pid, next.pid)
  assert.equal(next.exitCode, null)
})

it('starts one detached helper that belongs to the calling process', async () => {
  const start = (): void => { execFileSync(process.execPath, [HELPER, '--start', directory], { windowsHide: true }) }
  start()
  await until(() => json('helper.json') !== null, 'owner')
  const owner = json('helper.json')
  assert.equal(owner?.herdr, process.pid)
  start()
  await delay(1500)
  assert.deepEqual(json('helper.json'), owner)
  writeState({ closed: true })
})
