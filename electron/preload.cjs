const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('isDesktopApp', true);
contextBridge.exposeInMainWorld('desktopCredentials', {
  load: () => ipcRenderer.invoke('credentials:load'),
  save: (credentials) => ipcRenderer.invoke('credentials:save', credentials),
  clear: () => ipcRenderer.invoke('credentials:clear')
});
contextBridge.exposeInMainWorld('desktopWindow', {
  setBounds: (geometry) => ipcRenderer.invoke('window:set-bounds', geometry)
});
