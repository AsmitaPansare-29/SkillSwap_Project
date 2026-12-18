/**
 * js/connections.js
 * Lists active learning connections and lets the user open the
 * "schedule a session" modal for any of them.
 */
(async function () {
  Auth.requireAuth();

  const user = Auth.getUser();
  if (user && user.role === 'admin') {
    window.location.href = 'admin.html';
    return;
  }

  renderNavbar('connections');
  await loadConnections();

  document.getElementById('schedule-form').addEventListener('submit', submitSchedule);
  document.getElementById('report-form').addEventListener('submit', submitReport);
})();

async function loadConnections() {
  const el = document.getElementById('connections-container');
  el.innerHTML = '<div class="spinner"></div>';

  try {
    const res = await Api.get('/connections');
    if (res.data.length === 0) {
      el.innerHTML = `
        <div class="state-box card">
          <div class="state-icon">🤝</div>
          <h3>No connections yet</h3>
          <p>Accepted learning requests will turn into connections here.</p>
          <a href="find-partners.html" class="btn btn-primary mt-16">Find a partner</a>
        </div>`;
      return;
    }
    el.innerHTML = res.data.map(renderConnectionCard).join('');
  } catch (err) {
    el.innerHTML = `<div class="state-box card"><h3>Something went wrong</h3><p>${escapeHtml(err.message)}</p></div>`;
  }
}

function renderConnectionCard(c) {
  return `
    <div class="card partner-card">
      <div class="partner-info">
        <div class="partner-name">${escapeHtml(c.partner_name)}</div>
        <div class="text-muted text-sm">Skill: <strong>${escapeHtml(c.skill_name)}</strong> · Connected ${formatDate(c.created_at)}</div>
      </div>
      <div class="flex gap-8" style="align-items:center;">
        <span class="${badgeClassFor(c.status)}">${c.status}</span>
<button class="btn btn-primary btn-sm" onclick="openScheduleModal(${c.id})">Schedule Session</button>
<button class="btn btn-outline btn-sm" onclick="openReportModal(${c.partner_id})">Report User</button>    </div>`;
}

function openScheduleModal(connectionId) {
  document.getElementById('schedule-connection-id').value = connectionId;
  document.getElementById('schedule-modal').style.display = 'flex';
}

function closeScheduleModal() {
  document.getElementById('schedule-modal').style.display = 'none';
  document.getElementById('schedule-form').reset();
}

async function submitSchedule(e) {
  e.preventDefault();
  const connection_id = Number(document.getElementById('schedule-connection-id').value);
  const session_date = document.getElementById('schedule-date').value;
  const session_time = document.getElementById('schedule-time').value;
  const notes = document.getElementById('schedule-notes').value.trim();
  const selectedDateTime = new Date(`${session_date}T${session_time}`);

if (selectedDateTime <= new Date()) {
  showToast('Please select a future date and time.', 'error');
  return;
}

  try {
    await Api.post('/sessions', { connection_id, session_date, session_time, notes: notes || undefined });
    showToast('Session scheduled!', 'success');
    closeScheduleModal();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// ---------- Report User ----------

function openReportModal(userId) {
  document.getElementById('reported-user-id').value = userId;
  document.getElementById('report-modal').style.display = 'flex';
}

function closeReportModal() {
  document.getElementById('report-modal').style.display = 'none';
  document.getElementById('report-form').reset();
}

async function submitReport(e) {
  e.preventDefault();

  const reported_user_id = Number(
    document.getElementById('reported-user-id').value
  );
  const reason = document.getElementById('report-reason').value;
  const details = document.getElementById('report-details').value.trim();

  try {
    await Api.post('/admin/reports', {
      reported_user_id,
      reason,
      details: details || undefined
    });

    showToast('Report submitted successfully!', 'success');
    closeReportModal();
  } catch (err) {
    showToast(err.message, 'error');
  }
}
