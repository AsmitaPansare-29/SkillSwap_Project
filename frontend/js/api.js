/**
 * js/api.js
 * Thin wrapper around fetch() for talking to the Express backend.
 * Stores the JWT in localStorage and attaches it to every request.
 */
const API_BASE = 'http://localhost:5000/api';

const Auth = {
  getToken() { return localStorage.getItem('skillswap_token'); },
  setToken(t) { localStorage.setItem('skillswap_token', t); },
  getUser() {
    const raw = localStorage.getItem('skillswap_user');
    return raw ? JSON.parse(raw) : null;
  },
  setUser(u) { localStorage.setItem('skillswap_user', JSON.stringify(u)); },
  logout() {
    localStorage.removeItem('skillswap_token');
    localStorage.removeItem('skillswap_user');
    window.location.href = 'login.html';
  },
  isLoggedIn() { return !!this.getToken(); },
  requireAuth() {
    if (!this.isLoggedIn()) window.location.href = 'login.html';
  },
  requireAdmin() {
    const user = this.getUser();
    if (!this.isLoggedIn() || !user || user.role !== 'admin') {
      window.location.href = 'dashboard.html';
    }
  },
};

async function apiRequest(method, path, body) {
  const headers = { 'Content-Type': 'application/json' };
  const token = Auth.getToken();
  if (token) headers['Authorization'] = `Bearer ${token}`;

  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (err) {
    throw new Error('Could not reach the server. Is the backend running?');
  }

  let data;
  try {
    data = await response.json();
  } catch (err) {
    throw new Error('Unexpected server response');
  }

  if (response.status === 401 && path !== '/auth/login') {
    Auth.logout();
    return;
  }

  if (!data.success) {
    throw new Error(data.message || 'Something went wrong');
  }

  return data;
}

const Api = {
  get: (path) => apiRequest('GET', path),
  post: (path, body) => apiRequest('POST', path, body),
  put: (path, body) => apiRequest('PUT', path, body),
  del: (path) => apiRequest('DELETE', path),
};

// ---------- Toasts ----------
function showToast(message, type = 'info') {
  let container = document.querySelector('.toast-container');
  if (!container) {
    container = document.createElement('div');
    container.className = 'toast-container';
    document.body.appendChild(container);
  }
  const toast = document.createElement('div');
  toast.className = `toast ${type === 'error' ? 'toast-error' : type === 'success' ? 'toast-success' : ''}`;
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => toast.remove(), 3500);
}

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

function scoreClass(score) {
  if (score >= 70) return 'score-high';
  if (score >= 40) return 'score-mid';
  return 'score-low';
}
