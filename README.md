<p align="center"><img src="assets/herdr-logo.gif" width="160" alt="Pixel-art ram from the Herdr logo"></p>

# Herdr Discord Presence

<p align="center">
  <img src="assets/status/working.gif" width="120" alt="Working: ram with a hard hat">
  <img src="assets/status/thinking.gif" width="120" alt="Thinking: ram under a thought cloud">
  <img src="assets/status/waiting.gif" width="120" alt="Your turn: ram next to an exclamation mark">
  <img src="assets/status/idle.gif" width="120" alt="Idle: ram asleep">
  <img src="assets/status/ultracode.gif" width="120" alt="Ultracode: ram with a rainbow outline">
  <img src="assets/status/persistent.gif" width="120" alt="Persistent: ram under an infinity sign">
</p>
<p align="center"><b>Working</b> · <b>Thinking</b> · <b>Your turn</b> · <b>Idle</b> · <b>Ultracode</b> · <b>Persistent</b></p>

Shows what you do in the [Herdr desktop app](https://github.com/herdrdev/herdr-app) on your Discord profile:

```text
Oh My Pi · 3 agents · Working
📁 your-project · 2 spaces
```

It is a Herdr mod with a small helper process. It starts with Herdr and needs no Discord token.

![Illustration: the icon in Herdr, the Discord card, and the six statuses](preview.png)

This is an illustration. Real cards vary with your Discord version and theme.

## Install

You need:

- Herdr app 0.1.21 or newer
- [Node.js](https://nodejs.org) 24 or newer on `PATH`
- the Discord desktop app, with activity sharing turned on

Tested on Windows. The code has paths for macOS and Linux, but nobody has tried them yet.

**Your space name and repository link are public on Discord.** Turn on Incognito to hide them.

A mod runs with your user rights, so read the code first if you do not know it.

### With your agent

Paste this to an agent in Herdr:

```text
Read ~/.config/herdr-app/AGENTS.md, then add this mod: https://github.com/meryzennn/herdr-discord-rpc
```

When it is done, open **Discord RPC: Show icon** from the command palette.

To get a button in the top bar next to **Files** instead of the icon, paste this too. It needs a layout of your own:

```text
Put the Discord RPC button in the bar of my layout, as described under "In your layout's own bar" in https://github.com/meryzennn/herdr-discord-rpc
```

### By hand

Windows (PowerShell):

```powershell
git clone https://github.com/meryzennn/herdr-discord-rpc.git
Copy-Item -Recurse -Force herdr-discord-rpc/mods/herdr-discord-rpc "$HOME/.config/herdr-app/mods/"
herdr-app do mod.open --name herdr-discord-rpc
```

macOS and Linux:

```sh
git clone https://github.com/meryzennn/herdr-discord-rpc.git
cp -R herdr-discord-rpc/mods/herdr-discord-rpc ~/.config/herdr-app/mods/
herdr-app do mod.open --name herdr-discord-rpc
```

The last command opens a small ram icon in the sidebar. The card appears on your Discord profile within a few seconds. From then on, Herdr opens the icon by itself on every start.

Do you want a button in the top bar instead? See [In your layout's own bar](#in-your-layouts-own-bar).

### Update

Once a day the mod asks GitHub for a newer release. When there is one, the icon gets a second dot and its menu shows **Update** with the version. Click it: Herdr loads the new version without a restart. To look right away, click **Check for updates** in the menu. Nothing is installed without your click.

An update replaces the files in `mods/herdr-discord-rpc`. Your settings stay, and the replaced files are kept in `data/herdr-discord-rpc/previous`. If a download fails, the version you have stays.

v0.1.2 shows an `Update` button instead. Older versions have neither. Update them once by hand: run `git pull` in the cloned folder and copy the mod again.

## Use

Presence runs while the ram icon is open. It sits in the sidebar, next to the `+` of **Spaces**. When the sidebar is folded, it is at the bottom, above the settings button. Drag it where you like. The spot is remembered for each size of the Herdr window, and for the open and the folded sidebar.

The dot on the icon shows the state. Click the icon for the menu:

| In the menu | What it means |
| --- | --- |
| **Shown on Discord** | The card is on your profile. |
| **Waiting for Discord** | Discord is not running or refused the update. The reason is below it. |
| **Paused** | You paused it. |
| **The helper did not start** | The reason is below it. |
| Pause / Resume | Removes the card, or brings it back. |
| Incognito | Hides or shows your project. |
| Check for updates | Shows your version. Click to look for a newer release now. |
| Update | A newer release is out. Click to install it. If it fails, nothing changes and the reason is shown. |

The command palette has the same actions, plus **Discord RPC: Show icon** and **Discord RPC: Close**. Closing the icon removes the card from Discord after a few seconds.

The icon belongs to one Herdr layout. If you use several, open it once in each.

### In your layout's own bar

The icon is a window over Herdr. In a layout of your own, it can be a real part of the bar instead, and the window goes away. Herdr's own layouts are read-only, so duplicate one first with **Duplicate layout** in the command palette. Then edit `~/.config/herdr-app/layouts/<name>.json`. Herdr applies it when you save.

**Any layout: the ram icon as a block.** Add this to the `children` of a row, such as the one that holds your tab bar:

```json
{ "id": "discord-rpc", "type": "block", "size": { "px": 36 }, "content": { "mod": "herdr-discord-rpc" } }
```

**Better Tabs, as in the Estro layout: a button next to Files.** It takes two entries. First the button, at the start of `buttons` in the props of `better-tabs`:

```json
{ "id": "discord-rpc", "label": "RPC", "icon": "mods/herdr-discord-rpc/ram.svg", "group": "panels",
  "action": { "type": "command", "name": "herdr-discord-rpc.menu" } }
```

Then an invisible block that does the work, at the end of the `children` of `tabs-row`:

```json
{ "id": "discord-rpc", "type": "block", "size": { "px": 0 }, "min": 0,
  "content": { "mod": "herdr-discord-rpc", "props": { "icon": false } } }
```

This button has no dot. The menu shows the state.

With either one, presence runs while the layout is shown, and **Discord RPC: Close** pauses it.

## What Discord shows

| Field | Normal | Incognito |
| --- | --- | --- |
| Line 1 | Agent, number of open agents, status | `Working on Herdr` |
| Line 2 | Space name, number of spaces with an agent | Agent, number of open agents, status |
| Large image | Ram scene for the status. Hover: prompts and tokens of the session | Same |
| Small image | Badge for the status. Hover: model and effort | Same |
| Button | The Git `origin` of the agent's folder | Hidden |
| Timer | Time since presence started | Same |

The card follows the space you have open. It shows the focused agent, or the one that changed last. A space without an agent shows only `Herdr` and the timer.

| Status | When |
| --- | --- |
| Working | The agent is busy. |
| Thinking | Oh My Pi is busy and has not used a tool in this turn yet. Other agents do not report this to Herdr. |
| Your turn | The agent needs you, or it stopped less than 2 minutes ago. |
| Idle | The agent stopped 2 minutes ago or more. |
| Ultracode, Ultra, Persistent | Special modes of Claude Code and Codex. |

Model, effort, prompts and tokens come from the session logs of Claude Code, Codex, Oh My Pi, Pi and Antigravity on your computer. For an agent on another machine, the card leaves them out, along with the button.

Terminal titles, prompts, commands, full paths and machine names are never sent.

## How it works

```mermaid
flowchart LR
  subgraph HERDR["Herdr app"]
    LIVE["Spaces, agents, focus"] --> MOD["Mod<br/>icon and menu, reads the state once a second"]
  end
  MOD -->|"state.json"| HELPER["Helper (Node.js)<br/>text, privacy, limits"]
  LOGS["Session logs of the agent<br/>model, effort, tokens"] --> HELPER
  GIT["Git origin of the folder"] --> HELPER
  HELPER -->|"local connection"| DISCORD["Discord desktop app"]
  DISCORD --> PROFILE(["Your profile"])
  GITHUB["GIFs in this repository"] --> DISCORD
```

1. The **mod** reads what Herdr knows: your spaces, the agents in them and what they are doing. It writes a small state file when something changed.
2. The **helper** turns that into a card. It adds the model and tokens from the agent's session log on your computer, and the repository link from Git.
3. The helper sends the card to the **Discord app on your computer**. A mod cannot do this itself, because Herdr mods cannot open Discord's local socket.
4. Discord loads the GIFs from this repository.

The helper sends only when the card changed, at most every 4 seconds. Pause and Incognito do not wait. It reconnects when Discord restarts, and it exits when you close the icon or Herdr.

It is light: on a Ryzen 5 with 12 threads, the helper used about 0.2% of one core, with the short processes it starts, and 37 MB of private memory after 30 minutes.

## Settings

Optional: create `~/.config/herdr-app/data/herdr-discord-rpc/config.json`, then run **Discord RPC: Close**, wait 10 seconds and run **Discord RPC: Show icon**. With the mod in your layout's bar, restart Herdr instead.

```json
{
  "showTokens": false,
  "agents": {
    "my-agent": { "name": "My Agent", "imageUrl": "https://example.com/my-agent.png", "modelResolver": "codex" }
  }
}
```

- `showTokens`: `false` hides the token count.
- `agents`: another name, small image or model lookup (`claude`, `codex`, `omp`, `pi`, `antigravity`) for an agent id. Every field is optional.
- `clientId`: your own Discord application id, as a string.

## Troubleshooting

| Problem | Check |
| --- | --- |
| Waiting for Discord | Start the Discord desktop app. The helper tries again every 10 seconds. While Discord is hidden in the tray, it can sleep for a few minutes and accept no connection. The helper connects by itself when Discord wakes up; opening the Discord window should wake it. |
| The helper did not start | Run `node --version` in a new terminal, then restart Herdr. |
| Shown on Discord, but there is no card | In Discord, turn on activity sharing in Settings > Activity Privacy. |
| Two cards, or a card that changes back | Stop other presence plugins, such as one inside your agent. |
| You cannot see the button | Discord does not show you your own buttons. Others see it. |

## Remove

If you added the mod to a layout, take its entries out of that file first. Run **Discord RPC: Close** from the command palette, then delete `mods/herdr-discord-rpc` and `data/herdr-discord-rpc` in `~/.config/herdr-app`.

## Development

```sh
npm ci
npm test
npm run typecheck
npm run build
```

`npm run build` writes `mods/herdr-discord-rpc/helper.mjs`. Commit it with your change. See [the plan](docs/PLAN.md) for the architecture and [the art guide](docs/ART.md) for the animations.

## License and credits

[MIT](LICENSE). Not an official Herdr project.

- The card, the helper and the badges come from [orca-discord-rpc](https://github.com/meryzennn/orca-discord-rpc) (MIT).
- The ram is adapted from the [Herdr](https://github.com/herdrdev/herdr) logo (Apache-2.0).
