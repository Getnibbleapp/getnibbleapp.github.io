// Safe bridge between the windows and the main process.
const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('nibble', {
  pathFor: (file) => webUtils.getPathForFile(file),
  drop: (paths) => ipcRenderer.invoke('buddy:drop', paths),
  act: (action, files) => ipcRenderer.invoke('buddy:act', { action, files }),
  click: () => ipcRenderer.send('buddy:click'),
  openPanel: (tab) => ipcRenderer.send('panel:open', tab),
  onTab: (fn) => ipcRenderer.on('panel:tab', (_e, tab) => fn(tab)),
  move: (dx, dy) => ipcRenderer.send('buddy:move', { dx, dy }),
  size: (height) => ipcRenderer.send('buddy:size', height),
  showInFolder: (file) => ipcRenderer.send('show-in-folder', file),
  onSay: (fn) => ipcRenderer.on('buddy:say', (_e, text) => fn(text)),
  getState: () => ipcRenderer.invoke('panel:get-state'),
  onState: (fn) => ipcRenderer.on('panel:state', (_e, s) => fn(s)),
  copy: (text) => ipcRenderer.send('clipboard:copy', text),
  clearClipboard: () => ipcRenderer.send('clipboard:clear'),
  setReminders: (r) => ipcRenderer.send('reminders:set', r),
  activate: (key) => ipcRenderer.invoke('license:activate', key),
  removeLicense: () => ipcRenderer.invoke('license:remove'),
  buy: () => ipcRenderer.send('license:buy'),
});
