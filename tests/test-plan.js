/**
 * ═══════════════════════════════════════════════════════════════
 * CodeGhost — QA Test Plan & Manual Test Cases
 * Author: Senior QA Engineer (10 YoE)
 * Coverage: Unit | Integration | E2E | Regression | Edge Cases
 * ═══════════════════════════════════════════════════════════════
 */

module.exports = {
  testPlan: {

    // ──────────────────────────────────────────────────────────
    // SUITE 1: AI ENGINE UNIT TESTS
    // ──────────────────────────────────────────────────────────
    'S1-AIEngine': {
      'TC-001': {
        title: 'AIEngine initializes with correct defaults',
        priority: 'P0',
        type: 'unit',
        steps: ['Instantiate new AIEngine()'],
        expected: {
          currentMode: 'coding',
          currentModel: 'llama3.2',
          isConnected: false,
          conversationHistory: [],
          abortController: null
        }
      },
      'TC-002': {
        title: 'setMode() switches to valid mode and clears history',
        priority: 'P0',
        type: 'unit',
        steps: [
          'Create AIEngine',
          'Add items to conversationHistory',
          'Call setMode("behavioral")'
        ],
        expected: 'Returns true, currentMode="behavioral", history cleared'
      },
      'TC-003': {
        title: 'setMode() rejects invalid mode',
        priority: 'P1',
        type: 'unit',
        steps: ['Call setMode("invalid_mode")'],
        expected: 'Returns false, mode unchanged'
      },
      'TC-004': {
        title: 'setModel() changes model and clears history',
        priority: 'P0',
        type: 'unit',
        steps: ['Call setModel("qwen2.5-coder")'],
        expected: 'currentModel changed, history cleared'
      },
      'TC-005': {
        title: 'clearHistory() empties conversation',
        priority: 'P1',
        type: 'unit',
        steps: ['Add messages', 'Call clearHistory()'],
        expected: 'conversationHistory = []'
      },
      'TC-006': {
        title: 'abort() cancels active request',
        priority: 'P0',
        type: 'unit',
        steps: ['Set abortController', 'Call abort()'],
        expected: 'abortController.abort() called, set to null'
      },
      'TC-007': {
        title: 'abort() is safe when no active request',
        priority: 'P2',
        type: 'unit',
        steps: ['Call abort() with no abortController'],
        expected: 'No error thrown'
      },
      'TC-008': {
        title: 'checkConnection() returns connected when Ollama is running',
        priority: 'P0',
        type: 'integration',
        precondition: 'Ollama is running on localhost:11434',
        steps: ['Call checkConnection()'],
        expected: '{ connected: true }, isConnected = true'
      },
      'TC-009': {
        title: 'checkConnection() returns disconnected when Ollama is down',
        priority: 'P0',
        type: 'unit',
        steps: ['Mock fetch to reject', 'Call checkConnection()'],
        expected: '{ connected: false, error: "..." }, isConnected = false'
      },
      'TC-010': {
        title: 'checkConnection() times out after 3 seconds',
        priority: 'P1',
        type: 'unit',
        steps: ['Mock fetch to hang', 'Call checkConnection()'],
        expected: 'Returns disconnected within ~3s'
      },
      'TC-011': {
        title: 'getModels() returns model list',
        priority: 'P0',
        type: 'unit',
        steps: ['Mock fetch to return models', 'Call getModels()'],
        expected: 'Array of { name, size, modified } objects'
      },
      'TC-012': {
        title: 'getModels() auto-selects best model when current unavailable',
        priority: 'P1',
        type: 'unit',
        steps: [
          'Set currentModel to non-existent model',
          'Mock models list without that model but with qwen2.5-coder',
          'Call getModels()'
        ],
        expected: 'currentModel switches to qwen2.5-coder'
      },
      'TC-013': {
        title: 'getModels() returns empty array on network error',
        priority: 'P1',
        type: 'unit',
        steps: ['Mock fetch to throw', 'Call getModels()'],
        expected: 'Returns []'
      },
      'TC-014': {
        title: 'streamChat() sends correct request body',
        priority: 'P0',
        type: 'unit',
        steps: ['Mock fetch', 'Call streamChat("test")'],
        expected: 'POST to /api/chat with model, messages, stream:true, options'
      },
      'TC-015': {
        title: 'streamChat() calls onChunk for each streamed token',
        priority: 'P0',
        type: 'unit',
        steps: ['Mock streaming response with 3 chunks', 'Call streamChat()'],
        expected: 'onChunk called 3 times with progressive fullText'
      },
      'TC-016': {
        title: 'streamChat() calls onDone when stream completes',
        priority: 'P0',
        type: 'unit',
        steps: ['Mock stream with done:true', 'Call streamChat()'],
        expected: 'onDone called with complete text, history updated'
      },
      'TC-017': {
        title: 'streamChat() calls onError on HTTP error',
        priority: 'P0',
        type: 'unit',
        steps: ['Mock fetch to return 500', 'Call streamChat()'],
        expected: 'onError called with error message'
      },
      'TC-018': {
        title: 'streamChat() handles abort gracefully',
        priority: 'P1',
        type: 'unit',
        steps: ['Start streamChat()', 'Call abort() mid-stream'],
        expected: 'onDone called with "*(Response cancelled)*"'
      },
      'TC-019': {
        title: 'streamChat() trims history at 20 messages',
        priority: 'P1',
        type: 'unit',
        steps: ['Add 22 messages to history', 'Complete a streamChat'],
        expected: 'History trimmed to last 20'
      },
      'TC-020': {
        title: 'streamChat() includes system prompt for current mode',
        priority: 'P0',
        type: 'unit',
        steps: ['Set mode to behavioral', 'Call streamChat()'],
        expected: 'messages[0] has behavioral system prompt'
      },
      'TC-021': {
        title: 'streamChat() aborts previous request before starting new',
        priority: 'P1',
        type: 'unit',
        steps: ['Start streamChat()', 'Start another streamChat()'],
        expected: 'First request aborted, second proceeds'
      },
    },

    // ──────────────────────────────────────────────────────────
    // SUITE 2: ELECTRON WINDOW (STEALTH) TESTS
    // ──────────────────────────────────────────────────────────
    'S2-StealthWindow': {
      'TC-030': {
        title: 'Window created with correct stealth properties',
        priority: 'P0',
        type: 'e2e',
        steps: ['Launch app', 'Query window properties'],
        expected: {
          transparent: true,
          frame: false,
          alwaysOnTop: true,
          skipTaskbar: true,
          hasShadow: false
        }
      },
      'TC-031': {
        title: 'Content protection is enabled',
        priority: 'P0',
        type: 'e2e',
        steps: ['Launch app', 'Verify setContentProtection(true) called'],
        expected: 'Window content protection is active'
      },
      'TC-032': {
        title: 'Window starts at correct position (right-center)',
        priority: 'P1',
        type: 'e2e',
        steps: ['Launch app', 'Get window position and screen size'],
        expected: 'x = screenW - 500 - 20, y = centered vertically'
      },
      'TC-033': {
        title: 'Window starts with medium size (500x680)',
        priority: 'P1',
        type: 'e2e',
        steps: ['Launch app', 'Get window size'],
        expected: 'width=500, height=680'
      },
      'TC-034': {
        title: 'Window is visible on all workspaces',
        priority: 'P1',
        type: 'e2e',
        steps: ['Launch app', 'Check visibleOnAllWorkspaces'],
        expected: true
      },
      'TC-035': {
        title: 'Window opacity starts at 0.92',
        priority: 'P2',
        type: 'e2e',
        steps: ['Launch app', 'Get window opacity'],
        expected: 0.92
      },
      'TC-036': {
        title: 'macOS dock icon is hidden',
        priority: 'P1',
        type: 'e2e',
        platform: 'darwin',
        steps: ['Launch app', 'Check dock visibility'],
        expected: 'Dock icon not visible'
      },
    },

    // ──────────────────────────────────────────────────────────
    // SUITE 3: HOTKEY TESTS
    // ──────────────────────────────────────────────────────────
    'S3-Hotkeys': {
      'TC-040': {
        title: 'Cmd+Shift+H hides visible window',
        priority: 'P0',
        type: 'e2e',
        steps: ['Launch app', 'Trigger Cmd+Shift+H'],
        expected: 'Window hidden, isVisible=false'
      },
      'TC-041': {
        title: 'Cmd+Shift+H shows hidden window (without stealing focus)',
        priority: 'P0',
        type: 'e2e',
        steps: ['Hide window', 'Trigger Cmd+Shift+H'],
        expected: 'Window visible, shown via showInactive()'
      },
      'TC-042': {
        title: 'Cmd+Shift+Up increases opacity by 0.1',
        priority: 'P1',
        type: 'e2e',
        steps: ['Launch app (opacity=0.92)', 'Trigger Cmd+Shift+Up'],
        expected: 'opacity = 1.0 (capped at 1)'
      },
      'TC-043': {
        title: 'Cmd+Shift+Down decreases opacity by 0.1',
        priority: 'P1',
        type: 'e2e',
        steps: ['Launch app', 'Trigger Cmd+Shift+Down'],
        expected: 'opacity = 0.82'
      },
      'TC-044': {
        title: 'Opacity cannot go below 0.15',
        priority: 'P1',
        type: 'e2e',
        steps: ['Press Cmd+Shift+Down many times'],
        expected: 'Opacity stays at 0.15 minimum'
      },
      'TC-045': {
        title: 'Opacity cannot exceed 1.0',
        priority: 'P1',
        type: 'e2e',
        steps: ['Press Cmd+Shift+Up many times'],
        expected: 'Opacity stays at 1.0 maximum'
      },
      'TC-046': {
        title: 'Cmd+Shift+M enables click-through',
        priority: 'P0',
        type: 'e2e',
        steps: ['Trigger Cmd+Shift+M'],
        expected: 'setIgnoreMouseEvents(true) called, clicks pass through'
      },
      'TC-047': {
        title: 'Cmd+Shift+M toggles click-through off',
        priority: 'P0',
        type: 'e2e',
        steps: ['Enable click-through', 'Trigger Cmd+Shift+M again'],
        expected: 'setIgnoreMouseEvents(false), clicks interact with window'
      },
      'TC-048': {
        title: 'Cmd+Shift+R cycles window sizes',
        priority: 'P1',
        type: 'e2e',
        steps: ['Trigger Cmd+Shift+R three times'],
        expected: 'medium(500x680) → large(620x820) → small(420x500) → medium'
      },
      'TC-049': {
        title: 'Cmd+Shift+D cycles positions',
        priority: 'P1',
        type: 'e2e',
        steps: ['Trigger Cmd+Shift+D four times'],
        expected: 'right → left → top-right → bottom-right → right'
      },
      'TC-050': {
        title: 'Cmd+Shift+1 activates coding mode',
        priority: 'P0',
        type: 'e2e',
        steps: ['Switch to behavioral first', 'Trigger Cmd+Shift+1'],
        expected: 'Mode changes to coding, UI button updates'
      },
      'TC-051': {
        title: 'Cmd+Shift+2 activates behavioral mode',
        priority: 'P0',
        type: 'e2e',
        steps: ['Trigger Cmd+Shift+2'],
        expected: 'Mode changes to behavioral, UI button updates'
      },
    },

    // ──────────────────────────────────────────────────────────
    // SUITE 4: UI / RENDERER TESTS
    // ──────────────────────────────────────────────────────────
    'S4-UI': {
      'TC-060': {
        title: 'Welcome message displayed on first load',
        priority: 'P0',
        type: 'e2e',
        steps: ['Launch app'],
        expected: 'Welcome ghost, shortcuts hints visible'
      },
      'TC-061': {
        title: 'Welcome message hidden after first question',
        priority: 'P1',
        type: 'e2e',
        steps: ['Type question', 'Press Enter'],
        expected: 'Welcome hidden, user message shown'
      },
      'TC-062': {
        title: 'User message renders with correct styling',
        priority: 'P1',
        type: 'e2e',
        steps: ['Send "Hello world"'],
        expected: 'Message has .user class, purple left border, label "YOU"'
      },
      'TC-063': {
        title: 'AI message renders with correct styling',
        priority: 'P1',
        type: 'e2e',
        steps: ['Receive AI response'],
        expected: 'Message has .assistant class, cyan left border, label "CODEGHOST"'
      },
      'TC-064': {
        title: 'Empty input does not send',
        priority: 'P0',
        type: 'e2e',
        steps: ['Leave input empty', 'Click send'],
        expected: 'Nothing happens, no message added'
      },
      'TC-065': {
        title: 'Enter sends message, Shift+Enter adds newline',
        priority: 'P0',
        type: 'e2e',
        steps: ['Type text', 'Press Enter; then type text, press Shift+Enter'],
        expected: 'Enter: sends. Shift+Enter: newline inserted'
      },
      'TC-066': {
        title: 'Input disabled during streaming',
        priority: 'P0',
        type: 'e2e',
        steps: ['Send question while streaming'],
        expected: 'Input disabled, send button hidden, stop button shown'
      },
      'TC-067': {
        title: 'Stop button aborts streaming',
        priority: 'P0',
        type: 'e2e',
        steps: ['During streaming, click Stop'],
        expected: 'Streaming stops, input re-enabled'
      },
      'TC-068': {
        title: 'Clear button resets conversation',
        priority: 'P1',
        type: 'e2e',
        steps: ['Send messages', 'Click clear button'],
        expected: 'Messages cleared, welcome shown, history cleared'
      },
      'TC-069': {
        title: 'Mode buttons switch correctly',
        priority: 'P0',
        type: 'e2e',
        steps: ['Click "Talk" button', 'Click "Code" button'],
        expected: 'Active class toggles, mode changes in AI engine'
      },
      'TC-070': {
        title: 'Model dropdown populates from Ollama',
        priority: 'P1',
        type: 'e2e',
        precondition: 'Ollama running with models',
        steps: ['Launch app', 'Check model dropdown'],
        expected: 'Options match available Ollama models'
      },
      'TC-071': {
        title: 'Connection status shows green dot when connected',
        priority: 'P1',
        type: 'e2e',
        precondition: 'Ollama running',
        steps: ['Launch app', 'Wait for connection check'],
        expected: 'Green dot, text "Ollama connected"'
      },
      'TC-072': {
        title: 'Connection status shows red dot when disconnected',
        priority: 'P1',
        type: 'e2e',
        precondition: 'Ollama not running',
        steps: ['Launch app'],
        expected: 'Red pulsing dot, text "Ollama offline"'
      },
      'TC-073': {
        title: 'Textarea auto-resizes up to 120px',
        priority: 'P2',
        type: 'e2e',
        steps: ['Type multiple lines of text'],
        expected: 'Textarea grows, capped at 120px height'
      },
      'TC-074': {
        title: 'Chat auto-scrolls to latest message',
        priority: 'P1',
        type: 'e2e',
        steps: ['Send many messages to overflow'],
        expected: 'Chat scrolls to bottom automatically'
      },
      'TC-075': {
        title: 'Streaming cursor visible during response',
        priority: 'P2',
        type: 'e2e',
        steps: ['Send question', 'Observe during streaming'],
        expected: 'Blinking cyan cursor visible at end of text'
      },
      'TC-076': {
        title: 'Streaming cursor removed after response completes',
        priority: 'P2',
        type: 'e2e',
        steps: ['Wait for response to finish'],
        expected: 'No .streaming-cursor element in DOM'
      },
    },

    // ──────────────────────────────────────────────────────────
    // SUITE 5: MARKDOWN RENDERING TESTS
    // ──────────────────────────────────────────────────────────
    'S5-Markdown': {
      'TC-080': { title: 'Renders # heading as <h1>', priority: 'P1', type: 'unit' },
      'TC-081': { title: 'Renders ## heading as <h2>', priority: 'P1', type: 'unit' },
      'TC-082': { title: 'Renders ### heading as <h3>', priority: 'P1', type: 'unit' },
      'TC-083': { title: 'Renders **bold** as <strong>', priority: 'P1', type: 'unit' },
      'TC-084': { title: 'Renders *italic* as <em>', priority: 'P1', type: 'unit' },
      'TC-085': { title: 'Renders `inline code` as <code>', priority: 'P0', type: 'unit' },
      'TC-086': { title: 'Renders code blocks with language tag', priority: 'P0', type: 'unit' },
      'TC-087': { title: 'Renders code blocks without language tag', priority: 'P1', type: 'unit' },
      'TC-088': { title: 'Renders unordered lists', priority: 'P1', type: 'unit' },
      'TC-089': { title: 'Renders ordered lists', priority: 'P1', type: 'unit' },
      'TC-090': { title: 'Renders horizontal rules', priority: 'P2', type: 'unit' },
      'TC-091': { title: 'Code block has copy button', priority: 'P0', type: 'unit' },
      'TC-092': { title: 'Handles XSS in code blocks (HTML escaped)', priority: 'P0', type: 'security' },
      'TC-093': { title: 'Handles nested markdown (bold in list)', priority: 'P2', type: 'unit' },
      'TC-094': { title: 'Handles empty input gracefully', priority: 'P1', type: 'unit' },
    },

    // ──────────────────────────────────────────────────────────
    // SUITE 6: EDGE CASES & REGRESSION
    // ──────────────────────────────────────────────────────────
    'S6-EdgeCases': {
      'TC-100': {
        title: 'Rapid-fire questions do not crash',
        priority: 'P0',
        type: 'stress',
        steps: ['Send 20 questions in rapid succession'],
        expected: 'App remains responsive, only latest processes'
      },
      'TC-101': {
        title: 'Very long response renders without freezing',
        priority: 'P1',
        type: 'performance',
        steps: ['Ask for a response that generates 5000+ tokens'],
        expected: 'UI remains responsive, scrolls smoothly'
      },
      'TC-102': {
        title: 'Ollama disconnection mid-stream shows error',
        priority: 'P0',
        type: 'resilience',
        steps: ['Start question', 'Kill Ollama mid-stream'],
        expected: 'Error displayed, input re-enabled'
      },
      'TC-103': {
        title: 'App handles Ollama restart gracefully',
        priority: 'P1',
        type: 'resilience',
        steps: ['Stop Ollama', 'Restart Ollama', 'Wait for reconnection'],
        expected: 'Status dot turns green after periodic check'
      },
      'TC-104': {
        title: 'Window drag works from header',
        priority: 'P1',
        type: 'e2e',
        steps: ['Click and drag the drag handle'],
        expected: 'Window moves with cursor'
      },
      'TC-105': {
        title: 'Only one instance can run (single lock)',
        priority: 'P1',
        type: 'e2e',
        steps: ['Launch app twice'],
        expected: 'Second instance quits immediately'
      },
      'TC-106': {
        title: 'Special characters in question handled',
        priority: 'P1',
        type: 'unit',
        steps: ['Send question with <script>, &, ", \''],
        expected: 'Properly escaped, no XSS'
      },
      'TC-107': {
        title: 'Unicode/emoji in messages render correctly',
        priority: 'P2',
        type: 'unit',
        steps: ['Send message with 🎉 emoji and CJK characters'],
        expected: 'Rendered correctly without corruption'
      },
    }
  }
};
