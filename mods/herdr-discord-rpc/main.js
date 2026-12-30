import { View, div, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import {
  agents, appHome, checking, closeOverlay, exec, focused, layout, nextCommand, openOverlay, panes, props, readTextFile, run, setShared,
  settings, shared, spaces, terminals, theme, window, writeTextFile,
} from "herdr";
import { buildState } from "./state.js";

const NAME = "herdr-discord-rpc";
/** What the icon found out, for the menu. Pause and Incognito are in shared(NAME). */
const VIEW = NAME + ".view";
/** As large as the buttons of the sidebar. */
const ICON = 26;
/** Herdr keeps this much of a window on screen, and pushes it away from the edge for that. */
const KEEP_SHOWN = 48;
/** Each check starts a short Node process, so it is rare. It brings back a helper that crashed. */
const HELPER_CHECK_MS = 10 * 60_000;
/** Sooner when the helper said that it stopped. A click on RPC checks at once. */
const STOPPED_CHECK_MS = 60_000;

/** A maximized window is a few pixels larger than a restored one on the same monitor. Both count as one size. */
const roughly = px => Math.round(px / 50) * 50;

const uses = (node, mod) => node?.content?.mod === mod || Boolean(node?.children?.some(child => uses(child, mod)));

/**
 * Where the icon belongs. In an open sidebar that is the "Spaces" heading, left of its + button: nothing else is ever
 * there, however narrow the sidebar is. A folded one has no such room, so the icon is above the footer (32 px) and the
 * row that unfolds the sidebar (28 px). Better Sidebar (the Estro layout) has two buttons in a heading 3 px lower, and
 * a footer of 37 px.
 *
 * Herdr remembers where a window was dropped by its key. With the size of the app window in the key, a spot from one
 * monitor is not used on another. `name` changes whenever the icon has to move.
 */
function spot() {
  const { width, height } = globalThis.window.viewport_size();
  const zoom = settings().zoom;
  const sidebar = layout()?.children?.find(node => node.id === "sidebar");
  const wide = sidebar && !sidebar.hidden ? sidebar.size?.px ?? 0 : 0;
  // From this width on, Herdr draws the open sidebar.
  const open = wide >= 160;
  const better = uses(sidebar, "better-sidebar");
  const left = open ? wide - 16 - (better ? 2 : 1) * (ICON + 2) - ICON : Math.max(0, wide / 2 - KEEP_SHOWN / 2 + 2);
  // The heading is 30 px high and starts 47 px from the top. On macOS the search field is above it.
  const search = window()?.platform === "macos" && !window().fullscreen ? 28 : 0;
  const top = open ? ((better ? 50 : 47) + search + (30 - ICON) / 2) * zoom : height - ((better ? 37 : 32) + 28 + 2 + ICON) * zoom;
  const at = { x: Math.round(left * zoom), y: Math.round(top) };
  return {
    at, open,
    key: NAME + "-" + roughly(width) + "x" + roughly(height) + (better ? "-better" : "") + (open ? "-open" : ""),
    name: [Math.round(width), Math.round(height), at.x, at.y].join(),
  };
}

function openIcon() {
  const { at, open, key, name } = spot();
  // First, because a key that is still open would keep its place.
  closeOverlay(props().overlay);
  openOverlay({ mod: NAME, props: { controls: true, spot: name, open }, kind: "window", key, keep: true, frame: "none", at });
}

/** True when the shown layout has this mod as a block. Then that block does the work, and there is no icon window. */
const inLayout = () => uses(layout(), NAME);

/** Beside the pointer for the icon window, below it for a button in a bar. Herdr moves the menu back in at an edge. */
function openMenu(below) {
  const { x, y } = globalThis.window.mouse_position(), space = ICON * settings().zoom;
  openOverlay({
    mod: NAME, props: { menu: true }, kind: "popup", width: 236,
    at: below ? { x: x - space, y: y + space } : { x: x + space, y: y - space },
  });
}

/**
 * Four copies share this class. Presence runs in one of two: a block of the layout, or else the icon, a small window
 * that Herdr reopens on every start. The menu is the popup of either. The last one comes from the palette and only
 * opens the icon, or the menu when the layout has the block.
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
    this.block = !props()?.overlay;
    if (!this.block && inLayout()) {
      closeOverlay(props().overlay);
      if (!props().controls) run(NAME + ".menu");
      return;
    }
    if (!this.block && !props().controls) return openIcon();
    this.controls = true;
    this.data = appHome() + "/data/" + NAME;
    this.status = null;
    this.helperAt = 0;
    cx.timer.every(1000, cx => {
      this.follow(cx);
      this.sync(cx);
    });
    this.sync(cx);
    cx.spawn(async cx => {
      for (;;) {
        const command = await nextCommand();
        if (command === "toggle") this.toggle("paused", cx);
        else if (command === "incognito") this.toggle("incognito", cx);
        else if (command === "update") this.updateNow(cx);
        else if (command === "menu") openMenu(this.block);
        else if (command === "close") this.block ? this.pause(cx) : closeOverlay(props().overlay);
      }
    });
  }

  /** Moves the icon with the app window and the sidebar. An icon of an older version has no spot, so it moves too. */
  follow(cx) {
    if (this.block || this.closing || this.working || this.moving || !window()?.visible) return;
    if (inLayout()) {
      this.closing = true;
      return closeOverlay(props().overlay);
    }
    const { name } = spot();
    if (name === props().spot) return;
    // Not while something is still being dragged.
    this.moving = cx.timer.after(150, cx => {
      this.moving = null;
      if (spot().name !== name) return this.follow(cx);
      this.closing = true;
      openIcon();
    });
  }

  /** Setting a shared value draws every mod again, so only when it changed. */
  publish() {
    const { paused = false } = shared(NAME) ?? {};
    const view = {
      state: paused ? "paused" : this.failure ? "error" : this.status?.state === "connected" ? "connected" : "waiting",
      detail: paused ? null : this.failure ?? this.status?.error ?? null,
      version: this.version ?? null, newVersion: this.newVersion ?? null, working: this.working ?? null,
      upToDate: Boolean(this.upToDate), updateError: this.updateError ?? null,
    };
    if (JSON.stringify(view) !== JSON.stringify(shared(VIEW))) setShared(VIEW, view);
  }

  /** A block cannot close itself. */
  pause(cx) {
    if (!shared(NAME)?.paused) this.toggle("paused", cx);
  }

  toggle(key, cx) {
    const options = shared(NAME) ?? {};
    setShared(NAME, { ...options, [key]: !options[key] });
    if (key === "paused") this.helperAt = 0;
    this.publish();
    this.sync(cx);
  }

  /** Installs the release that was found, or looks for one now. */
  updateNow(cx) {
    if (this.working) return;
    const tag = this.newVersion;
    this.working = tag ? "Updating" : "Checking";
    this.updateError = null;
    this.publish();
    cx.spawn(async cx => {
      let error;
      try {
        // Herdr reloads the mod when its files change, and the new copy starts the new helper.
        error = await (tag ? this.helper("--update", this.data, tag) : this.helper("--check", this.data));
        if (!tag && !error) await this.readUpdate();
      } catch (reason) {
        error = String(reason);
      }
      this.updateError = error ? (tag ? "Update" : "Check") + " failed: " + error : null;
      this.upToDate = !tag && !error && !this.newVersion;
      this.working = null;
      this.publish();
      // An answer of today says nothing about tomorrow.
      if (this.upToDate) cx.timer.after(10_000, () => {
        this.upToDate = false;
        this.publish();
      });
    });
  }

  /** Runs the helper program once. Resolves with the reason when it failed, else null. */
  async helper(...args) {
    const { code, stderr } = await exec("node", [appHome() + "/mods/" + NAME + "/helper.mjs", ...args], { timeout: 60_000 });
    return code === 0 ? null : stderr.trim().split("\n").at(-1) || "The helper gave no reason.";
  }

  async readUpdate() {
    const { current = null, version = null } = JSON.parse(await readTextFile(this.data + "/update.json") ?? "{}");
    this.version = current;
    this.newVersion = version;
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
          this.failure = await this.helper("--start", this.data);
          await this.readUpdate();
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

  render(cx) {
    if (this.controls) {
      // The sidebar draws this again when it opens or folds. The timer finds the rest.
      this.follow(cx);
      return this.renderIcon(theme());
    }
    return this.handle ? this.renderMenu(theme()) : div();
  }

  renderIcon(t) {
    const { state, newVersion } = shared(VIEW) ?? {};
    // For a bar that draws its own button, which runs the command herdr-discord-rpc.menu.
    if (this.block && props()?.icon === false) return div();
    const open = this.block || props().open;
    const dot = color => div().absolute().right(1).size(8).rounded(4).border(1).border_color(t.chrome).bg(color);
    // No press is stopped here, so the icon can be dragged.
    const icon = div().id("discord-rpc").relative().size(ICON).flex().items_center().justify_center().rounded(7).bg(t.chrome).cursor_pointer()
      .text_color(t.muted).hover(s => s.bg(t.hover).text_color(t.foreground))
      .accessibility_label("Discord RPC").tooltip(newVersion ? "Discord RPC: " + newVersion + " is out" : "Discord RPC: " + stateText(state))
      .on_click(() => openMenu(this.block))
      .child(svg("mods/" + NAME + "/ram.svg").size(open ? 18 : 21).text_color(t.muted))
      .child(dot(stateColor(state, t)).bottom(1))
      .when(Boolean(newVersion), el => el.child(dot(t.accent).top(1)));
    if (this.block) return div().size_full().flex().items_center().justify_center().child(icon);
    // The empty margin lets the window touch the left edge.
    return open ? icon : div().w(KEEP_SHOWN).pl((KEEP_SHOWN - ICON) / 2 - 2).child(icon);
  }

  renderMenu(t) {
    const { state, detail, version, newVersion, working, upToDate, updateError } = shared(VIEW) ?? {};
    const { paused = false, incognito = false } = shared(NAME) ?? {};
    const items = [
      ["toggle", paused ? "Resume" : "Pause", ""],
      ["incognito", "Incognito", incognito ? "On" : "Off"],
      ["update", working ?? (newVersion ? "Update" : "Check for updates"), newVersion ?? (upToDate ? "Up to date" : version ?? "")],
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
        .on_click(() => choose(i)).child(label).child(div().text_size(11.5).text_color(command === "update" && newVersion ? t.accent : t.dim).child(value))))
      .when(Boolean(updateError), el => el.child(note(updateError, t.blocked)));
  }
}

function stateText(state) {
  return { connected: "Shown on Discord", paused: "Paused", error: "The helper did not start" }[state] ?? "Waiting for Discord";
}

function stateColor(state, t) {
  return { connected: t.done, paused: t.dim, error: t.blocked }[state] ?? t.working;
}
