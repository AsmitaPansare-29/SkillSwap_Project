/**
 * js/admin.js
 * Admin dashboard: platform stats, user list (with ban/unban), and
 * reported-content moderation.
 */
let adminTab = 'users';

(async function () {
  Auth.requireAuth();
  Auth.requireAdmin();
  renderNavbar('admin');

  await loadStats();
  await loadAdminData();
})();

async function loadStats() {
  const el = document.getElementById('stats-cards');
  try {
    const res = await Api.get('/admin/stats');
    const s = res.data;
    el.innerHTML = `
      <div class="stat-card"><div class="stat-value">${s.total_students}</div><div class="stat-label">Students</div></div>
      <div class="stat-card"><div class="stat-value">${s.total_skills}</div><div class="stat-label">Skills in Catalog</div></div>
      <div class="stat-card"><div class="stat-value">${s.pending_requests}</div><div class="stat-label">Pending Requests</div></div>
      <div class="stat-card"><div class="stat-value">${s.total_connections}</div><div class="stat-label">Connections</div></div>
      <div class="stat-card"><div class="stat-value">${s.completed_sessions}/${s.total_sessions}</div><div class="stat-label">Sessions Completed</div></div>
      <div class="stat-card"><div class="stat-value">${s.users_waiting_for_a_skill}</div><div class="stat-label">Users on Waitlists</div></div>
      <div class="stat-card"><div class="stat-value">${s.open_reports}</div><div class="stat-label">Open Reports</div></div>
    `;
  } catch (err) {
    el.innerHTML = `<div class="card">Could not load stats: ${escapeHtml(err.message)}</div>`;
  }
}

function switchAdminTab(tab) {
  adminTab = tab;
  document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  loadAdminData();
}

async function loadAdminData() {
  const el = document.getElementById('admin-container');
  el.innerHTML = '<div class="spinner"></div>';

  try {
    if (adminTab === 'users') {
      const res = await Api.get('/admin/users');
      el.innerHTML = res.data.length === 0
        ? `<div class="state-box card"><h3>No users</h3></div>`
        : `<div class="card"><table>
            <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Rating</th><th>Status</th><th></th></tr></thead>
            <tbody>${res.data.map(renderUserRow).join('')}</tbody>
          </table></div>`;
    } else {
      const res = await Api.get('/admin/reports');
      el.innerHTML = res.data.length === 0
        ? `<div class="state-box card"><h3>No reports</h3><p>Nothing has been flagged.</p></div>`
        : res.data.map(renderReportCard).join('');
    }
  } catch (err) {
    el.innerHTML = `<div class="state-box card"><h3>Something went wrong</h3><p>${escapeHtml(err.message)}</p></div>`;
  }
}

function renderUserRow(u) {
  return `
    <tr>
      <td>${escapeHtml(u.name)}</td>
      <td>${escapeHtml(u.email)}</td>
      <td>${u.role}</td>
      <td>${u.rating_count > 0 ? `⭐ ${u.rating_avg}` : '–'}</td>
      <td><span class="badge ${u.is_banned ? 'badge-rejected' : 'badge-active'}">${u.is_banned ? 'Banned' : 'Active'}</span></td>
      <td>${u.role !== 'admin' ? `<button class="btn btn-sm ${u.is_banned ? 'btn-success' : 'btn-danger'}" onclick="toggleBan(${u.id}, ${u.is_banned})">${u.is_banned ? 'Unban' : 'Ban'}</button>` : ''}</td>
    </tr>`;
}

async function toggleBan(userId, isBanned) {
  try {
    await Api.put(`/admin/users/${userId}/${isBanned ? 'unban' : 'ban'}`);
    showToast(isBanned ? 'User unbanned' : 'User banned', 'success');
    await loadAdminData();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function renderReportCard(r) {
  return `
    <div class="card mb-8">
      <div class="flex-between">
        <div>
          <div class="partner-name">Report on ${escapeHtml(r.reported_name)}</div>
          <div class="text-muted text-sm">Filed by ${escapeHtml(r.reporter_name)} · ${formatDate(r.created_at)}</div>
          <p class="text-sm mt-8"><strong>${escapeHtml(r.reason)}</strong>${r.details ? ` — ${escapeHtml(r.details)}` : ''}</p>
        </div>
        <div class="flex gap-8" style="align-items:center;">
          <span class="badge">${r.status}</span>
          ${r.status === 'Open' ? `
            <button class="btn btn-outline btn-sm" onclick="updateReport(${r.id}, 'Dismissed')">Dismiss</button>
            <button class="btn btn-danger btn-sm" onclick="updateReport(${r.id}, 'ActionTaken')">Take Action</button>
          ` : ''}
        </div>
      </div>
    </div>`;
}

async function updateReport(id, status) {
  try {
    await Api.put(`/admin/reports/${id}`, { status });
    showToast('Report updated', 'success');
    await loadAdminData();
  } catch (err) {
    showToast(err.message, 'error');
  }
}
