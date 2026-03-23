const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktopCard', {
  refresh: () => ipcRenderer.invoke('usage:refresh'),
  openLogin: () => ipcRenderer.invoke('usage:open-login'),
  openPage: () => ipcRenderer.invoke('usage:open-page'),
});
