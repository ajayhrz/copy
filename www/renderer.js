/**
 * CodeGhost — Renderer (Frontend Logic)
 * Handles UI interactions, markdown rendering, and code highlighting
 */

// ─── Import libraries via require (loaded in preload context) ──
let marked, hljs;

// We'll load these dynamically since we're in a browser context with contextIsolation
(async function loadLibraries() {
  // marked and highlight.js will be loaded from node_modules
  // They're available because we set sandbox: false in webPreferences
})();

// ─── Mobile Fallback (Capacitor) ────────────────────
if (typeof window.codeghost === 'undefined') {
  window.codeghost = {
    sendQuestion: async () => { throw new Error('AI features not supported on mobile.'); },
    sendAudioQuestion: async () => {},
    sendImageQuestion: async () => {},
    transcribeAudio: async () => '[Mobile Error]',
    transcribeRivaAudio: async () => '[Mobile Error]',
    takeScreenshot: async () => null,
    abortResponse: () => {},
    clearHistory: () => {},
    onStreamChunk: () => () => {},
    onStreamDone: () => () => {},
    onStreamError: () => () => {},
    getModels: async () => [],
    setModel: () => {},
    getCurrentModel: async () => '',
    checkConnection: async () => ({ connected: false }),
    minimizeWindow: () => {},
    maximizeWindow: () => {},
    setMode: () => {},
    onModeChange: () => () => {},
    onOpacityChange: () => () => {},
    onVisibilityToggle: () => () => {},
    onToggleMic: () => () => {},
    onConnectionStatus: () => () => {},
    startDrag: () => {},
    getApiKey: async () => '',
    setApiKey: () => {},
    getGroqApiKey: async () => '',
    setGroqApiKey: () => {},
    getNvidiaApiKey: async () => '',
    setNvidiaApiKey: () => {}
  };
}

// ─── DOM Elements ───────────────────────────────────
const chatMessages = document.getElementById('chat-messages');
const questionInput = document.getElementById('question-input');
const btnSend = document.getElementById('btn-send');
const btnStop = document.getElementById('btn-stop');
const btnMic = document.getElementById('btn-mic');
const btnClear = document.getElementById('btn-clear');
const btnMinimize = document.getElementById('btn-minimize');
const btnMaximize = document.getElementById('btn-maximize');
const btnCamera = document.getElementById('btn-camera');
const btnCoding = document.getElementById('btn-coding');
const btnBehavioral = document.getElementById('btn-behavioral');
const modelSelect = document.getElementById('model-select');
const apiKeyInput = document.getElementById('api-key-input');
const groqApiKeyInput = document.getElementById('groq-api-key-input');
const nvidiaApiKeyInput = document.getElementById('nvidia-api-key-input');
const statusDot = document.getElementById('status-dot');
const statusText = document.getElementById('status-text');
const welcomeMsg = document.getElementById('welcome-msg');

// ─── State ──────────────────────────────────────────
let isStreaming = false;
let currentStreamEl = null;
let currentMode = 'coding';

