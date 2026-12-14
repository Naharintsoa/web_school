const { app, BrowserWindow, dialog, shell, session } = require('electron');
const path = require('path');
const { pathToFileURL } = require('url');
const { isTrustedMediaRequest } = require('./mediaPermissions.cjs');

const defaultServerUrl = 'https://web-school-izrk.onrender.com/';
const configuredServerUrl = process.env.SULLY_SERVER_URL || defaultServerUrl;
const serverUrl = new URL(configuredServerUrl);
const offlinePageUrl = pathToFileURL(path.join(__dirname, 'offline.html')).toString();

if (serverUrl.protocol !== 'https:' &&
    !(!app.isPackaged && serverUrl.hostname === 'localhost' && serverUrl.protocol === 'http:')) {
  throw new Error('SULLY_SERVER_URL doit utiliser HTTPS.');
}

let mainWindow;
let retryTimer;

function isTrustedOrigin(value) {
  try {
    return new URL(value).origin === serverUrl.origin;
  } catch {
    return false;
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 700,
    title: 'Collège Sully',
    icon: app.isPackaged ? path.join(__dirname, '..', 'public', 'assets', 'logo-sully.ico') : undefined,
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!isTrustedOrigin(url) && url !== offlinePageUrl) {
      event.preventDefault();
      if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
    }
  });

  mainWindow.webContents.on('did-fail-load', (_event, code, _description, _url, isMainFrame) => {
    if (isMainFrame && code !== -3) {
      void mainWindow.loadFile(path.join(__dirname, 'offline.html'));
    }
  });

  void mainWindow.loadURL(serverUrl.toString());
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback, details) => {
    if (!isTrustedMediaRequest(permission, details, webContents.getURL(), serverUrl.origin)) {
      callback(false);
      return;
    }

    const mediaTypes = new Set(details.mediaTypes);
    const requestedDevices = [
      mediaTypes.has('video') ? 'la caméra' : null,
      mediaTypes.has('audio') ? 'le microphone' : null,
    ].filter(Boolean).join(' et ');
    const owner = BrowserWindow.fromWebContents(webContents);
    if (!owner || owner.isDestroyed()) {
      callback(false);
      return;
    }

    void dialog.showMessageBox(owner, {
      type: 'question',
      title: 'Autorisation d’accès matériel',
      message: `Autoriser Collège Sully à utiliser ${requestedDevices} ?`,
      detail: `Demande provenant de ${serverUrl.host}. Cette autorisation concerne uniquement cette demande.`,
      buttons: ['Autoriser', 'Refuser'],
      defaultId: 1,
      cancelId: 1,
      noLink: true,
    }).then(({ response }) => {
      const stillTrusted = isTrustedMediaRequest(permission, details, webContents.getURL(), serverUrl.origin);
      callback(response === 0 && stillTrusted);
    }).catch(error => {
      console.error('Échec de la demande d’autorisation média:', error);
      callback(false);
    });
  });

  createWindow();
  retryTimer = setInterval(() => {
    if (mainWindow && mainWindow.webContents.getURL().startsWith('file://')) {
      void mainWindow.loadURL(serverUrl.toString());
    }
  }, 10000);

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (retryTimer) clearInterval(retryTimer);
  if (process.platform !== 'darwin') app.quit();
});
