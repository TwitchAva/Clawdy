const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('api', {
  onInput: (cb) => ipcRenderer.on('input', (_e, ev) => cb(ev)),
  onPose: (cb) => ipcRenderer.on('pose', (_e, p) => cb(p)),
  onMode: (cb) => ipcRenderer.on('mode', (_e, m) => cb(m)),
  menu: () => ipcRenderer.send('menu'),
});
