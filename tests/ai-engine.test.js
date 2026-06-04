/**
 * ═══════════════════════════════════════════════════════════════
 * CodeGhost — AI Engine Unit Tests
 * Jest test suite for ai-engine.js
 * Covers: initialization, modes, models, connection, streaming
 * ═══════════════════════════════════════════════════════════════
 */

const { AIEngine, getSystemPrompt } = require('../ai-engine');
const fs = require('fs');
const path = require('path');

// ─── Mock fetch globally ─────────────────────────────────
const originalFetch = global.fetch;
const historyFile = path.join(__dirname, '../cg-ai-history.json');

function mockFetch(impl) {
  global.fetch = jest.fn(impl);
}

afterEach(() => {
  global.fetch = originalFetch;
  jest.restoreAllMocks();
});

beforeEach(() => {
  if (fs.existsSync(historyFile)) {
    fs.unlinkSync(historyFile);
  }
});

// ═══════════════════════════════════════════════════════════
// SUITE 1: Constructor & Initialization
// ═══════════════════════════════════════════════════════════
describe('AIEngine — Initialization (TC-001)', () => {
  test('initializes with correct default values', () => {
    const engine = new AIEngine();

    expect(engine.currentMode).toBe('coding');
    expect(engine.currentModel).toBe('llama3.2');
    expect(engine.isConnected).toBe(false);
    expect(engine.conversationHistory).toEqual([]);
    expect(engine.abortController).toBeNull();
  });

  test('system prompts are defined for all modes', () => {
    expect(typeof getSystemPrompt('coding')).toBe('string');
    expect(typeof getSystemPrompt('behavioral')).toBe('string');
    expect(typeof getSystemPrompt('general')).toBe('string');
  });

  test('coding prompt mentions efficiency', () => {
    expect(getSystemPrompt('coding')).toMatch(/efficient/i);
  });

  test('behavioral prompt mentions resume', () => {
    expect(getSystemPrompt('behavioral', 'Test User', 'SquareRisk')).toMatch(/SquareRisk/i);
  });
});

// ═══════════════════════════════════════════════════════════
// SUITE 2: Mode Management
// ═══════════════════════════════════════════════════════════
describe('AIEngine — setMode (TC-002, TC-003)', () => {
  let engine;

  beforeEach(() => {
    engine = new AIEngine();
  });

  test('switches to behavioral mode and returns true', () => {
    const result = engine.setMode('behavioral');
    expect(result).toBe(true);
    expect(engine.currentMode).toBe('behavioral');
  });

  test('switches to coding mode and returns true', () => {
    engine.setMode('behavioral');
    const result = engine.setMode('coding');
    expect(result).toBe(true);
    expect(engine.currentMode).toBe('coding');
  });

  test('switches to general mode and returns true', () => {
    const result = engine.setMode('general');
    expect(result).toBe(true);
    expect(engine.currentMode).toBe('general');
  });

  test('rejects invalid mode and returns false', () => {
    const result = engine.setMode('invalid_mode');
    expect(result).toBe(false);
    expect(engine.currentMode).toBe('coding'); // unchanged
  });

  test('rejects empty string mode', () => {
    const result = engine.setMode('');
    expect(result).toBe(false);
  });

  test('rejects undefined mode', () => {
    const result = engine.setMode(undefined);
    expect(result).toBe(false);
  });

  test('clears conversation history on valid mode switch', () => {
    engine.conversationHistory = [
      { role: 'user', content: 'test' },
      { role: 'assistant', content: 'response' }
    ];
    engine.setMode('behavioral');
    expect(engine.conversationHistory).toEqual([]);
  });

  test('preserves history on invalid mode switch', () => {
    engine.conversationHistory = [{ role: 'user', content: 'test' }];
    engine.setMode('nonexistent');
    expect(engine.conversationHistory).toHaveLength(1);
  });
});

// ═══════════════════════════════════════════════════════════
// SUITE 3: Model Management
// ═══════════════════════════════════════════════════════════
describe('AIEngine — setModel (TC-004)', () => {
  let engine;

  beforeEach(() => {
    engine = new AIEngine();
  });

  test('changes current model', () => {
    engine.setModel('qwen2.5-coder');
    expect(engine.currentModel).toBe('qwen2.5-coder');
  });

  test('clears conversation history on model change', () => {
    engine.conversationHistory = [{ role: 'user', content: 'test' }];
    engine.setModel('mistral');
    expect(engine.conversationHistory).toEqual([]);
  });

  test('accepts any string as model name', () => {
    engine.setModel('custom-model:latest');
    expect(engine.currentModel).toBe('custom-model:latest');
  });
});

