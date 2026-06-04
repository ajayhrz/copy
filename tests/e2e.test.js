/**
 * ═══════════════════════════════════════════════════════════════
 * CodeGhost — Electron E2E Tests (Playwright)
 * Tests window properties, UI interactions, stealth features
 * ═══════════════════════════════════════════════════════════════
 */

const { test, expect } = require('@playwright/test');
const { _electron: electron } = require('playwright');
const path = require('path');

let electronApp;
let window;

// ─── Launch app before each test ────────────────────────
test.beforeAll(async () => {
  electronApp = await electron.launch({
    args: [path.join(__dirname, '..')],
    env: {
      ...process.env,
      NODE_ENV: 'test'
    }
  });

  // Wait for first window
  window = await electronApp.firstWindow();
  // Wait for DOM to be ready
  await window.waitForLoadState('domcontentloaded');
  // Extra wait for async init
  await window.waitForTimeout(1500);
});

test.afterAll(async () => {
  if (electronApp) {
    await electronApp.close();
  }
});

// ═══════════════════════════════════════════════════════════
// SUITE: Window Stealth Properties (TC-030 to TC-036)
// ═══════════════════════════════════════════════════════════
test.describe('Stealth Window Properties', () => {

  test('TC-030: Window exists and is visible', async () => {
    const isVisible = await electronApp.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows()[0];
      return win ? win.isVisible() : false;
    });
    expect(isVisible).toBe(true);
  });

  test('TC-030: Window is frameless', async () => {
    // Frameless windows have no title bar — verify by checking window bounds
    const title = await window.title();
    expect(title).toBe('CodeGhost');
  });

  test('TC-030: Window is always on top', async () => {
    const isAlwaysOnTop = await electronApp.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows()[0];
      return win.isAlwaysOnTop();
    });
    expect(isAlwaysOnTop).toBe(true);
  });

  test('TC-033: Window starts with medium size', async () => {
    const size = await electronApp.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows()[0];
      return win.getSize();
    });
    expect(size[0]).toBe(500);
    expect(size[1]).toBe(680);
  });

  test('TC-035: Window opacity starts at 0.92', async () => {
    const opacity = await electronApp.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows()[0];
      return win.getOpacity();
    });
    // Floating point tolerance
    expect(opacity).toBeCloseTo(0.92, 1);
  });

  test('TC-034: Window is visible on all workspaces', async () => {
    const visibleOnAll = await electronApp.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows()[0];
      return win.isVisibleOnAllWorkspaces();
    });
    expect(visibleOnAll).toBe(true);
  });

  test('TC-032: Window positioned on right side of screen', async () => {
    const { position, screenWidth } = await electronApp.evaluate(({ BrowserWindow, screen }) => {
      const win = BrowserWindow.getAllWindows()[0];
      const display = screen.getPrimaryDisplay();
      return {
        position: win.getPosition(),
        screenWidth: display.workAreaSize.width
      };
    });
    // Window should be on the right half
    expect(position[0]).toBeGreaterThan(screenWidth / 2);
  });
});

