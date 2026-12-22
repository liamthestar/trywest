import { app } from "electron";

/** Where the free AI lives. Development builds can point somewhere else. */
export const API_URL = (!app.isPackaged && process.env.WEST_API_URL) || "https://trywest.app";

/** Where new versions are announced. Only development and 0.0.x test builds can look somewhere else. */
const TEST_UPDATES = !app.isPackaged || app.getVersion().startsWith("0.0.") ? process.env.WEST_UPDATE_URL : undefined;
export const UPDATES = TEST_UPDATES ? { source: `${TEST_UPDATES}/latest`, files: `${TEST_UPDATES}/` } : app.isPackaged ? { source: "https://api.github.com/repos/liamthestar/trywest/releases/latest" } : null;

/** Set when the app is built. Without them Gmail shows as not switched on. */
export const GOOGLE = {
  clientId: import.meta.env.MAIN_VITE_GOOGLE_CLIENT_ID as string | undefined,
  // Google issues one for desktop apps and documents that it isn't treated as a secret there.
  clientSecret: import.meta.env.MAIN_VITE_GOOGLE_CLIENT_SECRET as string | undefined,
};

export const PANEL_SHORTCUT = "Alt+Shift+W";
/** Control and Option on a Mac. */
export const SIDEKICK_SHORTCUT = "Control+Alt+W";
