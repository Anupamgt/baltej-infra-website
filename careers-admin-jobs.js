const TOKEN_KEY = 'baltej_careers_admin_token';

document.addEventListener('DOMContentLoaded', () => {
  const login = document.getElementById('admin-login');
  const jobsSection = document.getElementById('admin-jobs');
  const loginForm = document.getElementById('admin-login-form');
  const loginError = document.getElementById('admin-login-error');
  const listEl = document.getElementById('admin-jobs-list');
  const emptyEl = document.getElementById('admin-jobs-empty');
  const countEl = document.getElementById('admin-jobs-count');
  const filterEl = document.getElementById('admin-jobs-filter');
  const bannerEl = document.getElementById('admin-jobs-banner');
  const formPanel = document.getElementById('admin-job-form-panel');
  const form = document.getElementById('admin-job-form');
  const formTitle = document.getElementById('admin-job-form-title');
  const formError = document.getElementById('admin-job-form-error');

  let jobs = [];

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
    jobsSection.hidden = true;
    if (message) {
      loginError.hidden = false;
      loginError.textContent = message;
    } else {
      loginError.hidden = true;
    }
  }

  function showEditor() {
    login.hidden = true;
    jobsSection.hidden = false;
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
    return msg;
  }

  function showBanner(message) {
    if (!message) {
      bannerEl.hidden = true;
      bannerEl.textContent = '';
      return;
    }
    bannerEl.hidden = false;
    bannerEl.textContent = message;
  }

  function showFormError(message) {
    if (!message) {
      formError.hidden = true;
      formError.textContent = '';
      return;
    }
    formError.hidden = false;
    formError.textContent = message;
  }

  function ensureSelectValue(select, value, label) {
    const exists = Array.from(select.options).some((option) => option.value === value);
    if (!exists && value) {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = label || value;
      select.appendChild(option);
    }
    select.value = value || select.options[0].value;
  }

  function resetForm() {
    form.reset();
    document.getElementById('job-id').value = '';
    document.getElementById('job-type').value = 'Full-time';
    document.getElementById('job-featured').checked = false;
    document.getElementById('job-published').checked = false;
    formTitle.textContent = 'New job';
    showFormError('');
  }

  function openForm(job) {
    resetForm();
    formPanel.hidden = false;
    if (!job) {
      document.getElementById('job-title').focus();
      return;
    }
    formTitle.textContent = 'Edit job';
    document.getElementById('job-id').value = job.id || '';
    document.getElementById('job-title').value = job.title || '';
    ensureSelectValue(document.getElementById('job-team'), job.team, job.teamLabel);
    ensureSelectValue(document.getElementById('job-location'), job.location, job.locationLabel);
    document.getElementById('job-type').value = job.type || 'Full-time';
    document.getElementById('job-experience').value = job.experience || '';
    document.getElementById('job-summary').value = job.summary || '';
    document.getElementById('job-requirements').value = Array.isArray(job.requirements)
      ? job.requirements.join('\n')
      : '';
    document.getElementById('job-featured').checked = Boolean(job.featured);
    document.getElementById('job-published').checked = job.status === 'published';
    document.getElementById('job-title').focus();
  }

  function closeForm() {
    formPanel.hidden = true;
    resetForm();
  }

  function formPayload() {
    return {
      id: document.getElementById('job-id').value.trim(),
      title: document.getElementById('job-title').value,
      team: document.getElementById('job-team').value,
      location: document.getElementById('job-location').value,
      type: document.getElementById('job-type').value,
      experience: document.getElementById('job-experience').value,
      summary: document.getElementById('job-summary').value,
      requirements: document.getElementById('job-requirements').value,
      featured: document.getElementById('job-featured').checked,
      status: document.getElementById('job-published').checked ? 'published' : 'draft',
    };
  }

  function render() {
    const status = filterEl.value;
    const rows = jobs.filter((item) => status === 'all' || item.status === status);
    listEl.innerHTML = '';
    countEl.textContent = `${rows.length} job${rows.length === 1 ? '' : 's'}`;
    emptyEl.hidden = rows.length > 0;

    rows.forEach((item) => {
      const card = document.createElement('article');
      card.className = 'admin-card';
      const published = item.status === 'published';
      card.innerHTML = `
        <div class="admin-card-head">
          <div>
            <h2>${escapeHtml(item.title)}</h2>
            <p>${escapeHtml(item.teamLabel)} · ${escapeHtml(item.locationLabel)} · ${escapeHtml(item.type)} · ${escapeHtml(item.experience)}</p>
          </div>
          <div class="admin-job-badges">
            <span class="admin-status admin-status-${escapeHtml(item.status)}">${published ? 'published' : 'unpublished'}</span>
            ${item.featured ? '<span class="admin-status admin-status-featured">featured</span>' : ''}
          </div>
        </div>
        <p class="admin-cover">${escapeHtml(item.summary)}</p>
        <ul class="admin-job-requirements">${(item.requirements || [])
          .map((requirement) => `<li>${escapeHtml(requirement)}</li>`)
          .join('')}</ul>
        <div class="admin-card-actions">
          <button type="button" class="btn-primary" data-edit="${escapeHtml(item.id)}">Edit</button>
          <button type="button" class="btn-ghost" data-publish="${escapeHtml(item.id)}" data-next="${published ? 'draft' : 'published'}">${published ? 'Unpublish' : 'Publish'}</button>
          <button type="button" class="btn-ghost" data-feature="${escapeHtml(item.id)}"${item.featured ? ' disabled' : ''}>${item.featured ? 'Featured' : 'Mark featured'}</button>
        </div>
      `;
      listEl.appendChild(card);
    });
  }

  async function loadJobs() {
    const response = await fetch('/api/admin-jobs', { headers: authHeaders(), cache: 'no-store' });
    const data = await response.json().catch(() => ({}));
    if (response.status === 401 || response.status === 503) {
      setToken('');
      showLogin(safeAdminMessage(data.error, 'Unauthorized'));
      return;
    }
    if (!response.ok) {
      showEditor();
      emptyEl.hidden = false;
      emptyEl.textContent = safeAdminMessage(data.error, 'Jobs could not be loaded.');
      return;
    }
    jobs = Array.isArray(data.jobs) ? data.jobs : [];
    showEditor();
    showBanner('');
    render();
  }

  async function saveJob(payload, method) {
    const response = await fetch('/api/admin-jobs', {
      method,
      headers: { ...authHeaders(), 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await response.json().catch(() => ({}));
    if (response.status === 401) {
      setToken('');
      showLogin(safeAdminMessage(data.error, 'Unauthorized'));
      return null;
    }
    if (!response.ok) {
      const message = safeAdminMessage(data.error, 'The job could not be saved.');
      showFormError(message);
      showBanner(message);
      return null;
    }
    return data.job;
  }

  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const tokenInput = document.getElementById('admin-token');
    const value = tokenInput.value.trim().slice(0, 200);
    tokenInput.value = value;
    setToken(value);
    await loadJobs();
  });

  document.getElementById('admin-signout').addEventListener('click', () => {
    setToken('');
    jobs = [];
    listEl.innerHTML = '';
    closeForm();
    const tokenInput = document.getElementById('admin-token');
    if (tokenInput) tokenInput.value = '';
    showLogin();
  });

  document.getElementById('admin-job-new').addEventListener('click', () => openForm());
  document.getElementById('admin-job-cancel').addEventListener('click', closeForm);
  filterEl.addEventListener('change', render);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    showFormError('');
    const payload = formPayload();
    const editing = Boolean(payload.id);
    const job = await saveJob(payload, editing ? 'PATCH' : 'POST');
    if (!job) return;
    closeForm();
    await loadJobs();
  });

  listEl.addEventListener('click', async (e) => {
    const editBtn = e.target.closest('[data-edit]');
    if (editBtn) {
      const job = jobs.find((item) => item.id === editBtn.getAttribute('data-edit'));
      if (job) openForm(job);
      return;
    }

    const publishBtn = e.target.closest('[data-publish]');
    if (publishBtn) {
      const id = publishBtn.getAttribute('data-publish');
      const status = publishBtn.getAttribute('data-next');
      const job = await saveJob({ id, status }, 'PATCH');
      if (job) await loadJobs();
      return;
    }

    const featureBtn = e.target.closest('[data-feature]');
    if (featureBtn && !featureBtn.disabled) {
      const id = featureBtn.getAttribute('data-feature');
      const job = await saveJob({ id, featured: true }, 'PATCH');
      if (job) await loadJobs();
    }
  });

  stripTokenFromUrl();

  if (token()) loadJobs();
  else showLogin();
});
