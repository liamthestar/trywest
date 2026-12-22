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
  connectGmail: () => ipcRenderer.invoke("gmail-connect"),
  checkMail: () => ipcRenderer.invoke("mail-check"),
  draftReply: email => ipcRenderer.invoke("mail-draft", email),
  sampleMail: () => ipcRenderer.invoke("mail-sample"),
  sendDraft: id => ipcRenderer.invoke("mail-send", id),
  reviewNotes: notes => ipcRenderer.invoke("notes-review", notes),
  suggest: said => ipcRenderer.invoke("suggest", said),
  openMain: screen => ipcRenderer.send("open-main", screen),
  onScreen: listener => listen("screen", listener),
  resizeBar: height => ipcRenderer.send("resize-bar", height),
  openFocusSettings: () => ipcRenderer.send("focus-settings"),
};

contextBridge.exposeInMainWorld("west", bridge);
