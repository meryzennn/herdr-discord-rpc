# Discord Presence with a pixel-art ram

Shows your Herdr work on your Discord profile: the agent, what it is doing, your space, and an animated pixel-art ram for each status. It starts with Herdr. One click pauses it, and Incognito hides your project. Tested on Windows; needs Node.js 24 and the Discord desktop app.

![Discord Presence with a pixel-art ram](preview.png)

The picture is an illustration. Real cards vary with your Discord version and theme.

## What you see

**In Herdr:** one small window, 28 px tall, in the title bar area at first and draggable from anywhere. It has a raised background, a 1 px border and two text buttons at 12 px:

- `RPC` with a 6 px dot: `done` color when connected, `working` while waiting, `dim` when paused, `blocked` on an error. The label changes to `RPC waiting`, `RPC paused` or `RPC error`.
- `Incognito Off`, or `Incognito On` with an `accent` dot.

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
- Click `RPC` to pause: the card goes away at once. Click `Incognito` to replace the project with `Working on Herdr` and to drop the space count and the button.
- Hover shows a tooltip on each button, with the reason when Discord is not reachable.
- Palette: Show controls, Close, Pause or resume, Toggle Incognito. There are no default keys.
- Closing the controls removes the card after 5 seconds.

## Built from

- `mods/herdr-discord-rpc/mod.json`: `place: none` and the four palette entries.
- `main.js`: the view. Without `controls` in its props it opens the real window with `openOverlay({ kind: "window", key, keep: true, frame: "none" })` and closes itself. With it, it compares its state with the state file once a second and handles `nextCommand()`.
- `state.js`: a pure function from `focused()`, `spaces()`, `agents()`, `panes()` and `terminals()` to the state.
- `helper.mjs`: a Node program without dependencies, bundled from `src/` in this repository. It reads the state file, the agents' session logs and `git config remote.origin.url`, and talks to Discord over its local IPC socket.
- Programs it runs: `node` (the helper), and `git` from the helper.
- Files it writes: `state.json`, `status.json` and `helper.json` in `data/herdr-discord-rpc/`. It reads an optional `config.json` there. Pause and Incognito are in `shared("herdr-discord-rpc")`.
- Network: none by the mod or the helper. Discord loads the GIFs from this repository on GitHub.
- Art: Aseprite files in `assets/source/`. The ram is adapted from the Herdr logo (Apache-2.0).

## Watch out

- The project name and the repository link are public unless Incognito is on. Say so before you install it for someone.
- A mod cannot open Discord's named pipe, because `net` speaks TCP only. That is why there is a helper.
- `node` must be the real program. With a launcher such as Volta the helper takes the launcher for Herdr and stops.
- Never write under `mods/` at run time: every change there reloads the mod.
- Kept windows belong to a layout. Open the controls once in each layout you use.
- On Windows use `\\?\pipe\discord-ipc-N`. With `\\.\pipe\`, a busy pipe blocks for up to 30 seconds.
- Send at most one update every 4 seconds. Pause and Incognito do not wait.
- Do not send titles or the agent's `msg`. Only whether `msg` is set is used.
- Run one presence plugin at a time.

## Done when

- `herdr-app check` passes, and `herdr-app status` shows no errors with the controls open.
- The card appears with Discord running, and `status.json` says `connected`.
- Pause, resume and Incognito change `state.json` and the card.
- After Close, `status.json` says `stopped` within 10 seconds and no helper process is left.
- After a restart of Herdr, the controls are back without a click.
