import { seatMayOpen, seatName } from "@west/shared/core/call";
import type { Meeting } from "@west/shared/core/types";
import { BrowserWindow, session, type WebContents } from "electron";
import { join } from "node:path";

/**
 * West's own seat in a call: a window with the meeting's web page, joined as a guest that says it is an AI.
 * It has no login, keeps nothing afterwards, can't open other sites, and never touches the real camera or microphone.
 */
export class Seat {
  #window: BrowserWindow | null = null;

  constructor(private onClosed: () => void) {}

  get contents(): WebContents | null { return this.#window?.webContents ?? null; }

  open(call: NonNullable<Meeting["call"]>, person: string, line: string): void {
    this.close();
    const place = session.fromPartition(`seat-${Date.now()}`);
    // The page may believe it has a camera, because it gets West's picture. Real devices stay closed.
    place.setPermissionCheckHandler((_contents, permission, origin) => permission === "media" && seatMayOpen(origin));
    place.setPermissionRequestHandler((_contents, _permission, answer) => answer(false));
    place.on("will-download", event => event.preventDefault());
    place.setUserAgent(place.getUserAgent().replace(/\s(?:West|Electron|@west\/desktop)\/\S+/gi, ""), "en-US");
    const seat = encodeURIComponent(JSON.stringify({ name: seatName(person), line }));
    const window = new BrowserWindow({
      width: 960, height: 640, title: "West", show: false, autoHideMenuBar: true,
      webPreferences: { session: place, preload: join(import.meta.dirname, "../preload/seat.cjs"), sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false, additionalArguments: [`--west-seat=${seat}`] },
    });
    window.removeMenu();
    this.#window = window;
    // The person hears the call in their own window, so West's stays quiet here.
    window.webContents.setAudioMuted(true);
    window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    window.webContents.on("will-navigate", event => { if (!seatMayOpen(event.url)) event.preventDefault(); });
    window.webContents.on("will-redirect", event => { if (event.isMainFrame && !seatMayOpen(event.url)) event.preventDefault(); });
    window.on("page-title-updated", event => event.preventDefault());
    window.once("ready-to-show", () => window.showInactive());
    window.on("closed", () => { if (this.#window === window) { this.#window = null; this.onClosed(); } });
    window.loadURL(call.url).catch(error => console.error("[west] seat:", error instanceof Error ? error.message : error));
  }

  show(): void { this.#window?.show(); }

  close(): void {
    const window = this.#window;
    this.#window = null;
    if (window && !window.isDestroyed()) window.destroy();
  }
}
