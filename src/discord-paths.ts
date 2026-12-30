import { posix } from 'node:path'

export function discordPaths(
  platform: NodeJS.Platform,
  temporaryDirectory: string,
  runtimeDirectory?: string
): { platform: NodeJS.Platform[]; format(id: number): string }[] {
  if (platform === 'win32') {
    // Why not \\.\pipe: there a busy pipe blocks for up to 30 seconds; here it fails at once and is tried again later.
    return [{ platform: ['win32'], format: id => String.raw`\\?\pipe\discord-ipc-${id}` }]
  }
  if (platform !== 'darwin' && platform !== 'linux') throw new Error(`Unsupported IPC platform: ${platform}`)
  const roots = [...new Set([runtimeDirectory, temporaryDirectory, '/tmp'].filter(
    (root): root is string => typeof root === 'string' && root.length > 0))]
  const suffixes = platform === 'linux'
    ? ['', 'snap.discord', 'app/com.discordapp.Discord', 'app/com.discordapp.DiscordCanary',
      'app/com.discordapp.DiscordPTB', 'app/dev.vencord.Vesktop']
    : ['']
  return roots.flatMap(root => suffixes.map(suffix => ({
    platform: [platform], format: (id: number) => posix.join(root, suffix, `discord-ipc-${id}`)
  })))
}
