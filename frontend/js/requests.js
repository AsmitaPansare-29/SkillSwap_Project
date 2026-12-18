/**
 * js/requests.js
 * Lists sent/received learning requests and lets the receiver
 * accept/reject, or the sender cancel a pending request.
 */
let activeTab = 'received';

(async function () {
  Auth.requireAuth();

  const user = Auth.getUser();
  if (user && user.role === 'admin') {
    window.location.href = 'admin.html';
    return;
  }

  renderNavbar('requests');
  await loadRequests();
})();

function switchTab(tab) {
  activeTab = tab;
  document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  loadRequests();
}

async function loadRequests() {
  const el = document.getElementById('requests-container');
  el.innerHTML = '<div class="spinner"></div>';

  try {
    const res = await Api.get(`/requests?type=${activeTab}`);
    if (res.data.length === 0) {
      el.innerHTML = `
        <div class="state-box card">
          <div class="state-icon">📭</div>
          <h3>No ${activeTab} requests</h3>
          <p>${activeTab === 'received' ? "When someone wants to learn from you, it'll show up here." : "Requests you send to potential teachers will show up here."}</p>
          ${activeTab === 'sent' ? '<a href="find-partners.html" class="btn btn-primary mt-16">Find a partner</a>' : ''}
        </div>`;
      return;
    }
    el.innerHTML = res.data.map((r) => renderRequestCard(r, activeTab)).join('');
  } catch (err) {
    el.innerHTML = `<div class="state-box card"><h3>Something went wrong</h3><p>${escapeHtml(err.message)}</p></div>`;
  }
}

function renderRequestCard(r, tab) {
  const otherName = tab === 'received' ? r.sender_name : r.receiver_name;
  const label = tab === 'received' ? 'wants to learn' : 'requested to learn';

  let actions = '';
  if (r.status === 'Pending') {
    if (tab === 'received') {
      actions = `
        <button class="btn btn-success btn-sm" onclick="respond(${r.id}, 'accept')">Accept</button>
        <button class="btn btn-danger btn-sm" onclick="respond(${r.id}, 'reject')">Reject</button>`;
    } else {
      actions = `<button class="btn btn-outline btn-sm" onclick="respond(${r.id}, 'cancel')">Cancel</button>`;
    }
  }

  return `
    <div class="card partner-card">
      <div class="partner-info">
        <div class="partner-name">${escapeHtml(otherName)}</div>
        <div class="text-muted text-sm">${label} <strong>${escapeHtml(r.skill_name)}</strong> · ${formatDate(r.created_at)}</div>
        ${r.message ? `<p class="text-sm mt-8">"${escapeHtml(r.message)}"</p>` : ''}
      </div>
      <div class="flex gap-8" style="align-items:center;">
        <span class="${badgeClassFor(r.status)}">${r.status}</span>
        <div class="flex gap-8">${actions}</div>
      </div>
    </div>`;
}

async function respond(id, action) {
  try {
    await Api.put(`/requests/${id}`, { action });
    showToast(
      action === 'accept' ? 'Request accepted — you have a new connection!' :
      action === 'reject' ? 'Request rejected' : 'Request cancelled',
      'success'
    );
    await loadRequests();
  } catch (err) {
    showToast(err.message, 'error');
  }
}
