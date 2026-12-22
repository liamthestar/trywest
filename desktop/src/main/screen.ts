import { MAX_IMAGE } from "@west/shared/core/screen";
import type { Word } from "@west/shared/core/place";
import { desktopCapturer, screen, shell, systemPreferences } from "electron";
import type { Spot } from "../bridge";
import { WestError } from "./problem";
import { readWords } from "./reading";
import type { Windows } from "./windows";

/** Sharp enough for the AI to read code, small enough to send quickly. The reader on this computer gets a sharper one. */
const LONGEST = 1600, SHARPEST = 2400;

/** The screen the mouse is on: West takes one picture of it when asked, and lays his marks over it. */
export class DesktopScreen {
  #display: Electron.Display | null = null;
  #timer: NodeJS.Timeout | null = null;

  constructor(private windows: Windows) {}

  /** Starts walking beside the mouse. */
  follow(): void {
    if (this.#timer) return;
    this.#lay();
    this.#timer = setInterval(() => {
      const point = screen.getCursorScreenPoint(), { bounds } = this.#display ?? this.#lay();
      this.windows.get("marks")?.webContents.send("spot", { x: point.x - bounds.x, y: point.y - bounds.y } satisfies Spot);
    }, 33);
  }

  #lay(): Electron.Display {
    this.#display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
    this.windows.glass(this.#display.bounds);
    return this.#display;
  }

  leave(): void {
    if (this.#timer) clearInterval(this.#timer);
    this.#timer = null;
    this.#display = null;
    this.windows.glass(null);
  }

  /** One picture of the screen as it is now, without West's own marks and bubble, as base64, and the words on it. It is never written to disk. */
  async picture(): Promise<{ image: string; words: Promise<Word[][]> }> {
    const display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
    this.windows.glass(null);
    this.windows.duck(true);
    // Both need a moment to leave the screen.
    await new Promise(done => setTimeout(done, 90));
    try {
      const { width, height } = display.size, scale = Math.min(display.scaleFactor, SHARPEST / Math.max(width, height));
      const sources = await desktopCapturer.getSources({ types: ["screen"], thumbnailSize: { width: Math.round(width * scale), height: Math.round(height * scale) } });
      // Without permission a Mac hands over a picture with the windows missing.
      if (process.platform === "darwin" && systemPreferences.getMediaAccessStatus("screen") !== "granted") throw new WestError({ code: "screen" });
      const source = sources.find(s => s.display_id === String(display.id)) ?? (sources.length === 1 ? sources[0] : undefined);
      if (!source || source.thumbnail.isEmpty()) throw new WestError({ code: "screen" });
      const sharp = source.thumbnail, size = sharp.getSize(), shrink = Math.min(1, LONGEST / Math.max(size.width, size.height));
      const small = shrink < 1 ? sharp.resize({ width: Math.round(size.width * shrink), quality: "best" }) : sharp;
      for (const quality of [78, 55, 35]) {
        const image = small.toJPEG(quality).toString("base64");
        if (image.length <= MAX_IMAGE) return { image, words: readWords(sharp.toPNG(), size.width, size.height) };
      }
      throw new Error("the picture is too large");
    } finally {
      this.windows.duck(false);
      if (this.#timer) { this.#display = display; this.windows.glass(display.bounds); }
    }
  }

  /** Macs ask once. After a no, only System Settings can change it. */
  async mayListen(): Promise<boolean> { return process.platform !== "darwin" || systemPreferences.askForMediaAccess("microphone"); }

  openPermission(what: "mic" | "screen"): void {
    const page = process.platform === "darwin" ? `x-apple.systempreferences:com.apple.preference.security?Privacy_${what === "mic" ? "Microphone" : "ScreenCapture"}` : process.platform === "win32" && what === "mic" ? "ms-settings:privacy-microphone" : null;
    if (page) void shell.openExternal(page);
  }
}
