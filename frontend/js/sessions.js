/**
 * js/sessions.js
 * Lists sessions, lets the user mark a scheduled session as
 * Completed/Cancelled, and prompts for a rating once completed.
 */
(async function () {
  Auth.requireAuth();

  const user = Auth.getUser();
  if (user && user.role === 'admin') {
    window.location.href = 'admin.html';
    return;
  }

  renderNavbar('sessions');
  await loadSessions();

  document.getElementById('rating-form').addEventListener('submit', submitRating);
})();

async function loadSessions() {
  const el = document.getElementById('sessions-container');
  el.innerHTML = '<div class="spinner"></div>';

  try {
    const res = await Api.get('/sessions');
    if (res.data.length === 0) {
      el.innerHTML = `
        <div class="state-box card">
          <div class="state-icon">📅</div>
          <h3>No sessions yet</h3>
          <p>Schedule a session from one of your connections to get started.</p>
          <a href="connections.html" class="btn btn-primary mt-16">Go to Connections</a>
        </div>`;
      return;
    }
    el.innerHTML = res.data.map(renderSessionCard).join('');
  } catch (err) {
    el.innerHTML = `<div class="state-box card"><h3>Something went wrong</h3><p>${escapeHtml(err.message)}</p></div>`;
  }
}

function renderSessionCard(s) {
  let actions = '';
  if (s.status === 'Scheduled') {
    actions = `
      <button class="btn btn-success btn-sm" onclick="setStatus(${s.id}, 'Completed')">Mark Completed</button>
      <button class="btn btn-danger btn-sm" onclick="setStatus(${s.id}, 'Cancelled')">Cancel</button>`;
  } else if (s.status === 'Completed') {
  actions = s.has_rated
    ? '<span class="text-muted text-sm">✓ Already Rated</span>'
    : `<button class="btn btn-outline btn-sm" onclick="openRatingModal(${s.id})">Rate Session</button>`;
}

  return `
    <div class="card partner-card">
      <div class="partner-info">
        <div class="partner-name">${escapeHtml(s.skill_name)}</div>
        <div class="text-muted text-sm">${formatDate(s.session_date)} at ${s.session_time}</div>
        ${s.notes ? `<p class="text-sm mt-8">${escapeHtml(s.notes)}</p>` : ''}
      </div>
      <div class="flex gap-8" style="align-items:center;">
        <span class="${badgeClassFor(s.status)}">${s.status}</span>
        <div class="flex gap-8">${actions}</div>
      </div>
    </div>`;
}

async function setStatus(id, status) {
  try {
    await Api.put(`/sessions/${id}`, { status });
    showToast(`Session marked as ${status}`, 'success');
    if (status === 'Completed') {
      openRatingModal(id);
    }
    await loadSessions();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function openRatingModal(sessionId) {
  document.getElementById('rating-session-id').value = sessionId;
  document.getElementById('rating-modal').style.display = 'flex';
}

function closeRatingModal() {
  document.getElementById('rating-modal').style.display = 'none';
  document.getElementById('rating-form').reset();
}

async function submitRating(e) {
  e.preventDefault();
  const session_id = Number(document.getElementById('rating-session-id').value);
  const stars = Number(document.getElementById('rating-stars').value);
  const review = document.getElementById('rating-review').value.trim();

  try {
    await Api.post('/ratings', { session_id, stars, review: review || undefined });
    showToast('Thanks for rating!', 'success');
closeRatingModal();
await loadSessions();
  } catch (err) {
    showToast(err.message, 'error');
  }
}
