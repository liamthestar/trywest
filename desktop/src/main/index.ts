import { translate, type Key, type Values, matchLanguage } from "@west/shared/i18n/index";
import { openTasks } from "@west/shared/core/hello";
import { newId } from "@west/shared/core/state";
import { dayKey } from "@west/shared/core/time";
import type { NoteReview, ProviderId } from "@west/shared/core/types";
import { app, dialog, globalShortcut, ipcMain, Menu, nativeImage, nativeTheme, Notification, powerMonitor, session, shell, Tray } from "electron";
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { MAX_INPUT } from "@west/shared/core/prompts";
import { WINDOW_ACTIONS, type AccountDetails, type AccountId, type AppProvider, type Connections as Status, type KeyProvider, type ServerDetails, type WindowAction } from "../bridge";
import trayIcon from "../../resources/tray.png?asset";
import { Ai } from "./ai";
import { APPS, appStatus, signIn } from "./ai/apps";
import { Downloads } from "./ai/download";
import { useDownloads } from "./ai/find";
import { KEY_NAMES } from "./ai/keys";
import { Chat } from "./chat";
import { API_URL, PANEL_SHORTCUT, UPDATES } from "./config";
import { Connections } from "./connect";
import { serversFor } from "./connect/email";
import { listenTo } from "./hearing";
import { Gmail } from "./gmail";
import { Inbox } from "./inbox";
import { meetingEvent } from "./meeting";
import { attempt, WestError } from "./problem";
import { Seat } from "./seat";
import { keychainSeal, Secrets } from "./secrets";
import { canOpen, Store } from "./store";
import { Updater } from "./update";
import { isOurs, Windows } from "./windows";

if (!app.isPackaged && process.env.WEST_DATA_DIR) app.setPath("userData", process.env.WEST_DATA_DIR);
app.setAppUserModelId("app.trywest.west");
if (!app.requestSingleInstanceLock()) app.quit();
else void app.whenReady().then(start);

const HOUR = 60 * 60_000;