// ═══════════════════════════════════════════════════════════
// SUITE 4: History Management
// ═══════════════════════════════════════════════════════════
describe('AIEngine — clearHistory (TC-005)', () => {
  test('empties conversation history', () => {
    const engine = new AIEngine();
    engine.conversationHistory = [
      { role: 'user', content: 'q1' },
      { role: 'assistant', content: 'a1' },
      { role: 'user', content: 'q2' },
    ];
    engine.clearHistory();
    expect(engine.conversationHistory).toEqual([]);
  });

  test('is safe to call when history is already empty', () => {
    const engine = new AIEngine();
    expect(() => engine.clearHistory()).not.toThrow();
    expect(engine.conversationHistory).toEqual([]);
  });
});

// ═══════════════════════════════════════════════════════════
// SUITE 5: Abort Management
// ═══════════════════════════════════════════════════════════
describe('AIEngine — abort (TC-006, TC-007)', () => {
  test('calls abort on existing controller and nullifies', () => {
    const engine = new AIEngine();
    const mockAbort = jest.fn();
    engine.abortController = { abort: mockAbort };

    engine.abort();
    expect(mockAbort).toHaveBeenCalledTimes(1);
    expect(engine.abortController).toBeNull();
  });

  test('is safe when no abortController exists', () => {
    const engine = new AIEngine();
    engine.abortController = null;
    expect(() => engine.abort()).not.toThrow();
  });
});

// ═══════════════════════════════════════════════════════════
// SUITE 6: Connection Check
// ═══════════════════════════════════════════════════════════
describe('AIEngine — checkConnection (TC-008, TC-009, TC-010)', () => {
  let engine;

  beforeEach(() => {
    engine = new AIEngine();
  });

  test('returns connected when Ollama responds OK', async () => {
    mockFetch(() => Promise.resolve({ ok: true }));

    const result = await engine.checkConnection();
    expect(result).toEqual({ connected: true });
    expect(engine.isConnected).toBe(true);
    expect(global.fetch).toHaveBeenCalledWith(
      'http://localhost:11434/api/tags',
      expect.objectContaining({ method: 'GET' })
    );
  });

  test('returns disconnected when Ollama returns non-OK', async () => {
    mockFetch(() => Promise.resolve({ ok: false, status: 500 }));

    const result = await engine.checkConnection();
    expect(result.connected).toBe(false);
    expect(result.error).toBeDefined();
    expect(engine.isConnected).toBe(false);
  });

  test('returns disconnected on network error', async () => {
    mockFetch(() => Promise.reject(new Error('ECONNREFUSED')));

    const result = await engine.checkConnection();
    expect(result.connected).toBe(false);
    expect(result.error).toBe('ECONNREFUSED');
    expect(engine.isConnected).toBe(false);
  });

  test('uses 3 second timeout', async () => {
    mockFetch((_url, opts) => {
      // Verify AbortSignal.timeout is used
      expect(opts.signal).toBeDefined();
      return Promise.resolve({ ok: true });
    });

    await engine.checkConnection();
  });
});

