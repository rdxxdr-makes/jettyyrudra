const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('jetOverlay', {
  display: (fn) => ipcRenderer.on('jet:display', (_, msg) => fn(msg)),
  answer: (act, key) => ipcRenderer.send('jet:answer', act, key),
  hitBounds: (rect) => ipcRenderer.send('jet:bounds', rect),
  hidden: () => ipcRenderer.send('jet:empty'),
});
