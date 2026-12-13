const { contextBridge, ipcRenderer } = require('electron');

// API expuesta al renderer de forma segura
contextBridge.exposeInMainWorld('electronAPI', {
  // App info
  getVersion: () => ipcRenderer.invoke('app:get-version'),
  getPath: (name) => ipcRenderer.invoke('app:get-path', name),

  // Diálogos
  openFile: (options) => ipcRenderer.invoke('dialog:open-file', options),
  saveFile: (options) => ipcRenderer.invoke('dialog:save-file', options),
  showMessageBox: (options) => ipcRenderer.invoke('dialog:message-box', options),

  // Sistema de archivos
  readFile: (filePath) => ipcRenderer.invoke('fs:read-file', filePath),
  writeFile: (filePath, data, encoding) => ipcRenderer.invoke('fs:write-file', filePath, data, encoding),
  fileExists: (filePath) => ipcRenderer.invoke('fs:exists', filePath),
  getFfmpegCore: () => ipcRenderer.invoke('ffmpeg:get-core'),
  exportVideo: (exportData, outputPath) => ipcRenderer.invoke('video:export', exportData, outputPath),
  onVideoExportProgress: (callback) => {
    ipcRenderer.on('video:export-progress', (event, progress) => callback(progress));
    return () => ipcRenderer.off('video:export-progress', callback);
  },

  // Actualizaciones
  checkForUpdates: (notify) => ipcRenderer.invoke('updater:check', notify),
  downloadUpdate: () => ipcRenderer.invoke('updater:download'),
  installUpdate: () => ipcRenderer.invoke('updater:install'),

  // Ventana
  minimize: () => ipcRenderer.send('window:minimize'),
  maximize: () => ipcRenderer.send('window:maximize'),
  close: () => ipcRenderer.send('window:close'),
  isMaximized: () => ipcRenderer.invoke('window:is-maximized'),
  onWindowState: (callback) => {
    const handler = () => callback();
    ipcRenderer.on('window:state', handler);
    return () => ipcRenderer.off('window:state', handler);
  },
  requestClose: () => ipcRenderer.send('window:request-close'),
  closeForce: () => ipcRenderer.send('window:close-force'),
  onRequestClose: (callback) => {
    const handler = () => callback();
    ipcRenderer.on('app:request-close', handler);
    return () => ipcRenderer.off('app:request-close', handler);
  },

  // Eventos del updater
  onUpdaterStatus: (callback) => {
    ipcRenderer.on('updater:status', (event, data) => callback(data));
    return () => ipcRenderer.off('updater:status', callback);
  },
  onUpdaterProgress: (callback) => {
    ipcRenderer.on('updater:progress', (event, data) => callback(data));
    return () => ipcRenderer.off('updater:progress', callback);
  },

  // Eventos del menú
  onMenuAction: (callback) => {
    const handlers = {
      'menu:new-project': () => callback('new-project'),
      'menu:open-project': () => callback('open-project'),
      'menu:save': () => callback('save'),
      'menu:save-as': () => callback('save-as'),
      'menu:export': () => callback('export'),
    };
    Object.entries(handlers).forEach(([channel, handler]) => {
      ipcRenderer.on(channel, handler);
    });
    return () => {
      Object.entries(handlers).forEach(([channel, handler]) => {
        ipcRenderer.off(channel, handler);
      });
    };
  },
});

// Versiones de Electron, Chrome, Node
contextBridge.exposeInMainWorld('versions', {
  node: () => process.versions.node,
  chrome: () => process.versions.chrome,
  electron: () => process.versions.electron,
  app: () => ipcRenderer.invoke('app:get-version'),
});