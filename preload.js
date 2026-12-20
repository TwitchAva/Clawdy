const { contextBridge, ipcRenderer } = require('electron');
const on = (ch) => (cb) => ipcRenderer.on(ch, (_e, v) => cb(v));
contextBridge.exposeInMainWorld('api', {
  onInput: on('input'), onPose: on('pose'), onMode: on('mode'), onSay: on('say'), onEmote: on('emote'), onMusic: on('music'), onUpdate: on('update'), onFlags: on('flags'),
  menu: () => ipcRenderer.send('menu'),
  press: () => ipcRenderer.send('press'),
  petted: () => ipcRenderer.send('petted'),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  setSetting: (k, v) => ipcRenderer.invoke('settings:set', k, v),
  checkUpdates: () => ipcRenderer.send('update:check'),
  quit: () => ipcRenderer.send('app:quit'),
});
