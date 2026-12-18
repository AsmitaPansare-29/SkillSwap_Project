/**
 * js/profile.js
 * Loads and edits the current user's profile, teaching/learning skills,
 * and availability slots.
 */
let allSkills = [];

(async function init() {
  Auth.requireAuth();

  const user = Auth.getUser();
  if (user && user.role === 'admin') {
    window.location.href = 'admin.html';
    return;
  }

  renderNavbar('profile');

  try {
    const skillsRes = await Api.get('/skills');
    allSkills = skillsRes.data;
    populateSkillSelects();
  } catch (err) {
    showToast('Could not load the skills catalog', 'error');
  }

  await loadProfile();

  document.getElementById('profile-form').addEventListener('submit', saveProfile);
  document.getElementById('add-teach-btn').addEventListener('click', () => addSkill('teaching'));
  document.getElementById('add-learn-btn').addEventListener('click', () => addSkill('learning'));
  document.getElementById('availability-form').addEventListener('submit', addAvailability);
  setupTimeSelectors();
})();

function populateSkillSelects() {
  const options = `<option value="" disabled>Select one or more skills</option>` +
    allSkills.map((s) => `<option value="${s.id}">${escapeHtml(s.name)}</option>`).join('');
  document.getElementById('teach-select').innerHTML = options;
  document.getElementById('learn-select').innerHTML = options;
}

function setupTimeSelectors() {
  const hours = Array.from({ length: 12 }, (_, i) => i + 1);
  const minutes = ['00', '15', '30', '45'];
  ['start', 'end'].forEach((type) => {
    document.getElementById(`avail-${type}-hour`).innerHTML =
      hours.map((h) => `<option value="${String(h).padStart(2, '0')}">${h}</option>`).join('');
    document.getElementById(`avail-${type}-minute`).innerHTML =
      minutes.map((m) => `<option value="${m}">${m}</option>`).join('');
    document.getElementById(`avail-${type}-period`).value = type === 'start' ? 'AM' : 'PM';
  });
}

function timeTo24(hour, minute, period) {
  let h = Number(hour);
  if (period === 'AM' && h === 12) h = 0;
  if (period === 'PM' && h !== 12) h += 12;
  return `${String(h).padStart(2, '0')}:${minute}`;
}

function formatTime12(time) {
  const [hRaw, m] = time.slice(0, 5).split(':');
  let h = Number(hRaw);
  const period = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${m} ${period}`;
}

async function loadProfile() {
  try {
    const res = await Api.get('/profile');
    const p = res.data;
    document.getElementById('name').value = p.name;
    document.getElementById('bio').value = p.bio || '';
    document.getElementById('rating-display').textContent = p.rating_count > 0
      ? `${'★'.repeat(Math.round(p.rating_avg))}${'☆'.repeat(5 - Math.round(p.rating_avg))} (${p.rating_avg} from ${p.rating_count} reviews) · ${p.sessions_completed} sessions completed`
      : 'No ratings yet';

    renderChips('teaching-chips', p.teaching_skills, 'teaching', 'chip-teach');
    renderChips('learning-chips', p.learning_skills, 'learning', 'chip-learn');
    renderAvailability(p.availability);
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function renderChips(containerId, skills, type, cssClass) {
  const el = document.getElementById(containerId);
  if (skills.length === 0) {
    el.innerHTML = `<span class="text-muted text-sm">None added yet</span>`;
    return;
  }
  el.innerHTML = skills.map((s) => `
    <span class="chip ${cssClass}">${escapeHtml(s.name)} <span class="chip-remove" data-id="${s.id}" data-type="${type}">✕</span></span>
  `).join('');

  el.querySelectorAll('.chip-remove').forEach((btn) => {
    btn.addEventListener('click', () => removeSkill(btn.dataset.type, btn.dataset.id));
  });
}

function renderAvailability(slots) {
  const el = document.getElementById('availability-list');
  if (slots.length === 0) {
    el.innerHTML = `<p class="text-muted text-sm">No availability set.</p>`;
    return;
  }
  el.innerHTML = slots.map((a) => `
    <div class="flex-between mb-8">
      <span class="text-sm"><strong>${escapeHtml(a.day_of_week)}</strong> · ${formatTime12(a.start_time)} – ${formatTime12(a.end_time)}</span>
      <button class="btn btn-outline btn-sm" data-id="${a.id}" onclick="removeAvailability(${a.id})">Remove</button>
    </div>
  `).join('');
}

async function saveProfile(e) {
  e.preventDefault();
  try {
    const name = document.getElementById('name').value.trim();
    const bio = document.getElementById('bio').value.trim();
    const res = await Api.put('/profile', { name, bio });
    Auth.setUser({ ...Auth.getUser(), name: res.data.name });
    showToast('Profile updated', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function addSkill(type) {
  const selectId = type === 'teaching' ? 'teach-select' : 'learn-select';
  const select = document.getElementById(selectId);
  const selected = Array.from(select.selectedOptions).filter((o) => o.value);
  if (selected.length === 0) {
    showToast('Select at least one skill', 'error');
    return;
  }

  let added = 0;
  let failed = 0;
  for (const option of selected) {
    try {
      await Api.post(`/skills/${type}`, { skill_id: Number(option.value) });
      added++;
    } catch (err) {
      failed++;
    }
  }

  select.selectedIndex = -1;
  if (added > 0) showToast(`${added} skill${added === 1 ? '' : 's'} added`, 'success');
  if (failed > 0) showToast('Some skills were already added or could not be saved', 'error');
  await loadProfile();
}

async function removeSkill(type, skillId) {
  try {
    await Api.del(`/skills/${type}/${skillId}`);
    await loadProfile();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function addAvailability(e) {
  e.preventDefault();
  try {
    const day_of_week = document.getElementById('avail-day').value;
    const start_time = timeTo24(
      document.getElementById('avail-start-hour').value,
      document.getElementById('avail-start-minute').value,
      document.getElementById('avail-start-period').value
    );
    const end_time = timeTo24(
      document.getElementById('avail-end-hour').value,
      document.getElementById('avail-end-minute').value,
      document.getElementById('avail-end-period').value
    );

    if (start_time >= end_time) {
      showToast('End time must be later than start time', 'error');
      return;
    }

    await Api.post('/skills/availability', { day_of_week, start_time, end_time });
    showToast('Availability added', 'success');
    await loadProfile();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function removeAvailability(id) {
  try {
    await Api.del(`/skills/availability/${id}`);
    await loadProfile();
  } catch (err) {
    showToast(err.message, 'error');
  }
}
