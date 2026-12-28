/**
 * Admin login page behavior (server-side verified auth)
 */
(() => {
  const form = document.getElementById('login-form');
  const passwordEl = document.getElementById('admin-password');
  const statusEl = document.getElementById('login-status');
  const toggleBtn = document.getElementById('toggle-password');
  const submitBtn = form ? form.querySelector('button[type="submit"]') : null;
  const yearEl = document.getElementById('year');

  function setStatus(message, type) {
    if (!statusEl) return;
    statusEl.textContent = message || '';
    statusEl.className = 'admin-status' + (type ? ' ' + type : '');
  }

  function getNextPage() {
    const params = new URLSearchParams(window.location.search);
    const next = params.get('next');
    if (next && /^[a-zA-Z0-9._-]+\.html$/.test(next)) return next;
    return 'admin.html';
  }

  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  ADMIN_AUTH.checkSession().then((session) => {
    if (session.authenticated) {
      window.location.replace(getNextPage());
      return;
    }
    if (!session.configured) {
      setStatus('Admin password is not configured yet. Set ADMIN_PASSWORD in .env and restart the server.', 'error');
    }
  });

  if (toggleBtn && passwordEl) {
    toggleBtn.addEventListener('click', () => {
      const isHidden = passwordEl.type === 'password';
      passwordEl.type = isHidden ? 'text' : 'password';
      toggleBtn.textContent = isHidden ? 'Hide' : 'Show';
      toggleBtn.setAttribute('aria-pressed', String(isHidden));
      toggleBtn.setAttribute('aria-label', isHidden ? 'Hide password' : 'Show password');
      passwordEl.focus();
    });
  }

  if (form && passwordEl) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      setStatus('', '');

      const password = passwordEl.value;
      if (!password) {
        setStatus('Please enter the admin password.', 'error');
        passwordEl.focus();
        return;
      }

      if (submitBtn) submitBtn.disabled = true;
      passwordEl.disabled = true;
      setStatus('Verifying...', '');

      const result = await ADMIN_AUTH.login(password);

      if (submitBtn) submitBtn.disabled = false;
      passwordEl.disabled = false;

      if (result.ok) {
        setStatus('Login successful. Redirecting...', 'success');
        window.location.href = getNextPage();
        return;
      }

      setStatus(result.error || 'Incorrect password. Please try again.', 'error');
      passwordEl.focus();
      passwordEl.select();
    });
  }
})();
