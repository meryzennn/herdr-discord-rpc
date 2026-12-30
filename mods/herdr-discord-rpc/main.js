import { View, div, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import {
  agents, appHome, checking, closeOverlay, exec, focused, nextCommand, openOverlay, panes, props, readTextFile, run, setShared,
  settings, shared, spaces, terminals, theme, window, writeTextFile,
} from "herdr";
import { buildState } from "./state.js";

const NAME = "herdr-discord-rpc";
/** What the icon found out, for the menu. Pause and Incognito are in shared(NAME). */
const VIEW = NAME + ".view";
const ICON = 28;
/** The window around the icon. Herdr pushes a narrower one away from the left edge. */
const SLOT = 48;
/** Each check starts a short Node process, so it is rare. It brings back a helper that crashed. */
const HELPER_CHECK_MS = 10 * 60_000;
/** Sooner when the helper said that it stopped. A click on RPC checks at once. */
const STOPPED_CHECK_MS = 60_000;

const windowSize = () => {
  const { width, height } = globalThis.window.viewport_size();
  return { width: Math.round(width), height: Math.round(height) };
};
const sizeName = ({ width, height }) => width + "x" + height;
/** A maximized window is a few pixels larger than a restored one on the same monitor. Both count as one size. */
const roughly = ({ width, height }) => sizeName({ width: Math.round(width / 50) * 50, height: Math.round(height / 50) * 50 });

/**
 * Opens the icon in the bottom left corner, above the 28 px row that expands the sidebar and the 32 px footer.
 *
 * Herdr remembers where a window was dropped by its key, and keeps only 48 px of it on screen. With the size of the
 * app window in the key, a spot from one monitor is not used on another, and each remembers its own.
 */
function openIcon() {
  const size = windowSize();
  const zoom = settings().zoom;
  // First, because a key that is still open would keep its place.
  closeOverlay(props().overlay);
  openOverlay({
    mod: NAME, props: { controls: true, size: sizeName(size) }, kind: "window", key: NAME + "-" + roughly(size), keep: true, frame: "none",
    at: { x: 0, y: Math.round(size.height - (32 + 28 + ICON + 2) * zoom) },
  });
}

/**
 * Three copies share this class. The icon is a small window that Herdr reopens on every start, and presence runs while
 * it is open. The menu is the popup of the icon. The third comes from the palette and only opens the icon.
 */
export default class DiscordRpc extends View {
  init(_props, cx) {
    if (checking()) return;
    if (props()?.menu) {
      this.at = 0;
      this.handle = cx.focus_handle();
      this.handle.focus();
      return;
    }
    if (!props()?.controls) return openIcon();
    this.controls = true;
    this.data = appHome() + "/data/" + NAME;
    this.status = null;
    this.helperAt = 0;
    cx.timer.every(1000, cx => {
      this.followSize();
      this.sync(cx);
    });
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

  /** Moves the icon once the app window has a new size, also the controls of an older version, which have none. */
  followSize() {
    if (this.closing || this.updating || !window()?.visible) return;
    const size = sizeName(windowSize());
    // The same twice: the window is not being resized right now.
    if (size !== props().size && size === this.size) {
      this.closing = true;
      openIcon();
    }
    this.size = size;
  }

  /** Setting a shared value draws every mod again, so only when it changed. */
  publish() {
    const { paused = false } = shared(NAME) ?? {};
    const view = {
      state: paused ? "paused" : this.failure ? "error" : this.status?.state === "connected" ? "connected" : "waiting",
      detail: paused ? null : this.failure ?? this.status?.error ?? null,
      newVersion: this.newVersion ?? null, updating: Boolean(this.updating), updateError: this.updateError ?? null,
    };
    if (JSON.stringify(view) !== JSON.stringify(shared(VIEW))) setShared(VIEW, view);
  }

  toggle(key, cx) {
    const options = shared(NAME) ?? {};
    setShared(NAME, { ...options, [key]: !options[key] });
    if (key === "paused") this.helperAt = 0;
    this.publish();
    this.sync(cx);
  }

  installUpdate(cx) {
    if (!this.newVersion || this.updating) return;
    this.updating = true;
    this.publish();
    cx.spawn(async cx => {
      try {
        // Herdr reloads the mod when its files change, and the new copy starts the new helper.
        const result = await exec("node", [appHome() + "/mods/" + NAME + "/helper.mjs", "--update", this.data, this.newVersion], { timeout: 60_000 });
        this.updateError = result.code === 0 ? null : result.stderr.trim().split("\n").at(-1) || "The update did not run.";
      } catch (error) {
        this.updateError = String(error);
      }
      this.updating = false;
      this.publish();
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
          this.newVersion = JSON.parse(await readTextFile(this.data + "/update.json") ?? "null")?.version ?? null;
        }
        this.status = JSON.parse(await readTextFile(this.data + "/status.json") ?? "null");
      } catch (error) {
        // Most likely Node.js is missing; a file caught mid-change is fine again on the next tick.
        if (String(error) !== this.failure) console.log(NAME + ": " + String(error));
        this.failure = String(error);
      } finally {
        this.busy = false;
        if (!this.closing) this.publish();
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
    if (this.controls) return this.renderIcon(theme());
    return this.handle ? this.renderMenu(theme()) : div();
  }

  renderIcon(t) {
    const { state, newVersion } = shared(VIEW) ?? {};
    const dot = color => div().absolute().right(1).size(8).rounded(4).border(1).border_color(t.chrome).bg(color);
    // No press is stopped here, so the icon can be dragged.
    const icon = div().id("discord-rpc").relative().size(ICON).flex().items_center().justify_center().rounded(7).bg(t.chrome).cursor_pointer()
      .text_color(t.muted).hover(s => s.bg(t.hover).text_color(t.foreground))
      .accessibility_label("Discord RPC").tooltip(newVersion ? "Discord RPC: " + newVersion + " is out" : "Discord RPC: " + stateText(state))
      .on_click(() => {
        // Beside the icon, wherever it was dragged. Herdr moves the menu back in at an edge.
        const { x, y } = globalThis.window.mouse_position(), space = ICON * settings().zoom;
        openOverlay({ mod: NAME, props: { menu: true }, kind: "popup", width: 236, at: { x: x + space, y: y - space } });
      })
      .child(svg("mods/" + NAME + "/ram.svg").size(21).text_color(t.muted))
      .child(dot(stateColor(state, t)).bottom(1))
      .when(Boolean(newVersion), el => el.child(dot(t.accent).top(1)));
    // Centered in the 44 px of a folded sidebar.
    return div().w(SLOT).pl(8).child(icon);
  }

  renderMenu(t) {
    const { state, detail, newVersion, updating, updateError } = shared(VIEW) ?? {};
    const { paused = false, incognito = false } = shared(NAME) ?? {};
    const items = [
      ["toggle", paused ? "Resume" : "Pause", ""],
      ["incognito", "Incognito", incognito ? "On" : "Off"],
      ...(newVersion ? [["update", updating ? "Updating" : updateError ? "Try the update again" : "Update", newVersion]] : []),
    ];
    // The icon does the work: this copy goes away with the menu.
    const choose = i => { if (items[i]) run(NAME + "." + items[i][0]); };
    const note = (text, color) => div().px(8).pb(5).text_size(11.5).line_height("16px").text_color(color).child(text);
    return v_flex().id("discord-rpc-menu").track_focus(this.handle).w_full().min_h(0).p(5).bg(t.popover).text_size(12.8)
      .on_key_down((e, cx) => {
        if (e.key === "down") this.at = (this.at + 1) % items.length;
        else if (e.key === "up") this.at = (this.at + items.length - 1) % items.length;
        else if (e.key === "enter") choose(this.at);
        else if (e.key === "escape") closeOverlay(props().overlay);
        else return;
        cx.stop_propagation();
        cx.notify();
      })
      .child(h_flex().h(27).px(8).gap(8).items_center().text_color(t.muted)
        .child(div().size(7).flex_none().rounded(4).bg(stateColor(state, t))).child(stateText(state)))
      .when(Boolean(detail), el => el.child(note(detail, t.dim)))
      .child(div().mx(7).my(4).h(1).bg(t.border))
      .children(items.map(([command, label, value], i) => h_flex().id("discord-rpc-" + command).h(31).px(8).gap(9).rounded(7).items_center()
        .justify_between().text_color(t.foreground).when(i === this.at, el => el.bg(t.selected)).hover(s => s.bg(t.hover)).cursor_pointer()
        .on_click(() => choose(i)).child(label).child(div().text_size(11.5).text_color(command === "update" ? t.accent : t.dim).child(value))))
      .when(Boolean(updateError) && !updating, el => el.child(note("Update failed: " + updateError, t.blocked)));
  }
}

function stateText(state) {
  return { connected: "Shown on Discord", paused: "Paused", error: "The helper did not start" }[state] ?? "Waiting for Discord";
}

function stateColor(state, t) {
  return { connected: t.done, paused: t.dim, error: t.blocked }[state] ?? t.working;
}
