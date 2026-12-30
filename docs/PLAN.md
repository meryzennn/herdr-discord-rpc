# Plan

Status: the helper, the art and the mod are written, run on Windows, and are released. Facts below were checked against Herdr app 0.1.21 and orca-discord-rpc v0.7.0. Items marked **unverified** still need a test.

## The card

Same layout as orca-discord-rpc:

```text
Playing
Herdr
Oh My Pi · 3 agents · Working
📁 your-project · 2 spaces
12:34
[ View Repository ]
```

| Field | Normal | Incognito |
| --- | --- | --- |
| Line 1 | Agent name, open agents, status | `Working on Herdr` |
| Line 2 | `📁` folder, spaces with an open agent | Agent name, open agents, status |
| Large image | Ram scene for the status | Same |
| Small image | Badge for the status | Same |
| Large image tooltip | `This session: 11 prompts · 1.4M tokens`, else `Herdr` | Same |
| Small image tooltip | Model and effort, else the agent name | Same |
| Button | Git `origin`, when it is a valid web URL | Hidden |
| Timer | Time since presence started | Same |

- With no agent in the selected space, the card is a bare `Playing Herdr` with the same running timer.
- Incognito is off by default, as in orca-discord-rpc. Folder names are then public.
- Herdr calls them spaces, so the count says `space` / `spaces`.

## Status

Herdr reports `working`, `blocked`, `done` or `idle` for each agent, with `since`, the time of the last change.

| Status | When |
| --- | --- |
| Working | `working`, and the agent is using a tool |
| Thinking | `working`, and no tool yet |
| Your turn | `blocked`, or `done` / `idle` for less than 2 minutes |
| Idle | `done` / `idle` for 2 minutes or more |
| Ultracode, Ultra, Persistent | From the agent's session log, as in orca-discord-rpc |

`idle` counts towards Your turn because Herdr turns `done` into `idle` as soon as you look at the agent, without changing `since`.

Herdr has no tool field. Oh My Pi puts its current activity in the report's `msg`, readable as `terminals()[i].report.msg`. Its source clears `msg` when a turn starts and sets it at the first tool call, which matches the rule above. A wait label can also set it. Use only whether `msg` is present, never its text.

**Unverified:** what other agents put in `msg`. An agent that never sets it shows Working, not Thinking.

## Architecture

```mermaid
flowchart LR
  H["Herdr app"] --> M["Mod main.js<br/>reads state, draws icon and menu"]
  M -->|"state.json"| N["helper.mjs (Node)<br/>text, privacy, session logs"]
  L["Agent session logs"] --> N
  G["git remote"] --> N
  N -->|"local IPC"| D["Discord desktop"]
```

A mod cannot reach Discord by itself: its `net` module speaks TCP only, and Discord listens on a named pipe (`\\.\pipe\discord-ipc-0` to `9`) or a Unix socket. That is the only reason for the helper.

### Mod

- One small window: a ram icon with a dot for the state, in the sidebar's `Spaces` heading, or near the bottom when the sidebar is folded. A click opens a menu with Pause, Incognito and Update. A mod cannot add a page to Herdr's Settings or a button to its bars, because the shipped layout and mods are read-only. A personal layout can have the mod as a block, or a button that runs `herdr-discord-rpc.menu`. Then there is no window.
- The size of the app window, rounded to 50 px, is part of the window's key, so each monitor remembers its own spot. The icon opens again at its place when that size or the sidebar changes. A mod cannot move its own window.
- Opened with `openOverlay({ mod, kind: "window", key, keep: true, frame: "none" })`. Herdr reopens kept windows when it starts and loads their mod, so presence starts by itself. Tested on Windows with Herdr 0.1.21: after `app.restart`, the mod ran in the new process without a click.
- `close()` also runs when Herdr restarts, so the mod can mark the state as closed there.
- Kept windows belong to one layout. A layout switch closes the window, so each layout needs it opened once.
- `mod.json` adds palette entries to show or close the icon, pause or resume, and toggle Incognito.
- Compares its state with `state.json` once a second. Pause and Incognito are kept in Herdr's shared state.
- Writes `state.json` when something changed. Runs `node helper.mjs --start <data folder>` when it opens, on a click on RPC, and every 10 minutes, so a crashed helper comes back. It waits only a minute after an error or when the helper reports `stopped`. The fields are the `HerdrState` type in `src/herdr-state.ts`, plus `"version": 1`.
- Agent `id` is Herdr's `program.key`, which already turns names like `claude-code` into `claude`. When the key is the generic `agent`, use `app`.
- `cwd` is null for an agent on another machine. `tool` is true for an agent other than Oh My Pi.
- Featured agent: the focused one, else the most recently changed one in the selected space.
- `init()` returns early when `checking()` is true, so `herdr-app check` starts nothing.

### Helper

- Started by the mod through `exec`, then detached. Only one runs at a time: the newest one takes over `helper.json`, and an older one sees that and exits. `--start` does nothing when a helper of the same version already runs for this Herdr.
- Reads `state.json` every second. Sends to Discord only when the activity changed or Discord reconnected, at most once every 4 seconds, latest state wins. Pause, Incognito and clear go out at once.
- Clears the activity and exits when Herdr exits or the icon closes. It waits 5 seconds first, so a mod reload does not make the card flicker.
- Detects Herdr's exit by its process id. A program started with `exec` has Herdr as its parent (tested on Windows), so the starting process passes `process.ppid` to the detached helper.
- For a space on another machine, shows agent, status and folder. It skips model, tokens and the button, because the logs and the repository are not on this computer.

