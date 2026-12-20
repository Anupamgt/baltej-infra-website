const TOKEN_KEY = 'baltej_careers_admin_token';

document.addEventListener('DOMContentLoaded', () => {
  const login = document.getElementById('admin-login');
  const inbox = document.getElementById('admin-inbox');
  const loginForm = document.getElementById('admin-login-form');
  const loginError = document.getElementById('admin-login-error');
  const loginSubmit = document.getElementById('admin-login-submit');
  const listEl = document.getElementById('admin-list');
  const emptyEl = document.getElementById('admin-empty');
  const emptyCopy = document.getElementById('admin-empty-copy');
  const countEl = document.getElementById('admin-count');
  const filterEl = document.getElementById('admin-status-filter');
  const bannerEl = document.getElementById('admin-banner');
  const loadingEl = document.getElementById('admin-loading');

  let applications = [];

  function token() {
    return sessionStorage.getItem(TOKEN_KEY) || '';
  }

  function setToken(value) {
    if (value) sessionStorage.setItem(TOKEN_KEY, value);
    else sessionStorage.removeItem(TOKEN_KEY);
  }

  function authHeaders() {
    return { Authorization: `Bearer ${token()}` };
  }

  function showLogin(message) {
    login.hidden = false;
    inbox.hidden = true;
    if (message) {
      loginError.hidden = false;
      loginError.textContent = message;
    } else {
      loginError.hidden = true;
      loginError.textContent = '';
    }
  }

  function showInbox() {
    login.hidden = true;
    inbox.hidden = false;
  }

  function formatWhen(iso) {
    try {
      return new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
    } catch (_) {
      return iso;
    }
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function stripTokenFromUrl() {
    const url = new URL(window.location.href);
    const sensitive = ['token', 'admin', 'adminToken', 'key', 'authorization', 'auth'];
    let changed = false;
    sensitive.forEach((name) => {
      if (url.searchParams.has(name)) {
        url.searchParams.delete(name);
        changed = true;
      }
    });
    if (url.hash && /token|authorization|bearer/i.test(url.hash)) {
      url.hash = '';
      changed = true;
    }
    if (changed) {
      window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
    }
  }

  function safeAdminMessage(value, fallback) {
    const msg = typeof value === 'string' ? value.trim() : '';
    if (!msg || msg.length > 180 || msg.includes('\n') || /stack|exception|\bat\s+\S+/i.test(msg)) {
      return fallback;
    }
    if (/CAREERS_ADMIN_TOKEN|BLOB_|Unauthorized/i.test(msg)) return fallback;
    return msg;
  }

  function loginMessage(status, value) {
    if (status === 401) return 'That access token is not valid.';
    if (status === 429) return 'Too many attempts. Wait a few minutes and try again.';
    if (status === 503) return safeAdminMessage(value, 'Hiring access is not available right now.');
    return safeAdminMessage(value, 'The inbox could not be opened.');
  }

  function showBanner(message, kind) {
    if (!message) {
      bannerEl.hidden = true;
      bannerEl.textContent = '';
      bannerEl.className = 'admin-banner';
      return;
    }
    bannerEl.hidden = false;
    bannerEl.textContent = message;
    bannerEl.className = `admin-banner admin-banner-${kind || 'error'}`;
  }

  function setLoading(isLoading) {
    loadingEl.hidden = !isLoading;
    if (isLoading) {
      emptyEl.hidden = true;
      listEl.innerHTML = '';
    }
  }

  function render() {
    const status = filterEl.value;
    const rows = applications.filter((item) => status === 'all' || item.status === status);
    listEl.innerHTML = '';
    countEl.textContent = `${rows.length} application${rows.length === 1 ? '' : 's'}`;

    if (applications.length === 0) {
      emptyCopy.textContent = 'No applications yet. New submissions from the careers page will appear here.';
      emptyEl.hidden = false;
    } else if (rows.length === 0) {
      emptyCopy.textContent = 'No applications match this status.';
      emptyEl.hidden = false;
    } else {
      emptyEl.hidden = true;
    }

    rows.forEach((item) => {
      const card = document.createElement('article');
      card.className = 'admin-card';
      card.innerHTML = `
        <div class="admin-card-head">
          <div>
            <h2>${escapeHtml(item.name)}</h2>
            <p>${escapeHtml(item.role)} · ${escapeHtml(item.email)} · ${escapeHtml(item.phone)}</p>
          </div>
          <span class="admin-status admin-status-${escapeHtml(item.status)}">${escapeHtml(item.status)}</span>
        </div>
        <p class="admin-meta">${escapeHtml(item.location || 'City not given')} · ${escapeHtml(formatWhen(item.submittedAt))} IST</p>
        ${item.cover ? `<p class="admin-cover">${escapeHtml(item.cover)}</p>` : ''}
        <div class="admin-card-actions">
          <button type="button" class="btn-primary" data-resume="${escapeHtml(item.id)}">Download ${escapeHtml(item.resumeName)}</button>
          <label>
            Status
            <select data-status="${escapeHtml(item.id)}">
              <option value="new"${item.status === 'new' ? ' selected' : ''}>New</option>
              <option value="reviewing"${item.status === 'reviewing' ? ' selected' : ''}>Reviewing</option>
              <option value="shortlisted"${item.status === 'shortlisted' ? ' selected' : ''}>Shortlisted</option>
              <option value="rejected"${item.status === 'rejected' ? ' selected' : ''}>Rejected</option>
            </select>
          </label>
        </div>
      `;
      listEl.appendChild(card);
    });
  }

  async function loadInbox(successMessage) {
    setLoading(true);
    showBanner('');
    try {
      const response = await fetch('/api/admin', { headers: authHeaders(), cache: 'no-store' });
      const data = await response.json().catch(() => ({}));
      if (response.status === 401 || response.status === 429 || response.status === 503) {
        setToken('');
        showLogin(loginMessage(response.status, data.error));
        return;
      }
      if (!response.ok) {
        showInbox();
        emptyEl.hidden = true;
        showBanner(safeAdminMessage(data.error, 'Applications could not be loaded.'), 'error');
        return;
      }
      applications = Array.isArray(data.applications) ? data.applications : [];
      showInbox();
      render();
      if (successMessage) showBanner(successMessage, 'success');
    } catch (_) {
      showInbox();
      showBanner('Applications could not be loaded. Check your connection and try again.', 'error');
    } finally {
      setLoading(false);
    }
  }

  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const tokenInput = document.getElementById('admin-token');
    const value = tokenInput.value.trim().slice(0, 200);
    tokenInput.value = value;
    if (!value) {
      showLogin('Enter the hiring access token.');
      return;
    }
    loginSubmit.disabled = true;
    loginSubmit.textContent = 'Opening…';
    setToken(value);
    await loadInbox();
    loginSubmit.disabled = false;
    loginSubmit.textContent = 'Open applications';
  });

  document.getElementById('admin-signout').addEventListener('click', () => {
    setToken('');
    applications = [];
    listEl.innerHTML = '';
    showBanner('');
    const tokenInput = document.getElementById('admin-token');
    if (tokenInput) tokenInput.value = '';
    showLogin();
  });

  filterEl.addEventListener('change', () => {
    showBanner('');
    render();
  });

  listEl.addEventListener('click', async (e) => {
    const button = e.target.closest('[data-resume]');
    if (!button) return;
    const id = button.getAttribute('data-resume');
    button.disabled = true;
    try {
      const response = await fetch(`/api/admin?resume=${encodeURIComponent(id)}`, {
        headers: authHeaders(),
      });
      if (!response.ok) {
        showBanner('Resume could not be downloaded.', 'error');
        return;
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const disposition = response.headers.get('content-disposition') || '';
      const match = disposition.match(/filename="([^"]+)"/);
      link.href = url;
      link.download = match ? match[1] : 'resume';
      link.click();
      URL.revokeObjectURL(url);
      showBanner('Resume download started.', 'success');
    } catch (_) {
      showBanner('Resume could not be downloaded.', 'error');
    } finally {
      button.disabled = false;
    }
  });

  listEl.addEventListener('change', async (e) => {
    const select = e.target.closest('[data-status]');
    if (!select) return;
    const id = select.getAttribute('data-status');
    select.disabled = true;
    try {
      const response = await fetch('/api/admin', {
        method: 'PATCH',
        headers: { ...authHeaders(), 'content-type': 'application/json' },
        body: JSON.stringify({ id, status: select.value }),
      });
      const data = await response.json().catch(() => ({}));
      if (response.status === 401) {
        setToken('');
        showLogin(loginMessage(401, data.error));
        return;
      }
      if (!response.ok) {
        showBanner(safeAdminMessage(data.error, 'Status could not be updated.'), 'error');
        await loadInbox();
        return;
      }
      applications = applications.map((item) => (item.id === id ? data.application : item));
      render();
      showBanner('Application status updated.', 'success');
    } catch (_) {
      showBanner('Status could not be updated. Check your connection and try again.', 'error');
      await loadInbox();
    } finally {
      select.disabled = false;
    }
  });

  stripTokenFromUrl();

  if (token()) loadInbox();
  else showLogin();
});
