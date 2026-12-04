const { app, BrowserWindow } = require('electron');

const APP_URL = process.env.NAVJIVAN_WEB_URL || 'http://localhost:3000';

function createMainWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 840,
    title: 'Navjivan ERP',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  win.loadURL(APP_URL);
}

app.whenReady().then(() => {
  createMainWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
