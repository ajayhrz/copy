/**
 * AI Engine — Ollama Integration for CodeGhost
 * Handles local LLM communication with streaming support
 */

const { app } = require('electron');
const fs = require('fs');
const path = require('path');

const OLLAMA_BASE = 'http://localhost:11434';

function getSystemPrompt(mode, candidateName, candidateResume) {
  let userInfo = '';
  if (candidateName && candidateName !== 'Demo User') {
    userInfo = `Candidate Name: ${candidateName}\n`;
    if (candidateResume) {
      userInfo += `Resume Details:\n${candidateResume}\n`;
    }
    userInfo += `\nCRITICAL INSTRUCTION: You are helping ${candidateName} pass a live technical interview. When answering questions, provide SHORT, PUNCHY, and CONFIDENT answers that they can read out loud verbatim. Draw upon their resume experience if applicable.\n`;
  } else {
    userInfo = `CRITICAL INSTRUCTION: You are helping a candidate pass a live technical interview. Provide SHORT, PUNCHY, and CONFIDENT answers that they can read out loud verbatim.\n`;
  }

  if (mode === 'coding') {
    return userInfo + `\nYou are an elite coding interview assistant. Your job is to help the candidate succeed.
Rules:
- Provide clear, efficient, and correct solutions
- Keep explanations concise but thorough
- Format code in proper markdown code blocks`;
  } else if (mode === 'behavioral') {
    return userInfo + `\nYou are an expert interview coach specializing in behavioral interviews.
Rules:
- Keep answers VERY concise (under 30 seconds when spoken)
- Use their resume exactly if provided
- Make answers sound natural, authentic, and punchy`;
  } else {
    return userInfo + `\nYou are a helpful interview assistant. Provide clear, concise, and accurate answers.
Format responses with markdown for readability. Be direct and actionable.`;
  }
}

class AIEngine {
  constructor() {
    this.conversationHistory = [];
    this.currentMode = 'coding';
    this.currentModel = 'llama3.2';
    this.isConnected = false;
    this.abortController = null;
    this.geminiApiKey = '';
    this.groqApiKey = '';
    this.nvidiaApiKey = '';
    
    this.candidateName = 'Demo User';
    this.candidateResume = '';
    
    // Load persisted history
    const userDataPath = __dirname;
    this.historyFile = path.join(userDataPath, 'cg-ai-history.json');
    this.loadHistory();
  }

  loadHistory() {
    try {
      if (fs.existsSync(this.historyFile)) {
        const data = fs.readFileSync(this.historyFile, 'utf8');
        this.conversationHistory = JSON.parse(data);
      }
    } catch (e) {
      this.conversationHistory = [];
    }
  }

  saveHistory() {
    try {
      fs.writeFileSync(this.historyFile, JSON.stringify(this.conversationHistory));
    } catch (e) {
      console.error('Failed to save AI history', e);
    }
  }

  setApiKey(key) {
    this.geminiApiKey = key;
  }

  setGroqApiKey(key) {
    this.groqApiKey = key;
  }

  setNvidiaApiKey(key) {
    this.nvidiaApiKey = key;
  }

  setCandidateInfo(name, resumeText) {
    this.candidateName = name || 'Demo User';
    this.candidateResume = resumeText || '';
    // Clear history so context resets for the new user
    this.clearHistory();
  }

  /**
   * Check if Ollama is running and accessible
   */
  async checkConnection() {
    try {
      const res = await fetch(`${OLLAMA_BASE}/api/tags`, {
        method: 'GET',
        signal: AbortSignal.timeout(3000)
      });
      if (res.ok) {
        this.isConnected = true;
        return { connected: true };
      }
      this.isConnected = false;
      return { connected: false, error: 'Ollama returned non-OK status' };
    } catch (err) {
      this.isConnected = false;
      return { connected: false, error: err.message };
    }
  }