// ─── Markdown Setup ─────────────────────────────────
// Simple markdown parser (no external dependency needed in renderer)
const markdownRenderer = {
  // Parse markdown to HTML with code block handling
  render(text) {
    let html = text;

    // Code blocks with language
    html = html.replace(/```(\w+)?\n([\s\S]*?)```/g, (match, lang, code) => {
      const language = lang || 'plaintext';
      const highlighted = highlightCode(code.trim(), language);
      const escapedCode = escapeForCopy(code.trim());
      return `<div class="code-block-wrapper">
        <div class="code-block-header">
          <span class="code-lang">${language}</span>
          <button class="copy-btn" onclick="copyCode(this)" data-code="${escapedCode}">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
            Copy
          </button>
        </div>
        <pre><code class="hljs">${highlighted}</code></pre>
      </div>`;
    });

    // Inline code
    html = html.replace(/`([^`]+)`/g, '<code>$1</code>');

    // Bold
    html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');

    // Italic
    html = html.replace(/(?<!\*)\*(?!\*)(.+?)(?<!\*)\*(?!\*)/g, '<em>$1</em>');

    // Headers
    html = html.replace(/^### (.+)$/gm, '<h3>$1</h3>');
    html = html.replace(/^## (.+)$/gm, '<h2>$1</h2>');
    html = html.replace(/^# (.+)$/gm, '<h1>$1</h1>');

    // Horizontal rule
    html = html.replace(/^---$/gm, '<hr>');

    // Unordered lists
    html = html.replace(/^[\s]*[-*] (.+)$/gm, '<li>$1</li>');
    html = html.replace(/((?:<li>.*<\/li>\n?)+)/g, '<ul>$1</ul>');

    // Ordered lists
    html = html.replace(/^\d+\. (.+)$/gm, '<li>$1</li>');

    // Line breaks and paragraphs
    html = html.replace(/\n\n/g, '</p><p>');
    html = html.replace(/\n/g, '<br>');

    // Wrap in paragraph if not starting with a block element
    if (!html.startsWith('<h') && !html.startsWith('<ul') && !html.startsWith('<div')) {
      html = '<p>' + html + '</p>';
    }

    return html;
  }
};

// ─── Code Highlighting ──────────────────────────────
function highlightCode(code, language) {
  // Simple syntax highlighting without external library
  let highlighted = escapeHtml(code);

  // Keywords
  const keywords = /\b(function|const|let|var|return|if|else|for|while|do|switch|case|break|continue|class|extends|import|export|default|from|new|this|super|try|catch|finally|throw|async|await|yield|typeof|instanceof|in|of|void|delete|true|false|null|undefined|def|print|elif|lambda|with|as|pass|raise|except|self|None|True|False|int|str|float|bool|list|dict|set|tuple|public|private|protected|static|final|abstract|interface|implements|package|throws|synchronized|volatile|transient|native|enum|record|sealed|permits)\b/g;
  highlighted = highlighted.replace(keywords, '<span class="hljs-keyword">$1</span>');

  // Strings (double quotes)
  highlighted = highlighted.replace(/(&quot;|")(.*?)(\1)/g, '<span class="hljs-string">$1$2$3</span>');

  // Strings (single quotes)
  highlighted = highlighted.replace(/(&#x27;|')(.*?)(\1)/g, '<span class="hljs-string">$1$2$3</span>');

  // Numbers
  highlighted = highlighted.replace(/\b(\d+\.?\d*)\b/g, '<span class="hljs-number">$1</span>');

  // Single-line comments
  highlighted = highlighted.replace(/(\/\/.*?)(<br>|$)/g, '<span class="hljs-comment">$1</span>$2');
  highlighted = highlighted.replace(/(#.*?)(<br>|$)/g, '<span class="hljs-comment">$1</span>$2');

  // Function calls
  highlighted = highlighted.replace(/\b([a-zA-Z_]\w*)\s*(?=\()/g, '<span class="hljs-title function_">$1</span>');

  return highlighted;
}

// ─── Utility Functions ──────────────────────────────
function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function escapeForCopy(text) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;');
}

function unescapeForCopy(text) {
  return text.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
}

// Global copy function
window.copyCode = function(btn) {
  const code = unescapeForCopy(btn.dataset.code);
  navigator.clipboard.writeText(code).then(() => {
    btn.classList.add('copied');
    btn.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg> Copied!`;
    setTimeout(() => {
      btn.classList.remove('copied');
      btn.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg> Copy`;
    }, 2000);
  });
};

// ─── Auto-resize textarea ───────────────────────────
function autoResize() {
  questionInput.style.height = 'auto';
  questionInput.style.height = Math.min(questionInput.scrollHeight, 120) + 'px';
}

questionInput.addEventListener('input', autoResize);

// ─── Scroll to bottom ───────────────────────────────
function scrollToBottom() {
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

// ─── History Persistence ────────────────────────────
function saveUIHistory() {
  localStorage.setItem('cg-ui-history', chatMessages.innerHTML);
}

// ─── Create message element ─────────────────────────
function addMessage(role, content, isHtml = false) {
  // Hide welcome message
  if (welcomeMsg) {
    welcomeMsg.classList.add('hidden');
  }

  const msgDiv = document.createElement('div');
  msgDiv.className = `message ${role}`;

  const labelDiv = document.createElement('div');
  labelDiv.className = 'message-label';
  labelDiv.textContent = role === 'user' ? 'YOU' : '👻 CODEGHOST';

  const contentDiv = document.createElement('div');
  contentDiv.className = 'message-content';

  if (isHtml) {
    contentDiv.innerHTML = content;
  } else if (role === 'user') {
    contentDiv.textContent = content;
  } else {
    contentDiv.innerHTML = markdownRenderer.render(content);
  }

  msgDiv.appendChild(labelDiv);
  msgDiv.appendChild(contentDiv);
  chatMessages.appendChild(msgDiv);

  scrollToBottom();
  saveUIHistory();
  return contentDiv;
}

// ─── Create streaming message ───────────────────────
function createStreamingMessage() {
  if (welcomeMsg) {
    welcomeMsg.classList.add('hidden');
  }

  const msgDiv = document.createElement('div');
  msgDiv.className = 'message assistant';

  const labelDiv = document.createElement('div');
  labelDiv.className = 'message-label';
  labelDiv.textContent = '👻 CODEGHOST';

  const contentDiv = document.createElement('div');
  contentDiv.className = 'message-content';
  contentDiv.innerHTML = '<span class="streaming-cursor"></span>';

  msgDiv.appendChild(labelDiv);
  msgDiv.appendChild(contentDiv);
  chatMessages.appendChild(msgDiv);

  scrollToBottom();
  return contentDiv;
}

// ─── Update streaming message ───────────────────────
let lastRenderTime = 0;
function updateStreamingMessage(contentDiv, fullText) {
  const now = Date.now();
  // Throttle rendering to max 15 FPS (every ~66ms) to prevent UI thread lag
  if (now - lastRenderTime > 66) {
    const rendered = markdownRenderer.render(fullText);
    contentDiv.innerHTML = rendered + '<span class="streaming-cursor"></span>';
    scrollToBottom();
    lastRenderTime = now;
  }
}

// ─── Finalize streaming message ─────────────────────
function finalizeStreamingMessage(contentDiv, fullText) {
  contentDiv.innerHTML = markdownRenderer.render(fullText);
  // Remove cursor
  const cursor = contentDiv.querySelector('.streaming-cursor');
  if (cursor) cursor.remove();
  saveUIHistory();
}

// ─── Show error ─────────────────────────────────────
function showError(message) {
  const errorDiv = document.createElement('div');
  errorDiv.className = 'error-message';
  errorDiv.innerHTML = `
    <span class="error-icon">⚠️</span>
    <div>
      <strong>Error:</strong> ${escapeHtml(message)}
      ${message.includes('ECONNREFUSED') || message.includes('fetch') ? 
        '<br><br>Make sure Ollama is running: <code>ollama serve</code>' : ''}
    </div>
  `;
  chatMessages.appendChild(errorDiv);
  scrollToBottom();
}

// ─── Toggle streaming UI state ──────────────────────
function setStreamingState(streaming) {
  isStreaming = streaming;
  if (streaming) {
    btnSend.classList.add('hidden');
    btnStop.classList.remove('hidden');
    questionInput.disabled = true;
  } else {
    btnSend.classList.remove('hidden');
    btnStop.classList.add('hidden');
    questionInput.disabled = false;
    questionInput.focus();
  }
}

// ─── Send question ──────────────────────────────────
async function sendQuestion() {
  const question = questionInput.value.trim();
  if (!question || isStreaming) return;

  // Add user message
  addMessage('user', question);

  // Clear input
  questionInput.value = '';
  autoResize();

  // Create streaming placeholder
  currentStreamEl = createStreamingMessage();
  setStreamingState(true);

  // Send to AI via IPC
  try {
    await window.codeghost.sendQuestion(question);
  } catch (err) {
    showError(err.message);
    setStreamingState(false);
  }
}

// ─── Event Listeners ────────────────────────────────

// Send button
btnSend.addEventListener('click', sendQuestion);

// Stop button
btnStop.addEventListener('click', () => {
  window.codeghost.abortResponse();
  setStreamingState(false);
});

// Enter to send, Shift+Enter for newline
questionInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sendQuestion();
  }
});

// ─── Button Events ────────────────────────────────────
if (btnMinimize) {
  btnMinimize.addEventListener('click', () => {
    window.codeghost.minimizeWindow();
  });
}

if (btnMaximize) {
  btnMaximize.addEventListener('click', () => {
    window.codeghost.maximizeWindow();
  });
}

btnClear.addEventListener('click', async () => {
  chatMessages.innerHTML = '';
  if (welcomeMsg) {
    chatMessages.appendChild(welcomeMsg);
    welcomeMsg.classList.remove('hidden');
  }
  window.codeghost.clearHistory();
});

// Mode switching
btnCoding.addEventListener('click', () => switchMode('coding'));
btnBehavioral.addEventListener('click', () => switchMode('behavioral'));

function switchMode(mode) {
  currentMode = mode;
  document.querySelectorAll('.mode-btn').forEach(btn => btn.classList.remove('active'));
  document.querySelector(`[data-mode="${mode}"]`).classList.add('active');
  window.codeghost.setMode(mode);
}

// Model selection
modelSelect.addEventListener('change', () => {
  const model = modelSelect.value;
  if (model) {
    window.codeghost.setModel(model);
    if (model.includes('gemini')) {
      apiKeyInput.classList.remove('hidden');
      groqApiKeyInput.classList.add('hidden');
      nvidiaApiKeyInput.classList.add('hidden');
    } else if (model.includes('groq')) {
      groqApiKeyInput.classList.remove('hidden');
      apiKeyInput.classList.add('hidden');
      nvidiaApiKeyInput.classList.add('hidden');
    } else if (model.includes('nvidia')) {
      nvidiaApiKeyInput.classList.remove('hidden');
      apiKeyInput.classList.add('hidden');
      groqApiKeyInput.classList.add('hidden');
    } else {
      apiKeyInput.classList.add('hidden');
      groqApiKeyInput.classList.add('hidden');
      nvidiaApiKeyInput.classList.add('hidden');
    }
  }
});

// Save API key on change
apiKeyInput.addEventListener('change', () => {
  window.codeghost.setApiKey(apiKeyInput.value.trim());
});

groqApiKeyInput.addEventListener('change', () => {
  window.codeghost.setGroqApiKey(groqApiKeyInput.value.trim());
});

nvidiaApiKeyInput.addEventListener('change', () => {
  window.codeghost.setNvidiaApiKey(nvidiaApiKeyInput.value.trim());
});

// ─── IPC Listeners ──────────────────────────────────

// Stream chunks
window.codeghost.onStreamChunk((chunk, fullText) => {
  if (currentStreamEl) {
    updateStreamingMessage(currentStreamEl, fullText);
  }
});

// Stream complete
window.codeghost.onStreamDone((fullText) => {
  if (currentStreamEl) {
    finalizeStreamingMessage(currentStreamEl, fullText);
    currentStreamEl = null;
  }
  setStreamingState(false);
});

// Stream error
window.codeghost.onStreamError((error) => {
  if (currentStreamEl) {
    currentStreamEl.parentElement.remove();
    currentStreamEl = null;
  }
  showError(error);
  setStreamingState(false);
});

// Mode change from hotkey
window.codeghost.onModeChange((mode) => {
  switchMode(mode);
});

// Connection status updates
window.codeghost.onConnectionStatus((status) => {
  updateConnectionStatus(status);
});

// Opacity change
window.codeghost.onOpacityChange((opacity) => {
  // Could show a brief opacity indicator
});

let wasConnected = false;

// ─── Connection Status ──────────────────────────────
function updateConnectionStatus(status) {
  if (status.connected) {
    statusDot.className = 'status-dot connected';
    statusText.textContent = 'Ollama connected';
    
    // Automatically load models when we transition from offline to online
    if (!wasConnected) {
      loadModels();
    }
  } else {
    statusDot.className = 'status-dot disconnected';
    statusText.textContent = 'Ollama offline';
  }
  wasConnected = status.connected;
}

// ─── Load Models ────────────────────────────────────
async function loadModels() {
  try {
    const models = await window.codeghost.getModels();
    const currentModel = await window.codeghost.getCurrentModel();

    modelSelect.innerHTML = '';

    if (models.length === 0) {
      modelSelect.innerHTML = '<option value="">No models found</option>';
      return;
    }

    models.forEach(m => {
      const opt = document.createElement('option');
      opt.value = m.name;
      opt.textContent = m.name;
      if (m.name === currentModel) opt.selected = true;
      modelSelect.appendChild(opt);
    });

    if (currentModel && currentModel.includes('gemini')) {
      apiKeyInput.classList.remove('hidden');
      groqApiKeyInput.classList.add('hidden');
      nvidiaApiKeyInput.classList.add('hidden');
    } else if (currentModel && currentModel.includes('groq')) {
      groqApiKeyInput.classList.remove('hidden');
      apiKeyInput.classList.add('hidden');
      nvidiaApiKeyInput.classList.add('hidden');
    } else if (currentModel && currentModel.includes('nvidia')) {
      nvidiaApiKeyInput.classList.remove('hidden');
      apiKeyInput.classList.add('hidden');
      groqApiKeyInput.classList.add('hidden');
    } else {
      apiKeyInput.classList.add('hidden');
      groqApiKeyInput.classList.add('hidden');
      nvidiaApiKeyInput.classList.add('hidden');
    }
  } catch (err) {
    modelSelect.innerHTML = '<option value="">Error loading models</option>';
  }
}

// ─── Voice Recording (VAD + Gemini Audio) ────────────────────────────────
let isListening = false;
let audioContext = null;
let mediaRecorder = null;
let audioStream = null;
let analyser = null;
let dataArray = null;

let isRecording = false;
let audioChunks = [];
let silenceTimer = null;
let vadAnimationFrame = null;

const VOLUME_THRESHOLD = 5; // Adjust based on sensitivity
const SILENCE_DURATION = 2500; // 2.5 seconds

async function startListening() {
  try {
    audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    
    audioContext = new (window.AudioContext || window.webkitAudioContext)();
    const source = audioContext.createMediaStreamSource(audioStream);
    analyser = audioContext.createAnalyser();
    analyser.fftSize = 256;
    source.connect(analyser);
    dataArray = new Uint8Array(analyser.frequencyBinCount);

    mediaRecorder = new MediaRecorder(audioStream, { mimeType: 'audio/webm' });
    
    mediaRecorder.ondataavailable = (e) => {
      if (e.data.size > 0) audioChunks.push(e.data);
    };

    mediaRecorder.onstop = async () => {
      const audioBlob = new Blob(audioChunks, { type: 'audio/webm' });
      audioChunks = [];
      isRecording = false;
      
      // Convert Blob to Base64
      const reader = new FileReader();
      reader.readAsDataURL(audioBlob);
      reader.onloadend = async () => {
        let base64data = reader.result;
        // Remove data URL prefix (e.g., "data:audio/webm;base64,")
        base64data = base64data.split(',')[1];
        
        // Indicate transcription is happening
        const originalPlaceholder = questionInput.placeholder;
        questionInput.placeholder = 'Transcribing audio...';
        questionInput.value = '';
        questionInput.disabled = true;

        try {
          const transcript = await window.codeghost.transcribeRivaAudio(base64data);
          
          questionInput.disabled = false;
          questionInput.placeholder = originalPlaceholder;
          
          if (transcript && !transcript.startsWith('[Transcription Error')) {
            // Put the text in the box and send it!
            questionInput.value = transcript;
            autoResize();
            sendQuestion();
          } else {
            showError(transcript || 'Failed to transcribe audio.');
          }
        } catch (err) {
          questionInput.disabled = false;
          questionInput.placeholder = originalPlaceholder;
          showError(err.message);
        }
      };
    };

    isListening = true;
    if (btnMic) btnMic.classList.add('active');
    
    detectSilenceLoop();
  } catch (err) {
    console.error('Error accessing microphone', err);
    showError('Microphone access denied. Please grant permission in System Settings.');
    stopListening();
  }
}

function detectSilenceLoop() {
  if (!isListening) return;

  analyser.getByteFrequencyData(dataArray);
  let sum = 0;
  for (let i = 0; i < dataArray.length; i++) {
    sum += dataArray[i];
  }
  let averageVolume = sum / dataArray.length;

  if (averageVolume > VOLUME_THRESHOLD) {
    // Speaking
    if (!isRecording && !isStreaming) {
      // Start recording
      audioChunks = [];
      try {
        mediaRecorder.start();
        isRecording = true;
      } catch(e) {}
    }
    
    // Reset silence timer
    clearTimeout(silenceTimer);
    silenceTimer = setTimeout(() => {
      if (isRecording) {
        try {
          mediaRecorder.stop();
        } catch(e) {}
      }
    }, SILENCE_DURATION);
  }

  vadAnimationFrame = requestAnimationFrame(detectSilenceLoop);
}

function stopListening() {
  isListening = false;
  isRecording = false;
  clearTimeout(silenceTimer);
  cancelAnimationFrame(vadAnimationFrame);
  
  if (mediaRecorder && mediaRecorder.state !== 'inactive') {
    try { mediaRecorder.stop(); } catch(e) {}
  }
  
  if (audioStream) {
    audioStream.getTracks().forEach(t => t.stop());
  }
  if (audioContext) {
    audioContext.close();
  }
  
  if (btnMic) btnMic.classList.remove('active');
  questionInput.placeholder = 'Ask a coding question...';
}

if (btnMic) {
  btnMic.addEventListener('click', () => {
    if (isListening) {
      stopListening();
    } else {
      startListening();
    }
  });
}

// Listen for global shortcut to toggle mic
if (window.codeghost && window.codeghost.onToggleMic) {
  window.codeghost.onToggleMic(() => {
    if (btnMic) btnMic.click();
  });
}

// ─── Screenshot Question ──────────────────────────────
if (btnCamera) {
  btnCamera.addEventListener('click', async () => {
    if (isStreaming || isListening) return;

    btnCamera.classList.add('active');
    try {
      const base64Image = await window.codeghost.takeScreenshot();
      
      if (base64Image) {
        // Display image in chat
        addMessage('user', `<img src="data:image/png;base64,${base64Image}" style="max-width: 100%; border-radius: 8px; border: 1px solid var(--border-subtle); margin-top: 4px;" alt="Screenshot Question" />`, true);
        
        // Start stream
        currentStreamEl = createStreamingMessage();
        setStreamingState(true);

        try {
          await window.codeghost.sendImageQuestion(base64Image);
        } catch (err) {
          showError(err.message);
          setStreamingState(false);
        }
      }
    } catch (err) {
      showError('Failed to capture screenshot: ' + err.message);
    } finally {
      btnCamera.classList.remove('active');
    }
  });
}

// ─── Initial Connection Check ───────────────────────
async function init() {
  // Load UI history
  const savedHtml = localStorage.getItem('cg-ui-history');
  if (savedHtml && savedHtml.trim() !== '') {
    chatMessages.innerHTML = savedHtml;
    // Reattach copy handlers for code blocks
    chatMessages.querySelectorAll('.copy-btn').forEach(btn => {
      btn.onclick = function() { window.copyCode(this); };
    });
    scrollToBottom();
  }

  const apiKey = await window.codeghost.getApiKey();
  if (apiKey) apiKeyInput.value = apiKey;

  const groqApiKey = await window.codeghost.getGroqApiKey();
  if (groqApiKey) groqApiKeyInput.value = groqApiKey;

  const nvidiaApiKey = await window.codeghost.getNvidiaApiKey();
  if (nvidiaApiKey) nvidiaApiKeyInput.value = nvidiaApiKey;

  const status = await window.codeghost.checkConnection();
  updateConnectionStatus(status);

  if (status.connected) {
    await loadModels();
  } else {
    // Retry in 3 seconds
    setTimeout(async () => {
      const retry = await window.codeghost.checkConnection();
      updateConnectionStatus(retry);
      if (retry.connected) await loadModels();
    }, 3000);
  }

  // Focus input
  questionInput.focus();
}

// Start
init();

// ─── Stealth Cursor Tracking ────────────────────────
const stealthCursor = document.getElementById('stealth-cursor');
if (stealthCursor) {
  document.addEventListener('mousemove', (e) => {
    stealthCursor.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
  });
}
