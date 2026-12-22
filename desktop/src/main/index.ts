import { translate, type Key, type Values, matchLanguage } from "@west/shared/i18n/index";
import { openTasks } from "@west/shared/core/hello";
import { newId } from "@west/shared/core/state";
import { dayKey } from "@west/shared/core/time";
import type { NoteReview } from "@west/shared/core/types";
import { app, globalShortcut, ipcMain, Menu, nativeImage, nativeTheme, Notification, powerMonitor, shell, Tray } from "electron";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { WINDOW_ACTIONS, type AppProvider, type Connections, type KeyProvider, type WindowAction } from "../bridge";
import trayIcon from "../../resources/tray.png?asset";
import { Ai } from "./ai";
import { APPS, appStatus, signIn } from "./ai/apps";
import { KEY_NAMES } from "./ai/keys";
import { PANEL_SHORTCUT } from "./config";
import { Gmail } from "./gmail";
import { Inbox } from "./inbox";
import { meetingEvent } from "./meeting";
import { attempt } from "./problem";
import { Secrets } from "./secrets";
import { Store } from "./store";
import { isOurs, Windows } from "./windows";

if (!app.isPackaged && process.env.WEST_DATA_DIR) app.setPath("userData", process.env.WEST_DATA_DIR);
app.setAppUserModelId("app.trywest.west");
if (!app.requestSingleInstanceLock()) app.quit();
else void app.whenReady().then(start);

