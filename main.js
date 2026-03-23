const { app, BrowserWindow, ipcMain, shell, screen } = require('electron');
const path = require('path');

const USAGE_URL = 'https://chatgpt.com/codex/settings/usage';
let mainWindow;
let scrapeWindow;

function createMainWindow() {
  const display = screen.getPrimaryDisplay();
  const { width } = display.workAreaSize;

  mainWindow = new BrowserWindow({
    width: 380,
    height: 280,
    x: Math.max(24, width - 404),
    y: 52,
    frame: false,
    transparent: true,
    resizable: true,
    maximizable: false,
    minimizable: true,
    fullscreenable: false,
    hasShadow: true,
    vibrancy: 'under-window',
    visualEffectState: 'active',
    backgroundColor: '#00000000',
    title: 'ChatGPT Usage Card',
    alwaysOnTop: false,
    skipTaskbar: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function createScrapeWindow() {
  scrapeWindow = new BrowserWindow({
    show: false,
    width: 1280,
    height: 900,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  scrapeWindow.on('closed', () => {
    scrapeWindow = null;
  });
}

function ensureScrapeWindow() {
  if (!scrapeWindow || scrapeWindow.isDestroyed()) {
    createScrapeWindow();
  }
  return scrapeWindow;
}

function scraperSource() {
  return `(() => {
    const normalize = (s) => (s || '').replace(/\\s+/g, ' ').trim();
    const pageText = normalize(document.body ? document.body.innerText : '');

    const makeLabel = (raw) => {
      const text = normalize(raw)
        .replace(/\\bremaining\\b/ig, '')
        .replace(/\\bresets?\\b.*$/i, '')
        .trim();
      return text || 'Usage limit';
    };

    const parseLimitLines = (text) => {
      const patterns = [
        /(5\\s*hour\\s+usage\\s+limit)\\s+(\\d{1,3})%\\s+remaining(?:\\s+(resets?\\s+[^%]+?(?=(?:\\b(?:5\\s*hour|weekly|credits?)\\b)|$)))?/ig,
        /(weekly\\s+usage\\s+limit)\\s+(\\d{1,3})%\\s+remaining(?:\\s+(resets?\\s+[^%]+?(?=(?:\\b(?:5\\s*hour|weekly|credits?)\\b)|$)))?/ig,
        /(credits?)\\s+(\\d{1,3})%\\s+remaining(?:\\s+(resets?\\s+[^%]+?(?=(?:\\b(?:5\\s*hour|weekly|credits?)\\b)|$)))?/ig,
      ];

      const items = [];
      const seen = new Set();
      for (const regex of patterns) {
        let match;
        while ((match = regex.exec(text)) !== null) {
          const rawLabel = normalize(match[1]);
          const percent = Math.max(0, Math.min(100, Number(match[2])));
          const resetText = normalize(match[3] || '');
          const key = rawLabel.toLowerCase();
          if (seen.has(key)) continue;
          seen.add(key);
          items.push({
            label: makeLabel(rawLabel),
            percent,
            usedText: String(percent) + '%',
            detail: resetText,
          });
        }
      }
      return items.slice(0, 3);
    };

    const items = parseLimitLines(pageText);
    const loginNeeded = /log in|sign up|continue with|welcome back/i.test(pageText) && items.length === 0;

    return {
      title: document.title,
      items,
      loginNeeded,
      url: location.href,
      sampledAt: new Date().toISOString(),
      pageText,
    };
  })();`;
}

async function scrapeUsage() {
  const win = ensureScrapeWindow();
  await win.loadURL(USAGE_URL, { userAgent: app.userAgentFallback });
  await new Promise((resolve) => setTimeout(resolve, 2500));
  const result = await win.webContents.executeJavaScript(scraperSource(), true);

  if (!result || result.loginNeeded) {
    return {
      ok: false,
      loginNeeded: true,
      error: 'ChatGPT login required in the desktop card app session.',
      sampledAt: new Date().toISOString(),
      url: USAGE_URL,
    };
  }

  if (!result.items || result.items.length === 0) {
    return {
      ok: false,
      loginNeeded: false,
      error: 'Could not find practical usage lines like 5 hour / weekly / code review limits on the ChatGPT usage page.',
      sampledAt: new Date().toISOString(),
      url: USAGE_URL,
    };
  }

  return {
    ok: true,
    title: result.title || 'ChatGPT Usage',
    sampledAt: result.sampledAt || new Date().toISOString(),
    url: result.url || USAGE_URL,
    items: result.items.slice(0, 3).map((item, index) => ({
      label: String(item.label || `Usage ${index + 1}`).trim(),
      percent: Math.max(0, Math.min(100, Math.round(Number(item.percent) || 0))),
      usedText: item.usedText || `${Math.max(0, Math.min(100, Math.round(Number(item.percent) || 0)))}%`,
      detail: item.detail || '',
    })),
  };
}

ipcMain.handle('usage:refresh', async () => {
  return scrapeUsage();
});

ipcMain.handle('usage:open-login', async () => {
  const win = ensureScrapeWindow();
  if (!win.webContents.getURL()) {
    await win.loadURL(USAGE_URL);
  }
  win.setTitle('ChatGPT Login');
  win.show();
  win.focus();
  win.moveTop();
  return { ok: true };
});

ipcMain.handle('usage:open-page', async () => {
  await shell.openExternal(USAGE_URL);
  return { ok: true };
});

app.whenReady().then(() => {
  createMainWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
