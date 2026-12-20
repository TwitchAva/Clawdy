const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('api', {
  onInput: (cb) => ipcRenderer.on('input', (_e, ev) => cb(ev)),
  menu: () => ipcRenderer.send('menu'),
});
