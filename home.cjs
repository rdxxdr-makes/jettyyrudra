const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('jetDesktop', {
  show: (msg) => ipcRenderer.send('jet:present', msg),
  onAnswer: (fn) => ipcRenderer.on('jet:response', (_, action, msg) => fn(action, msg)),
  onWake: (fn) => ipcRenderer.on('jet:wake', () => fn()),
  save: (raw) => ipcRenderer.invoke('jet:save', raw),
  linux: process.platform === 'linux',
});
