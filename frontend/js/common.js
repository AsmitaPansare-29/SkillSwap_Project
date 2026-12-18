/**
 * js/common.js
 * Renders the shared navbar (with unread notification badge) and wires up
 * the logout button. Included on every authenticated page.
 */
function renderNavbar(activePage) {
  const user = Auth.getUser();
  const navEl = document.getElementById('navbar');
  if (!navEl) return;

  const isAdmin = user && user.role === 'admin';

  const studentLinks = `
    <a href="dashboard.html" class="${activePage === 'dashboard' ? 'active' : ''}">Dashboard</a>
    <a href="find-partners.html" class="${activePage === 'find-partners' ? 'active' : ''}">Find Partners</a>
    <a href="requests.html" class="${activePage === 'requests' ? 'active' : ''}">Requests</a>
    <a href="connections.html" class="${activePage === 'connections' ? 'active' : ''}">Connections</a>
    <a href="sessions.html" class="${activePage === 'sessions' ? 'active' : ''}">Sessions</a>
    <a href="profile.html" class="${activePage === 'profile' ? 'active' : ''}">My Profile</a>
    <a href="notifications.html" class="nav-icon-btn ${activePage === 'notifications' ? 'active' : ''}">
      🔔 <span id="notif-badge" class="badge-dot" style="display:none;">0</span>
    </a>
  `;

  const adminLinks = `
    <a href="admin.html" class="${activePage === 'admin' ? 'active' : ''}">Admin Dashboard</a>
  `;

  navEl.innerHTML = `
    <div class="container">
      <a class="brand" href="${isAdmin ? 'admin.html' : 'dashboard.html'}">🔄 SkillSwap</a>
      <div class="nav-links">
        ${isAdmin ? adminLinks : studentLinks}
        <a href="#" id="logout-link">Logout</a>
      </div>
    </div>
  `;

  document.getElementById('logout-link').addEventListener('click', (e) => {
    e.preventDefault();
    Auth.logout();
  });

  if (!isAdmin) loadNotifBadge();
}

async function loadNotifBadge() {
  try {
    const res = await Api.get('/notifications');
    const unread = res.data.filter((n) => !n.is_read).length;
    const badge = document.getElementById('notif-badge');
    if (badge && unread > 0) {
      badge.style.display = 'flex';
      badge.textContent = unread > 9 ? '9+' : unread;
    }
  } catch (err) {
    // Notification badge is a nice-to-have; fail silently if backend is unreachable.
  }
}

function badgeClassFor(status) {
  return `badge badge-${String(status || '').toLowerCase()}`;
}
