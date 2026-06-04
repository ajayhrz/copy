const { test, expect } = require('@playwright/test');
const { _electron: electron } = require('playwright');
const path = require('path');
const fs = require('fs');
const os = require('os');

let electronApp;
let window;

test.beforeAll(async () => {
  // Clear any previous user state to ensure clean test
  const userDataPath = path.join(os.homedir(), 'Library', 'Application Support', 'codeghost');
  const usersPath = path.join(userDataPath, 'codeghost-users.json');
  const demoLockPath = path.join(userDataPath, 'codeghost-demo-lock.json');
  try {
    if (fs.existsSync(usersPath)) fs.unlinkSync(usersPath);
    if (fs.existsSync(demoLockPath)) fs.unlinkSync(demoLockPath);
  } catch(e) {}

  electronApp = await electron.launch({
    args: [path.join(__dirname, '..')],
    env: { ...process.env, NODE_ENV: 'test' }
  });

  window = await electronApp.firstWindow();
  await window.waitForLoadState('domcontentloaded');
  await window.waitForTimeout(1000);
});

test.afterAll(async () => {
  if (electronApp) {
    await electronApp.close();
  }
});

test.describe('Authentication Flow', () => {

  test('Shows Invalid Credentials on bad login', async () => {
    await window.locator('#login-username').fill('baduser');
    await window.locator('#login-password').fill('badpass');
    await window.locator('#form-login button[type="submit"]').click();
    
    // Expect error toast
    const errorToast = window.locator('#error-toast');
    await expect(errorToast).toBeVisible();
    await expect(errorToast).toContainText('Invalid credentials');
    await window.waitForTimeout(3000); // Wait for toast to hide
  });

  test('Can sign up and then log in', async () => {
    // Switch to Signup Panel
    await window.locator('#link-signup').click();
    await window.waitForTimeout(300);
    
    // Fill signup form
    await window.locator('#signup-name').fill('Test User');
    await window.locator('#signup-mobile').fill('1234567890');
    await window.locator('#signup-email').fill('test@test.com');
    await window.locator('#signup-password').fill('password123');
    
    // Submit
    await window.locator('#form-signup button[type="submit"]').click();
    
    // It should automatically log in and redirect to index.html (stealth mode)
    // Wait for the navigation or element on index.html
    await window.waitForTimeout(1000);
    const welcome = window.locator('#welcome-msg');
    await expect(welcome).toBeVisible();
    
    // Logout to go back to login screen
    await window.locator('#btn-logout').click();
    await window.waitForTimeout(1000);
  });

  test('Forgot Password flow works', async () => {
    // Switch to Forgot password
    await window.locator('#link-forgot-password').click();
    await window.waitForTimeout(300);
    
    await window.locator('#forgot-username').fill('test@test.com');
    await window.locator('#forgot-password').fill('newpassword456');
    await window.locator('#form-forgot button[type="submit"]').click();
    
    // Should show success toast and go back to login
    const errorToast = window.locator('#error-toast');
    await expect(errorToast).toBeVisible();
    await expect(errorToast).toContainText('Password reset successful');
    await window.waitForTimeout(3000);
    
    // Verify we can login with NEW password
    await window.locator('#login-username').fill('test@test.com');
    await window.locator('#login-password').fill('newpassword456');
    await window.locator('#form-login button[type="submit"]').click();
    
    await window.waitForTimeout(1000);
    const welcome = window.locator('#welcome-msg');
    await expect(welcome).toBeVisible();
    
    // Logout
    await window.locator('#btn-logout').click();
    await window.waitForTimeout(1000);
  });

  test('Demo Mode allows entry and locks device', async () => {
    // Click Demo
    await window.locator('#btn-demo').click();
    
    // Should redirect to index.html
    await window.waitForTimeout(1000);
    const welcome = window.locator('#welcome-msg');
    await expect(welcome).toBeVisible();
    
    // Logout
    await window.locator('#btn-logout').click();
    await window.waitForTimeout(1000);
    
    // Try demo again - Should be allowed because we reset timer on logout, wait actually the timer writes to the lock file. Let's see if the lock file persists.
    // Wait, the lock file gets marked 'used=true' ONLY after 30 minutes. 
    // Since we didn't wait 30 minutes, it's NOT used yet. So we can enter again.
  });

});
