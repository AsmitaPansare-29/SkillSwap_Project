/**
 * js/matchDetails.js
 * Shows the full match breakdown for one candidate and lets the user send
 * a learning request for any skill that candidate teaches.
 */
(async function () {
  Auth.requireAuth();
  renderNavbar('find-partners');

  const params = new URLSearchParams(window.location.search);
  const userId = params.get('id');
  const autoOpenRequest = params.get('request') === '1';

  if (!userId) {
    document.getElementById('content').innerHTML = '<div class="card">No user specified.</div>';
    return;
  }

  try {
    const res = await Api.get(`/matches/${userId}`);
    render(res.data, userId, autoOpenRequest);
  } catch (err) {
    document.getElementById('content').innerHTML = `<div class="card state-box"><h3>Could not load match</h3><p>${escapeHtml(err.message)}</p></div>`;
  }
})();

function render(data, userId, autoOpenRequest) {
  const cls = scoreClass(data.match_score);
  const teachOptions = (data.they_can_teach_you || []).filter(Boolean);

  document.getElementById('content').innerHTML = `
    <div class="card mb-16">
      <div class="flex-between" style="align-items:flex-start;">
        <div>
          <h1 style="margin:0 0 4px;">${escapeHtml(data.user.name)} ${data.is_mutual_exchange ? '<span class="mutual-badge">Mutual exchange</span>' : ''}</h1>
          <div class="text-muted text-sm">${data.user.rating_count > 0 ? `⭐ ${data.user.rating_avg} (${data.user.rating_count} reviews)` : 'No ratings yet'} · ${data.user.sessions_completed} sessions completed</div>
        </div>
        <div class="match-score-ring ${cls}">${data.match_score}%</div>
      </div>
      ${data.user.bio ? `<p class="mt-16">${escapeHtml(data.user.bio)}</p>` : ''}
    </div>

    <div class="card mb-16">
      <h2 class="card-title">Why this match?</h2>
      <ul class="partner-reasons">${data.reasons.map((r) => `<li>${escapeHtml(r)}</li>`).join('')}</ul>
    </div>

    <div class="grid grid-2 mb-16">
      <div class="card">
        <h3 class="card-title">They can teach you</h3>
        <div class="chip-list">${teachOptions.length ? teachOptions.map((s) => `<span class="chip chip-teach">${escapeHtml(s)}</span>`).join('') : '<span class="text-muted text-sm">Nothing overlapping right now</span>'}</div>
      </div>
      <div class="card">
        <h3 class="card-title">You can teach them</h3>
        <div class="chip-list">${(data.you_can_teach_them || []).filter(Boolean).length ? data.you_can_teach_them.filter(Boolean).map((s) => `<span class="chip chip-learn">${escapeHtml(s)}</span>`).join('') : '<span class="text-muted text-sm">Nothing overlapping right now</span>'}</div>
      </div>
    </div>

    ${teachOptions.length > 0 ? `
    <div class="card" id="request-card">
      <h2 class="card-title">Send a Learning Request</h2>
      <form id="request-form">
        <div class="form-group">
          <label>Skill</label>
          <select class="form-control" id="req-skill-select" data-skill-ids='${JSON.stringify(data.they_can_teach_you_ids || [])}'>
            ${teachOptions.map((s) => `<option>${escapeHtml(s)}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label>Message (optional)</label>
          <textarea class="form-control" id="req-message" placeholder="Hi! I'd love to learn from you..."></textarea>
        </div>
        <button class="btn btn-primary" type="submit">Send Request</button>
      </form>
    </div>` : `<div class="card state-box"><p>This person doesn't currently teach a skill you're looking for, so a request isn't available here.</p></div>`}
  `;

  const form = document.getElementById('request-form');
  if (form) {
    form.addEventListener('submit', (e) => sendRequest(e, userId, data));
    if (autoOpenRequest) document.getElementById('request-card').scrollIntoView({ behavior: 'smooth' });
  }
}

async function sendRequest(e, userId, data) {
  e.preventDefault();
  const select = document.getElementById('req-skill-select');
  const skillIds = JSON.parse(select.dataset.skillIds);
  const skillId = skillIds[select.selectedIndex];
  const message = document.getElementById('req-message').value.trim();

  try {
    await Api.post('/requests', { receiver_id: Number(userId), skill_id: skillId, message: message || undefined });
    showToast('Request sent!', 'success');
    setTimeout(() => { window.location.href = 'requests.html'; }, 800);
  } catch (err) {
    showToast(err.message, 'error');
  }
}
