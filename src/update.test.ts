import { afterEach, beforeEach, it } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { isRecord } from './type-guards.ts'
import { VERSION, checkForUpdate, installUpdate, isCheckDue, isNewer } from './update.ts'

const TAG = 'v99.0.0'
let root = ''
let mod = ''
let data = ''
const saved = (): unknown => JSON.parse(readFileSync(join(data, 'update.json'), 'utf8'))
const offered = (): unknown => {
  const check = saved()
  return isRecord(check) ? check.version : undefined
}
const installed = (): Record<string, string> => Object.fromEntries(readdirSync(mod).map(name => [name, readFileSync(join(mod, name), 'utf8')]))
const OLD = { 'helper.mjs': 'old helper', 'main.js': 'my own change', 'mod.json': '{}', 'state.js': 'old state' }
const NEW = { 'extra.js': 'added', 'helper.mjs': 'new helper', 'main.js': 'new view', 'mod.json': '{"place":"none"}', 'state.js': 'new state' }

const release = (tag: unknown) => async () => Response.json({ tag_name: tag })
/** GitHub, with the files of one release. `sent` changes what a download returns. */
const github = (files: Record<string, string>, sent: Record<string, string | null> = {}, entry: object = {}) => async (url: string) => {
  if (url.startsWith('https://api.github.com/')) {
    assert.ok(url.endsWith(`?ref=${TAG}`))
    return Response.json(Object.entries(files).map(([name, content]) =>
      ({ name, type: 'file', sha: createHash('sha1').update(`blob ${Buffer.byteLength(content)}\0${content}`).digest('hex'), ...entry })))
  }
  const name = url.split('/').at(-1)!
  const content = name in sent ? sent[name]! : files[name]!
  return content === null ? new Response('', { status: 404 }) : new Response(content)
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'herdr-update-'))
  mod = join(root, 'mod')
  data = join(root, 'data')
  mkdirSync(mod)
  mkdirSync(data)
  for (const [name, content] of Object.entries(OLD)) writeFileSync(join(mod, name), content)
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

it('compares versions as numbers and ignores anything that is not a release', () => {
  assert.equal(isNewer('v0.1.10', 'v0.1.9'), true)
  assert.equal(isNewer('v1.0.0', 'v0.9.9'), true)
  for (const tag of ['v0.1.9', 'v0.1.8', 'v0.0.99', 'v0.2.0-beta.1', 'latest', '../v9.9.9']) assert.equal(isNewer(tag, 'v0.1.9'), false, tag)
})

it('checks once a day and offers only a newer release', async () => {
  assert.equal(isCheckDue(data), true)
  await checkForUpdate(data, release(TAG))
  assert.equal(offered(), TAG)
  assert.equal(isCheckDue(data), false)
  assert.equal(isCheckDue(data, Date.now() + 25 * 60 * 60_000), true)
  await checkForUpdate(data, release(VERSION))
  assert.equal(offered(), null)
})

it('keeps the last answer and stays due when GitHub cannot be reached', async () => {
  const old = { current: VERSION, checkedAt: 0, version: TAG }
  writeFileSync(join(data, 'update.json'), JSON.stringify(old))
  await assert.rejects(checkForUpdate(data, async () => { throw new TypeError('fetch failed') }), /GitHub cannot be reached/)
  await assert.rejects(checkForUpdate(data, async () => new Response('', { status: 403 })), /403/)
  await assert.rejects(checkForUpdate(data, release(undefined)))
  assert.deepEqual(saved(), old)
  assert.equal(isCheckDue(data), true)
})

it('forgets the offer of the version before', () => {
  writeFileSync(join(data, 'update.json'), JSON.stringify({ current: 'v0.0.1', checkedAt: Date.now(), version: VERSION }))
  assert.equal(isCheckDue(data), true)
  assert.deepEqual(saved(), { current: VERSION, checkedAt: 0, version: null })
})

it('installs every file of the release and keeps the replaced ones', async () => {
  await installUpdate(mod, data, TAG, github(NEW))
  assert.deepEqual(installed(), NEW)
  assert.equal(readFileSync(join(data, 'previous', 'main.js'), 'utf8'), 'my own change')
})

it('changes nothing when a download is damaged, missing, incomplete or unexpected', async () => {
  const { 'main.js': _, ...incomplete } = NEW
  for (const request of [
    github(NEW, { 'main.js': 'cut o' }), github(NEW, { 'state.js': null }), github(incomplete),
    github(NEW, {}, { name: '../../evil.js' }), github(NEW, {}, { type: 'dir' }), async () => { throw new Error('offline') }
  ]) await assert.rejects(installUpdate(mod, data, TAG, request))
  await assert.rejects(installUpdate(mod, data, 'main', github(NEW)))
  assert.deepEqual(installed(), OLD)
})

it('goes back to the old version when a file cannot be written', async () => {
  chmodSync(join(mod, 'state.js'), 0o444)
  await assert.rejects(installUpdate(mod, data, TAG, github(NEW)))
  chmodSync(join(mod, 'state.js'), 0o644)
  assert.deepEqual(installed(), OLD)
})
