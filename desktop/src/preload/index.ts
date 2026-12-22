import { contextBridge, ipcRenderer } from "electron";
import type { Bridge } from "../bridge";

const listen = <T>(channel: string, listener: (value: T) => void) => {
  const handler = (_event: unknown, value: T) => listener(value);
  ipcRenderer.on(channel, handler);
  return () => { ipcRenderer.off(channel, handler); };
};

const bridge: Bridge = {
  platform: process.platform,
  getState: () => ipcRenderer.invoke("state"),
  onState: listener => listen("state", listener),
  act: action => ipcRenderer.send("act", action),
  connections: () => ipcRenderer.invoke("connections"),
  signIn: id => ipcRenderer.invoke("sign-in", id),
  getApp: id => ipcRenderer.send("get-app", id),
  setKey: (id, key) => ipcRenderer.invoke("set-key", id, key),
  connectAccount: (id, details) => ipcRenderer.invoke("account-connect", id, details),
  disconnectAccount: id => ipcRenderer.invoke("account-disconnect", id),
  chat: words => ipcRenderer.invoke("chat", words),
  onLooking: listener => listen("looking", listener),
  heard: sound => ipcRenderer.invoke("heard", sound),
  showSeat: () => ipcRenderer.send("show-seat"),
  buddy: () => ipcRenderer.invoke("buddy"),
  update: () => ipcRenderer.invoke("update"),
  onUpdate: listener => listen("update", listener),
  checkUpdate: () => ipcRenderer.invoke("update-check"),
  installUpdate: () => ipcRenderer.send("update-install"),
  getUpdate: () => ipcRenderer.send("update-get"),
  saveLog: () => ipcRenderer.invoke("save-log"),
  deleteAll: () => ipcRenderer.invoke("delete-all"),
  openLegal: page => ipcRenderer.send("open-legal", page),
  checkMail: () => ipcRenderer.invoke("mail-check"),
  draftReply: email => ipcRenderer.invoke("mail-draft", email),
  sampleMail: () => ipcRenderer.invoke("mail-sample"),
  sendDraft: id => ipcRenderer.invoke("mail-send", id),
  reviewNotes: notes => ipcRenderer.invoke("notes-review", notes),
  suggest: said => ipcRenderer.invoke("suggest", said),
  openMain: screen => ipcRenderer.send("open-main", screen),
  onUnsorted: listener => listen("unsorted", listener),
  onScreen: listener => listen("screen", listener),
  resizeBar: height => ipcRenderer.send("resize-bar", height),
  openFocusSettings: () => ipcRenderer.send("focus-settings"),
  sidekick: () => ipcRenderer.invoke("sidekick"),
  onSidekick: listener => listen("sidekick", listener),
  sidekickDo: action => ipcRenderer.send("sidekick-do", action),
  sidekickSaid: words => ipcRenderer.send("sidekick-said", words),
  sidekickStep: step => ipcRenderer.send("sidekick-step", step),
  sidekickNoMic: () => ipcRenderer.send("sidekick-no-mic"),
  onSidekickFinish: listener => listen<void>("sidekick-finish", listener),
  sidekickVoice: line => ipcRenderer.invoke("sidekick-voice", line),
  resizeSidekick: (width, height) => ipcRenderer.send("resize-sidekick", width, height),
  onSpot: listener => listen("spot", listener),
};

contextBridge.exposeInMainWorld("west", bridge);