  /**
   * Get list of available models from Ollama
   */
  async getModels() {
    try {
      const res = await fetch(`${OLLAMA_BASE}/api/tags`);
      const data = await res.json();
      const models = (data.models || []).map(m => ({
        name: m.name,
        size: m.size,
        modified: m.modified_at
      }));
      
      // Auto-select best model if current one isn't available
      if (models.length > 0) {
        const modelNames = models.map(m => m.name);
        if (!modelNames.includes(this.currentModel) && !this.currentModel.includes('gemini')) {
          // Prefer coding models, then general ones
          const preferred = ['qwen2.5-coder', 'codellama', 'deepseek-coder', 'llama3.2', 'llama3.1', 'llama3', 'mistral'];
          const found = preferred.find(p => modelNames.some(n => n.startsWith(p)));
          this.currentModel = found ? modelNames.find(n => n.startsWith(found)) : models[0].name;
        }
      }
      
      // Add Gemini models
      models.push({ name: 'gemini-2.5-flash', size: 0, modified: '' });
      models.push({ name: 'gemini-1.5-pro', size: 0, modified: '' });
      
      // Add GPT4Free models
      models.push({ name: 'g4f-gpt-4o', size: 0, modified: '' });
      models.push({ name: 'g4f-gpt-4-turbo', size: 0, modified: '' });
      models.push({ name: 'g4f-claude-3-opus', size: 0, modified: '' });
      models.push({ name: 'g4f-claude-3.5-sonnet', size: 0, modified: '' });
      
      // Add Groq models
      models.push({ name: 'groq-llama3-8b-8192', size: 0, modified: '' });
      models.push({ name: 'groq-llama3-70b-8192', size: 0, modified: '' });
      models.push({ name: 'groq-mixtral-8x7b-32768', size: 0, modified: '' });
      models.push({ name: 'groq-gemma2-9b-it', size: 0, modified: '' });
      
      // Add LM Studio (Local)
      models.push({ name: 'lm-studio-local', size: 0, modified: '' });

      // Add NVIDIA
      models.push({ name: 'nvidia-z-ai/glm-5.1', size: 0, modified: '' });
      models.push({ name: 'nvidia-meta/llama-3.1-70b-instruct', size: 0, modified: '' });
      models.push({ name: 'nvidia-google/gemma-4-31b-it', size: 0, modified: '' });

      if (this.candidateName === 'Demo User') {
        return models.filter(m => 
          m.name === 'llama:latest' || 
          m.name === 'llama3:latest' || 
          m.name === 'llama3.1:latest' || 
          m.name === 'llama3.2:latest' || 
          m.name === 'nvidia-meta/llama-3.1-70b-instruct'
        );
      }
      return models;
    } catch (err) {
      // If Ollama is offline, at least return Gemini and G4F models
      let fallbackModels = [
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

      if (this.candidateName === 'Demo User') {
        fallbackModels = fallbackModels.filter(m => 
          m.name === 'nvidia-meta/llama-3.1-70b-instruct'
        );
      }
      return fallbackModels;
    }
  }

  /**
   * Set the current mode (coding/behavioral/general)
   */
  setMode(mode) {
    if (['coding', 'behavioral', 'general'].includes(mode)) {
      this.currentMode = mode;
      // Clear conversation history on mode switch for cleaner context
      this.conversationHistory = [];
      return true;
    }
    return false;
  }

  /**
   * Set the current model
   */
  setModel(modelName) {
    this.currentModel = modelName;
    this.conversationHistory = [];
  }

  /**
   * Clear conversation history
   */
  clearHistory() {
    this.conversationHistory = [];
    this.saveHistory();
  }

  /**
   * Abort current streaming response
   */
  abort() {
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
  }

  /**
   * Send a message and stream the response
   * @param {string} userMessage - The user's question
   * @param {function} onChunk - Callback for each streamed chunk
   * @param {function} onDone - Callback when streaming is complete
   * @param {function} onError - Callback on error
   */
  async streamChat(userMessage, onChunk, onDone, onError) {
    // Abort any existing request
    this.abort();
    this.abortController = new AbortController();

    // Add user message to history
    this.conversationHistory.push({
      role: 'user',
      content: userMessage
    });

    // Build messages array with system prompt
    const systemPrompt = getSystemPrompt(this.currentMode, this.candidateName, this.candidateResume);
    const messages = [
      { role: 'system', content: systemPrompt },
      ...this.conversationHistory
    ];
    this.saveHistory();

    if (this.currentModel === 'lm-studio-local') {
      try {
        const res = await fetch('http://localhost:1234/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            model: 'local-model', // LM Studio usually ignores this and uses the loaded model
            messages: messages,
            stream: true,
            temperature: 0.7
          }),
          signal: this.abortController.signal
        });

        if (!res.ok) {
          const errText = await res.text();
          throw new Error(`LM Studio error (${res.status}): ${errText}. Ensure LM Studio server is running on port 1234.`);
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder('utf-8');
        let fullResponse = '';
        let buffer = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop(); // Keep incomplete line

          for (const line of lines) {
            if (line.startsWith('data: ')) {
              const dataStr = line.replace('data: ', '').trim();
              if (dataStr === '[DONE]') continue;
              if (!dataStr) continue;
              
              try {
                const json = JSON.parse(dataStr);
                if (json.choices && json.choices[0].delta && json.choices[0].delta.content) {
                  const text = json.choices[0].delta.content;
                  fullResponse += text;
                  onChunk(text, fullResponse);
                }
              } catch (e) {}
            }
          }
        }

        this.conversationHistory.push({
          role: 'assistant',
          content: fullResponse
        });
        
        if (this.conversationHistory.length > 20) {
          this.conversationHistory = this.conversationHistory.slice(-20);
        }
        this.saveHistory();
        
        onDone(fullResponse);
      } catch (err) {
        if (err.name === 'AbortError') {
          onDone('*(Response cancelled)*');
          return;
        }
        onError(err.message);
      } finally {
        this.abortController = null;
      }
      return;
    }

    if (this.currentModel.startsWith('groq-')) {
      if (!this.groqApiKey) {
        onError('Groq API Key is missing. Please enter your key.');
        return;
      }

      try {
        const actualModel = this.currentModel.replace('groq-', '');
        const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${this.groqApiKey}`
          },
          body: JSON.stringify({
            model: actualModel,
            messages: messages,
            stream: true
          }),
          signal: this.abortController.signal
        });

        if (!res.ok) {
          const errText = await res.text();
          throw new Error(`Groq error (${res.status}): ${errText}`);
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder('utf-8');
        let fullResponse = '';
        let buffer = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop(); // Keep incomplete line

          for (const line of lines) {
            if (line.startsWith('data: ')) {
              const dataStr = line.replace('data: ', '').trim();
              if (dataStr === '[DONE]') continue;
              if (!dataStr) continue;
              
              try {
                const json = JSON.parse(dataStr);
                if (json.choices && json.choices[0].delta && json.choices[0].delta.content) {
                  const text = json.choices[0].delta.content;
                  fullResponse += text;
                  onChunk(text, fullResponse);
                }
              } catch (e) {}
            }
          }
        }

        this.conversationHistory.push({
          role: 'assistant',
          content: fullResponse
        });
        
        if (this.conversationHistory.length > 20) {
          this.conversationHistory = this.conversationHistory.slice(-20);
        }
        this.saveHistory();
        
        onDone(fullResponse);
      } catch (err) {
        if (err.name === 'AbortError') {
          onDone('*(Response cancelled)*');
          return;
        }
        onError(err.message);
      } finally {
        this.abortController = null;
      }
      return;
    }

    if (this.currentModel.startsWith('nvidia-')) {
      if (!this.nvidiaApiKey) {
        onError('NVIDIA API Key is missing. Please enter your key.');
        return;
      }

      try {
        const actualModel = this.currentModel.replace('nvidia-', '');
        
        const payload = {
          model: actualModel,
          messages: messages,
          temperature: 1,
          top_p: 1,
          max_tokens: 16384,
          stream: true
        };

        if (actualModel.includes('gemma')) {
          payload.chat_template_kwargs = { enable_thinking: true };
        }

        const res = await fetch('https://integrate.api.nvidia.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${this.nvidiaApiKey}`,
            'Accept': 'text/event-stream'
          },
          body: JSON.stringify(payload),
          signal: this.abortController.signal
        });

        if (!res.ok) {
          const errText = await res.text();
          throw new Error(`NVIDIA error (${res.status}): ${errText}`);
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder('utf-8');
        let fullResponse = '';
        let buffer = '';

        let hasStartedThinking = false;
        let isThinking = false;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop(); // Keep incomplete line

          for (const line of lines) {
            const trimmedLine = line.trim();
            if (trimmedLine.startsWith('data:')) {
              const dataStr = trimmedLine.substring(5).trim();
              if (dataStr === '[DONE]') continue;
              if (!dataStr) continue;
              
              try {
                const json = JSON.parse(dataStr);
                if (json.choices && json.choices.length > 0 && json.choices[0].delta) {
                  const delta = json.choices[0].delta;
                  
                  // Handle reasoning content (e.g. from Gemma 4)
                  if (delta.reasoning_content) {
                    if (!hasStartedThinking) {
                      const startThink = '> **Thinking Process:**\n> ';
                      fullResponse += startThink;
                      onChunk(startThink, fullResponse);
                      hasStartedThinking = true;
                      isThinking = true;
                    }
                    const cleanReasoning = delta.reasoning_content.replace(/\n/g, '\n> ');
                    fullResponse += cleanReasoning;
                    onChunk(cleanReasoning, fullResponse);
                  }

                  // Handle normal content
                  if (delta.content !== undefined && delta.content !== null && delta.content !== '') {
                    if (isThinking) {
                      const endThink = '\n\n';
                      fullResponse += endThink;
                      onChunk(endThink, fullResponse);
                      isThinking = false;
                    }
                    const text = delta.content;
                    fullResponse += text;
                    onChunk(text, fullResponse);
                  }
                }
              } catch (e) {
                // Ignore JSON parse errors for incomplete chunks
              }
            }
          }
        }

        this.conversationHistory.push({
          role: 'assistant',
          content: fullResponse
        });
        
        if (this.conversationHistory.length > 20) {
          this.conversationHistory = this.conversationHistory.slice(-20);
        }
        this.saveHistory();
        
        onDone(fullResponse);
      } catch (err) {
        if (err.name === 'AbortError') {
          onDone('*(Response cancelled)*');
          return;
        }
        onError(err.message);
      } finally {
        this.abortController = null;
      }
      return;
    }

    if (this.currentModel.includes('gemini')) {
      if (!this.geminiApiKey) {
        onError('Gemini API Key is missing. Please enter your key.');
        return;
      }
      
      try {
        const systemPrompt = getSystemPrompt(this.currentMode, this.candidateName, this.candidateResume);
        const geminiMessages = [
          { role: 'user', parts: [{ text: systemPrompt }] },
          { role: 'model', parts: [{ text: 'Understood.' }] }
        ];

        for (const msg of this.conversationHistory) {
          if (msg.role === 'system') continue;
          geminiMessages.push({
            role: msg.role === 'assistant' ? 'model' : 'user',
            parts: [{ text: msg.content }]
          });
        }

        const url = `https://generativelanguage.googleapis.com/v1beta/models/${this.currentModel}:streamGenerateContent?alt=sse&key=${this.geminiApiKey}`;

        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contents: geminiMessages }),
          signal: this.abortController.signal
        });

        if (!res.ok) {
          const errText = await res.text();
          throw new Error(`Gemini error (${res.status}): ${errText}`);
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder('utf-8');
        let fullResponse = '';
        let buffer = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop(); // Keep incomplete line

          for (const line of lines) {
            if (line.startsWith('data: ')) {
              const dataStr = line.replace('data: ', '').trim();
              if (dataStr === '[DONE]') continue;
              if (!dataStr) continue;
              
              try {
                const json = JSON.parse(dataStr);
                if (json.candidates && json.candidates[0].content && json.candidates[0].content.parts[0].text) {
                  const text = json.candidates[0].content.parts[0].text;
                  fullResponse += text;
                  onChunk(text, fullResponse);
                }
              } catch (e) {}
            }
          }
        }

        this.conversationHistory.push({
          role: 'assistant',
          content: fullResponse
        });
        
        if (this.conversationHistory.length > 20) {
          this.conversationHistory = this.conversationHistory.slice(-20);
        }
        this.saveHistory();
        
        onDone(fullResponse);
      } catch (err) {
        if (err.name === 'AbortError') {
          onDone('*(Response cancelled)*');
          return;
        }
        onError(err.message);
      } finally {
        this.abortController = null;
      }
      return;
    }

    if (this.currentModel.startsWith('g4f-')) {
      try {
        const actualModel = this.currentModel.replace('g4f-', '');
        const res = await fetch('http://localhost:1337/v1/chat/completions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: actualModel,
            messages: messages,
            stream: true
          }),
          signal: this.abortController.signal
        });

        if (!res.ok) {
          const errText = await res.text();
          throw new Error(`GPT4Free error (${res.status}): ${errText}. Make sure g4f is running on port 1337.`);
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder('utf-8');
        let fullResponse = '';
        let buffer = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop(); // Keep incomplete line

          for (const line of lines) {
            if (line.startsWith('data: ')) {
              const dataStr = line.replace('data: ', '').trim();
              if (dataStr === '[DONE]') continue;
              if (!dataStr) continue;
              
              try {
                const json = JSON.parse(dataStr);
                if (json.choices && json.choices[0].delta && json.choices[0].delta.content) {
                  const text = json.choices[0].delta.content;
                  fullResponse += text;
                  onChunk(text, fullResponse);
                }
              } catch (e) {}
            }
          }
        }

        this.conversationHistory.push({
          role: 'assistant',
          content: fullResponse
        });
        
        if (this.conversationHistory.length > 20) {
          this.conversationHistory = this.conversationHistory.slice(-20);
        }
        this.saveHistory();
        
        onDone(fullResponse);
      } catch (err) {
        if (err.name === 'AbortError') {
          onDone('*(Response cancelled)*');
          return;
        }
        onError(err.message);
      } finally {
        this.abortController = null;
      }
      return;
    }

    try {
      const res = await fetch(`${OLLAMA_BASE}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: this.currentModel,
          messages: messages,
          stream: true,
          options: {
            temperature: 0.7,
            num_predict: 1024,
            num_ctx: 4096,
            num_thread: 8
          }
        }),
        signal: this.abortController.signal
      });

      if (!res.ok) {
        const errText = await res.text();
        throw new Error(`Ollama error (${res.status}): ${errText}`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';
      let fullResponse = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop(); // Keep incomplete line

        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const json = JSON.parse(line);
            if (json.message && json.message.content) {
              fullResponse += json.message.content;
              onChunk(json.message.content, fullResponse);
            }
            if (json.done) {
              // Add assistant response to history
              this.conversationHistory.push({
                role: 'assistant',
                content: fullResponse
              });
              
              // Keep history manageable (last 10 exchanges)
              if (this.conversationHistory.length > 20) {
                this.conversationHistory = this.conversationHistory.slice(-20);
              }
              this.saveHistory();
              
              onDone(fullResponse);
            }
          } catch (e) {
            // Partial JSON, will be completed in next chunk
          }
        }
      }
    } catch (err) {
      if (err.name === 'AbortError') {
        onDone('*(Response cancelled)*');
        return;
      }
      onError(err.message);
    } finally {
      this.abortController = null;
    }
  }

  /**
   * Send an audio question and stream the response
   */
  async streamAudioChat(base64Audio, onChunk, onDone, onError) {
    this.abort();
    this.abortController = new AbortController();

    if (!this.currentModel.includes('gemini')) {
      onError('Audio input is only supported with Gemini models right now. Please switch to a Gemini model.');
      return;
    }

    if (!this.geminiApiKey) {
      onError('Gemini API Key is missing. Please enter your key.');
      return;
    }

    try {
      const systemPrompt = getSystemPrompt(this.currentMode, this.candidateName, this.candidateResume);
      const geminiMessages = [
        { role: 'user', parts: [{ text: systemPrompt }] },
        { role: 'model', parts: [{ text: 'Understood.' }] }
      ];

      for (const msg of this.conversationHistory) {
        if (msg.role === 'system') continue;
        geminiMessages.push({
          role: msg.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: msg.content }]
        });
      }

      // Add the audio message
      geminiMessages.push({
        role: 'user',
        parts: [
          { text: 'Please listen to the following audio and answer the question asked. Keep the answer concise and follow your system prompt rules.' },
          {
            inlineData: {
              mimeType: 'audio/webm',
              data: base64Audio
            }
          }
        ]
      });

      const url = `https://generativelanguage.googleapis.com/v1beta/models/${this.currentModel}:streamGenerateContent?alt=sse&key=${this.geminiApiKey}`;

      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: geminiMessages }),
        signal: this.abortController.signal
      });

      if (!res.ok) {
        const errText = await res.text();
        throw new Error(`Gemini error (${res.status}): ${errText}`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let fullResponse = '';
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop(); // Keep incomplete line

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const dataStr = line.replace('data: ', '').trim();
            if (dataStr === '[DONE]') continue;
            if (!dataStr) continue;
            
            try {
              const json = JSON.parse(dataStr);
              if (json.candidates && json.candidates[0].content && json.candidates[0].content.parts[0].text) {
                const text = json.candidates[0].content.parts[0].text;
                fullResponse += text;
                onChunk(text, fullResponse);
              }
            } catch (e) {}
          }
        }
      }

      this.conversationHistory.push({
        role: 'user',
        content: '*(Sent an audio message)*'
      });
      
      this.conversationHistory.push({
        role: 'assistant',
        content: fullResponse
      });
      
      if (this.conversationHistory.length > 20) {
        this.conversationHistory = this.conversationHistory.slice(-20);
      }
      this.saveHistory();
      
      onDone(fullResponse);
    } catch (err) {
      if (err.name === 'AbortError') {
        onDone('*(Response cancelled)*');
        return;
      }
      onError(err.message);
    } finally {
      this.abortController = null;
    }
  }

  /**
   * Send an audio snippet strictly for transcription
   * @returns {string} The transcribed text
   */
  async transcribeAudio(base64Audio) {
    if (!this.geminiApiKey) {
      throw new Error('Gemini API Key is missing. Audio transcription requires a Gemini API Key to be set.');
    }

    const messages = [
      {
        role: 'user',
        parts: [
          { text: 'Transcribe the following audio accurately into English. If the spoken language is not English, translate it to English. Return ONLY the English text, without any extra text, quotes, or conversational filler.' },
          {
            inlineData: {
              mimeType: 'audio/webm',
              data: base64Audio
            }
          }
        ]
      }
    ];

    const fallbackModels = [
      'gemini-flash-latest',
      'gemini-2.0-flash',
      'gemini-pro-latest',
      'gemini-2.5-flash-lite'
    ];

    let lastError = null;

    for (const model of fallbackModels) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${this.geminiApiKey}`;

      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contents: messages })
        });

        if (!res.ok) {
          const errText = await res.text();
          if (res.status === 503) {
            lastError = `Gemini transcription error (503): High demand for ${model}.`;
            continue; // Try the next fallback model
          }
          throw new Error(`Gemini transcription error (${res.status}): ${errText}`);
        }

        const data = await res.json();
        if (data.candidates && data.candidates[0].content && data.candidates[0].content.parts[0].text) {
          return data.candidates[0].content.parts[0].text.trim();
        }
        return '';
      } catch (err) {
        if (err.message.includes('503')) {
          lastError = err.message;
          continue; // Try the next fallback model on network/503 errors
        }
        throw err;
      }
    }

    throw new Error(lastError || 'All Gemini models are currently experiencing high demand. Please try again.');
  }

  /**
   * Send an image question and stream the response
   */
  async streamImageChat(base64Image, onChunk, onDone, onError) {
    this.abort();
    this.abortController = new AbortController();

    if (this.currentModel.startsWith('g4f-')) {
      try {
        const actualModel = this.currentModel.replace('g4f-', '');
        const systemPrompt = getSystemPrompt(this.currentMode, this.candidateName, this.candidateResume);
        
        const g4fMessages = [
          { role: 'system', content: systemPrompt },
          ...this.conversationHistory
        ];
        
        g4fMessages.push({
          role: 'user',
          content: [
            { type: 'text', text: 'Please analyze this screenshot and provide the solution or answer to the question shown. Keep the answer concise and follow your system prompt rules.' },
            { type: 'image_url', image_url: { url: `data:image/png;base64,${base64Image}` } }
          ]
        });

        const res = await fetch('http://localhost:1337/v1/chat/completions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: actualModel,
            messages: g4fMessages,
            stream: true
          }),
          signal: this.abortController.signal
        });

        if (!res.ok) {
          const errText = await res.text();
          throw new Error(`GPT4Free Image error (${res.status}): ${errText}`);
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder('utf-8');
        let fullResponse = '';
        let buffer = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop(); // Keep incomplete line

          for (const line of lines) {
            if (line.startsWith('data: ')) {
              const dataStr = line.replace('data: ', '').trim();
              if (dataStr === '[DONE]') continue;
              if (!dataStr) continue;
              
              try {
                const json = JSON.parse(dataStr);
                if (json.choices && json.choices[0].delta && json.choices[0].delta.content) {
                  const text = json.choices[0].delta.content;
                  fullResponse += text;
                  onChunk(text, fullResponse);
                }
              } catch (e) {}
            }
          }
        }

        this.conversationHistory.push({
          role: 'user',
          content: '*(Sent an image screenshot)*'
        });
        
        this.conversationHistory.push({
          role: 'assistant',
          content: fullResponse
        });
        
        if (this.conversationHistory.length > 20) {
          this.conversationHistory = this.conversationHistory.slice(-20);
        }
        this.saveHistory();
        
        onDone(fullResponse);
      } catch (err) {
        if (err.name === 'AbortError') {
          onDone('*(Response cancelled)*');
          return;
        }
        onError(err.message);
      } finally {
        this.abortController = null;
      }
      return;
    }

    if (!this.currentModel.includes('gemini')) {
      onError('Image input is currently supported with Gemini and GPT4Free models. Please switch to a compatible model.');
      return;
    }

    if (!this.geminiApiKey) {
      onError('Gemini API Key is missing. Please enter your key.');
      return;
    }

    try {
      const systemPrompt = getSystemPrompt(this.currentMode, this.candidateName, this.candidateResume);
      const geminiMessages = [
        { role: 'user', parts: [{ text: systemPrompt }] },
        { role: 'model', parts: [{ text: 'Understood.' }] }
      ];

      for (const msg of this.conversationHistory) {
        if (msg.role === 'system') continue;
        geminiMessages.push({
          role: msg.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: msg.content }]
        });
      }

      // Add the image message
      geminiMessages.push({
        role: 'user',
        parts: [
          { text: 'Please analyze this screenshot and provide the solution or answer to the question shown. Keep the answer concise and follow your system prompt rules.' },
          {
            inlineData: {
              mimeType: 'image/png',
              data: base64Image
            }
          }
        ]
      });

      const url = `https://generativelanguage.googleapis.com/v1beta/models/${this.currentModel}:streamGenerateContent?alt=sse&key=${this.geminiApiKey}`;

      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: geminiMessages }),
        signal: this.abortController.signal
      });

      if (!res.ok) {
        const errText = await res.text();
        throw new Error(`Gemini error (${res.status}): ${errText}`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let fullResponse = '';
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop(); // Keep incomplete line

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const dataStr = line.replace('data: ', '').trim();
            if (dataStr === '[DONE]') continue;
            if (!dataStr) continue;
            
            try {
              const json = JSON.parse(dataStr);
              if (json.candidates && json.candidates[0].content && json.candidates[0].content.parts[0].text) {
                const text = json.candidates[0].content.parts[0].text;
                fullResponse += text;
                onChunk(text, fullResponse);
              }
            } catch (e) {}
          }
        }
      }

      this.conversationHistory.push({
        role: 'user',
        content: '*(Sent an image screenshot)*'
      });
      
      this.conversationHistory.push({
        role: 'assistant',
        content: fullResponse
      });
      
      if (this.conversationHistory.length > 20) {
        this.conversationHistory = this.conversationHistory.slice(-20);
      }
      
      onDone(fullResponse);
    } catch (err) {
      if (err.name === 'AbortError') {
        onDone('*(Response cancelled)*');
        return;
      }
      onError(err.message);
    } finally {
      this.abortController = null;
    }
  }
}

module.exports = { AIEngine, getSystemPrompt };
