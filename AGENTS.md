# Agent instructions

Discord Rich Presence for the [Herdr desktop app](https://github.com/herdrdev/herdr-app). The Discord card must look like the one from [orca-discord-rpc](https://github.com/meryzennn/orca-discord-rpc) (MIT, same author), with a ram in place of the orca.

Read before you start:

- [docs/PLAN.md](docs/PLAN.md): card, architecture, what to port, build order.
- [docs/ART.md](docs/ART.md): the pixel-art scenes and the seamless-loop rules. Read it before you touch anything in `assets/`.

## Rules

- Port from orca-discord-rpc before writing new code. Keep its file names where the job is the same.
- Discord-facing words live only in `config/presence-format.json`. Agent names live only in `config/agents.json`. No such word appears as a string literal in source.
- The mod (`mods/herdr-discord-rpc/main.js`) only reads Herdr's state and draws the icon and its menu. Text, privacy and Discord IPC belong to the helper.
- No npm runtime dependencies. The helper is bundled into one file.
- Never send terminal titles, the agent's `msg`, prompts, commands, full paths or machine names to Discord, and never write `msg` or titles to disk.
- Never write runtime files under `mods/`. Any change there makes Herdr reload the mod. Use `<appHome>/data/herdr-discord-rpc/`. The one exception is `installUpdate` in `src/update.ts`, after a click.
- Never install an update without a click. A mod runs with the user's rights.
- Do not copy code from `Dolliwyx/herdr-app-rpc`. It has no license.

## Before you call it done

- `npm test`, `npm run typecheck` and `npm run build` pass, and the rebuilt `helper.mjs` is committed.
- `herdr-app check mods/herdr-discord-rpc` passes.
- For a visible change, look at the card in Discord desktop. An IPC acknowledgement does not prove that the card rendered.
