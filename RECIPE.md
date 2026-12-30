# Discord Presence with a pixel-art ram

Shows your Herdr work on your Discord profile: the agent, what it is doing, your space, and an animated pixel-art ram for each status. It starts with Herdr. One click pauses it, and Incognito hides your project. Tested on Windows; needs Node.js 24 and the Discord desktop app.

![Discord Presence with a pixel-art ram](preview.png)

The picture is an illustration. Real cards vary with your Discord version and theme.

## What you see

**In Herdr:** one 26 px icon, draggable. With the sidebar open it is in the `Spaces` heading, 2 px left of the `+` button. With the sidebar folded it is above the expand row and the footer. With Better Sidebar (the Estro layout) it is left of the two buttons beside the `Spaces` and `Agents` tabs. The head of the Herdr ram in `muted`, 18 px in the heading and 21 px in the folded sidebar, on `chrome` with 7 px corners.

- An 8 px dot at its lower right: `done` color when connected, `working` while waiting, `dim` when paused, `blocked` on an error.
- A second dot in `accent` at its upper right, only when GitHub has a newer release.
- A click opens a 236 px popup beside it, in the look of Herdr's own menus: the state with its dot and the reason when there is one, a line, then `Pause` or `Resume`, `Incognito` with `On` or `Off`, and `Check for updates` with the installed version. When there is a newer release, that row is `Update` with its version in `accent`.
- The icon moves within a moment when the sidebar opens, folds or gets another width, and when the size of the Herdr window changes. Each window size remembers its own spot, one for the open and one for the folded sidebar.

**On Discord:** a Playing card named Herdr.

| Part | Content |
| --- | --- |
| Line 1 | `Oh My Pi · 3 agents · Working` |
| Line 2 | `📁 your-project · 2 spaces` |
| Large image | 512x512 GIF of the ram for the status; tooltip `This session: 11 prompts · 1.4M tokens` |
| Small image | Round status badge; tooltip with model and effort |
| Timer and button | Time since presence started; `View Repository` |

## How it behaves

- **Working:** ram with a hard hat, code symbols rising. **Blocked, or done or idle for less than 2 minutes:** `Your turn`, the ram hops next to a `!`. **Done or idle for longer:** `Idle`, the ram sleeps.
- **Thinking** replaces Working while Oh My Pi has not used a tool in the turn. **Ultracode** and **Persistent** come from the session logs of Claude Code and Codex.
- The card follows the shown space: its focused agent, else the one that changed last. Without an agent it is only the name and the timer.
- Counts cover all agents with a pane and the spaces that hold them.
- `Pause` removes the card at once. `Incognito` replaces the project with `Working on Herdr` and drops the space count and the button.
- `Check for updates` asks GitHub now and shows `Up to date` for 10 seconds, or turns into `Update`.
- `Update` installs the newer release. Nothing is installed without that click. A failed one shows the reason in the menu.
- The menu stays open after a click, so the new state shows. Arrow keys and Enter work too.
- Palette: Show icon, Close, Pause or resume, Toggle Incognito, Update. There are no default keys.
- Closing the icon removes the card after 5 seconds.

## Built from

- `mods/herdr-discord-rpc/mod.json`: `place: none` and the five palette entries.
- `main.js`: the view. With `controls` in its props it is the icon: it compares its state with the state file once a second and handles `nextCommand()`. With `menu` it is the popup, which only runs the commands of the icon. As a block of the layout (no `overlay` in its props) it does the work of the icon, drawn in place, or not drawn with `"icon": false`. The command `herdr-discord-rpc.menu` opens the menu for a button in another bar. With neither, it closes itself and opens the icon with `openOverlay({ kind: "window", key, keep: true, frame: "none" })`.
- `ram.svg`: the outline of the Herdr logo, cropped to the head.
- `state.js`: a pure function from `focused()`, `spaces()`, `agents()`, `panes()` and `terminals()` to the state.
- `helper.mjs`: a Node program without dependencies, bundled from `src/` in this repository. It reads the state file, the agents' session logs and `git config remote.origin.url`, and talks to Discord over its local IPC socket.
- Programs it runs: `node` (the helper), and `git` from the helper.
- Files it writes: `state.json`, `status.json`, `helper.json` and `update.json` in `data/herdr-discord-rpc/`. An update writes its own `mods/herdr-discord-rpc/` and keeps the replaced files in `previous/` in the data folder. It reads an optional `config.json` there. Pause and Incognito are in `shared("herdr-discord-rpc")`, and what the icon tells the menu is in `shared("herdr-discord-rpc.view")`.
- Network: a short `node helper.mjs --check` asks the GitHub API for the latest release once a day, and on a click on `Check for updates`. A click on `Update` downloads the mod's files from that release. Discord loads the GIFs from this repository on GitHub.
- Art: Aseprite files in `assets/source/`. The ram is adapted from the Herdr logo (Apache-2.0).

## Watch out

- The project name and the repository link are public unless Incognito is on. Say so before you install it for someone.
- A mod cannot open Discord's named pipe, because `net` speaks TCP only. That is why there is a helper.
- `node` must be the real program. With a launcher such as Volta the helper takes the launcher for Herdr and stops.
- Never write under `mods/` at run time, except to install an update: every change there reloads the mod.
- Herdr keeps only 48 px of a window on screen and does not move it when the app window gets smaller. The size of the app window is part of the overlay key for that reason. A window narrower than 48 px cannot touch the left edge, so the icon has an empty margin in the folded sidebar.
- Do not put the icon in the title bar: many tabs push the `+` button under it.
- Do not put it in the sidebar's footer: in a narrow sidebar it covers the arrow of the machine menu.
- Give the popup an explicit `at`. Without it, it can open away from the icon.
- Kept windows belong to a layout. Open the icon once in each layout you use.
- On Windows use `\\?\pipe\discord-ipc-N`. With `\\.\pipe\`, a busy pipe blocks for up to 30 seconds.
- Send at most one update every 4 seconds. Pause and Incognito do not wait.
- Do not send titles or the agent's `msg`. Only whether `msg` is set is used.
- Run one presence plugin at a time.

## Done when

- `herdr-app check` passes, and `herdr-app status` shows no errors with the icon and its menu open.
- The card appears with Discord running, and `status.json` says `connected`.
- Pause, resume and Incognito change `state.json` and the card.
- After Close, `status.json` says `stopped` within 10 seconds and no helper process is left.
- After a restart of Herdr, the icon is back without a click.
