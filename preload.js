/**
 * Preload Script — Secure Bridge for CodeGhost
 * Exposes safe APIs to the renderer process via contextBridge
 */

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('codeghost', {
  // ─── AI Communication ─────────────────────────────
  sendQuestion: (question) => ipcRenderer.invoke('ai:send-question', question),
  sendAudioQuestion: (base64Audio) => ipcRenderer.invoke('ai:send-audio-question', base64Audio),
  sendImageQuestion: (base64Image) => ipcRenderer.invoke('ai:send-image-question', base64Image),
  transcribeAudio: (base64Audio) => ipcRenderer.invoke('ai:transcribe-audio', base64Audio),
  transcribeRivaAudio: (base64Audio) => ipcRenderer.invoke('ai:transcribe-riva', base64Audio),
  takeScreenshot: () => ipcRenderer.invoke('ai:take-screenshot'),
  abortResponse: () => ipcRenderer.invoke('ai:abort'),
  clearHistory: () => ipcRenderer.invoke('ai:clear-history'),

  // ─── Stream Listeners ─────────────────────────────
  onStreamChunk: (callback) => {
    const handler = (_event, chunk, fullText) => callback(chunk, fullText);
    ipcRenderer.on('ai:stream-chunk', handler);
    return () => ipcRenderer.removeListener('ai:stream-chunk', handler);
  },
  onStreamDone: (callback) => {
    const handler = (_event, fullText) => callback(fullText);
    ipcRenderer.on('ai:stream-done', handler);
    return () => ipcRenderer.removeListener('ai:stream-done', handler);
  },
  onStreamError: (callback) => {
    const handler = (_event, error) => callback(error);
    ipcRenderer.on('ai:stream-error', handler);
    return () => ipcRenderer.removeListener('ai:stream-error', handler);
  },

  // ─── Model Management ─────────────────────────────
  getModels: () => ipcRenderer.invoke('ai:get-models'),
  setModel: (modelName) => ipcRenderer.invoke('ai:set-model', modelName),
  getCurrentModel: () => ipcRenderer.invoke('ai:get-current-model'),
  checkConnection: () => ipcRenderer.invoke('ai:check-connection'),

  // ─── Window Controls ───────────────────────────────────────
  minimizeWindow: () => ipcRenderer.invoke('window:minimize'),
  maximizeWindow: () => ipcRenderer.invoke('window:maximize'),

  // ─── Mode Management ──────────────────────────────
  setMode: (mode) => ipcRenderer.invoke('ai:set-mode', mode),
  onModeChange: (callback) => {
    const handler = (_event, mode) => callback(mode);
    ipcRenderer.on('mode:changed', handler);
    return () => ipcRenderer.removeListener('mode:changed', handler);
  },

  // ─── Window Controls ──────────────────────────────
  onOpacityChange: (callback) => {
    const handler = (_event, opacity) => callback(opacity);
    ipcRenderer.on('window:opacity-changed', handler);
    return () => ipcRenderer.removeListener('window:opacity-changed', handler);
  },
  onVisibilityToggle: (callback) => {
    const handler = (_event) => callback();
    ipcRenderer.on('window:visibility-toggled', handler);
    return () => ipcRenderer.removeListener('window:visibility-toggled', handler);
  },
  onToggleMic: (callback) => {
    const handler = () => callback();
    ipcRenderer.on('action:toggle-mic', handler);
    return () => ipcRenderer.removeListener('action:toggle-mic', handler);
  },

  // ─── Connection Status ─────────────────────────────
  checkConnection: () => ipcRenderer.invoke('ai:check-connection'),
  onConnectionStatus: (callback) => {
    const handler = (_event, status) => callback(status);
    ipcRenderer.on('ai:connection-status', handler);
    return () => ipcRenderer.removeListener('ai:connection-status', handler);
  },

  // ─── Window Drag ───────────────────────────────────
  startDrag: () => ipcRenderer.send('window:start-drag'),

  // ─── API Keys ──────────────────────────────────────
  getApiKey: () => ipcRenderer.invoke('ai:get-api-key'),
  setApiKey: (key) => ipcRenderer.invoke('ai:set-api-key', key),
  getGroqApiKey: () => ipcRenderer.invoke('ai:get-groq-api-key'),
  setGroqApiKey: (key) => ipcRenderer.invoke('ai:set-groq-api-key', key),
  getNvidiaApiKey: () => ipcRenderer.invoke('ai:get-nvidia-api-key'),
  setNvidiaApiKey: (key) => ipcRenderer.invoke('ai:set-nvidia-api-key', key),

  // ─── Authentication & Demo ───────────────────────
  parseResume: (fileName, fileData) => ipcRenderer.invoke('auth:parse-resume', fileName, fileData),
  authLogin: (username, password) => ipcRenderer.invoke('auth:login', username, password),
  authSignup: (name, mobile, email, password, resumeText) => ipcRenderer.invoke('auth:signup', name, mobile, email, password, resumeText),
  authGoogle: () => ipcRenderer.invoke('auth:google'),
  authResetPassword: (username, password) => ipcRenderer.invoke('auth:reset-password', username, password),
  authDemo: () => ipcRenderer.invoke('auth:demo'),
  authLogout: () => ipcRenderer.invoke('auth:logout'),
});
