const path = require('path');
const fs = require('fs');
const os = require('os');

// This Linux desktop needs XWayland and a writable private temp directory for
// Chromium shared memory. Set these before loading Electron so Chromium itself
// inherits them during startup (setting them later is too late).
if (process.platform === 'linux') {
  process.env.ELECTRON_OZONE_PLATFORM_HINT = 'x11';
  delete process.env.WAYLAND_DISPLAY;
  const appTmpDir = path.join(os.homedir(), '.cache', 'ev3-studio-tmp');
  fs.mkdirSync(appTmpDir, { recursive: true, mode: 0o700 });
  process.env.TMPDIR = appTmpDir;
}

const { app, BrowserWindow, ipcMain, dialog, Menu, session } = require('electron');
const { extractStudioModel } = require('./iozip.js');

// Makes the AppImage start on every distro (some block the Chromium sandbox).
app.commandLine.appendSwitch('no-sandbox');
// Web Serial over Bluetooth classic (the EV3 uses the Serial Port Profile).
app.commandLine.appendSwitch('enable-features', 'WebBluetooth,WebBluetoothNewPermissionsBackend');
app.commandLine.appendSwitch('enable-experimental-web-platform-features');
if (process.platform === 'linux') {
  app.commandLine.appendSwitch('disable-dev-shm-usage');
  app.commandLine.appendSwitch('ozone-platform', 'x11');
  app.commandLine.appendSwitch('use-gl', 'angle');
  app.commandLine.appendSwitch('use-angle', 'swiftshader');
  app.commandLine.appendSwitch('enable-unsafe-swiftshader');
}

let win = null;

function cfgPath() { return path.join(app.getPath('userData'), 'settings.json'); }
function readCfg() { try { return JSON.parse(fs.readFileSync(cfgPath(), 'utf8')); } catch (_) { return {}; } }
function writeCfg(c) { try { fs.mkdirSync(path.dirname(cfgPath()), { recursive: true }); fs.writeFileSync(cfgPath(), JSON.stringify(c)); } catch (_) { /* ignore */ } }

function createWindow() {
  win = new BrowserWindow({
    width: 1360, height: 860, minWidth: 1000, minHeight: 640,
    backgroundColor: '#e6e7e9', title: 'EV3 Studio',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false },
  });
  Menu.setApplicationMenu(null);
  win.loadFile(path.join(__dirname, 'index.html'));
}

/* ---- USB / Bluetooth device access for the renderer (WebHID / Web Serial) ---- */
function setupDevicePermissions() {
  const ses = session.defaultSession;
  ses.setPermissionCheckHandler((_wc, permission) => ['hid', 'serial', 'bluetooth'].includes(permission));
  ses.setDevicePermissionHandler((details) => ['hid', 'serial', 'bluetooth'].includes(details.deviceType));
  ses.on('select-hid-device', (event, details, callback) => {
    event.preventDefault();
    const ev3 = details.deviceList.find((d) => d.vendorId === 0x0694) || details.deviceList[0];
    callback(ev3 ? ev3.deviceId : '');
  });
  ses.on('select-serial-port', async (event, portList, _wc, callback) => {
    event.preventDefault();
    if (!portList.length) { callback(''); return; }
    const label = (p) => p.displayName || p.portName || p.portId;
    const pick = portList.find((p) => /ev3/i.test(label(p))) || (portList.length === 1 ? portList[0] : null);
    if (pick) { callback(pick.portId); return; }
    const shown = portList.slice(0, 6);
    const r = await dialog.showMessageBox(win, {
      type: 'question', title: 'Choose the EV3', message: 'Which Bluetooth / serial device is your EV3?',
      detail: 'Pair the brick in your system Bluetooth settings first (PIN 1234).',
      buttons: [...shown.map(label), 'Cancel'], cancelId: shown.length,
    });
    callback(r.response < shown.length ? shown[r.response].portId : '');
  });
  ses.on('select-bluetooth-device', (event, devices, callback) => {
    event.preventDefault();
    const d = devices.find((x) => /ev3/i.test(x.deviceName || '')) || devices[0];
    callback(d ? d.deviceId : '');
  });
}

