const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('spinpixNative', {
  onMediaKey: (callback) => {
    const handler = (_event, action) => callback(action);
    ipcRenderer.on('spinpix-media-key', handler);
    return () => ipcRenderer.removeListener('spinpix-media-key', handler);
  },
  onMprisUpdate: (callback) => {
    const handler = (_event, snapshot) => callback(snapshot);
    ipcRenderer.on('spinpix-mpris-update', handler);
    return () => ipcRenderer.removeListener('spinpix-mpris-update', handler);
  },
  onUiCommand: (callback) => {
    const handler = (_event, cmd) => callback(cmd);
    ipcRenderer.on('spinpix-ui-command', handler);
    return () => ipcRenderer.removeListener('spinpix-ui-command', handler);
  },
  dragStart: (sx, sy) => ipcRenderer.send('spinpix-drag-start', sx, sy),
  dragMove: (sx, sy) => ipcRenderer.send('spinpix-drag-move', sx, sy),
  dragEnd: () => ipcRenderer.send('spinpix-drag-end'),
  openContextMenu: () => ipcRenderer.send('spinpix-open-menu'),
  mprisControl: (action) => ipcRenderer.send('spinpix-mpris-control', action),
  dockCorner: (corner) => ipcRenderer.send('spinpix-dock-corner', corner),
  fetchLyrics: (params) => ipcRenderer.invoke('spinpix-fetch-lyrics', params),
  quitApp: () => ipcRenderer.send('spinpix-quit'),
});