async function start(): Promise<void> {
  const file = join(app.getPath("userData"), "west.json");
  const firstRun = !existsSync(file);
  const seal = keychainSeal();
  if (!canOpen(file, seal)) {
    // The keychain asks again after an update. A wrong click there must not cost anyone their tasks.
    const word = (key: Key) => translate(matchLanguage(app.getLocale()), key);
    const choice = dialog.showMessageBoxSync({ type: "warning", message: word("lock.title"), detail: word("lock.text"), buttons: [word("lock.again"), word("lock.fresh"), word("tray.quit")], defaultId: 0, cancelId: 2, noLink: true });
    if (choice === 0) app.relaunch();
    if (choice !== 1) { app.exit(0); return; }
  }
  const store = new Store(file, seal);
  const secrets = new Secrets(join(app.getPath("userData"), "keys.json"));
  const windows = new Windows();
  const updater = UPDATES && new Updater({ version: app.getVersion(), platform: process.platform, folder: join(app.getPath("userData"), "updates"), program: app.getPath("exe"), ...UPDATES, onChange: state => windows.broadcast("update", state) });
  await updater?.restore();
  // On Windows a new version goes in as West opens. A Mac asks for its password afterwards, so there the person picks the moment.
  if (process.platform === "win32" && store.state.settings.autoUpdate && updater?.state.status === "ready" && !updater.tried && (await updater.install())) { app.quit(); return; }
  const ai = new Ai(store, secrets);
  const downloads = new Downloads(join(app.getPath("userData"), "ai"), (id, part) => windows.broadcast("download", { id, part }));
  useDownloads(name => downloads.file(name as AppProvider));
  const gmail = new Gmail(secrets);
  const connected = new Connections(store, secrets, gmail, url => { if (url.startsWith("https://")) void shell.openExternal(url); });
  const inbox = new Inbox(store, ai, connected);
  const chat = new Chat(store, ai, connected, now => windows.broadcast("looking", now));
  const seat = new Seat(() => { if (store.state.meeting?.call?.status !== "full") store.act({ type: "call/status", status: "left" }); });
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
    if (state.meeting?.call && !before.meeting) void takeSeat();
    // The window has a moment to show West locking in before it steps aside.
    if (state.meeting && !before.meeting) setTimeout(() => { if (store.state.meeting) windows.get("main")?.hide(); }, 1900);
  });

  const review = async (notes: string) => {
    // A long call is read in parts, then the parts are read together.
    const parts = Array.from({ length: Math.ceil(notes.length / MAX_INPUT) }, (_, i) => notes.slice(i * MAX_INPUT, (i + 1) * MAX_INPUT));
    const read = async () => { const found = []; for (const part of parts) found.push(await ai.ask("notes", part)); return JSON.stringify(found); };
    const answer = await ai.ask("notes", parts.length > 1 ? await read() : notes);
    const note: NoteReview = { ...answer, id: newId(Date.now()), createdAt: Date.now(), actions: answer.actions.map(action => ({ ...action, added: false })) };
    store.act({ type: "note/add", note });
    return note;
  };

  // West's seat in a call.
  const takeSeat = async () => {
    const { meeting, settings } = store.state;
    if (!meeting?.call) return;
    seat.open(meeting.call, settings.name, settings.name ? `Taking notes for ${settings.name}` : "Taking notes");
    const bar = await windows.ready("bar");
    if (seat.contents && bar) await listenTo(bar, seat.contents).catch(error => console.error("[west] listening:", error instanceof Error ? error.message : error));
  };
  let ending = false;
  /** The last words are written down first, then West leaves and sorts the notes. */
  const endMeeting = async () => {
    if (ending || !store.state.meeting) return;
    ending = true;
    try {
      const bar = windows.get("bar");
      if (seat.contents && bar) await Promise.race([bar.webContents.executeJavaScript("window.westFinish?.()").catch(() => {}), new Promise(done => setTimeout(done, 8_000))]);
      const heard = store.state.meeting?.call?.heard ?? "", title = store.state.meeting?.title;
      seat.close();
      store.act({ type: "meeting/end" });
      if (!heard) return;
      const made = await attempt("ai", () => review(title ? `Meeting: ${title}\n\n${heard}` : heard));
      if (made.ok) notify(say("call.ready"), "meetings", true);
      // The words are kept where the person can try again.
      else windows.get("main")?.webContents.send("unsorted", heard);
    } finally { ending = false; }
  };

  // Things that happen on their own.
  const watchMeeting = () => {
    const event = meetingEvent(store.state.meeting, Date.now());
    if (event === "warn") { store.act({ type: "meeting/set", patch: { warned: true } }); notify(say("bar.soon"), "meetings", true); }
    if (event === "end") { void endMeeting(); notify(say(store.state.meeting?.call?.heard ? "bar.overCall" : "bar.over"), "meetings", true); showMain("meetings"); }
  };
  const checkMail = async () => {
    if (!connected.mail() || store.state.meeting?.quiet.mail) return;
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
  setInterval(() => store.act({ type: "tidy" }), 60 * 60_000);
  store.act({ type: "tidy" });
  const lookForUpdate = () => { if (store.state.settings.autoUpdate) void updater?.check(); };
  setTimeout(lookForUpdate, 15_000);
  setInterval(lookForUpdate, 4 * HOUR);
  const refreshApps = () => { if (store.state.settings.autoUpdate && !store.state.meeting) void downloads.refresh(); };
  setTimeout(refreshApps, 60_000);
  setInterval(refreshApps, 24 * HOUR);
  // Laptops sleep more than they restart, so your bots are also there the first time one wakes each day.
  let greetedOn = dayKey(Date.now());
  const wake = () => {
    watchMeeting();
    void checkMail();
    const today = dayKey(Date.now());
    if (greetedOn === today || store.state.meeting) return;
    greetedOn = today;
    showMain("chat");
  };
  for (const event of ["resume", "unlock-screen"] as const) powerMonitor.on(event as "resume", wake);

  /** The person was here today. Written on the first thing they do, so "it's been 5 days" is still there when they arrive. */
  const seen = () => { if (store.state.lastSeen === null || dayKey(store.state.lastSeen) !== dayKey(Date.now())) store.act({ type: "seen" }); };
  app.on("browser-window-blur", seen);

  // West's own windows copy text and share the seat's sound. They never need the camera, the microphone or where you are.
  const allowed = ["clipboard-sanitized-write", "display-capture"];
  session.defaultSession.setPermissionCheckHandler((_contents, permission) => allowed.includes(permission));
  session.defaultSession.setPermissionRequestHandler((_contents, permission, answer) => answer(allowed.includes(permission)));

  // What windows may ask for.
  const handle = (channel: string, work: (...args: never[]) => unknown) =>
    ipcMain.handle(channel, (event, ...args) => {
      if (!event.senderFrame || !isOurs(event.senderFrame.url)) throw new Error("Not West's window");
      return work(...(args as never[]));
    });
  const listen = (channel: string, work: (...args: never[]) => void) =>
    ipcMain.on(channel, (event, ...args) => { if (event.senderFrame && isOurs(event.senderFrame.url)) work(...(args as never[])); });

  const connections = async (): Promise<Status> => {
    const [claude, codex, grok, opencode] = await Promise.all((["claude", "codex", "grok", "opencode"] as const).map(appStatus));
    const [ollama, lmstudio] = await Promise.all((["ollama", "lmstudio"] as const).map(async id => Boolean((await ai.local.models(id))?.length)));
    const server = ai.local.custom?.base ?? null;
    const keys = Object.fromEntries(Object.keys(KEY_NAMES).map(id => [id, Boolean(secrets.get(id))])) as Status["keys"];
    return { apps: { claude: claude!, codex: codex!, grok: grok!, opencode: opencode! }, local: { ollama: ollama!, lmstudio: lmstudio!, custom: server !== null }, server, keys, gmail: gmail.status, email: connected.email.account?.address ?? null, calendar: connected.calendar.connected, notion: connected.sites.connected("notion"), linear: connected.sites.connected("linear") };
  };
  handle("state", () => store.state);
  listen("act", (action: WindowAction) => { if (!WINDOW_ACTIONS.includes(action?.type)) return; if (action.type === "meeting/end") void endMeeting(); else store.act(action); seen(); });
  handle("connections", connections);
  handle("sign-in", (id: AppProvider) => attempt("ai", async () => {
    if (!Object.hasOwn(APPS, id)) throw new Error("no such app");
    const status = await signIn(id);
    if (status === "ready") store.act({ type: "settings", patch: { provider: id } });
    return status;
  }));
  handle("download-app", (id: AppProvider) => attempt("download", async () => {
    if (!Object.hasOwn(APPS, id)) throw new Error("no such app");
    await downloads.get(id);
    const status = await appStatus(id);
    const now = status === "signed-out" ? await signIn(id) : status;
    if (now === "ready") store.act({ type: "settings", patch: { provider: id } });
    return now;
  }));
  handle("models", (id: ProviderId) => ai.models(id));
  handle("set-server", (details: ServerDetails | null) => attempt("server", async () => {
    await ai.local.setCustom(details);
    if (details) store.act({ type: "settings", patch: { provider: "custom" } });
    else if (store.state.settings.provider === "custom") store.act({ type: "settings", patch: { provider: "west" } });
    return connections();
  }));
  listen("get-app", (id: AppProvider) => { if (Object.hasOwn(APPS, id)) void shell.openExternal(APPS[id].site); });
  handle("set-key", (id: KeyProvider, key: string | null) => {
    if (Object.hasOwn(KEY_NAMES, id)) {
      const clean = key?.trim().slice(0, 500) || null;
      secrets.set(id, clean);
      if (clean) store.act({ type: "settings", patch: { provider: id } });
      else if (store.state.settings.provider === id) store.act({ type: "settings", patch: { provider: "west" } });
    }
    return connections();
  });
  handle("account-connect", (id: AccountId, details: AccountDetails = {}) => attempt(id === "calendar" ? "calendar" : id === "notion" || id === "linear" ? "site" : "mail", async () => {
    const word = (value: unknown, max = 200) => (typeof value === "string" ? value.trim().slice(0, max) : "");
    if (id === "gmail") await gmail.connect();
    if (id === "email") {
      const address = word(details.address), servers = serversFor(address), host = (value: string, other: string) => (/^[a-z0-9.-]+$/i.test(value) ? value : other);
      // App passwords are shown in groups of four, and the spaces aren't part of them.
      const password = word(details.password, 500), plain = /^(?:[a-z]{4} ){3}[a-z]{4}$/i.test(password) ? password.replaceAll(" ", "") : password;
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address) || !plain) throw new WestError({ code: "password" });
      await connected.email.connect({ address, password: plain, imap: host(word(details.imap), servers.imap), smtp: host(word(details.smtp), servers.smtp) });
    }
    if (id === "calendar") await connected.calendar.connect(word(details.link, 2000));
    if (id === "notion" || id === "linear") {
      if (store.state.settings.health) throw new WestError({ code: "health" });
      await connected.sites.connect(id);
    }
    if (id === "gmail" || id === "email") void checkMail();
    return connections();
  }));
  handle("account-disconnect", async (id: AccountId) => {
    if (id === "gmail") await gmail.disconnect();
    if (id === "email") connected.email.disconnect();
    if (id === "calendar") connected.calendar.disconnect();
    if (id === "notion" || id === "linear") await connected.sites.disconnect(id);
    return connections();
  });
  handle("chat", (words: string, thread?: string) => attempt("ai", () => chat.say(String(words), typeof thread === "string" ? thread : "")));
  handle("heard", async (sound: ArrayBuffer) => {
    if (!store.state.meeting?.call || store.state.meeting.call.status === "full") return;
    const result = await attempt("ai", () => ai.hear(new Uint8Array(sound)));
    if (result.ok) store.act({ type: "call/heard", text: result.value });
    else if (result.problem.code === "limit") { store.act({ type: "call/status", status: "full" }); notify(say("call.full"), "meetings", true); }
  });
  listen("show-seat", () => seat.show());
  handle("buddy", () => ai.buddyTime().catch(() => null));
  handle("update", () => updater?.state ?? { version: app.getVersion(), status: "none" });
  handle("update-check", () => updater?.check() ?? { version: app.getVersion(), status: "none" });
  listen("update-install", () => { if (updater && !store.state.meeting) void updater.install().then(done => { if (done) app.quit(); }); });
  listen("update-get", () => { if (process.platform === "darwin" || process.platform === "win32") void shell.openExternal(`${API_URL}/download/${process.platform === "darwin" ? "mac" : "windows"}`); });
  handle("save-log", async () => {
    const { filePath } = await dialog.showSaveDialog({ defaultPath: `west-activity-${dayKey(Date.now())}.csv`, filters: [{ name: "CSV", extensions: ["csv"] }] });
    if (!filePath) return false;
    const cell = (value: string) => `"${value.replace(/^[=+@-]/, "'$&").replaceAll('"', '""')}"`;
    writeFileSync(filePath, ["time,what,where,size", ...store.state.log.map(entry => [new Date(entry.at).toISOString(), entry.what, cell(entry.where), entry.size].join(","))].join("\r\n"), { mode: 0o600 });
    return true;
  });
  handle("delete-all", () => attempt("delete", async () => {
    // The server goes first. If it can't be reached, nothing is deleted and the person can try again.
    await ai.forget();
    await connected.disconnectAll();
    seat.close();
    secrets.clear();
    downloads.clear();
    if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: false });
    store.reset();
    return null;
  }));
  listen("open-legal", (page: string) => { if (["privacy", "terms", "health"].includes(page)) void shell.openExternal(`${API_URL}/${page}`); });
  handle("mail-check", () => attempt("mail", () => inbox.check()));
  handle("mail-draft", (email: string) => attempt("ai", () => inbox.fromText(String(email))));
  handle("mail-sample", () => attempt("ai", () => inbox.samples()));
  handle("mail-send", (id: string) => attempt("send", () => inbox.send(String(id))));
  handle("notes-review", (notes: string) => attempt("ai", () => review(String(notes).slice(0, MAX_INPUT * 16))));
  handle("suggest", (said: string) => attempt("ai", async () => (await ai.ask("reply", String(said))).replies));
  listen("open-main", (screen?: string) => showMain(screen));
  listen("resize-bar", (height: number) => { if (Number.isFinite(height)) windows.resizeBar(height); });
  listen("focus-settings", () => {
    const page = process.platform === "darwin" ? "x-apple.systempreferences:com.apple.Focus-Settings.extension" : process.platform === "win32" ? "ms-settings:quiethours" : null;
    if (page) void shell.openExternal(page);
  });

  app.on("second-instance", () => showMain());
  app.on("activate", () => showMain());
  app.on("before-quit", () => { windows.quitting = true; seat.close(); });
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
