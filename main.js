// CDR Analytics — Electron main process
const { app, BrowserWindow, Menu, dialog, ipcMain, shell, clipboard } = require('electron');
const path = require('path');
const fs = require('fs');

let win;
let pendingFile = null; // file passed by double-click / "Open with"

function fileFromArgs(argv) {
  return argv.slice(1).find(a => /\.(csv|xlsx|xls|txt)$/i.test(a) && fs.existsSync(a)) || null;
}

function createWindow() {
  win = new BrowserWindow({
    width: 1400, height: 900, minWidth: 1000, minHeight: 650,
    title: 'CDR Analytics',
    icon: path.join(__dirname, 'app', 'icon.png'),
    backgroundColor: '#0a0e1a',
    show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, plugins: true }
  });
  win.loadFile(path.join(__dirname, 'app', 'index.html'));
  win.once('ready-to-show', () => { win.maximize(); win.show(); });
  win.webContents.on('did-finish-load', () => {
    if (pendingFile) { sendFile(pendingFile); pendingFile = null; }
  });
  // Links open in the normal browser / mail client, never inside the app
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^(https?:|mailto:)/i.test(url)) { shell.openExternal(url); return { action: 'deny' }; }
    return { action: 'allow' };
  });
  buildMenu();
}

function send(cmd) { win && win.webContents.send('menu', cmd); }

function sendFile(p) {
  try {
    const buf = fs.readFileSync(p);
    win.webContents.send('open-file', { name: path.basename(p), data: buf });
  } catch (e) { dialog.showErrorBox('Open failed', e.message); }
}

async function openDialog() {
  const r = await dialog.showOpenDialog(win, {
    title: 'Open CDR file',
    filters: [{ name: 'CDR files', extensions: ['xlsx', 'xls', 'csv', 'txt'] }, { name: 'All files', extensions: ['*'] }],
    properties: ['openFile']
  });
  if (!r.canceled && r.filePaths[0]) sendFile(r.filePaths[0]);
}

function buildMenu() {
  const tpl = [
    { label: 'File', submenu: [
      { label: 'Open CDR File (Excel / CSV)…', accelerator: 'CmdOrCtrl+O', click: openDialog },
      { label: 'Load Sample Data', click: () => send('sample') },
      { type: 'separator' },
      { label: 'Export to Excel…', accelerator: 'CmdOrCtrl+E', click: () => send('export-excel') },
      { label: 'Export Data Sheet (formatted Excel)…', accelerator: 'CmdOrCtrl+Shift+E', click: () => send('export-sheet') },
      { label: 'Export to CSV…', click: () => send('export-csv') },
      { type: 'separator' },
      { label: 'Print Preview…', accelerator: 'CmdOrCtrl+P', click: () => send('print') },
      { type: 'separator' },
      { label: 'Settings', accelerator: 'CmdOrCtrl+,', click: () => send('settings') },
      { type: 'separator' },
      { role: 'quit', label: 'Exit' }
    ]},
    { label: 'View', submenu: [
      { label: 'Dashboard', accelerator: 'CmdOrCtrl+1', click: () => send('go:dashboard') },
      { label: 'Call Analysis', accelerator: 'CmdOrCtrl+2', click: () => send('go:call-analysis') },
      { label: 'Contact Analysis', accelerator: 'CmdOrCtrl+3', click: () => send('go:contact-analysis') },
      { label: 'Location Analysis', accelerator: 'CmdOrCtrl+4', click: () => send('go:location-analysis') },
      { label: 'Reports', accelerator: 'CmdOrCtrl+5', click: () => send('go:reports') },
      { type: 'separator' },
      { role: 'zoomIn' }, { role: 'zoomOut' }, { role: 'resetZoom' },
      { type: 'separator' }, { role: 'togglefullscreen' }, { role: 'reload' }, { role: 'toggleDevTools' }
    ]},
    { label: 'Help', submenu: [
      { label: 'About CDR Analytics', click: () => dialog.showMessageBox(win, {
          type: 'info', title: 'About', message: 'CDR Analytics ' + app.getVersion(),
          detail: 'Telecom CDR analysis: Excel/CSV import, column mapping, call/contact/location analysis, Excel export and print reports.\nAll data stays on this computer.\n\nBy Sufian Amjad (Mr. Busy)\nhttps://mrbusy.me\nhttps://github.com/mrbusy1/CDR-Analytics' }) },
      { label: 'GitHub — Star & Share', click: () => shell.openExternal('https://github.com/mrbusy1/CDR-Analytics') }
    ]}
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(tpl));
}

