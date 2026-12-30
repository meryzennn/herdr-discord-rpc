import { it } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DEFAULT_CLIENT_ID, loadConfig } from './config.ts'

it('uses valid values, falls back for the rest, and logs only a broken file', () => {
  const directory = mkdtempSync(join(tmpdir(), 'herdr-config-'))
  const path = join(directory, 'config.json')
  const defaults = { clientId: DEFAULT_CLIENT_ID, showTokens: true, agents: undefined }
  try {
    for (const [source, expected, logged] of [
      [null, defaults, 0],
      ['\uFEFF{"clientId":"222222222222222222","showTokens":false,"agents":{}}', { clientId: '222222222222222222', showTokens: false, agents: {} }, 0],
      ['{"clientId":"abc","showTokens":"no"}', defaults, 0],
      ['[]', defaults, 1],
      ['{ broken', defaults, 1]
    ] as const) {
      if (source !== null) writeFileSync(path, source)
      const logs: string[] = []
      assert.deepEqual(loadConfig(path, message => logs.push(message)), expected, String(source))
      assert.equal(logs.length, logged, String(source))
    }
  } finally { rmSync(directory, { recursive: true, force: true }) }
})