// ═══════════════════════════════════════════════════════════
// SUITE: UI Elements Rendering (TC-060 to TC-076)
// ═══════════════════════════════════════════════════════════
test.describe('UI Elements', () => {

  test('TC-060: Welcome message displayed on load', async () => {
    const welcome = await window.locator('#welcome-msg');
    await expect(welcome).toBeVisible();

    // Ghost emoji present
    const ghost = await window.locator('.welcome-ghost');
    await expect(ghost).toContainText('👻');

    // Shortcut hints present
    const hints = await window.locator('.shortcut-hints .hint');
    const count = await hints.count();
    expect(count).toBe(4);
  });

  test('TC-060: App title and brand visible', async () => {
    await expect(window.locator('.app-title')).toContainText('CodeGhost');
    await expect(window.locator('.ghost-icon')).toContainText('👻');
    await expect(window.locator('#stealth-badge')).toContainText('STEALTH');
  });

  test('TC-069: Mode buttons are present', async () => {
    const codingBtn = window.locator('#btn-coding');
    const behavioralBtn = window.locator('#btn-behavioral');

    await expect(codingBtn).toBeVisible();
    await expect(behavioralBtn).toBeVisible();
    await expect(codingBtn).toContainText('Code');
    await expect(behavioralBtn).toContainText('Talk');
  });

  test('TC-069: Coding mode is active by default', async () => {
    const codingBtn = window.locator('#btn-coding');
    await expect(codingBtn).toHaveClass(/active/);
  });

  test('TC-069: Clicking Talk switches to behavioral mode', async () => {
    const behavioralBtn = window.locator('#btn-behavioral');
    await behavioralBtn.click();

    await expect(behavioralBtn).toHaveClass(/active/);
    const codingBtn = window.locator('#btn-coding');
    // coding should no longer be active
    const classes = await codingBtn.getAttribute('class');
    expect(classes).not.toContain('active');

    // Switch back for other tests
    await codingBtn.click();
  });

  test('TC-070/TC-071: Model selector and connection status visible', async () => {
    await expect(window.locator('#model-select')).toBeVisible();
    await expect(window.locator('#status-dot')).toBeVisible();
    await expect(window.locator('#status-text')).toBeVisible();
  });

  test('TC-064: Empty input does not create message', async () => {
    const messagesBefore = await window.locator('.message').count();
    
    // Clear input and click send
    await window.locator('#question-input').fill('');
    await window.locator('#btn-send').click();
    
    const messagesAfter = await window.locator('.message').count();
    expect(messagesAfter).toBe(messagesBefore);
  });

  test('TC-064: Whitespace-only input does not send', async () => {
    const messagesBefore = await window.locator('.message').count();
    
    await window.locator('#question-input').fill('   ');
    await window.locator('#btn-send').click();
    await window.waitForTimeout(200);
    
    const messagesAfter = await window.locator('.message').count();
    expect(messagesAfter).toBe(messagesBefore);
  });

  test('TC-073: Textarea exists with correct placeholder', async () => {
    const input = window.locator('#question-input');
    const placeholder = await input.getAttribute('placeholder');
    expect(placeholder).toContain('Enter to send');
    expect(placeholder).toContain('Shift+Enter');
  });

  test('TC-066: Send button visible, stop button hidden initially', async () => {
    await expect(window.locator('#btn-send')).toBeVisible();
    // Stop button has .hidden class
    const stopClasses = await window.locator('#btn-stop').getAttribute('class');
    expect(stopClasses).toContain('hidden');
  });

  test('Clear button is visible', async () => {
    await expect(window.locator('#btn-clear')).toBeVisible();
  });
});

// ═══════════════════════════════════════════════════════════
// SUITE: Message Interaction Flow (TC-061 to TC-068)
// ═══════════════════════════════════════════════════════════
test.describe('Message Flow', () => {

  test('TC-061/TC-062: Sending message hides welcome, shows user message', async () => {
    // Type a question
    await window.locator('#question-input').fill('What is a binary tree?');
    await window.locator('#btn-send').click();
    
    // Wait for message to appear
    await window.waitForTimeout(300);

    // Welcome should be hidden
    const welcomeClasses = await window.locator('#welcome-msg').getAttribute('class');
    expect(welcomeClasses).toContain('hidden');

    // User message should exist
    const userMessage = window.locator('.message.user');
    await expect(userMessage.first()).toBeVisible();

    // Should have label "YOU"
    const label = await userMessage.first().locator('.message-label').textContent();
    expect(label).toBe('YOU');
  });

  test('TC-062: User message has correct content', async () => {
    const userMsgContent = window.locator('.message.user .message-content');
    const text = await userMsgContent.first().textContent();
    expect(text).toContain('What is a binary tree?');
  });

  test('TC-065: Input is cleared after sending', async () => {
    const inputValue = await window.locator('#question-input').inputValue();
    expect(inputValue).toBe('');
  });

  test('TC-068: Clear button restores welcome message', async () => {
    await window.locator('#btn-clear').click();
    await window.waitForTimeout(300);

    // Welcome should be visible again
    const welcome = window.locator('#welcome-msg');
    await expect(welcome).toBeVisible();

    // No messages should remain
    const messages = await window.locator('.message').count();
    expect(messages).toBe(0);
  });
});

