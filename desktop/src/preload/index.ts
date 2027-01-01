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
  downloadApp: id => ipcRenderer.invoke("download-app", id),
  onDownload: listener => listen("download", listener),
  models: id => ipcRenderer.invoke("models", id),
  setServer: details => ipcRenderer.invoke("set-server", details),
  setKey: (id, key) => ipcRenderer.invoke("set-key", id, key),
  connectAccount: (id, details) => ipcRenderer.invoke("account-connect", id, details),
  disconnectAccount: id => ipcRenderer.invoke("account-disconnect", id),
  chat: (words, thread) => ipcRenderer.invoke("chat", words, thread),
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
};

contextBridge.exposeInMainWorld("west", bridge);
