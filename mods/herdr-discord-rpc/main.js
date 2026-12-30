import { View, div } from "gpui-kit";
import { h_flex } from "gpui-base";
import {
  agents, appHome, checking, closeOverlay, exec, focused, layout, nextCommand, openOverlay, panes, props, readTextFile, setShared,
  settings, shared, spaces, terminals, theme, writeTextFile,
} from "herdr";
import { buildState } from "./state.js";

const NAME = "herdr-discord-rpc";
/** Herdr remembers the spot of a window by its key. A new key moves windows that an older version put over the tabs. */
const WINDOW = NAME + "-2";
/** Each check starts a short Node process, so it is rare. It brings back a helper that crashed. */
const HELPER_CHECK_MS = 10 * 60_000;
/** Sooner when the helper said that it stopped. A click on RPC checks at once. */
const STOPPED_CHECK_MS = 60_000;

/**
 * The pane header, right of the middle: tabs can fill the whole title bar, but here only the folder is written.
 * The buttons of a pane are at its right end, so this also misses those of the left one in a split.
 */
function startSpot() {
  const zoom = settings().zoom;
  const sidebar = layout()?.children?.find(node => node.id === "sidebar");
  const left = sidebar && !sidebar.hidden ? (sidebar.size?.px ?? 0) * zoom : 0;
  return { x: Math.round((left + globalThis.window.viewport_size().width) / 2) + 8, y: Math.round(48 * zoom) };
}

/** The controls: a small window that Herdr reopens on every start. Presence runs while it is open. */
export default class DiscordRpc extends View {
  init(_props, cx) {
    if (checking()) return;
    if (props()?.controls !== WINDOW) {
      // Opened from the palette, or kept by an older version: hand over to the kept window. The key replaces one that is already open.
      openOverlay({ mod: NAME, props: { controls: WINDOW }, kind: "window", key: WINDOW, keep: true, frame: "none", at: startSpot() });
      closeOverlay(props().overlay);
      return;
    }
    this.controls = true;
    this.data = appHome() + "/data/" + NAME;
    this.status = null;
    this.helperAt = 0;
    cx.timer.every(1000, cx => this.sync(cx));
    this.sync(cx);
    cx.spawn(async cx => {
      for (;;) {
        const command = await nextCommand();
        if (command === "toggle") this.toggle("paused", cx);
        else if (command === "incognito") this.toggle("incognito", cx);
        else if (command === "update") this.installUpdate(cx);
        else if (command === "close") closeOverlay(props().overlay);
      }
    });
  }

  toggle(key, cx) {
    const options = shared(NAME) ?? {};
    setShared(NAME, { ...options, [key]: !options[key] });
    if (key === "paused") this.helperAt = 0;
    this.sync(cx);
    cx.notify();
  }

  installUpdate(cx) {
    if (!this.newVersion || this.updating) return;
    this.updating = true;
    cx.notify();
    cx.spawn(async cx => {
      try {
        // Herdr reloads the mod when its files change, and the new copy starts the new helper.
        const result = await exec("node", [appHome() + "/mods/" + NAME + "/helper.mjs", "--update", this.data, this.newVersion], { timeout: 60_000 });
        this.updateError = result.code === 0 ? null : result.stderr.trim().split("\n").at(-1) || "The update did not run.";
      } catch (error) {
        this.updateError = String(error);
      }
      this.updating = false;
      cx.notify();
    });
  }

  sync(cx) {
    if (this.busy) return;
    this.busy = true;
    cx.spawn(async cx => {
      try {
        const { paused = false, incognito = false } = shared(NAME) ?? {};
        const state = JSON.stringify(buildState({
          focus: focused(), spaces: spaces(), agents: agents(), panes: panes(), terminals: terminals(), enabled: !paused, incognito,
        }));
        // Compared with the file, because a copy that just closed may have written after this one.
        const old = await readTextFile(this.data + "/state.json");
        if (old !== state && !this.closing) await writeTextFile(this.data + "/state.json", state, old);
        const wait = this.failure || this.status?.state === "stopped" ? STOPPED_CHECK_MS : HELPER_CHECK_MS;
        if (Date.now() - this.helperAt >= wait && !this.closing) {
          this.helperAt = Date.now();
          const result = await exec("node", [appHome() + "/mods/" + NAME + "/helper.mjs", "--start", this.data]);
          this.failure = result.code === 0 ? null : result.stderr.trim().split("\n").at(-1) || "The helper did not start.";
          const newVersion = JSON.parse(await readTextFile(this.data + "/update.json") ?? "null")?.version ?? null;
          if (newVersion !== this.newVersion) {
            this.newVersion = newVersion;
            cx.notify();
          }
        }
        const status = JSON.parse(await readTextFile(this.data + "/status.json") ?? "null");
        if (JSON.stringify(status) !== JSON.stringify(this.status)) {
          this.status = status;
          cx.notify();
        }
      } catch (error) {
        // Most likely Node.js is missing; a file caught mid-change is fine again on the next tick.
        if (String(error) !== this.failure) console.log(NAME + ": " + String(error));
        this.failure = String(error);
        cx.notify();
      } finally {
        this.busy = false;
      }
    });
  }

  async close() {
    if (!this.controls) return;
    this.closing = true;
    const path = this.data + "/state.json";
    const old = await readTextFile(path);
    if (old !== null) await writeTextFile(path, JSON.stringify({ ...JSON.parse(old), closed: true }), old);
  }

  render() {
    if (!this.controls) return div();
    const t = theme();
    const { paused = false, incognito = false } = shared(NAME) ?? {};
    const connected = this.status?.state === "connected";
    const rpc = paused ? ["RPC paused", "Click to show presence on Discord again", t.dim]
      : this.failure ? ["RPC error", this.failure, t.blocked]
      : connected ? ["RPC", "Shown on Discord. Click to pause", t.done]
      : ["RPC waiting", this.status?.error ?? "Waiting for Discord", t.working];
    const update = this.updating ? ["Updating", "Downloading " + this.newVersion + " from GitHub", t.working]
      : this.updateError ? ["Update failed", this.updateError + ". Click to try again", t.blocked]
      : ["Update " + this.newVersion, "Click to install " + this.newVersion + " from GitHub", t.accent];
    // No press is stopped here, so the controls can be dragged from anywhere.
    const button = (id, label, tip, dot, action) => h_flex().id(id).h(22).px(8).gap(6).items_center().rounded(5)
      .text_size(12).text_color(t.muted).whitespace_nowrap().cursor_pointer().tooltip(tip)
      .hover(s => s.bg(t.hover).text_color(t.foreground)).on_click((_event, cx) => action(cx))
      .when(Boolean(dot), el => el.child(div().w(6).h(6).rounded(3).flex_none().bg(dot))).child(label);
    return h_flex().id("discord-rpc").p(2).gap(2).items_center().rounded(7).border(1).border_color(t.border).bg(t.raised)
      .child(button("discord-rpc-toggle", ...rpc, cx => this.toggle("paused", cx)))
      .child(button("discord-rpc-incognito", incognito ? "Incognito On" : "Incognito Off",
        incognito ? "Project and repository are hidden. Click to show them" : "Click to hide project and repository",
        incognito ? t.accent : null, cx => this.toggle("incognito", cx)))
      .when(Boolean(this.newVersion), el => el.child(button("discord-rpc-update", ...update, cx => this.installUpdate(cx))));
  }
}
