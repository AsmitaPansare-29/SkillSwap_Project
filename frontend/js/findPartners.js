/**
 * js/findPartners.js
 * Search/filter/sort learning partners. If a skill search returns
 * "no_teacher_available", offer to join the waiting list instead of a
 * generic empty state (Section 2 Case 2 / Section 17).
 */
let currentPage = 1;

(async function init() {
  Auth.requireAuth();

  const user = Auth.getUser();
  if (user && user.role === 'admin') {
    window.location.href = 'admin.html';
    return;
  }

  renderNavbar('find-partners');

  try {
    const res = await Api.get('/skills');
    const select = document.getElementById('skill-filter');
    res.data.forEach((s) => {
      const opt = document.createElement('option');
      opt.value = s.id;
      opt.textContent = s.name;
      select.appendChild(opt);
    });
  } catch (err) {
    showToast('Could not load skills catalog', 'error');
  }

  const params = new URLSearchParams(window.location.search);
  if (params.get('skill')) document.getElementById('skill-filter').value = params.get('skill');

  document.getElementById('search-btn').addEventListener('click', () => { currentPage = 1; runSearch(); });
  await runSearch();
})();

async function runSearch() {
  const resultsEl = document.getElementById('results');
  resultsEl.innerHTML = '<div class="spinner"></div>';
  document.getElementById('pagination').innerHTML = '';

  const skill = document.getElementById('skill-filter').value;
  const availableDay = document.getElementById('day-filter').value;
  const minRating = document.getElementById('rating-filter').value;

  const qs = new URLSearchParams();
  if (skill) qs.set('skill', skill);
  if (availableDay) qs.set('availableDay', availableDay);
  if (minRating) qs.set('minRating', minRating);
  qs.set('page', currentPage);
  qs.set('limit', 10);

  try {
    const res = await Api.get(`/matches?${qs.toString()}`);

    if (res.no_teacher_available) {
      const skillName = document.getElementById('skill-filter').selectedOptions[0]?.textContent || 'this skill';
      resultsEl.innerHTML = `
        <div class="state-box card">
          <div class="state-icon">🕓</div>
          <h3>No peer teacher available yet</h3>
          <p>${escapeHtml(res.message)}</p>
          <button class="btn btn-primary mt-16" onclick="joinWaitlist(${skill})">Join Waiting List for ${escapeHtml(skillName)}</button>
        </div>`;
      return;
    }

    if (res.data.length === 0) {
      resultsEl.innerHTML = `
        <div class="state-box card">
          <div class="state-icon">🔍</div>
          <h3>No matches found</h3>
          <p>${escapeHtml(res.message || 'Try a different skill or widen your filters. Add skills to your profile to see recommendations.')}</p>
        </div>`;
      return;
    }

    resultsEl.innerHTML = res.data.map(renderPartnerCard).join('');
    renderPagination(res.pagination);
  } catch (err) {
    resultsEl.innerHTML = `<div class="state-box card"><h3>Something went wrong</h3><p>${escapeHtml(err.message)}</p></div>`;
  }
}

function renderPartnerCard(m) {
  const cls = scoreClass(m.match_score);
  return `
    <div class="card partner-card">
      <div class="partner-info">
        <div class="partner-name">${escapeHtml(m.user.name)} ${m.is_mutual_exchange ? '<span class="mutual-badge">Mutual exchange</span>' : ''}</div>
        <div class="text-muted text-sm">${m.user.rating_count > 0 ? `⭐ ${m.user.rating_avg} (${m.user.rating_count})` : 'No ratings yet'} · ${m.user.sessions_completed} sessions completed</div>
        ${m.user.bio ? `<p class="text-sm mt-8">${escapeHtml(m.user.bio)}</p>` : ''}
        <ul class="partner-reasons">${m.reasons.map((r) => `<li>${escapeHtml(r)}</li>`).join('')}</ul>
      </div>
      <div class="match-score">
        <div class="match-score-ring ${cls}">${m.match_score}%</div>
      </div>
      <div class="partner-actions">
        <a href="match-details.html?id=${m.user.id}" class="btn btn-outline btn-sm">View Profile</a>
        <button class="btn btn-primary btn-sm" onclick="location.href='match-details.html?id=${m.user.id}&request=1'">Send Request</button>
      </div>
    </div>`;
}

function renderPagination(p) {
  const el = document.getElementById('pagination');
  if (!p || p.totalPages <= 1) return;
  let html = '';
  for (let i = 1; i <= p.totalPages; i++) {
    html += `<button class="btn ${i === p.page ? 'btn-primary' : 'btn-outline'} btn-sm" onclick="goToPage(${i})">${i}</button>`;
  }
  el.innerHTML = html;
}

function goToPage(page) {
  currentPage = page;
  runSearch();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function joinWaitlist(skillId) {
  try {
    await Api.post('/waitlist', { skill_id: Number(skillId) });
    showToast("You're on the waiting list! We'll notify you when a teacher joins.", 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}
