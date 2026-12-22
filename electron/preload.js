'use strict';

const { contextBridge, ipcRenderer } = require('electron');

const CHANNELS = [
  'state', 'toast', 'find:result', 'shortcut', 'panel:open',
  'window:resize', 'fullscreen:html'
];

contextBridge.exposeInMainWorld('selah', {
  isElectron: true,
  invoke: (action, payload) => ipcRenderer.invoke('selah:invoke', action, payload || {}),
  on: (channel, callback) => {
    if (!CHANNELS.includes(channel)) return () => {};
    const listener = (event, data) => callback(data);
    ipcRenderer.on(channel, listener);
    return () => ipcRenderer.removeListener(channel, listener);
  }
});
