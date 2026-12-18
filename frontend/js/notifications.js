/**
 * js/notifications.js
 * Lists in-app notifications and lets the user mark them as read.
 */
const NOTIF_ICONS = {
  new_request: '📩',
  request_accepted: '✅',
  request_rejected: '❌',
  new_connection: '🤝',
  new_session: '📅',
  waitlist_available: '🎉',
};

(async function () {
  Auth.requireAuth();

  const user = Auth.getUser();
  if (user && user.role === 'admin') {
    window.location.href = 'admin.html';
    return;
  }

  renderNavbar('notifications');
  await loadNotifications();

  document.getElementById('mark-all-btn').addEventListener('click', markAllRead);
})();

async function loadNotifications() {
  const el = document.getElementById('notifications-container');
  el.innerHTML = '<div class="spinner"></div>';

  try {
    const res = await Api.get('/notifications');
    if (res.data.length === 0) {
      el.innerHTML = `
        <div class="state-box card">
          <div class="state-icon">🔔</div>
          <h3>No notifications yet</h3>
          <p>You'll see updates here about requests, connections, and sessions.</p>
        </div>`;
      return;
    }
    el.innerHTML = res.data.map(renderNotification).join('');

   
  } catch (err) {
    el.innerHTML = `<div class="state-box card"><h3>Something went wrong</h3><p>${escapeHtml(err.message)}</p></div>`;
  }
}



function renderNotification(n) {
  const icon = NOTIF_ICONS[n.type] || '🔔';
  const isUnread = !Number(n.is_read);

  return `
    <div
      class="card mb-8"
      onclick="markNotificationRead(${n.id}, this)"
      style="
        cursor:${isUnread ? 'pointer' : 'default'};
        ${isUnread ? 'border-left:3px solid var(--primary);' : ''}
      "
    >
      <div class="flex gap-12" style="align-items:flex-start;">
        <span style="font-size:1.3rem;">${icon}</span>

        <div style="flex:1;">
          <div class="text-sm">${escapeHtml(n.message)}</div>

          <div class="text-muted text-sm mt-8">
            ${formatDate(n.created_at)}
          </div>

          <div class="text-sm mt-8" style="
            color:${isUnread ? 'var(--primary)' : 'var(--text-muted)'};
            font-weight:600;
          ">
            ${isUnread ? '● Unread' : '✓ Read'}
          </div>
        </div>
      </div>
    </div>`;
}


async function markNotificationRead(id, element) {
  try {
    await Api.put(`/notifications/${id}/read`);
    await loadNotifications();
  } catch (err) {
    showToast(err.message, 'error');
  }
}


async function markAllRead() {
  try {
    await Api.put('/notifications/read-all');
    showToast('All caught up!', 'success');
    await loadNotifications();
  } catch (err) {
    showToast(err.message, 'error');
  }
}
