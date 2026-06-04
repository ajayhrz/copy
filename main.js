/**
 * CodeGhost — Main Process
 * Stealth interview assistant that's invisible to screen sharing
 */

const { app, BrowserWindow, globalShortcut, ipcMain, Tray, Menu, nativeImage, screen, systemPreferences } = require('electron');
const path = require('path');
const { AIEngine } = require('./ai-engine');

const fs = require('fs');
const http = require('http');
const url = require('url');
const pdf = require('pdf-parse');

// ─── Fix for Web Speech API (Error: -2) ─────────────
// Electron requires a Google API key to use Chromium's built-in speech recognition.
// We try to use the user's Gemini key which often shares the same GCP project.
try {
  const configPath = path.join(__dirname, 'codeghost-config.json');
  if (fs.existsSync(configPath)) {
    const data = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    if (data.geminiApiKey) {
      process.env.GOOGLE_API_KEY = data.geminiApiKey;
    }
  }
} catch(e) {
  console.error('Failed to load API key for speech recognition', e);
}

// ─── Configuration ──────────────────────────────────
const WINDOW_SIZES = {
  small:  { width: 420, height: 500 },
  medium: { width: 500, height: 680 },
  large:  { width: 620, height: 820 }
};

const POSITIONS = ['right', 'left', 'top-right', 'bottom-right'];

let mainWindow = null;
let tray = null;
let aiEngine = null;
let currentSize = 'medium';
let currentPositionIdx = 0;
let currentOpacity = 0.92;
let isClickThrough = false;
let isVisible = true;

// ─── Prevent multiple instances ─────────────────────
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
}

