/**
 * Shared admin auth client (server-backed HttpOnly session cookie).
 * Passwords are never stored or checked in browser JavaScript.
 */
const ADMIN_AUTH = (() => {
  const AUTH_BASE = '/api/admin';
  let cachedSession = { authenticated: false, configured: true };

  async function checkSession() {
    try {
      const res = await fetch(AUTH_BASE + '/session', {
        cache: 'no-store',
        credentials: 'same-origin'
      });
      if (!res.ok) return { authenticated: false, configured: false };
      const data = await res.json().catch(() => ({}));
      cachedSession = {
        authenticated: Boolean(data.authenticated),
        configured: data.configured !== false
      };
      return cachedSession;
    } catch (_err) {
      return { authenticated: false, configured: false };
    }
  }

  function isLoggedIn() {
    return cachedSession.authenticated === true;
  }

  async function login(password) {
    try {
      const res = await fetch(AUTH_BASE + '/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ password: String(password || '') })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        cachedSession = { authenticated: true, configured: true };
        return { ok: true };
      }
      if (res.status === 503) {
        return { ok: false, reason: 'not_configured', error: data.error };
      }
      if (res.status === 429) {
        return { ok: false, reason: 'rate_limited', error: data.error };
      }
      return { ok: false, reason: 'invalid', error: data.error };
    } catch (_err) {
      return { ok: false, reason: 'network', error: 'Unable to reach server. Please try again.' };
    }
  }

  async function logout() {
    cachedSession = { authenticated: false, configured: true };
    try {
      await fetch(AUTH_BASE + '/logout', {
        method: 'POST',
        credentials: 'same-origin'
      });
    } catch (_err) {
      /* ignore network errors on logout */
    }
  }

  function requireAuth() {
    // Primary enforcement is server-side (admin.html & /api/*).
    // This verifies the session in the background as a client-side safety net.
    checkSession().then((session) => {
      if (!session.authenticated) {
        const next = encodeURIComponent(window.location.pathname.split('/').pop() || 'admin.html');
        window.location.replace('/hashdecode?next=' + next);
      }
    });
    return true;
  }

  return {
    checkSession,
    isLoggedIn,
    login,
    logout,
    requireAuth
  };
})();

window.ADMIN_AUTH = ADMIN_AUTH;