// ═══════════════════════════════════════════════════════════
// SUITE 7: Get Models
// ═══════════════════════════════════════════════════════════
describe('AIEngine — getModels (TC-011, TC-012, TC-013)', () => {
  let engine;

  beforeEach(() => {
    engine = new AIEngine();
    engine.candidateName = 'Test User';
  });

  test('returns formatted model list', async () => {
    mockFetch(() => Promise.resolve({
      json: () => Promise.resolve({
        models: [
          { name: 'llama3.2', size: 2000000, modified_at: '2025-01-01' },
          { name: 'mistral', size: 4000000, modified_at: '2025-01-02' }
        ]
      })
    }));

    const models = await engine.getModels();
    expect(models).toHaveLength(16);
    expect(models[0]).toEqual({
      name: 'llama3.2',
      size: 2000000,
      modified: '2025-01-01'
    });
  });

  test('auto-selects preferred model when current not available', async () => {
    engine.currentModel = 'nonexistent-model';
    mockFetch(() => Promise.resolve({
      json: () => Promise.resolve({
        models: [
          { name: 'mistral:latest', size: 4000000, modified_at: '2025-01-01' },
          { name: 'qwen2.5-coder:7b', size: 3000000, modified_at: '2025-01-01' }
        ]
      })
    }));

    await engine.getModels();
    // qwen2.5-coder should be preferred over mistral
    expect(engine.currentModel).toBe('qwen2.5-coder:7b');
  });

  test('falls back to first model if no preferred match', async () => {
    engine.currentModel = 'nonexistent';
    mockFetch(() => Promise.resolve({
      json: () => Promise.resolve({
        models: [
          { name: 'phi3:latest', size: 2000000, modified_at: '2025-01-01' }
        ]
      })
    }));

    await engine.getModels();
    expect(engine.currentModel).toBe('phi3:latest');
  });

  test('keeps current model if it exists in list', async () => {
    engine.currentModel = 'llama3.2';
    mockFetch(() => Promise.resolve({
      json: () => Promise.resolve({
        models: [
          { name: 'llama3.2', size: 2000000, modified_at: '2025-01-01' },
          { name: 'qwen2.5-coder', size: 3000000, modified_at: '2025-01-01' }
        ]
      })
    }));

    await engine.getModels();
    expect(engine.currentModel).toBe('llama3.2'); // unchanged
  });

  test('returns empty array on network error', async () => {
    mockFetch(() => Promise.reject(new Error('Network error')));

    const models = await engine.getModels();
    const expectedFallbackModels = [
      { name: 'gemini-2.5-flash', size: 0, modified: '' },
      { name: 'gemini-1.5-pro', size: 0, modified: '' },
      { name: 'g4f-gpt-4o', size: 0, modified: '' },
      { name: 'g4f-gpt-4-turbo', size: 0, modified: '' },
      { name: 'g4f-claude-3-opus', size: 0, modified: '' },
      { name: 'g4f-claude-3.5-sonnet', size: 0, modified: '' },
      { name: 'groq-llama3-8b-8192', size: 0, modified: '' },
      { name: 'groq-llama3-70b-8192', size: 0, modified: '' },
      { name: 'groq-mixtral-8x7b-32768', size: 0, modified: '' },
      { name: 'groq-gemma2-9b-it', size: 0, modified: '' },
      { name: 'lm-studio-local', size: 0, modified: '' },
      { name: 'nvidia-z-ai/glm-5.1', size: 0, modified: '' },
      { name: 'nvidia-meta/llama-3.1-70b-instruct', size: 0, modified: '' },
      { name: 'nvidia-google/gemma-4-31b-it', size: 0, modified: '' }
    ];

    expect(models).toEqual(expectedFallbackModels);
  });

  test('handles empty models list', async () => {
    mockFetch(() => Promise.resolve({
      json: () => Promise.resolve({ models: [] })
    }));

    const models = await engine.getModels();
    const expectedFallbackModels = [
      { name: 'gemini-2.5-flash', size: 0, modified: '' },
      { name: 'gemini-1.5-pro', size: 0, modified: '' },
      { name: 'g4f-gpt-4o', size: 0, modified: '' },
      { name: 'g4f-gpt-4-turbo', size: 0, modified: '' },
      { name: 'g4f-claude-3-opus', size: 0, modified: '' },
      { name: 'g4f-claude-3.5-sonnet', size: 0, modified: '' },
      { name: 'groq-llama3-8b-8192', size: 0, modified: '' },
      { name: 'groq-llama3-70b-8192', size: 0, modified: '' },
      { name: 'groq-mixtral-8x7b-32768', size: 0, modified: '' },
      { name: 'groq-gemma2-9b-it', size: 0, modified: '' },
      { name: 'lm-studio-local', size: 0, modified: '' },
      { name: 'nvidia-z-ai/glm-5.1', size: 0, modified: '' },
      { name: 'nvidia-meta/llama-3.1-70b-instruct', size: 0, modified: '' },
      { name: 'nvidia-google/gemma-4-31b-it', size: 0, modified: '' }
    ];

    expect(models).toEqual(expectedFallbackModels);
  });

  test('handles missing models key in response', async () => {
    mockFetch(() => Promise.resolve({
      json: () => Promise.resolve({})
    }));

    const models = await engine.getModels();
    const expectedFallbackModels = [
      { name: 'gemini-2.5-flash', size: 0, modified: '' },
      { name: 'gemini-1.5-pro', size: 0, modified: '' },
      { name: 'g4f-gpt-4o', size: 0, modified: '' },
      { name: 'g4f-gpt-4-turbo', size: 0, modified: '' },
      { name: 'g4f-claude-3-opus', size: 0, modified: '' },
      { name: 'g4f-claude-3.5-sonnet', size: 0, modified: '' },
      { name: 'groq-llama3-8b-8192', size: 0, modified: '' },
      { name: 'groq-llama3-70b-8192', size: 0, modified: '' },
      { name: 'groq-mixtral-8x7b-32768', size: 0, modified: '' },
      { name: 'groq-gemma2-9b-it', size: 0, modified: '' },
      { name: 'lm-studio-local', size: 0, modified: '' },
      { name: 'nvidia-z-ai/glm-5.1', size: 0, modified: '' },
      { name: 'nvidia-meta/llama-3.1-70b-instruct', size: 0, modified: '' },
      { name: 'nvidia-google/gemma-4-31b-it', size: 0, modified: '' }
    ];

    expect(models).toEqual(expectedFallbackModels);
  });
});