### Files at run time

All in `<appHome>/data/herdr-discord-rpc/`:

| File | Written by | Holds |
| --- | --- | --- |
| `config.json` | You | `clientId`, `showTokens`, `agents`, same meaning as in orca-discord-rpc, without `asset`. Read when the helper starts. |
| `state.json` | Mod | Current state, pause and Incognito |
| `status.json` | Helper | `state` (`connected`, `waiting`, `paused` or `stopped`) and `error`, for the dot and the menu |
| `helper.json` | Helper | Process ids and version of the running helper |
| `update.json` | `--check` | Version that checked, time of the check, and the newer release if there is one |
| `previous/` | `--update` | The files that the last update replaced |

### Updates

- `--start` runs about every 10 minutes. When the last check is a day old, or was made by another version, it starts `--check` in a process of its own. The network code never loads in the helper that stays alive.
- `--check` compares the version in `package.json`, bundled into the helper, with the latest GitHub release. Drafts and pre-releases do not count. A failed check is tried again at the next `--start`.
- The mod reads `update.json` after each `--start` and shows the update in the menu. `Check for updates` in the menu runs `--check` at once.
- A click runs `--update <tag>`. It downloads every file of the mod at that tag, compares each with Git's checksum, and only then writes. If a write fails, the old files go back. The checksum finds damaged downloads. It does not protect against a stolen GitHub account.
- Herdr reloads the mod, and the new copy starts the new helper.
- A release must keep all files directly in `mods/herdr-discord-rpc/`. Older versions refuse a release with subfolders.

## What came from orca-discord-rpc

| Here | Origin |
| --- | --- |
| `discord-ipc.ts`, `discord.ts`, `git-remote.ts`, `agent-model.ts`, `model-resolvers/`, `presence-format.ts` | Copied, almost unchanged |
| `discord-paths.ts` | The Discord half of `plugin-platform.ts` |
| `presence.ts` | `presence.ts` and `plugin-presence.ts` merged; only the plugin's card layout |
| `presence-controller.ts`, `agent-registry.ts`, `config.ts` | Copied and shortened |
| `config/`, `assets/icons/`, `assets/source/icon-*.aseprite` | Copied; brand and `space` wording changed |
| `herdr-state.ts`, `agent-status.ts`, `session.ts`, `helper.ts` | New |

Left out: uploaded static artwork, `pollMs`, environment overrides, and everything that talks to Orca.

An agent without a registry entry gets the name Herdr reports. `artBaseUrl` names the release tag that last changed the art.

## Repository

```text
AGENTS.md  README.md  RECIPE.md  LICENSE  package.json  tsconfig.json  preview.png
assets/{icons,status,source}/
config/{agents,presence-format}.json
docs/{PLAN,ART}.md
mods/herdr-discord-rpc/{main.js,state.js,mod.json,ram.svg,helper.mjs}
src/
```

`helper.mjs` is built from `src/` and committed, because Herdr installs a mod by copying its folder. The mod is not named `discord-rpc`, since `Dolliwyx/herdr-app-rpc` already uses that folder name.

Node.js must be on `PATH`. Herdr does not ship one for mods.

## Build order

1. **Autostart test.** Done. A throwaway mod in a kept window came back by itself after a restart, and has been removed.
2. **Helper.** Done. The real Discord app accepts its updates and loads the GIFs.
3. **Mod.** Done. `herdr-app check` passes. Pause, Incognito, close and reopen work in the running app.
   Still open: the acceptance list below, seen on a Discord profile, and a start of Herdr with the mod installed.
4. **Art.** Made: six scenes and the logo, see [ART.md](ART.md).
5. **Release.** For each version: set the version in `package.json`, point `artBaseUrl` at the new tag if a GIF changed, build, and push the commit and the tag together. The mod is listed at herdr.dev/mods through the GitHub topic `herdr-mod`, `RECIPE.md` and `preview.png`.

Windows first. The ported IPC code already has Unix socket paths, but macOS and Linux count as supported only after someone runs the acceptance list there.

## Acceptance

1. Start Herdr with Discord open: the card appears without a click.
2. Switch space, tab and agent: name, folder and counts follow. The timer keeps running.
3. Take an agent through thinking, tool use, a permission question and done: Thinking, Working, Your turn, then Idle after 2 minutes.
4. Close the last agent: bare `Playing Herdr`, with no folder, image or button left.
5. Turn on Incognito: no folder, space count or button. Do it while paused: presence stays paused.
6. Restart Discord: the card returns.
7. Quit Herdr, then kill it in Task Manager on another run: the card disappears and no helper process remains.
8. Check the button from a second Discord account.

## Needed from the owner

- Done: the Discord application. Its id is `1587734792005226640` and goes into `config.ts` as the default. It is public. Never commit the client secret or a bot token. The application must be named `Herdr`, because Discord shows that name on the card.
- Done: the public repository, [meryzennn/herdr-discord-rpc](https://github.com/meryzennn/herdr-discord-rpc). Discord loads the GIFs from it.

## Not planned for the first version

Settings dialog, text templates, headless daemon, updates without a click.
