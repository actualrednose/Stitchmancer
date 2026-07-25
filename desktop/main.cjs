/**
 * Electron main process for Stitchmancer.
 *
 * Starts a local HTTP server serving the static game files, then opens
 * a BrowserWindow pointing to it. This avoids file:// path issues with
 * Next.js's absolute asset paths.
 */

const { app, BrowserWindow } = require('electron');
const path = require('path');
const http = require('http');
const fs = require('fs');

const GAME_DIR = path.join(__dirname, 'game');
const PORT = 1738;

let server;
let mainWindow;

// MIME types for static file serving
const MIME = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.map': 'application/json',
  '.txt': 'text/plain',
  '.wasm': 'application/wasm',
};

function startServer() {
  return new Promise((resolve) => {
    server = http.createServer((req, res) => {
      let urlPath = req.url.split('?')[0];
      // Default to index.html
      if (urlPath === '/') urlPath = '/index.html';

      // Decode URL-encoded paths (e.g. %20 for spaces in "Enemy Sprites")
      const decodedPath = decodeURIComponent(urlPath);
      const filePath = path.join(GAME_DIR, decodedPath);

      // Prevent path traversal
      if (!filePath.startsWith(GAME_DIR)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }

      fs.readFile(filePath, (err, data) => {
        if (err) {
          res.writeHead(404);
          res.end('Not found: ' + decodedPath);
          return;
        }
        const ext = path.extname(filePath).toLowerCase();
        res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
        res.end(data);
      });
    });

    server.listen(PORT, () => resolve());
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 720,
    title: 'Stitchmancer',
    backgroundColor: '#0a0a0c',
    resizable: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.loadURL(`http://localhost:${PORT}`);

  // Prevent the default menu (optional, cleaner for a game)
  // mainWindow.setMenu(null);

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(async () => {
  await startServer();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (server) {
    server.close();
    server = null;
  }
  app.quit();
});