// ─── Create the stealth window ──────────────────────
function createWindow() {
  const { width: screenW, height: screenH } = screen.getPrimaryDisplay().workAreaSize;
  const winSize = WINDOW_SIZES[currentSize];

  mainWindow = new BrowserWindow({
    width: winSize.width,
    height: winSize.height,
    x: screenW - winSize.width - 20,
    y: Math.round((screenH - winSize.height) / 2),

    // ── Stealth properties ──
    type: 'panel', // Force macOS panel behavior (always floats)
    transparent: true,
    frame: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    hasShadow: false,
    resizable: true,
    minimizable: true,
    maximizable: true,
    fullscreenable: true,

    // ── Visual ──
    backgroundColor: '#00000000',
    opacity: currentOpacity,
    titleBarStyle: 'hidden',
    vibrancy: undefined,

    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  // ── Enable content protection (invisible to screen capture) ──
  mainWindow.setContentProtection(true);
  
  // ── Stay on top of EVERYTHING including fullscreen apps ──
  mainWindow.setAlwaysOnTop(true, 'screen-saver', 1);
  
  // ── Visible on all workspaces/desktops ──
  mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });

  // ── Load the UI ──
  mainWindow.loadFile('login.html');

  // ── Prevent window from stealing focus ──
  mainWindow.on('focus', () => {
    // Don't let interviews detect focus loss
  });

  // Aggressively maintain top-level priority when switching apps
  mainWindow.on('blur', () => {
    if (mainWindow && isVisible) {
      mainWindow.setAlwaysOnTop(true, 'screen-saver', 1);
      mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    }
  });

  // ── Enable permissions (e.g. microphone for Web Speech API) ──
  mainWindow.webContents.session.setPermissionRequestHandler((webContents, permission, callback) => {
    callback(true);
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  // Open DevTools in dev mode
  if (process.argv.includes('--dev')) {
    mainWindow.webContents.openDevTools({ mode: 'detach' });
  }
}

// ─── Position the window ────────────────────────────
function positionWindow(position) {
  if (!mainWindow) return;
  
  const { width: screenW, height: screenH } = screen.getPrimaryDisplay().workAreaSize;
  const [winW, winH] = mainWindow.getSize();
  const margin = 20;

  const positions = {
    'right':        { x: screenW - winW - margin, y: Math.round((screenH - winH) / 2) },
    'left':         { x: margin, y: Math.round((screenH - winH) / 2) },
    'top-right':    { x: screenW - winW - margin, y: margin },
    'bottom-right': { x: screenW - winW - margin, y: screenH - winH - margin }
  };

  const pos = positions[position] || positions['right'];
  mainWindow.setPosition(pos.x, pos.y, true);
}

// ─── Register global hotkeys ────────────────────────
function registerHotkeys() {
  // Toggle visibility
  globalShortcut.register('CommandOrControl+Shift+H', () => {
    if (!mainWindow) return;
    if (isVisible) {
      mainWindow.hide();
      isVisible = false;
    } else {
      mainWindow.showInactive(); // Show WITHOUT stealing focus
      mainWindow.setAlwaysOnTop(true, 'screen-saver', 1);
      mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
      isVisible = true;
    }
  });

  // Increase opacity
  globalShortcut.register('CommandOrControl+Shift+Up', () => {
    if (!mainWindow) return;
    currentOpacity = Math.min(1, currentOpacity + 0.1);
    mainWindow.setOpacity(currentOpacity);
    mainWindow.webContents.send('window:opacity-changed', currentOpacity);
  });

  // Decrease opacity
  globalShortcut.register('CommandOrControl+Shift+Down', () => {
    if (!mainWindow) return;
    currentOpacity = Math.max(0.15, currentOpacity - 0.1);
    mainWindow.setOpacity(currentOpacity);
    mainWindow.webContents.send('window:opacity-changed', currentOpacity);
  });

  // Toggle click-through mode
  globalShortcut.register('CommandOrControl+Shift+M', () => {
    if (!mainWindow) return;
    isClickThrough = !isClickThrough;
    if (isClickThrough) {
      mainWindow.setIgnoreMouseEvents(true, { forward: true });
    } else {
      mainWindow.setIgnoreMouseEvents(false);
    }
  });

  // Coding mode
  globalShortcut.register('CommandOrControl+Shift+1', () => {
    if (!aiEngine) return;
    aiEngine.setMode('coding');
    mainWindow.webContents.send('mode:changed', 'coding');
  });

  // Behavioral mode
  globalShortcut.register('CommandOrControl+Shift+2', () => {
    if (!aiEngine) return;
    aiEngine.setMode('behavioral');
    mainWindow.webContents.send('mode:changed', 'behavioral');
  });

  // Cycle window size
  globalShortcut.register('CommandOrControl+Shift+R', () => {
    if (!mainWindow) return;
    const sizes = Object.keys(WINDOW_SIZES);
    const idx = (sizes.indexOf(currentSize) + 1) % sizes.length;
    currentSize = sizes[idx];
    const s = WINDOW_SIZES[currentSize];
    mainWindow.setSize(s.width, s.height, true);
    positionWindow(POSITIONS[currentPositionIdx]);
  });

  // Cycle window position
  globalShortcut.register('CommandOrControl+Shift+D', () => {
    if (!mainWindow) return;
    currentPositionIdx = (currentPositionIdx + 1) % POSITIONS.length;
    positionWindow(POSITIONS[currentPositionIdx]);
  });

  // Toggle Microphone
  globalShortcut.register('CommandOrControl+Shift+A', () => {
    if (!mainWindow) return;
    mainWindow.webContents.send('action:toggle-mic');
  });
  // Option+A (Alt+A) as an alternative for toggling the mic (works as Alt+A on Windows)
  globalShortcut.register('Alt+A', () => {
    if (!mainWindow) return;
    mainWindow.webContents.send('action:toggle-mic');
  });
  // Shift+A as another alternative
  globalShortcut.register('Shift+A', () => {
    if (!mainWindow) return;
    mainWindow.webContents.send('action:toggle-mic');
  });
}

// ─── Setup IPC handlers ─────────────────────────────
function setupIPC() {
  aiEngine = new AIEngine();

  // ─── AUTH IPC HANDLERS ────────────────────────
  const usersPath = path.join(__dirname, 'codeghost-users.json');
  const demoLockPath = path.join(__dirname, 'codeghost-demo-lock.json');
  let currentDemoTimer = null;

  function getUsers() {
    if (fs.existsSync(usersPath)) {
      try { return JSON.parse(fs.readFileSync(usersPath, 'utf8')); } catch(e) {}
    }
    return [];
  }

  function saveUsers(users) {
    fs.writeFileSync(usersPath, JSON.stringify(users, null, 4));
  }

  function transitionToMainApp() {
    if (mainWindow) {
      mainWindow.loadFile('index.html');
      // We keep the stealth properties as they were configured at window creation
    }
  }

  ipcMain.handle('auth:parse-resume', async (event, fileName, fileData) => {
    try {
      const dataBuffer = Buffer.from(fileData);
      const data = await pdf(dataBuffer);
      const text = data.text;

      // Extract Email
      const emailMatch = text.match(/([a-zA-Z0-9._-]+@[a-zA-Z0-9._-]+\.[a-zA-Z0-9_-]+)/);
      const email = emailMatch ? emailMatch[1] : '';

      // Extract Mobile (simple heuristic for 10+ digits with optional formatting)
      const mobileMatch = text.match(/(?:(?:\+?1\s*(?:[.-]\s*)?)?(?:\(\s*([2-9]1[02-9]|[2-9][02-8]1|[2-9][02-8][02-9])\s*\)|([2-9]1[02-9]|[2-9][02-8]1|[2-9][02-8][02-9]))\s*(?:[.-]\s*)?)?([2-9]1[02-9]|[2-9][02-9]1|[2-9][02-9]{2})\s*(?:[.-]\s*)?([0-9]{4})(?:\s*(?:#|x\.?|ext\.?|extension)\s*(\d+))?/i) || text.match(/(\+?\d{1,3}[\s-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/);
      const mobile = mobileMatch ? mobileMatch[0].trim() : '';

      // Extract Name (heuristic: first non-empty line that doesn't look like contact info)
      let name = '';
      const lines = text.split('\n').map(l => l.trim()).filter(l => l.length > 0);
      for (const line of lines) {
        if (line.length > 2 && line.length < 50 && !line.includes('@') && !/\d{5}/.test(line)) {
          // Assume the first clean line is the name
          name = line.replace(/resume|cv|curriculum vitae/i, '').trim();
          if (name) break;
        }
      }

      // If name isn't found via heuristic, fallback
      if (!name) name = 'Extracted Name';

      return { name, mobile, email, fullText: text };
    } catch (err) {
      console.error('Failed to parse resume:', err);
      // Fallback in case of failure or non-PDF file
      return { name: 'Unknown User', mobile: '', email: '', fullText: '' };
    }
  });

  ipcMain.handle('auth:signup', async (event, name, mobile, email, password, resumeText) => {
    const users = getUsers();
    if (users.find(u => u.mobile === mobile)) {
      return { success: false, message: 'User with this mobile already exists.' };
    }
    if (email && users.find(u => u.email === email)) {
      return { success: false, message: 'User with this email already exists.' };
    }
    users.push({ name, mobile, email, password, resumeText });
    saveUsers(users);
    if (aiEngine) aiEngine.setCandidateInfo(name, resumeText || '');
    return { success: true, name: name };
  });

  ipcMain.handle('auth:login', async (event, username, password) => {
    const users = getUsers();
    const user = users.find(u => (u.mobile === username || u.name === username || u.email === username) && u.password === password);
    if (user) {
      if (aiEngine) aiEngine.setCandidateInfo(user.name, user.resumeText || '');
      transitionToMainApp();
      return { success: true, name: user.name };
    }
    return { success: false, message: 'Invalid credentials.' };
  });

  ipcMain.handle('auth:google', async () => {
    return new Promise((resolve, reject) => {
      const CLIENT_ID = process.env.GOOGLE_OAUTH_CLIENT_ID || '';
      const CLIENT_SECRET = process.env.GOOGLE_OAUTH_CLIENT_SECRET || '';
      const REDIRECT_URI = 'http://127.0.0.1:3000/oauth2callback';

      let server;
      let authWindow;

      // Start local server to catch redirect
      server = http.createServer(async (req, res) => {
        const reqUrl = url.parse(req.url, true);
        if (reqUrl.pathname === '/oauth2callback') {
          const code = reqUrl.query.code;
          
          if (!code) {
            res.end('Authentication failed! You can close this window.');
            if (authWindow) authWindow.close();
            if (server) server.close();
            resolve({ success: false, message: 'Authentication failed: No code returned.' });
            return;
          }

          res.end('Authentication successful! You can close this window.');
          
          try {
            // Exchange code for token
            const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
              method: 'POST',
              headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
              body: new URLSearchParams({
                code: code,
                client_id: CLIENT_ID,
                client_secret: CLIENT_SECRET,
                redirect_uri: REDIRECT_URI,
                grant_type: 'authorization_code'
              })
            });
            const tokenData = await tokenResponse.json();

            if (tokenData.access_token) {
              // Fetch user info
              const userResponse = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
                headers: { 'Authorization': `Bearer ${tokenData.access_token}` }
              });
              const userData = await userResponse.json();

              // Save to users DB
              const users = getUsers();
              let user = users.find(u => u.email === userData.email);
              if (!user) {
                user = { name: userData.name, email: userData.email, mobile: '', password: '' };
                users.push(user);
                saveUsers(users);
              }

              if (authWindow) authWindow.close();
              if (server) server.close();
              
              if (aiEngine) aiEngine.setCandidateInfo(user.name, '');
              transitionToMainApp();
              resolve({ success: true, name: user.name });
            } else {
              if (authWindow) authWindow.close();
              if (server) server.close();
              resolve({ success: false, message: 'Failed to retrieve access token: ' + JSON.stringify(tokenData) });
            }
          } catch (err) {
            if (authWindow) authWindow.close();
            if (server) server.close();
            resolve({ success: false, message: err.message });
          }
        }
      });

      server.listen(3000, '127.0.0.1', () => {
        // Open Google Login Window
        const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?client_id=${CLIENT_ID}&redirect_uri=${encodeURIComponent(REDIRECT_URI)}&response_type=code&scope=profile email`;
        
        authWindow = new BrowserWindow({
          width: 500,
          height: 600,
          webPreferences: { nodeIntegration: false, contextIsolation: true }
        });
        
        authWindow.loadURL(authUrl);
        authWindow.on('closed', () => {
          if (server) server.close();
          resolve({ success: false, message: 'Window closed by user.' });
        });
      });
      
      server.on('error', (e) => {
        resolve({ success: false, message: 'Could not start local server: ' + e.message });
      });
    });
  });

  ipcMain.handle('auth:reset-password', async (event, username, password) => {
    const users = getUsers();
    const userIndex = users.findIndex(u => (u.mobile === username || u.name === username || u.email === username));
    if (userIndex !== -1) {
      users[userIndex].password = password;
      saveUsers(users);
      return { success: true };
    }
    return { success: false, message: 'User not found.' };
  });

  ipcMain.handle('auth:demo', async () => {

    // Start 5 min timer (5 * 60 * 1000 = 300000)
    currentDemoTimer = setTimeout(() => {
      if (mainWindow) {
        mainWindow.webContents.executeJavaScript("localStorage.removeItem('cg-username');").then(() => {
          mainWindow.loadFile('login.html');
        }).catch(() => {
          mainWindow.loadFile('login.html');
        });
      }
    }, 5 * 60 * 1000);

    if (aiEngine) aiEngine.setCandidateInfo('Demo User', '');
    transitionToMainApp();
    return { success: true, name: 'Demo User' };
  });

  ipcMain.handle('auth:logout', async () => {
    // Clear demo timer if it's running
    if (currentDemoTimer) {
      clearTimeout(currentDemoTimer);
      currentDemoTimer = null;
    }
    
    // Load login screen
    if (mainWindow) {
      mainWindow.loadFile('login.html');
      
      // Optionally reset bounds/style for login screen if we wanted to
      // For now, the login.css layout centers it within the stealth window gracefully.
    }
    return { success: true };
  });

  // API Key Storage
  const configPath = path.join(__dirname, 'codeghost-config.json');
  
  ipcMain.handle('ai:get-api-key', () => {
    try {
      if (fs.existsSync(configPath)) {
        const data = JSON.parse(fs.readFileSync(configPath, 'utf8'));
        return data.geminiApiKey || '';
      }
    } catch (err) {
      console.error('Failed to read config', err);
    }
    return '';
  });

  ipcMain.handle('ai:set-api-key', (event, key) => {
    try {
      let data = {};
      if (fs.existsSync(configPath)) {
        data = JSON.parse(fs.readFileSync(configPath, 'utf8'));
      }
      data.geminiApiKey = key;
      fs.writeFileSync(configPath, JSON.stringify(data));
      // Notify engine
      aiEngine.setApiKey(key);
      return true;
    } catch (err) {
      console.error('Failed to save config', err);
      return false;
    }
  });

  ipcMain.handle('ai:get-groq-api-key', () => {
    try {
      if (fs.existsSync(configPath)) {
        const data = JSON.parse(fs.readFileSync(configPath, 'utf8'));
        return data.groqApiKey || '';
      }
    } catch (err) {
      console.error('Failed to read config for Groq API key', err);
    }
    return '';
  });

  ipcMain.handle('ai:set-groq-api-key', (event, key) => {
    try {
      let data = {};
      if (fs.existsSync(configPath)) {
        data = JSON.parse(fs.readFileSync(configPath, 'utf8'));
      }
      data.groqApiKey = key;
      fs.writeFileSync(configPath, JSON.stringify(data));
      // Notify engine
      aiEngine.setGroqApiKey(key);
      return true;
    } catch (err) {
      console.error('Failed to save config for Groq API key', err);
      return false;
    }
  });

  ipcMain.handle('ai:get-nvidia-api-key', () => {
    try {
      if (fs.existsSync(configPath)) {
        const data = JSON.parse(fs.readFileSync(configPath, 'utf8'));
        return data.nvidiaApiKey || '';
      }
    } catch (err) {
      console.error('Failed to read config for NVIDIA API key', err);
    }
    return '';
  });

  ipcMain.handle('ai:set-nvidia-api-key', (event, key) => {
    try {
      let data = {};
      if (fs.existsSync(configPath)) {
        data = JSON.parse(fs.readFileSync(configPath, 'utf8'));
      }
      data.nvidiaApiKey = key;
      fs.writeFileSync(configPath, JSON.stringify(data));
      // Notify engine
      aiEngine.setNvidiaApiKey(key);
      return true;
    } catch (err) {
      console.error('Failed to save config for NVIDIA API key', err);
      return false;
    }
  });

  // Send question to AI
  ipcMain.handle('ai:send-question', async (event, question) => {
    if (!question || !question.trim()) return;

    // Load API keys into engine if not already done
    try {
      if (fs.existsSync(configPath)) {
        const data = JSON.parse(fs.readFileSync(configPath, 'utf8'));
        if (data.geminiApiKey) aiEngine.setApiKey(data.geminiApiKey);
        if (data.groqApiKey) aiEngine.setGroqApiKey(data.groqApiKey);
        if (data.nvidiaApiKey) aiEngine.setNvidiaApiKey(data.nvidiaApiKey);
      }
    } catch(e) {}

    aiEngine.streamChat(
      question,
      // onChunk
      (chunk, fullText) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('ai:stream-chunk', chunk, fullText);
        }
      },
      // onDone
      (fullText) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('ai:stream-done', fullText);
        }
      },
      // onError
      (error) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('ai:stream-error', error);
        }
      }
    );
  });

  // Send audio question to AI (legacy, keeping for reference)
  ipcMain.handle('ai:send-audio-question', async (event, base64Audio) => {
    if (!base64Audio) return;

    try {
      if (fs.existsSync(configPath)) {
        const data = JSON.parse(fs.readFileSync(configPath, 'utf8'));
        if (data.geminiApiKey) aiEngine.setApiKey(data.geminiApiKey);
      }
    } catch(e) {}

    aiEngine.streamAudioChat(
      base64Audio,
      (chunk, fullText) => {
        if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('ai:stream-chunk', chunk, fullText);
      },
      (fullText) => {
        if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('ai:stream-done', fullText);
      },
      (error) => {
        if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('ai:stream-error', error);
      }
    );
  });

  // Send image question to AI
  ipcMain.handle('ai:send-image-question', async (event, base64Image) => {
    if (!base64Image) return;

    try {
      if (fs.existsSync(configPath)) {
        const data = JSON.parse(fs.readFileSync(configPath, 'utf8'));
        if (data.geminiApiKey) aiEngine.setApiKey(data.geminiApiKey);
      }
    } catch(e) {}

    aiEngine.streamImageChat(
      base64Image,
      (chunk, fullText) => {
        if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('ai:stream-chunk', chunk, fullText);
      },
      (fullText) => {
        if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('ai:stream-done', fullText);
      },
      (error) => {
        if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('ai:stream-error', error);
      }
    );
  });

  // Transcribe Audio
  ipcMain.handle('ai:transcribe-audio', async (event, base64Audio) => {
    if (!base64Audio) return '';

    try {
      if (fs.existsSync(configPath)) {
        const data = JSON.parse(fs.readFileSync(configPath, 'utf8'));
        if (data.geminiApiKey) aiEngine.setApiKey(data.geminiApiKey);
      }
    } catch(e) {}

    try {
      const transcript = await aiEngine.transcribeAudio(base64Audio);
      return transcript;
    } catch (err) {
      console.error('Transcription failed:', err);
      return `[Transcription Error: ${err.message}]`;
    }
  });

  // Transcribe Riva (NVIDIA ASR)
  ipcMain.handle('ai:transcribe-riva', async (event, base64Audio) => {
    if (!base64Audio) return '';
    try {
      let apiKey = '';
      if (fs.existsSync(configPath)) {
        const data = JSON.parse(fs.readFileSync(configPath, 'utf8'));
        apiKey = data.nvidiaApiKey;
      }
      if (!apiKey) return '[Transcription Error: NVIDIA API key is missing. Please add it in Settings.]';

      const os = require('os');
      const path = require('path');
      const { exec } = require('child_process');
      const util = require('util');
      const execPromise = util.promisify(exec);

      const tmpDir = os.tmpdir();
      const webmPath = path.join(tmpDir, `audio_${Date.now()}.webm`);
      const wavPath = path.join(tmpDir, `audio_${Date.now()}.wav`);

      fs.writeFileSync(webmPath, Buffer.from(base64Audio, 'base64'));

      let ffmpegPath = require('ffmpeg-static');
      if (ffmpegPath.includes('app.asar')) {
        ffmpegPath = ffmpegPath.replace(/app\.asar(?!(\.unpacked))/g, 'app.asar.unpacked');
      }

      // Convert to 16-bit Mono WAV via ffmpeg
      await execPromise(`"${ffmpegPath}" -y -i "${webmPath}" -ac 1 -ar 16000 -c:a pcm_s16le "${wavPath}"`);

      // Run Riva Client
      let scriptPath = path.join(__dirname, 'python-clients/scripts/asr/transcribe_file.py');
      if (scriptPath.includes('app.asar')) {
        scriptPath = scriptPath.replace(/app\.asar(?!(\.unpacked))/g, 'app.asar.unpacked');
      }
      const command = `python3 "${scriptPath}" --server grpc.nvcf.nvidia.com:443 --use-ssl --metadata function-id "1598d209-5e27-4d3c-8079-4751568b1081" --metadata "authorization" "Bearer ${apiKey}" --language-code en-US --input-file "${wavPath}"`;

      const { stdout, stderr } = await execPromise(command);

      // Clean up
      try { fs.unlinkSync(webmPath); fs.unlinkSync(wavPath); } catch(e) {}

      // The Python script prints a lot of info. The actual transcript is printed to stdout.
      // Usually, it prefixes final transcripts with "## ". Let's return the last non-empty line or the whole thing.
      const lines = stdout.split('\n').map(l => l.trim()).filter(l => l);
      let transcript = lines[lines.length - 1]; 
      
      if (transcript) {
        // Strip 'Transcript:', '##', and '>>' prefixes
        transcript = transcript.replace(/^Transcript:/i, '').trim();
        transcript = transcript.replace(/^(##|>>)\s*/, '').trim();
      }

      return transcript;
    } catch (err) {
      console.error('Riva Transcription failed:', err);
      return `[Transcription Error: ${err.message}]`;
    }
  });

  // Take Screenshot
  ipcMain.handle('ai:take-screenshot', async () => {
    return new Promise((resolve) => {
      // Hide window so it doesn't obstruct the screenshot
      if (mainWindow) mainWindow.hide();

      const tmpPath = path.join(app.getPath('temp'), `cg-shot-${Date.now()}.png`);
      const { exec } = require('child_process');
      
      // -i for interactive (crosshairs), -c would be clipboard, but saving to file is safer for node
      exec(`screencapture -i "${tmpPath}"`, (error) => {
        // Show window again after capture or cancel
        if (mainWindow) {
          mainWindow.showInactive();
          mainWindow.setAlwaysOnTop(true, 'screen-saver', 1);
          mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
        }

        if (error) {
          console.error('Screencapture error:', error);
          resolve(null);
          return;
        }

        if (fs.existsSync(tmpPath)) {
          const base64 = fs.readFileSync(tmpPath).toString('base64');
          fs.unlinkSync(tmpPath); // Cleanup
          resolve(base64);
        } else {
          resolve(null); // User cancelled the selection (pressed Esc)
        }
      });
    });
  });

  // Abort current response
  ipcMain.handle('ai:abort', () => {
    aiEngine.abort();
  });

  // Clear history
  ipcMain.handle('ai:clear-history', () => {
    aiEngine.clearHistory();
  });

  // Get available models
  ipcMain.handle('ai:get-models', async () => {
    return await aiEngine.getModels();
  });

  // Set model
  ipcMain.handle('ai:set-model', (event, modelName) => {
    aiEngine.setModel(modelName);
  });

  // Get current model
  ipcMain.handle('ai:get-current-model', () => {
    return aiEngine.currentModel;
  });

  // Set mode
  ipcMain.handle('ai:set-mode', (event, mode) => {
    return aiEngine.setMode(mode);
  });

  // Check connection
  ipcMain.handle('ai:check-connection', async () => {
    return await aiEngine.checkConnection();
  });

  // Window Controls
  ipcMain.handle('window:minimize', () => {
    if (mainWindow) mainWindow.minimize();
  });

  ipcMain.handle('window:maximize', () => {
    if (mainWindow) {
      if (mainWindow.isMaximized() || mainWindow.isFullScreen()) {
        mainWindow.setFullScreen(false);
        mainWindow.unmaximize();
      } else {
        // Toggle fullscreen instead of standard maximize for borderless windows
        mainWindow.setFullScreen(true);
      }
    }
  });
}

// ─── Create tray icon ───────────────────────────────
function createTray() {
  // Create a small 16x16 icon programmatically
  const icon = nativeImage.createFromBuffer(
    Buffer.alloc(16 * 16 * 4, 0), // transparent icon
    { width: 16, height: 16 }
  );

  tray = new Tray(icon);
  tray.setToolTip('CodeGhost');

  const contextMenu = Menu.buildFromTemplate([
    {
      label: '👻 CodeGhost',
      enabled: false
    },
    { type: 'separator' },
    {
      label: 'Show/Hide (⌘⇧H)',
      click: () => {
        if (mainWindow) {
          if (isVisible) {
            mainWindow.hide();
          } else {
            mainWindow.showInactive();
            mainWindow.setAlwaysOnTop(true, 'screen-saver', 1);
            mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
          }
          isVisible = !isVisible;
        }
      }
    },
    {
      label: 'Coding Mode (⌘⇧1)',
      click: () => {
        aiEngine.setMode('coding');
        mainWindow.webContents.send('mode:changed', 'coding');
      }
    },
    {
      label: 'Behavioral Mode (⌘⇧2)',
      click: () => {
        aiEngine.setMode('behavioral');
        mainWindow.webContents.send('mode:changed', 'behavioral');
      }
    },
    { type: 'separator' },
    {
      label: 'Quit',
      click: () => app.quit()
    }
  ]);

  tray.setContextMenu(contextMenu);
}

// ─── App lifecycle ──────────────────────────────────
app.whenReady().then(() => {
  setupIPC();
  createWindow();
  registerHotkeys();
  createTray();

  // Hide dock icon on macOS for maximum stealth
  if (process.platform === 'darwin') {
    app.dock.hide();
    // Request microphone access for voice transcription
    systemPreferences.askForMediaAccess('microphone').then(granted => {
      console.log('Microphone access granted:', granted);
    }).catch(err => console.error('Microphone permission error', err));
  }

  // Periodic connection check
  setInterval(async () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      const status = await aiEngine.checkConnection();
      mainWindow.webContents.send('ai:connection-status', status);
    }
  }, 10000);

  // Initial connection check
  setTimeout(async () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      const status = await aiEngine.checkConnection();
      mainWindow.webContents.send('ai:connection-status', status);
    }
  }, 1500);
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});
