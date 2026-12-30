import { it } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { execFileSync } from 'node:child_process'
import { buildHelper } from './build.mjs'

it('builds a helper that runs outside the repo without node_modules', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'herdr-rpc-bundle-'))
  try {
    const bundle = join(directory, 'helper.mjs')
    await buildHelper(bundle)
    const script = `import assert from 'node:assert/strict';
      import { isBuiltin, registerHooks } from 'node:module';
      registerHooks({ resolve(specifier, context, nextResolve) {
        assert.ok(isBuiltin(specifier) || specifier === ${JSON.stringify(pathToFileURL(bundle).href)},
          'Unbundled dependency: ' + specifier);
        return nextResolve(specifier, context);
      } });
      await import(${JSON.stringify(pathToFileURL(bundle).href)});
      console.log('helper import ok');`
    const output = execFileSync(process.execPath, ['--input-type=module', '-e', script], {
      cwd: directory, encoding: 'utf8', windowsHide: true
    })
    assert.equal(output.trim(), 'helper import ok')
    const text = readFileSync(bundle, 'utf8')
    assert.doesNotMatch(text, /[ \t]+\r?$/m)
    // The registry and the text format are compiled in: no runtime read of the JSON files.
    assert.match(text, /"Oh My Pi"/)
    assert.match(text, /noAgentTitle/)
    assert.doesNotMatch(text, /readFileSync\([^)]*(agents|presence-format)\.json/)
    assert.ok(Buffer.byteLength(text) < 100 * 1024, 'bundle must stay small')
    // A forgotten build ships old code: the mod folder is installed as it is.
    assert.equal(readFileSync(new URL('../../mods/herdr-discord-rpc/helper.mjs', import.meta.url), 'utf8'), text, 'run npm run build')
  } finally { rmSync(directory, { recursive: true, force: true }) }
})