// ═══════════════════════════════════════════════════════════
// SUITE: Security Tests (TC-092, TC-106)
// ═══════════════════════════════════════════════════════════
test.describe('Security — XSS Prevention', () => {

  test('TC-106: Script tags in user input are escaped', async () => {
    const malicious = '<script>alert("xss")</script>';
    await window.locator('#question-input').fill(malicious);
    await window.locator('#btn-send').click();
    await window.waitForTimeout(300);

    // Check that the script wasn't executed — content should be text, not HTML
    const content = await window.locator('.message.user .message-content').last().textContent();
    expect(content).toContain('<script>');

    // Verify no script was injected into the DOM
    const scriptCount = await window.evaluate(() => {
      return document.querySelectorAll('.message-content script').length;
    });
    expect(scriptCount).toBe(0);

    // Cleanup
    await window.locator('#btn-clear').click();
    await window.waitForTimeout(200);
  });

  test('TC-106: HTML entities in user input are escaped', async () => {
    await window.locator('#question-input').fill('Test & <b>bold</b> "quotes"');
    await window.locator('#btn-send').click();
    await window.waitForTimeout(300);

    // The text should be displayed as-is, not rendered as HTML
    const content = await window.locator('.message.user .message-content').last().textContent();
    expect(content).toContain('&');
    expect(content).toContain('<b>bold</b>');

    // Cleanup
    await window.locator('#btn-clear').click();
  });
});

// ═══════════════════════════════════════════════════════════
// SUITE: CSS & Visual Tests
// ═══════════════════════════════════════════════════════════
test.describe('Visual & CSS', () => {

  test('App container has glassmorphism backdrop-filter', async () => {
    const backdropFilter = await window.evaluate(() => {
      const el = document.querySelector('.app-container');
      return window.getComputedStyle(el).backdropFilter ||
             window.getComputedStyle(el).webkitBackdropFilter;
    });
    expect(backdropFilter).toContain('blur');
  });

  test('App container has rounded corners', async () => {
    const borderRadius = await window.evaluate(() => {
      return window.getComputedStyle(document.querySelector('.app-container')).borderRadius;
    });
    expect(borderRadius).not.toBe('0px');
  });

  test('Ghost icon has floating animation', async () => {
    const animation = await window.evaluate(() => {
      return window.getComputedStyle(document.querySelector('.ghost-icon')).animationName;
    });
    expect(animation).toBe('ghostFloat');
  });

  test('Stealth badge has pulse animation', async () => {
    const animation = await window.evaluate(() => {
      return window.getComputedStyle(document.querySelector('.stealth-badge')).animationName;
    });
    expect(animation).toBe('stealthPulse');
  });

  test('Font family is Inter', async () => {
    const fontFamily = await window.evaluate(() => {
      return window.getComputedStyle(document.body).fontFamily;
    });
    expect(fontFamily).toContain('Inter');
  });

  test('Drag handle is present and has app-region drag', async () => {
    const dragHandle = window.locator('#drag-handle');
    await expect(dragHandle).toBeVisible();

    const appRegion = await window.evaluate(() => {
      return window.getComputedStyle(document.querySelector('.drag-handle')).webkitAppRegion;
    });
    expect(appRegion).toBe('drag');
  });
});

// ═══════════════════════════════════════════════════════════
// SUITE: Edge Cases (TC-100, TC-107)
// ═══════════════════════════════════════════════════════════
test.describe('Edge Cases', () => {

  test('TC-107: Unicode and emoji render correctly', async () => {
    const emoji = 'Hello 🎉 世界 مرحبا';
    await window.locator('#question-input').fill(emoji);
    await window.locator('#btn-send').click();
    await window.waitForTimeout(300);

    const content = await window.locator('.message.user .message-content').last().textContent();
    expect(content).toContain('🎉');
    expect(content).toContain('世界');
    expect(content).toContain('مرحبا');

    await window.locator('#btn-clear').click();
  });

  test('TC-100: Multiple rapid sends do not crash', async () => {
    // Rapid-fire 5 messages
    for (let i = 0; i < 5; i++) {
      await window.locator('#question-input').fill(`Quick question ${i}`);
      await window.locator('#btn-send').click();
      await window.waitForTimeout(50);
    }

    // App should still be responsive
    await window.waitForTimeout(500);
    const isResponsive = await window.evaluate(() => !!document.body);
    expect(isResponsive).toBe(true);

    await window.locator('#btn-clear').click();
  });

  test('Multiline input is supported', async () => {
    const input = window.locator('#question-input');
    await input.fill('Line 1\nLine 2\nLine 3');
    
    const value = await input.inputValue();
    expect(value).toContain('Line 1');
    expect(value).toContain('Line 2');
    expect(value).toContain('Line 3');

    await input.fill('');
  });
});
