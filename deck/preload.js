'use strict';
const { contextBridge, ipcRenderer } = require('electron');
const on = (t, cb) => ipcRenderer.on('deck:' + t, (_e, d) => cb(d));
contextBridge.exposeInMainWorld('deckAPI', {
  get: () => ipcRenderer.invoke('deck:get'),
  press: (id, kind) => ipcRenderer.send('deck:press', id, kind),
  slide: (id, v) => ipcRenderer.send('deck:slide', id, v),
  save: d => ipcRenderer.send('deck:save', d),
  lists: (what, arg) => ipcRenderer.invoke('deck:lists', what, arg),
  edit: on2 => ipcRenderer.send('deck:edit', on2),
  close: () => ipcRenderer.send('deck:close'),
  resize: (edge, dx, dy, phase) => ipcRenderer.send('deck:resize', edge, dx, dy, phase),
  min: () => ipcRenderer.send('deck:min'),
  image: () => ipcRenderer.invoke('deck:image'),
  samples: () => ipcRenderer.invoke('deck:samples'),
  exportDeck: () => ipcRenderer.invoke('deck:export'),
  importDeck: () => ipcRenderer.invoke('deck:import'),
  on,
});
