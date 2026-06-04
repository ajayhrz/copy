document.addEventListener('DOMContentLoaded', () => {
  // Elements
  const panelLogin = document.getElementById('panel-login');
  const panelSignup = document.getElementById('panel-signup');
  const panelForgot = document.getElementById('panel-forgot');
  
  const linkSignup = document.getElementById('link-signup');
  const linkForgot = document.getElementById('link-forgot-password');
  const linkBackLogin1 = document.getElementById('link-back-login1');
  const linkBackLogin2 = document.getElementById('link-back-login2');
  const btnDemo = document.getElementById('btn-demo');
  const btnGoogle = document.getElementById('btn-google');
  
  const formLogin = document.getElementById('form-login');
  const formSignup = document.getElementById('form-signup');
  const formForgot = document.getElementById('form-forgot');
  
  const signupResume = document.getElementById('signup-resume');
  const uploadText = document.getElementById('upload-text');
  const signupName = document.getElementById('signup-name');
  const signupMobile = document.getElementById('signup-mobile');
  const signupEmail = document.getElementById('signup-email');
  
  const errorToast = document.getElementById('error-toast');
  let toastTimeout;

  // Panel Switching Logic
  function showPanel(panel) {
    [panelLogin, panelSignup, panelForgot].forEach(p => p.classList.remove('active'));
    panel.classList.add('active');
  }

  linkSignup.addEventListener('click', (e) => {
    e.preventDefault();
    showPanel(panelSignup);
  });

  linkForgot.addEventListener('click', (e) => {
    e.preventDefault();
    showPanel(panelForgot);
  });

  [linkBackLogin1, linkBackLogin2].forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      showPanel(panelLogin);
    });
  });

  // Helper to show errors
  function showError(msg) {
    errorToast.textContent = msg;
    errorToast.classList.remove('hidden');
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => {
      errorToast.classList.add('hidden');
    }, 3000);
  }

  // Resume Upload
  let currentParsedResumeText = '';
  const handleFileUpload = async (file) => {
    if (file) {
      const originalText = uploadText.innerHTML;
      uploadText.innerHTML = '<span class="loading-spinner"></span> Extracting details...';
      try {
        const arrayBuffer = await file.arrayBuffer();
        const data = await window.codeghost.parseResume(file.name, arrayBuffer);
        currentParsedResumeText = data.fullText || '';
        
        // Populate the form fields with extracted data
        if (data.name) signupName.value = data.name;
        if (data.mobile) signupMobile.value = data.mobile;
        if (data.email) signupEmail.value = data.email;
        
        uploadText.innerHTML = `Loaded: ${file.name}<br><small style="color:var(--success)">Data extracted successfully!</small>`;
      } catch (err) {
        showError('Failed to parse resume');
        uploadText.innerHTML = originalText;
      }
    }
  };

  signupResume.addEventListener('change', (e) => {
    if (e.target.files.length > 0) {
      handleFileUpload(e.target.files[0]);
    } else {
      uploadText.textContent = 'Upload Resume (PDF/DOCX)';
    }
  });

  // Submit Login
  formLogin.addEventListener('submit', async (e) => {
    e.preventDefault();
    const username = document.getElementById('login-username').value;
    const password = document.getElementById('login-password').value;
    
    try {
      const res = await window.codeghost.authLogin(username, password);
      if (!res.success) {
        showError(res.message || "Invalid credentials");
      } else {
        localStorage.removeItem('cg-ui-history');
        localStorage.setItem('cg-username', res.name || username);
      }
      // If success, main process will handle window transition
    } catch (err) {
      showError(err.message);
    }
  });

  // Submit Signup
  formSignup.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = signupName.value;
    const mobile = signupMobile.value;
    const email = signupEmail.value;
    const password = document.getElementById('signup-password').value;
    
    try {
      const res = await window.codeghost.authSignup(name, mobile, email, password, currentParsedResumeText);
      if (res.success) {
        // Clear the signup form fields
        signupName.value = '';
        signupMobile.value = '';
        signupEmail.value = '';
        document.getElementById('signup-password').value = '';
        uploadText.textContent = 'Upload Resume (PDF/DOCX)';
        currentParsedResumeText = '';
        
        // Show the login panel
        showPanel(panelLogin);
        
        // Show a success message
        showError("Account created successfully! Please login.");
        errorToast.style.background = "#2ea043"; // Make it green for success
      } else {
        showError(res.message || "Signup failed");
      }
    } catch (err) {
      showError(err.message);
    }
  });

  // Submit Forgot Password
  formForgot.addEventListener('submit', async (e) => {
    e.preventDefault();
    const username = document.getElementById('forgot-username').value;
    const password = document.getElementById('forgot-password').value;
    
    try {
      const res = await window.codeghost.authResetPassword(username, password);
      if (res.success) {
        showPanel(panelLogin);
        showError("Password reset successful. Please login.");
        errorToast.style.background = "#2ea043"; // Make it green for success
      } else {
        showError(res.message || "Reset failed");
      }
    } catch (err) {
      showError(err.message);
    }
  });

  // Demo Button
  btnDemo.addEventListener('click', async () => {
    try {
      const res = await window.codeghost.authDemo();
      if (!res.success) {
        showError(res.message || "Demo mode unavailable");
      } else {
        localStorage.removeItem('cg-ui-history');
        localStorage.setItem('cg-username', res.name || 'Demo User');
      }
    } catch (err) {
      showError(err.message);
    }
  });

  // Google Login Button
  if (btnGoogle) {
    btnGoogle.addEventListener('click', async () => {
      const originalText = btnGoogle.innerHTML;
      btnGoogle.innerHTML = 'Waiting for Google...';
      btnGoogle.disabled = true;
      try {
        const res = await window.codeghost.authGoogle();
        if (res.success) {
          localStorage.removeItem('cg-ui-history');
          localStorage.setItem('cg-username', res.name || 'Google User');
        } else {
          showError(res.message || "Google Login failed");
          btnGoogle.innerHTML = originalText;
          btnGoogle.disabled = false;
        }
      } catch (err) {
        showError(err.message);
        btnGoogle.innerHTML = originalText;
        btnGoogle.disabled = false;
      }
    });
  }
});
