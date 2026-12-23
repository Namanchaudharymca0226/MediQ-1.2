/* Shared browser-side authentication and route protection for MediQ. */
(function (global) {
  const SESSION_KEY = 'mq_session';
  const REDIRECT_KEY = 'mq_auth_redirect';
  const routes = {
    'book-appointment': 'book-appointment.html',
    history: 'history.html',
    'my-token': 'my-token.html',
    settings: 'settings.html',
    dashboard: 'dashboard.html',
    'doctor-dashboard': 'doctor-dashboard.html'
  };

  function getSession() {
    try {
      const stored = sessionStorage.getItem(SESSION_KEY) || localStorage.getItem(SESSION_KEY);
      const session = stored ? JSON.parse(stored) : null;
      return session && session.name ? session : null;
    } catch (error) {
      console.error('Unable to read the MediQ session.', error);
      return null;
    }
  }

  function isLoggedIn() {
    return Boolean(getSession());
  }

  function getRouteKey(target) {
    const rawTarget = String(target || '');
    if (Object.prototype.hasOwnProperty.call(routes, rawTarget)) return rawTarget;
    const file = rawTarget.split(/[?#]/, 1)[0].split(/[\\/]/).pop().toLowerCase();
    return Object.keys(routes).find(key => routes[key] === file) || '';
  }

  function requireAuth(redirectTarget) {
    if (isLoggedIn()) return true;

    const route = getRouteKey(redirectTarget || window.location.pathname);
    if (!route) return false;

    sessionStorage.setItem(REDIRECT_KEY, route);
    const doctorQuery = route === 'doctor-dashboard' ? '&role=doctor' : '';
    window.location.replace(`login.html?redirect=${encodeURIComponent(route)}${doctorQuery}`);
    return false;
  }

  function resolveDestination(role) {
    const params = new URLSearchParams(window.location.search);
    const route = getRouteKey(params.get('redirect'));
    sessionStorage.removeItem(REDIRECT_KEY);

    if (role === 'doctor') {
      return route === 'settings' || route === 'my-token'
        ? routes[route]
        : routes['doctor-dashboard'];
    }
    return route && route !== 'doctor-dashboard' ? routes[route] : routes.dashboard;
  }

  function login(user) {
    const session = { ...user };
    const serialized = JSON.stringify(session);
    sessionStorage.setItem(SESSION_KEY, serialized);
    localStorage.setItem(SESSION_KEY, serialized);
    return resolveDestination(session.role);
  }

  async function logout() {
    sessionStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(SESSION_KEY);
    sessionStorage.removeItem(REDIRECT_KEY);
    try {
      await global.MediQFirebase?.signOut();
    } catch (error) {
      console.error('Unable to sign out of Firebase.', error);
    }
  }

  function guardCurrentPage() {
    const file = (window.location.pathname.split('/').pop() || 'index.html').toLowerCase();
    const route = getRouteKey(file);
    if (route && !requireAuth(route)) return false;

    const session = getSession();
    if (file === 'index.html' && session && session.role === 'patient') {
      window.location.replace('dashboard.html');
      return false;
    }
    if (file === 'doctor-dashboard.html' && session?.role !== 'doctor') {
      window.location.replace('dashboard.html');
      return false;
    }
    if (file === 'dashboard.html' && session?.role === 'doctor') {
      window.location.replace('doctor-dashboard.html');
      return false;
    }
    if (file === 'book-appointment.html' && session?.role === 'doctor') {
      window.location.replace('doctor-dashboard.html');
      return false;
    }
    if (file === 'history.html' && session?.role !== 'patient') {
      window.location.replace(session?.role === 'doctor' ? 'doctor-dashboard.html' : 'login.html');
      return false;
    }
    return true;
  }

  function protectLinks() {
    document.addEventListener('click', event => {
      const link = event.target.closest('a[href]');
      if (!link || isLoggedIn()) return;

      const route = getRouteKey(link.getAttribute('href'));
      if (!route) return;

      event.preventDefault();
      requireAuth(route);
    });
  }

  global.MediQAuth = { getSession, isLoggedIn, requireAuth, login, logout, guardCurrentPage };
  document.body?.classList.toggle('authenticated', isLoggedIn());
  document.body?.classList.toggle('auth-page', /(?:login|register|forgot-password)\.html$/i.test(window.location.pathname));
  document.body?.classList.toggle('login-page', /login\.html$/i.test(window.location.pathname));
  document.body?.classList.toggle('doctor-login', new URLSearchParams(window.location.search).get('role') === 'doctor');
  document.addEventListener('DOMContentLoaded', () => {
    if (guardCurrentPage()) protectLinks();
  });
})(window);
