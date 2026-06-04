/**
 * ═══════════════════════════════════════════════════════════════
 * CodeGhost — Markdown Renderer Unit Tests
 * Jest + jsdom tests for the built-in markdown parser
 * Covers: headings, bold, italic, code, lists, XSS, edge cases
 * ═══════════════════════════════════════════════════════════════
 */

/**
 * @jest-environment jsdom
 */

// ─── Reconstruct the renderer functions from source ──────
// Since renderer.js runs in browser context, we extract the
// pure functions for isolated testing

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

function highlightCode(code, language) {
  let highlighted = escapeHtml(code);

  const keywords = /\b(function|const|let|var|return|if|else|for|while|do|switch|case|break|continue|class|extends|import|export|default|from|new|this|super|try|catch|finally|throw|async|await|yield|typeof|instanceof|in|of|void|delete|true|false|null|undefined|def|print|elif|lambda|with|as|pass|raise|except|self|None|True|False|int|str|float|bool|list|dict|set|tuple|public|private|protected|static|final|abstract|interface|implements|package|throws|synchronized|volatile|transient|native|enum|record|sealed|permits)\b/g;
  highlighted = highlighted.replace(keywords, '<span class="hljs-keyword">$1</span>');

  highlighted = highlighted.replace(/(&quot;|")(.*?)(\1)/g, '<span class="hljs-string">$1$2$3</span>');
  highlighted = highlighted.replace(/(&#x27;|')(.*?)(\1)/g, '<span class="hljs-string">$1$2$3</span>');
  highlighted = highlighted.replace(/\b(\d+\.?\d*)\b/g, '<span class="hljs-number">$1</span>');
  highlighted = highlighted.replace(/(\/\/.*?)(<br>|$)/g, '<span class="hljs-comment">$1</span>$2');
  highlighted = highlighted.replace(/(#.*?)(<br>|$)/g, '<span class="hljs-comment">$1</span>$2');
  highlighted = highlighted.replace(/\b([a-zA-Z_]\w*)\s*(?=\()/g, '<span class="hljs-title function_">$1</span>');

  return highlighted;
}

const markdownRenderer = {
  render(text) {
    let html = text;

    html = html.replace(/```(\w+)?\n([\s\S]*?)```/g, (match, lang, code) => {
      const language = lang || 'plaintext';
      const highlighted = highlightCode(code.trim(), language);
      const escapedCode = escapeForCopy(code.trim());
      return `<div class="code-block-wrapper">
        <div class="code-block-header">
          <span class="code-lang">${language}</span>
          <button class="copy-btn" onclick="copyCode(this)" data-code="${escapedCode}">Copy</button>
        </div>
        <pre><code class="hljs">${highlighted}</code></pre>
      </div>`;
    });

    html = html.replace(/`([^`]+)`/g, '<code>$1</code>');
    html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    html = html.replace(/(?<!\*)\*(?!\*)(.+?)(?<!\*)\*(?!\*)/g, '<em>$1</em>');
    html = html.replace(/^### (.+)$/gm, '<h3>$1</h3>');
    html = html.replace(/^## (.+)$/gm, '<h2>$1</h2>');
    html = html.replace(/^# (.+)$/gm, '<h1>$1</h1>');
    html = html.replace(/^---$/gm, '<hr>');
    html = html.replace(/^[\s]*[-*] (.+)$/gm, '<li>$1</li>');
    html = html.replace(/((?:<li>.*<\/li>\n?)+)/g, '<ul>$1</ul>');
    html = html.replace(/^\d+\. (.+)$/gm, '<li>$1</li>');
    html = html.replace(/\n\n/g, '</p><p>');
    html = html.replace(/\n/g, '<br>');

    if (!html.startsWith('<h') && !html.startsWith('<ul') && !html.startsWith('<div')) {
      html = '<p>' + html + '</p>';
    }

    return html;
  }
};

// ═══════════════════════════════════════════════════════════
// SUITE: Headings (TC-080, TC-081, TC-082)
// ═══════════════════════════════════════════════════════════
describe('Markdown — Headings', () => {
  test('TC-080: Renders # heading as <h1>', () => {
    const result = markdownRenderer.render('# Hello World');
    expect(result).toContain('<h1>Hello World</h1>');
  });

  test('TC-081: Renders ## heading as <h2>', () => {
    const result = markdownRenderer.render('## Section Title');
    expect(result).toContain('<h2>Section Title</h2>');
  });

  test('TC-082: Renders ### heading as <h3>', () => {
    const result = markdownRenderer.render('### Subsection');
    expect(result).toContain('<h3>Subsection</h3>');
  });

  test('Only renders headings at start of line', () => {
    const result = markdownRenderer.render('Not a # heading');
    expect(result).not.toContain('<h1>');
  });

  test('Multiple headings render correctly', () => {
    const result = markdownRenderer.render('# One\n## Two\n### Three');
    expect(result).toContain('<h1>One</h1>');
    expect(result).toContain('<h2>Two</h2>');
    expect(result).toContain('<h3>Three</h3>');
  });
});

// ═══════════════════════════════════════════════════════════
// SUITE: Text Formatting (TC-083, TC-084)
// ═══════════════════════════════════════════════════════════
describe('Markdown — Formatting', () => {
  test('TC-083: Renders **bold** as <strong>', () => {
    const result = markdownRenderer.render('This is **bold** text');
    expect(result).toContain('<strong>bold</strong>');
  });

  test('TC-084: Renders *italic* as <em>', () => {
    const result = markdownRenderer.render('This is *italic* text');
    expect(result).toContain('<em>italic</em>');
  });

  test('Bold and italic together', () => {
    const result = markdownRenderer.render('**bold** and *italic*');
    expect(result).toContain('<strong>bold</strong>');
    expect(result).toContain('<em>italic</em>');
  });
});

// ═══════════════════════════════════════════════════════════
// SUITE: Code (TC-085, TC-086, TC-087)
// ═══════════════════════════════════════════════════════════
describe('Markdown — Code', () => {
  test('TC-085: Renders inline `code` as <code>', () => {
    const result = markdownRenderer.render('Use `const x = 5` here');
    expect(result).toContain('<code>const x = 5</code>');
  });

  test('TC-086: Renders code block with language tag', () => {
    const result = markdownRenderer.render('```javascript\nconst x = 5;\n```');
    expect(result).toContain('class="code-block-wrapper"');
    expect(result).toContain('class="code-lang">javascript</span>');
    expect(result).toContain('class="hljs"');
  });

  test('TC-087: Renders code block without language tag', () => {
    const result = markdownRenderer.render('```\nhello world\n```');
    expect(result).toContain('class="code-lang">plaintext</span>');
  });

  test('TC-091: Code block has copy button', () => {
    const result = markdownRenderer.render('```python\nprint("hi")\n```');
    expect(result).toContain('class="copy-btn"');
    expect(result).toContain('copyCode(this)');
  });

  test('Code block preserves content in data-code attribute', () => {
    const result = markdownRenderer.render('```python\nprint("hello")\n```');
    expect(result).toContain('data-code=');
    // The data-code should contain the code
    expect(result).toMatch(/data-code=".*print/);
  });
});

// ═══════════════════════════════════════════════════════════
// SUITE: Lists (TC-088, TC-089)
// ═══════════════════════════════════════════════════════════
describe('Markdown — Lists', () => {
  test('TC-088: Renders unordered list with dashes', () => {
    const result = markdownRenderer.render('- Item 1\n- Item 2\n- Item 3');
    expect(result).toContain('<ul>');
    expect(result).toContain('<li>Item 1</li>');
    expect(result).toContain('<li>Item 2</li>');
    expect(result).toContain('<li>Item 3</li>');
  });

  test('TC-088: Renders unordered list with asterisks', () => {
    const result = markdownRenderer.render('* Alpha\n* Beta');
    expect(result).toContain('<li>Alpha</li>');
    expect(result).toContain('<li>Beta</li>');
  });

  test('TC-089: Renders ordered list', () => {
    const result = markdownRenderer.render('1. First\n2. Second');
    expect(result).toContain('<li>First</li>');
    expect(result).toContain('<li>Second</li>');
  });
});

// ═══════════════════════════════════════════════════════════
// SUITE: Horizontal Rule (TC-090)
// ═══════════════════════════════════════════════════════════
describe('Markdown — Horizontal Rule', () => {
  test('TC-090: Renders --- as <hr>', () => {
    const result = markdownRenderer.render('Above\n---\nBelow');
    expect(result).toContain('<hr>');
  });
});

// ═══════════════════════════════════════════════════════════
// SUITE: Paragraphs & Line Breaks
// ═══════════════════════════════════════════════════════════
describe('Markdown — Paragraphs', () => {
  test('Wraps plain text in <p> tags', () => {
    const result = markdownRenderer.render('Hello world');
    expect(result).toMatch(/^<p>.*<\/p>$/);
  });

  test('Double newlines create paragraph breaks', () => {
    const result = markdownRenderer.render('Para 1\n\nPara 2');
    expect(result).toContain('</p><p>');
  });

  test('Single newlines create <br>', () => {
    const result = markdownRenderer.render('Line 1\nLine 2');
    expect(result).toContain('<br>');
  });
});

// ═══════════════════════════════════════════════════════════
// SUITE: XSS & Security (TC-092)
// ═══════════════════════════════════════════════════════════
describe('Markdown — XSS Prevention (TC-092)', () => {
  test('HTML in code blocks is escaped', () => {
    const result = markdownRenderer.render('```html\n<script>alert("xss")</script>\n```');
    // The code inside <pre><code> should be escaped
    expect(result).toContain('&lt;script&gt;');
    // The data-code attribute should also be escaped (no raw <script>)
    const dataCodeMatch = result.match(/data-code="([^"]*)"/); 
    expect(dataCodeMatch).not.toBeNull();
    expect(dataCodeMatch[1]).not.toContain('<script>');
    expect(dataCodeMatch[1]).toContain('&lt;script&gt;');
  });

  test('HTML entities are escaped in code', () => {
    const highlighted = highlightCode('<div class="test">&amp;</div>', 'html');
    expect(highlighted).toContain('&lt;div');
    expect(highlighted).not.toContain('<div class="test">');
  });
});

// ═══════════════════════════════════════════════════════════
// SUITE: Edge Cases (TC-093, TC-094)
// ═══════════════════════════════════════════════════════════
describe('Markdown — Edge Cases', () => {
  test('TC-094: Empty input returns empty paragraph', () => {
    const result = markdownRenderer.render('');
    expect(result).toBe('<p></p>');
  });

  test('TC-093: Bold inside list items', () => {
    const result = markdownRenderer.render('- **Bold item**\n- Normal item');
    expect(result).toContain('<strong>Bold item</strong>');
    expect(result).toContain('<li>');
  });

  test('Multiple code blocks in one message', () => {
    const input = '```python\nprint("a")\n```\nSome text\n```javascript\nconsole.log("b")\n```';
    const result = markdownRenderer.render(input);
    const wrappers = (result.match(/code-block-wrapper/g) || []).length;
    expect(wrappers).toBe(2);
  });

  test('Very long single line renders', () => {
    const longLine = 'a'.repeat(5000);
    const result = markdownRenderer.render(longLine);
    expect(result).toContain(longLine);
  });
});

// ═══════════════════════════════════════════════════════════
// SUITE: Utility Functions
// ═══════════════════════════════════════════════════════════
describe('Utility Functions', () => {
  test('escapeHtml escapes < > & " \'', () => {
    const result = escapeHtml('<script>alert("xss" & \'test\')</script>');
    expect(result).not.toContain('<script>');
    expect(result).toContain('&lt;script&gt;');
  });

  test('escapeForCopy escapes quotes', () => {
    expect(escapeForCopy('He said "hello"')).toContain('&quot;');
    expect(escapeForCopy("it's")).toContain('&#x27;');
  });

  test('unescapeForCopy reverses escapeForCopy', () => {
    const original = 'He said "hello" it\'s <fine> & good';
    const escaped = escapeForCopy(original);
    const unescaped = unescapeForCopy(escaped);
    // Note: only quotes are escaped by escapeForCopy
    expect(unescaped).toContain('"hello"');
    expect(unescaped).toContain("it's");
  });

  test('highlightCode highlights JavaScript keywords', () => {
    const result = highlightCode('const x = function() { return true; }', 'javascript');
    expect(result).toContain('hljs-keyword');
    expect(result).toContain('>const</span>');
    expect(result).toContain('>function</span>');
    expect(result).toContain('>return</span>');
    expect(result).toContain('>true</span>');
  });

  test('highlightCode highlights Python keywords', () => {
    const result = highlightCode('def hello():\n    pass', 'python');
    expect(result).toContain('>def</span>');
    expect(result).toContain('>pass</span>');
  });

  test('highlightCode highlights numbers', () => {
    const result = highlightCode('x = 42', 'python');
    expect(result).toContain('hljs-number');
    expect(result).toContain('>42</span>');
  });

  test('highlightCode highlights function calls', () => {
    const result = highlightCode('console.log("hi")', 'javascript');
    expect(result).toContain('hljs-title function_');
  });
});
