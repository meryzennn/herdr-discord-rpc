import { it } from 'node:test'
import assert from 'node:assert/strict'
import { discordPaths } from './discord-paths.ts'

it('uses Windows pipes and macOS Unix sockets', () => {
  assert.deepEqual(discordPaths('win32', 'C:/Temp').map(path => path.format(0)), [String.raw`\\?\pipe\discord-ipc-0`])
  const mac = discordPaths('darwin', '/var/folders/user/T').map(path => path.format(0))
  assert.ok(mac.includes('/var/folders/user/T/discord-ipc-0'))
  assert.ok(mac.includes('/tmp/discord-ipc-0'))
})

it('retains Linux runtime, temporary, Snap and Flatpak socket candidates without duplicates', () => {
  const paths = discordPaths('linux', '/tmp', '/run/user/1000').map(path => path.format(3))
  assert.ok(paths.includes('/run/user/1000/discord-ipc-3'))
  assert.ok(paths.includes('/tmp/discord-ipc-3'))
  assert.ok(paths.includes('/run/user/1000/snap.discord/discord-ipc-3'))
  for (const app of ['com.discordapp.Discord', 'com.discordapp.DiscordCanary', 'com.discordapp.DiscordPTB', 'dev.vencord.Vesktop']) {
    assert.ok(paths.includes(`/run/user/1000/app/${app}/discord-ipc-3`))
  }
  assert.equal(paths.length, new Set(paths).size)
  assert.ok(discordPaths('linux', '/tmp').some(path => path.format(0) === '/tmp/discord-ipc-0'))
  assert.throws(() => discordPaths('freebsd', '/tmp'), /Unsupported/)
})
