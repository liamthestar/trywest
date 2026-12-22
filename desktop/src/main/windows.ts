import type { State } from "@west/shared/core/types";
import { app, BrowserWindow, nativeTheme, screen, shell } from "electron";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

type Name = "main" | "panel" | "bar" | "sidekick" | "marks";
const PAGE = join(import.meta.dirname, "../renderer/index.html");
const DEV = !app.isPackaged ? process.env.ELECTRON_RENDERER_URL : undefined;
const HOME = DEV ?? pathToFileURL(PAGE).href;

/** Whether a page is West's own. Nothing else may talk to the main process. */
export const isOurs = (url: string) => url.split("#")[0]!.replace(/\/$/, "") === HOME.replace(/\/$/, "");

export class Windows {
  #open = new Map<Name, BrowserWindow>();
  /** Off the screen while a picture is taken. Only Linux needs it. */
  #away = false;
  quitting = false;

  #create(name: Name, options: Electron.BrowserWindowConstructorOptions): BrowserWindow {
    const window = new BrowserWindow({
      show: false,
      title: "West",
      ...options,
      webPreferences: { preload: join(import.meta.dirname, "../preload/index.cjs"), sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: true, backgroundThrottling: name !== "bar" && name !== "sidekick" },
    });
    window.removeMenu();
    window.webContents.setWindowOpenHandler(({ url }) => {
      if (url.startsWith("https://")) void shell.openExternal(url);
      return { action: "deny" };
    });
    window.webContents.on("will-navigate", event => event.preventDefault());
    window.once("ready-to-show", () => { if (name === "main") window.show(); else if (name !== "marks") window.showInactive(); });
    window.on("closed", () => this.#open.delete(name));
    this.#open.set(name, window);
    if (DEV) void window.loadURL(`${DEV}#${name}`);
    else void window.loadFile(PAGE, { hash: name });
    return window;
  }

  /** The window once its page can answer. */
  async ready(name: Name): Promise<BrowserWindow | undefined> {
    const window = this.#open.get(name);
    if (window?.webContents.isLoading()) await new Promise<void>(done => window.webContents.once("did-finish-load", () => done()));
    return window;
  }

  get(name: Name): BrowserWindow | undefined { return this.#open.get(name); }

  main(): BrowserWindow {
    const open = this.#open.get("main");
    if (open) {
      if (open.isMinimized()) open.restore();
      open.show();
      open.focus();
      return open;
    }
    const window = this.#create("main", {
      width: 1080, height: 740, minWidth: 820, minHeight: 600,
      backgroundColor: nativeTheme.shouldUseDarkColors ? "#111112" : "#ffffff",
      titleBarStyle: process.platform === "darwin" ? "hiddenInset" : "default",
    });
    // West stays around for the panel and the meeting bar.
    window.on("close", event => {
      if (this.quitting) return;
      event.preventDefault();
      window.hide();
    });
    return window;
  }

  /** Keeps the panel and the bar in step with what West knows. */
  sync(state: State): void {
    const { meeting, settings } = state;
    const wantsPanel = settings.onboarded && settings.panelOpen && !meeting?.quiet.panel;
    if (wantsPanel && !this.#open.has("panel")) this.#panel();
    if (!wantsPanel) this.#open.get("panel")?.destroy();
    const wantsSidekick = settings.onboarded && settings.sidekick && !meeting?.quiet.panel;
    if (wantsSidekick && !this.#open.has("sidekick")) { this.#sidekick(); this.#marks(); }
    if (!wantsSidekick) { this.#open.get("sidekick")?.destroy(); this.#open.get("marks")?.destroy(); }
    if (meeting && !this.#open.has("bar")) this.#bar();
    if (!meeting) this.#open.get("bar")?.destroy();
  }

  #panel(): void {
    const area = screen.getPrimaryDisplay().workArea;
    const width = 320, height = Math.min(640, area.height - 48);
    const window = this.#create("panel", {
      width, height, x: area.x + area.width - width - 12, y: area.y + 24, minWidth: 280, minHeight: 320, maxWidth: 420,
      frame: false, transparent: true, hasShadow: false, alwaysOnTop: true, skipTaskbar: true, maximizable: false, fullscreenable: false,
    });
    window.setVisibleOnAllWorkspaces(true);
  }

  #bar(): void {
    const window = this.#create("bar", { ...this.#barPlace(96), frame: false, transparent: true, hasShadow: false, alwaysOnTop: true, skipTaskbar: true, resizable: false, fullscreenable: false });
    window.setAlwaysOnTop(true, "screen-saver");
    window.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  }

  /** West at the left edge, low down, where he covers the least. The window is only as large as what it shows, so it never blocks clicks beside it. */
  #sidekick(): void {
    const window = this.#create("sidekick", { ...this.#sidekickPlace(64, 64), frame: false, transparent: true, hasShadow: false, alwaysOnTop: true, skipTaskbar: true, resizable: false, maximizable: false, fullscreenable: false });
    window.setAlwaysOnTop(true, "screen-saver");
    window.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  }

  #sidekickPlace(width: number, height: number) {
    const area = screen.getPrimaryDisplay().workArea;
    const wide = Math.min(Math.max(Math.round(width), 56), 400), tall = Math.min(Math.max(Math.round(height), 56), area.height - 24);
    return { width: wide, height: tall, x: this.#away ? area.x - wide - 100 : area.x + 8, y: Math.round(area.y + area.height - tall - 12) };
  }

  resizeSidekick(width: number, height: number): void { this.#open.get("sidekick")?.setBounds(this.#sidekickPlace(width, height)); }

  /** A sheet of glass over the whole screen for West to draw on. Clicks go straight through it. */
  #marks(): void {
    const window = this.#create("marks", { ...screen.getPrimaryDisplay().bounds, frame: false, transparent: true, hasShadow: false, alwaysOnTop: true, skipTaskbar: true, resizable: false, movable: false, focusable: false, fullscreenable: false, enableLargerThanScreen: true });
    window.setIgnoreMouseEvents(true);
    window.setAlwaysOnTop(true, "screen-saver");
    window.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  }

  /** Keeps West out of the picture he takes, without taking the keyboard from the bubble. Linux can't fade a window, so there he steps off the screen. */
  duck(away: boolean): void {
    const window = this.#open.get("sidekick");
    if (process.platform !== "linux") { window?.setOpacity(away ? 0 : 1); return; }
    this.#away = away;
    const [width = 0, height = 0] = window?.getSize() ?? [];
    window?.setBounds(this.#sidekickPlace(width, height));
  }

  /** Lays the glass over one display, or takes it away. */
  glass(over: Electron.Rectangle | null): void {
    const window = this.#open.get("marks");
    if (!window) return;
    if (!over) { window.hide(); return; }
    window.setBounds(over);
    if (!window.isVisible()) window.showInactive();
  }

  #barPlace(height: number) {
    const area = screen.getPrimaryDisplay().workArea;
    const width = Math.min(680, area.width - 24);
    const tall = Math.min(Math.max(Math.round(height), 80), 420, area.height - 24);
    return { width, height: tall, x: Math.round(area.x + (area.width - width) / 2), y: area.y + area.height - tall - 12 };
  }

  resizeBar(height: number): void { this.#open.get("bar")?.setBounds(this.#barPlace(height)); }

  broadcast(channel: string, value: unknown): void {
    for (const window of this.#open.values()) if (!window.isDestroyed()) window.webContents.send(channel, value);
  }
}
