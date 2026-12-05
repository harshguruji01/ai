const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('guruAiDesktop', {
  platform: process.platform,
  isDesktop: true,
  version: '1.1.0',
  reloadLive: () => ipcRenderer.send('guruai-reload-live'),
  reportMaintenance: (payload) => ipcRenderer.send('guruai-maintenance-status', payload),
  onAction: (callback) => ipcRenderer.on('guruai-action', (event, action) => callback(action))
});