/* ---------- IPC: native save dialogs + printing ---------- */
ipcMain.handle('save-file', async (_e, { defaultName, data, filters }) => {
  const r = await dialog.showSaveDialog(win, { defaultPath: defaultName, filters });
  if (r.canceled || !r.filePath) return null;
  fs.writeFileSync(r.filePath, Buffer.from(data));
  return r.filePath;
});

ipcMain.handle('open-dialog', openDialog);
ipcMain.handle('show-in-folder', (_e, p) => shell.showItemInFolder(p));
ipcMain.handle('copy-text', (_e, text) => { clipboard.writeText(String(text || '')); return true; });

// Print an HTML document in a hidden window with the user's paper/orientation/margins
function makePrintWindow(html) {
  return new Promise(resolve => {
    const pw = new BrowserWindow({ show: false, webPreferences: { offscreen: false } });
    const tmp = path.join(app.getPath('temp'), 'cdr_print_' + Date.now() + '.html');
    fs.writeFileSync(tmp, html, 'utf8');
    pw.loadFile(tmp);
    pw.webContents.once('did-finish-load', () => setTimeout(() => resolve({ pw, tmp }), 400));
  });
}

ipcMain.handle('print-html', async (_e, { html, opts }) => {
  const { pw, tmp } = await makePrintWindow(html);
  return new Promise(resolve => {
    pw.webContents.print({
      silent: false, printBackground: true,
      landscape: opts.orientation === 'landscape',
      pageSize: opts.paper || 'A4',
      copies: opts.copies || 1,
      margins: { marginType: 'none' } // margins handled by @page CSS
    }, (ok, reason) => { pw.close(); fs.unlink(tmp, () => {}); resolve({ ok, reason }); });
  });
});

ipcMain.handle('pdf-html', async (_e, { html, opts, defaultName }) => {
  const r = await dialog.showSaveDialog(win, { defaultPath: defaultName, filters: [{ name: 'PDF', extensions: ['pdf'] }] });
  if (r.canceled || !r.filePath) return null;
  const { pw, tmp } = await makePrintWindow(html);
  const pdf = await pw.webContents.printToPDF({
    landscape: opts.orientation === 'landscape', pageSize: opts.paper || 'A4',
    printBackground: true, preferCSSPageSize: true
  });
  fs.writeFileSync(r.filePath, pdf);
  pw.close(); fs.unlink(tmp, () => {});
  shell.openPath(r.filePath);
  return r.filePath;
});

// Real paginated preview: render to PDF bytes and show them in the built-in PDF viewer
ipcMain.handle('pdf-preview', async (_e, { html, opts }) => {
  const { pw, tmp } = await makePrintWindow(html);
  const pdf = await pw.webContents.printToPDF({ landscape: opts.orientation === 'landscape', pageSize: opts.paper || 'A4', printBackground: true, preferCSSPageSize: true });
  pw.close(); fs.unlink(tmp, () => {});
  return pdf;
});

/* ---------- App lifecycle ---------- */
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) app.quit();
else {
  app.on('second-instance', (_e, argv) => {
    if (win) { if (win.isMinimized()) win.restore(); win.focus(); const f = fileFromArgs(argv); if (f) sendFile(f); }
  });
  pendingFile = fileFromArgs(process.argv);
  app.whenReady().then(createWindow);
  app.on('window-all-closed', () => app.quit());
}