function start(): void {
  const file = join(app.getPath("userData"), "west.json");
  const firstRun = !existsSync(file);
  const store = new Store(file);
  const secrets = new Secrets(join(app.getPath("userData"), "keys.json"));
  const windows = new Windows();
  const ai = new Ai(store, secrets);
  const gmail = new Gmail(secrets);
  const inbox = new Inbox(store, ai, gmail);
  if (firstRun) store.act({ type: "settings", patch: { lang: matchLanguage(app.getLocale()) } });

  const say = (key: Key, values?: Values) => translate(store.state.settings.lang, key, values);
  const showMain = (screen?: string) => {
    const window = windows.main();
    if (!screen) return;
    if (window.webContents.isLoading()) window.webContents.once("did-finish-load", () => window.webContents.send("screen", screen));
    else window.webContents.send("screen", screen);
  };
  /** Meeting messages always come through. The rest waits if the person asked for quiet. */
  const notify = (body: string, screen: string, urgent = false) => {
    if (!Notification.isSupported() || (!urgent && store.state.meeting?.quiet.nudges)) return;
    const notification = new Notification({ title: "West", body, silent: !urgent });
    notification.on("click", () => showMain(screen));
    notification.show();
  };

  // What follows from a change.
  const applySettings = () => {
    const { theme, openAtLogin, onboarded } = store.state.settings;
    nativeTheme.themeSource = theme;
    if (app.isPackaged && onboarded) app.setLoginItemSettings({ openAtLogin });
  };
  const tray = new Tray(nativeImage.createFromPath(trayIcon).resize({ width: 18, height: 18 }));
  const drawTray = () => {
    tray.setToolTip("West");
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: say("tray.open"), click: () => showMain() },
      { label: say("tray.panel"), accelerator: PANEL_SHORTCUT, click: togglePanel },
      { type: "separator" },
      { label: say("tray.quit"), click: () => app.quit() },
    ]));
  };
  const togglePanel = () => store.act({ type: "settings", patch: { panelOpen: !store.state.settings.panelOpen } });
  tray.on("click", () => { if (process.platform !== "darwin") showMain(); });

  store.onChange((state, before) => {
    windows.sync(state);
    windows.broadcast("state", state);
    if (state.settings !== before.settings) applySettings();
    if (state.settings.lang !== before.settings.lang) drawTray();
    // The window has a moment to show West locking in before it steps aside.
    if (state.meeting && !before.meeting) setTimeout(() => { if (store.state.meeting) windows.get("main")?.hide(); }, 1900);
  });

  // Things that happen on their own.
  const watchMeeting = () => {
    const event = meetingEvent(store.state.meeting, Date.now());
    if (event === "warn") { store.act({ type: "meeting/set", patch: { warned: true } }); notify(say("bar.soon"), "meetings", true); }
    if (event === "end") { store.act({ type: "meeting/end" }); notify(say("bar.over"), "meetings", true); showMain("meetings"); }
  };
  const checkMail = async () => {
    if (gmail.status !== "connected" || store.state.meeting?.quiet.mail) return;
    const result = await attempt("mail", () => inbox.check());
    if (result.ok && result.value.added > 0) notify(say("nudge.drafts", { n: result.value.added }), "mail");
  };
  let nudgedOn = "";
  const eveningNudge = () => {
    const now = new Date(), today = dayKey(now.getTime());
    if (now.getHours() !== 17 || nudgedOn === today || !store.state.settings.onboarded || store.state.tomorrow || openTasks(store.state).length === 0) return;
    nudgedOn = today;
    notify(say("nudge.tomorrow"), "today");
  };
  setInterval(watchMeeting, 2_000);
  setInterval(() => void checkMail(), 10 * 60_000);
  setInterval(eveningNudge, 60_000);
  // Laptops sleep more than they restart, so West also says hello the first time one wakes each day.
  let greetedOn = dayKey(Date.now());
  const wake = () => {
    watchMeeting();
    void checkMail();
    const today = dayKey(Date.now());
    if (greetedOn === today || store.state.meeting) return;
    greetedOn = today;
    showMain("today");
  };
  for (const event of ["resume", "unlock-screen"] as const) powerMonitor.on(event as "resume", wake);

  /** The person was here today. Written on the first thing they do, so "it's been 5 days" is still there when they arrive. */
  const seen = () => { if (store.state.lastSeen === null || dayKey(store.state.lastSeen) !== dayKey(Date.now())) store.act({ type: "seen" }); };
  app.on("browser-window-blur", seen);

  // What windows may ask for.
  const handle = (channel: string, work: (...args: never[]) => unknown) =>
    ipcMain.handle(channel, (event, ...args) => {
      if (!event.senderFrame || !isOurs(event.senderFrame.url)) throw new Error("Not West's window");
      return work(...(args as never[]));
    });
  const listen = (channel: string, work: (...args: never[]) => void) =>
    ipcMain.on(channel, (event, ...args) => { if (event.senderFrame && isOurs(event.senderFrame.url)) work(...(args as never[])); });

  const connections = async (): Promise<Connections> => {
    const [claude, codex, grok] = await Promise.all((["claude", "codex", "grok"] as const).map(appStatus));
    const keys = Object.fromEntries(Object.keys(KEY_NAMES).map(id => [id, Boolean(secrets.get(id))])) as Connections["keys"];
    return { apps: { claude: claude!, codex: codex!, grok: grok! }, keys, gmail: gmail.status };
  };
  handle("state", () => store.state);
  listen("act", (action: WindowAction) => { if (WINDOW_ACTIONS.includes(action?.type)) { store.act(action); seen(); } });
  handle("connections", connections);
  handle("sign-in", (id: AppProvider) => attempt("ai", async () => {
    const status = await signIn(id);
    if (status === "ready") store.act({ type: "settings", patch: { provider: id } });
    return status;
  }));
  listen("get-app", (id: AppProvider) => { if (id in APPS) void shell.openExternal(APPS[id].site); });
  handle("set-key", (id: KeyProvider, key: string | null) => {
    if (id in KEY_NAMES) {
      const clean = key?.trim().slice(0, 500) || null;
      secrets.set(id, clean);
      if (clean) store.act({ type: "settings", patch: { provider: id } });
      else if (store.state.settings.provider === id) store.act({ type: "settings", patch: { provider: "west" } });
    }
    return connections();
  });
  handle("gmail-connect", () => attempt("mail", async () => { await gmail.connect(); void checkMail(); return connections(); }));
  handle("mail-check", () => attempt("mail", () => inbox.check()));
  handle("mail-draft", (email: string) => attempt("ai", () => inbox.fromText(String(email))));
  handle("mail-sample", () => attempt("ai", () => inbox.samples()));
  handle("mail-send", (id: string) => attempt("send", () => inbox.send(String(id))));
  handle("notes-review", (notes: string) => attempt("ai", async () => {
    const answer = await ai.ask("notes", String(notes));
    const note: NoteReview = { ...answer, id: newId(Date.now()), createdAt: Date.now(), actions: answer.actions.map(action => ({ ...action, added: false })) };
    store.act({ type: "note/add", note });
    return note;
  }));
  handle("suggest", (said: string) => attempt("ai", async () => (await ai.ask("reply", String(said))).replies));
  listen("open-main", (screen?: string) => showMain(screen));
  listen("resize-bar", (height: number) => { if (Number.isFinite(height)) windows.resizeBar(height); });
  listen("focus-settings", () => {
    const page = process.platform === "darwin" ? "x-apple.systempreferences:com.apple.Focus-Settings.extension" : process.platform === "win32" ? "ms-settings:quiethours" : null;
    if (page) void shell.openExternal(page);
  });

  app.on("second-instance", () => showMain());
  app.on("activate", () => showMain());
  app.on("before-quit", () => { windows.quitting = true; });
  app.on("window-all-closed", () => { /* West lives in the tray. */ });
  app.on("will-quit", () => globalShortcut.unregisterAll());
  globalShortcut.register(PANEL_SHORTCUT, togglePanel);

  applySettings();
  drawTray();
  watchMeeting();
  windows.main();
  windows.sync(store.state);
  void checkMail();
}