/* ---- project files ---- */
ipcMain.handle('project:save', async (_e, json, suggested) => {
  const r = await dialog.showSaveDialog(win, { defaultPath: suggested || 'Project.ev3s', filters: [{ name: 'EV3 Studio project', extensions: ['ev3s'] }] });
  if (r.canceled || !r.filePath) return null;
  fs.writeFileSync(r.filePath, json, 'utf8');
  return r.filePath;
});
ipcMain.handle('project:open', async () => {
  const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'EV3 Studio project', extensions: ['ev3s'] }] });
  if (r.canceled || !r.filePaths[0]) return null;
  return fs.readFileSync(r.filePaths[0], 'utf8');
});

/* ---- 3D models (BrickLink Studio .io, LDraw .ldr/.mpd) ---- */
ipcMain.handle('model:open', async () => {
  const r = await dialog.showOpenDialog(win, {
    properties: ['openFile'],
    filters: [{ name: 'BrickLink Studio / LDraw model', extensions: ['io', 'ldr', 'mpd', 'dat'] }],
  });
  if (r.canceled || !r.filePaths[0]) return null;
  const file = r.filePaths[0];
  const buf = fs.readFileSync(file);
  try {
    const text = /\.io$/i.test(file) ? extractStudioModel(buf) : buf.toString('utf8');
    return { name: path.basename(file), text };
  } catch (e) { return { name: path.basename(file), error: e.message }; }
});

function ldrawDir() { return readCfg().ldrawDir || null; }
ipcMain.handle('ldraw:info', () => ldrawDir());
ipcMain.handle('ldraw:choose', async () => {
  const r = await dialog.showOpenDialog(win, {
    title: 'Choose the LDraw library folder (it contains "parts" and "p")', properties: ['openDirectory'],
  });
  if (r.canceled || !r.filePaths[0]) return ldrawDir();
  let dir = r.filePaths[0];
  if (!fs.existsSync(path.join(dir, 'parts')) && fs.existsSync(path.join(dir, 'ldraw', 'parts'))) dir = path.join(dir, 'ldraw');
  if (!fs.existsSync(path.join(dir, 'parts'))) return { error: 'That folder has no "parts" folder inside.' };
  const c = readCfg(); c.ldrawDir = dir; writeCfg(c);
  return dir;
});
ipcMain.handle('ldraw:clear', () => { const c = readCfg(); delete c.ldrawDir; writeCfg(c); return null; });
ipcMain.handle('ldraw:part', (_e, name) => {
  const dir = ldrawDir();
  if (!dir || typeof name !== 'string' || name.includes('..')) return null;
  const n = name.toLowerCase().replace(/\\/g, '/');
  for (const sub of ['parts', 'p', 'models', 'parts/s', 'p/48', 'p/8']) {
    const f = path.join(dir, sub, n);
    if (f.startsWith(dir) && fs.existsSync(f) && fs.statSync(f).isFile()) return fs.readFileSync(f, 'utf8');
  }
  return null;
});

/* ---- first run from an AppImage: add EV3 Studio to the app launcher by itself ---- */
function addToLauncher() {
  try {
    const img = process.env.APPIMAGE;
    if (!img) return;
    const home = os.homedir();
    const apps = path.join(home, '.local', 'share', 'applications');
    const icons = path.join(home, '.local', 'share', 'icons');
    fs.mkdirSync(apps, { recursive: true });
    fs.mkdirSync(icons, { recursive: true });
    const iconPath = path.join(icons, 'ev3-studio.png');
    fs.copyFileSync(path.join(__dirname, '..', 'build', 'icon.png'), iconPath);
    const entry = ['[Desktop Entry]', 'Type=Application', 'Name=EV3 Studio',
      'Comment=Block-programming studio for EV3-style robots',
      'Exec="' + img + '" --appimage-extract-and-run', 'Icon=' + iconPath,
      'Categories=Education;', 'Terminal=false', ''].join('\n');
    fs.writeFileSync(path.join(apps, 'ev3-studio.desktop'), entry);
  } catch (_) { /* launcher entry is optional */ }
}

app.whenReady().then(() => {
  addToLauncher();
  setupDevicePermissions();
  createWindow();
  app.on('activate', () => BrowserWindow.getAllWindows().length === 0 && createWindow());
});
app.on('window-all-closed', () => app.quit());
