const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  save: (json, name) => ipcRenderer.invoke('project:save', json, name),
  open: () => ipcRenderer.invoke('project:open'),
  openModel: () => ipcRenderer.invoke('model:open'),
  ldrawInfo: () => ipcRenderer.invoke('ldraw:info'),
  ldrawChoose: () => ipcRenderer.invoke('ldraw:choose'),
  ldrawClear: () => ipcRenderer.invoke('ldraw:clear'),
  ldrawPart: (name) => ipcRenderer.invoke('ldraw:part', name),
});
