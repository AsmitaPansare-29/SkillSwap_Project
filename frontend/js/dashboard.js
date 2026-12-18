/**
 * js/dashboard.js
 * Loads profile summary, recommended matches, pending requests, and
 * upcoming sessions for the dashboard.
 */
(async function () {
  Auth.requireAuth();
  renderNavbar('dashboard');

  const user = Auth.getUser();
  document.getElementById('greeting').textContent = `Welcome back, ${user.name.split(' ')[0]}`;

  await Promise.all([loadProfileSummary(), loadMatches(), loadRequests(), loadSessions()]);
})();

async function loadProfileSummary() {
  try {
    const res = await Api.get('/profile');
    const profile = res.data;

    document.getElementById('stat-teach').textContent = profile.teaching_skills.length;
    document.getElementById('stat-learn').textContent = profile.learning_skills.length;

    document.getElementById('teach-chips').innerHTML = profile.teaching_skills.length
      ? profile.teaching_skills.map((s) => `<span class="chip chip-teach">${escapeHtml(s.name)}</span>`).join('')
      : `<span class="text-muted text-sm">None yet</span>`;

    document.getElementById('learn-chips').innerHTML = profile.learning_skills.length
      ? profile.learning_skills.map((s) => `<span class="chip chip-learn">${escapeHtml(s.name)}</span>`).join('')
      : `<span class="text-muted text-sm">None yet</span>`;

    const connRes = await Api.get('/connections');
    document.getElementById('stat-connections').textContent = connRes.data.filter((c) => c.status === 'Active').length;
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function loadMatches() {
  const el = document.getElementById('matches-list');
  try {
    const res = await Api.get('/matches?limit=3');
    if (res.no_teacher_available || res.data.length === 0) {
      el.innerHTML = `<div class="state-box" style="padding:20px;"><p>${res.message || 'No matches yet. Add skills to get recommendations.'}</p></div>`;
      return;
    }
    el.innerHTML = res.data.map(renderMiniMatch).join('');
  } catch (err) {
    el.innerHTML = `<p class="text-muted text-sm">Could not load matches.</p>`;
  }
}

function renderMiniMatch(m) {
  return `
    <div class="flex-between mb-16" style="align-items:flex-start;">
      <div>
        <div class="partner-name">${escapeHtml(m.user.name)} ${m.is_mutual_exchange ? '<span class="mutual-badge">Mutual</span>' : ''}</div>
        <div class="text-muted text-sm">Match score: ${m.match_score}%</div>
      </div>
      <a href="match-details.html?id=${m.user.id}" class="btn btn-outline btn-sm">View</a>
    </div>`;
}

async function loadRequests() {
  const el = document.getElementById('requests-list');
  try {
    const res = await Api.get('/requests?type=received&status=Pending');
    if (res.data.length === 0) {
      el.innerHTML = `<p class="text-muted text-sm">No pending requests.</p>`;
      return;
    }
    el.innerHTML = res.data.slice(0, 3).map((r) => `
      <div class="flex-between mb-16">
        <div>
          <div class="partner-name">${escapeHtml(r.sender_name)}</div>
          <div class="text-muted text-sm">Wants to learn ${escapeHtml(r.skill_name)}</div>
        </div>
        <span class="${badgeClassFor(r.status)}">${r.status}</span>
      </div>`).join('');
  } catch (err) {
    el.innerHTML = `<p class="text-muted text-sm">Could not load requests.</p>`;
  }
}

async function loadSessions() {
  const el = document.getElementById('sessions-list');
  const statEl = document.getElementById('stat-sessions');
  try {
    const res = await Api.get('/sessions');
    const upcoming = res.data.filter((s) => s.status === 'Scheduled');
    statEl.textContent = upcoming.length;

    if (upcoming.length === 0) {
      el.innerHTML = `<p class="text-muted text-sm">No upcoming sessions.</p>`;
      return;
    }
    el.innerHTML = upcoming.slice(0, 4).map((s) => `
      <div class="flex-between mb-16">
        <div>
          <div class="partner-name">${escapeHtml(s.skill_name)}</div>
          <div class="text-muted text-sm">${formatDate(s.session_date)} at ${s.session_time}</div>
        </div>
        <span class="${badgeClassFor(s.status)}">${s.status}</span>
      </div>`).join('');
  } catch (err) {
    statEl.textContent = '0';
    el.innerHTML = `<p class="text-muted text-sm">Could not load sessions.</p>`;
  }
}
