const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktop', {
  isDesktop: true,
  onMenu: cb => ipcRenderer.on('menu', (_e, cmd) => cb(cmd)),
  onOpenFile: cb => ipcRenderer.on('open-file', (_e, f) => cb(f)),
  openDialog: () => ipcRenderer.invoke('open-dialog'),
  saveFile: (defaultName, data, filters) => ipcRenderer.invoke('save-file', { defaultName, data, filters }),
  printHTML: (html, opts) => ipcRenderer.invoke('print-html', { html, opts }),
  pdfHTML: (html, opts, defaultName) => ipcRenderer.invoke('pdf-html', { html, opts, defaultName }),
  pdfPreview: (html, opts) => ipcRenderer.invoke('pdf-preview', { html, opts }),
  showInFolder: p => ipcRenderer.invoke('show-in-folder', p),
  copyText: t => ipcRenderer.invoke('copy-text', t)
});
