const { app, BrowserWindow, Menu, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');

//app.disableHardwareAcceleration()
//app.commandLine.appendSwitch('disable-gpu-compositing')

app.setAppUserModelId('com.example.myapp'); 

const NODE_SCRIPT_PATH = path.join(__dirname, 'dist', 'nodejs', 'index.js');

try {
    require(NODE_SCRIPT_PATH); 
} catch (err) {
    console.error('CRITICAL: Failed to load Node script:', err);
    process.exit(1); 
} 

let mainWindow;

const APP_ORIGIN = 'http://127.0.0.1:4000';

const isWeb = url => /^https?:\/\//i.test(url);
const isExternal = url => isWeb(url) && new URL(url).origin !== APP_ORIGIN;

function openExternalWindow(url) {
    const win = new BrowserWindow({
        width: 1000,
        height: 700,
        backgroundColor: '#2e3440',
        autoHideMenuBar: true,
        webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true }
    });
    win.loadURL(url).catch(err => console.error('Failed to load:', url, err.message));
}

app.on('web-contents-created', (event, contents) => {
    // target="_blank" and window.open()
    contents.setWindowOpenHandler(({ url }) => {
        if (isExternal(url)) {
            openExternalWindow(url);
            return { action: 'deny' };
        }
        return { action: 'allow' };
    });

    // normal link clicks inside your app
    contents.on('will-navigate', (e, url) => {
        if (contents.getURL().startsWith(APP_ORIGIN) && isExternal(url)) {
            e.preventDefault();
            openExternalWindow(url);
        }
    });
});

function createMainWindow() {
    mainWindow = new BrowserWindow({
        width: 1200,
        height: 800,
        backgroundColor: '#2e3440',
        titleBarStyle: "hidden", 
        titleBarOverlay: { color: '#2e3440', symbolColor: '#eceff4' },
        webPreferences: {
            nodeIntegration: false, 
            contextIsolation: true, 
            webSecurity: false,            
        }
    });

    const loadingHTML = `
        <body style="background-color:#2e3440; color:#eceff4; display:flex; flex-direction:column; justify-content:center; align-items:center; height:100vh; margin:0; font-family:sans-serif;">
            <div style="border: 4px solid #4c566a; border-top: 4px solid #88c0d0; border-radius: 50%; width: 40px; height: 40px; animation: spin 1s linear infinite;"></div>
            <h2 style="margin-top:20px;">Pričekaj...</h2>
            <style>@keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }</style>
        </body>
    `;
    mainWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(loadingHTML)}`);
    //mainWindow.openDevTools()
    setTimeout(() => {
        if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.loadURL('http://127.0.0.1:4000/').catch(err => {
                mainWindow.loadURL(`data:text/html, <body style="background:#2e3440;color:red;padding:20px;"><h2>Greška</h2><p>${err.message}</p></body>`);
            });
        }
    }, 3000); 

    mainWindow.on('closed', () => {
        mainWindow = null;
    });
}

app.whenReady().then(() => {
    try { 
        createMainWindow(); 
   		
    } catch (err) {
        console.error('Failed to create window:', err);
        app.quit();
    }
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        app.quit();
    }
});

app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow();
    }
});