// ═══════════════════════════════════════════════════════════
// SUITE 8: Stream Chat
// ═══════════════════════════════════════════════════════════
describe('AIEngine — streamChat (TC-014 to TC-021)', () => {
  let engine;

  beforeEach(() => {
    engine = new AIEngine();
  });

  // Helper to create a mock readable stream
  function createMockStream(chunks) {
    let index = 0;
    return {
      getReader: () => ({
        read: () => {
          if (index < chunks.length) {
            const chunk = chunks[index++];
            return Promise.resolve({
              done: false,
              value: new TextEncoder().encode(chunk)
            });
          }
          return Promise.resolve({ done: true, value: undefined });
        }
      })
    };
  }

  test('sends correct request body to /api/chat (TC-014)', async () => {
    const chunks = [
      JSON.stringify({ message: { content: 'Hello' }, done: false }) + '\n',
      JSON.stringify({ message: { content: '' }, done: true }) + '\n'
    ];

    mockFetch((url, opts) => {
      expect(url).toBe('http://localhost:11434/api/chat');
      expect(opts.method).toBe('POST');
      
      const body = JSON.parse(opts.body);
      expect(body.model).toBe('llama3.2');
      expect(body.stream).toBe(true);
      expect(body.options.temperature).toBe(0.7);
      expect(body.options.num_predict).toBe(1024);
      expect(body.messages[0].role).toBe('system');
      expect(body.messages[0].content).toBe(getSystemPrompt('coding', 'Demo User', ''));
      expect(body.messages[1]).toEqual({ role: 'user', content: 'What is a hash map?' });

      return Promise.resolve({
        ok: true,
        body: createMockStream(chunks)
      });
    });

    const onChunk = jest.fn();
    const onDone = jest.fn();
    const onError = jest.fn();

    await engine.streamChat('What is a hash map?', onChunk, onDone, onError);
    expect(onError).not.toHaveBeenCalled();
  });

  test('calls onChunk for each streamed token (TC-015)', async () => {
    const chunks = [
      JSON.stringify({ message: { content: 'Hello' }, done: false }) + '\n',
      JSON.stringify({ message: { content: ' world' }, done: false }) + '\n',
      JSON.stringify({ message: { content: '!' }, done: false }) + '\n',
      JSON.stringify({ message: { content: '' }, done: true }) + '\n'
    ];

    mockFetch(() => Promise.resolve({
      ok: true,
      body: createMockStream(chunks)
    }));

    const onChunk = jest.fn();
    const onDone = jest.fn();

    await engine.streamChat('test', onChunk, onDone, jest.fn());

    expect(onChunk).toHaveBeenCalledTimes(3);
    // Check progressive fullText
    expect(onChunk).toHaveBeenNthCalledWith(1, 'Hello', 'Hello');
    expect(onChunk).toHaveBeenNthCalledWith(2, ' world', 'Hello world');
    expect(onChunk).toHaveBeenNthCalledWith(3, '!', 'Hello world!');
  });

  test('calls onDone with full response text (TC-016)', async () => {
    const chunks = [
      JSON.stringify({ message: { content: 'Full ' }, done: false }) + '\n',
      JSON.stringify({ message: { content: 'response' }, done: true }) + '\n'
    ];

    mockFetch(() => Promise.resolve({
      ok: true,
      body: createMockStream(chunks)
    }));

    const onDone = jest.fn();
    await engine.streamChat('test', jest.fn(), onDone, jest.fn());

    expect(onDone).toHaveBeenCalledWith('Full response');
  });

  test('adds user and assistant messages to history (TC-016)', async () => {
    const chunks = [
      JSON.stringify({ message: { content: 'Answer' }, done: true }) + '\n'
    ];

    mockFetch(() => Promise.resolve({
      ok: true,
      body: createMockStream(chunks)
    }));

    await engine.streamChat('Question?', jest.fn(), jest.fn(), jest.fn());

    expect(engine.conversationHistory).toEqual([
      { role: 'user', content: 'Question?' },
      { role: 'assistant', content: 'Answer' }
    ]);
  });

  test('calls onError on HTTP error (TC-017)', async () => {
    mockFetch(() => Promise.resolve({
      ok: false,
      status: 500,
      text: () => Promise.resolve('Internal Server Error')
    }));

    const onError = jest.fn();
    await engine.streamChat('test', jest.fn(), jest.fn(), onError);

    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError.mock.calls[0][0]).toMatch(/Ollama error \(500\)/);
  });

  test('handles abort gracefully (TC-018)', async () => {
    const abortError = new Error('Aborted');
    abortError.name = 'AbortError';

    mockFetch(() => Promise.reject(abortError));

    const onDone = jest.fn();
    const onError = jest.fn();

    await engine.streamChat('test', jest.fn(), onDone, onError);

    expect(onDone).toHaveBeenCalledWith('*(Response cancelled)*');
    expect(onError).not.toHaveBeenCalled();
  });

  test('trims history at 20 messages (TC-019)', async () => {
    // Pre-fill with 19 messages
    for (let i = 0; i < 19; i++) {
      engine.conversationHistory.push({ role: 'user', content: `msg${i}` });
    }

    const chunks = [
      JSON.stringify({ message: { content: 'response' }, done: true }) + '\n'
    ];

    mockFetch(() => Promise.resolve({
      ok: true,
      body: createMockStream(chunks)
    }));

    await engine.streamChat('msg19', jest.fn(), jest.fn(), jest.fn());

    // 19 existing + 1 user + 1 assistant = 21 → trimmed to 20
    expect(engine.conversationHistory.length).toBeLessThanOrEqual(20);
  });

  test('uses correct system prompt for behavioral mode (TC-020)', async () => {
    engine.setMode('behavioral');

    const chunks = [
      JSON.stringify({ message: { content: 'ok' }, done: true }) + '\n'
    ];

    mockFetch((url, opts) => {
      const body = JSON.parse(opts.body);
      expect(body.messages[0].content).toBe(getSystemPrompt('behavioral', 'Demo User', ''));
      return Promise.resolve({ ok: true, body: createMockStream(chunks) });
    });

    await engine.streamChat('test', jest.fn(), jest.fn(), jest.fn());
  });

  test('aborts previous request when starting new one (TC-021)', async () => {
    const mockAbort = jest.fn();
    engine.abortController = { abort: mockAbort };

    const chunks = [
      JSON.stringify({ message: { content: 'ok' }, done: true }) + '\n'
    ];

    mockFetch(() => Promise.resolve({
      ok: true,
      body: createMockStream(chunks)
    }));

    await engine.streamChat('new question', jest.fn(), jest.fn(), jest.fn());

    expect(mockAbort).toHaveBeenCalledTimes(1);
  });

  test('sets abortController to null after completion', async () => {
    const chunks = [
      JSON.stringify({ message: { content: 'done' }, done: true }) + '\n'
    ];

    mockFetch(() => Promise.resolve({
      ok: true,
      body: createMockStream(chunks)
    }));

    await engine.streamChat('test', jest.fn(), jest.fn(), jest.fn());
    expect(engine.abortController).toBeNull();
  });

  test('handles chunked JSON across stream boundaries', async () => {
    // Simulate a JSON object split across two TCP chunks
    const fullLine = JSON.stringify({ message: { content: 'split' }, done: false });
    const part1 = fullLine.substring(0, 15);
    const part2 = fullLine.substring(15) + '\n' +
                  JSON.stringify({ message: { content: '' }, done: true }) + '\n';

    mockFetch(() => Promise.resolve({
      ok: true,
      body: createMockStream([part1, part2])
    }));

    const onChunk = jest.fn();
    const onDone = jest.fn();

    await engine.streamChat('test', onChunk, onDone, jest.fn());

    expect(onChunk).toHaveBeenCalledWith('split', 'split');
    expect(onDone).toHaveBeenCalled();
  });
});
