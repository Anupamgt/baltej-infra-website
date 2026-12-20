const TOKEN_KEY = 'baltej_careers_admin_token';

document.addEventListener('DOMContentLoaded', () => {
  const login = document.getElementById('admin-login');
  const jobsSection = document.getElementById('admin-jobs');
  const loginForm = document.getElementById('admin-login-form');
  const loginError = document.getElementById('admin-login-error');
  const loginSubmit = document.getElementById('admin-login-submit');
  const listEl = document.getElementById('admin-jobs-list');
  const emptyEl = document.getElementById('admin-jobs-empty');
  const emptyCopy = document.getElementById('admin-jobs-empty-copy');
  const countEl = document.getElementById('admin-jobs-count');
  const filterEl = document.getElementById('admin-jobs-filter');
  const bannerEl = document.getElementById('admin-jobs-banner');
  const loadingEl = document.getElementById('admin-jobs-loading');
  const formPanel = document.getElementById('admin-job-form-panel');
  const form = document.getElementById('admin-job-form');
  const formTitle = document.getElementById('admin-job-form-title');
  const formError = document.getElementById('admin-job-form-error');
  const saveBtn = document.getElementById('admin-job-save');
  const newBtn = document.getElementById('admin-job-new');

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
      loginError.textContent = '';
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
    if (/CAREERS_ADMIN_TOKEN|BLOB_|Unauthorized/i.test(msg)) return fallback;
    return msg;
  }

  function loginMessage(status, value) {
    if (status === 401) return 'That access token is not valid.';
    if (status === 429) return 'Too many attempts. Wait a few minutes and try again.';
    if (status === 503) return safeAdminMessage(value, 'Hiring access is not available right now.');
    return safeAdminMessage(value, 'The jobs editor could not be opened.');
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

  function showFormError(message) {
    if (!message) {
      formError.hidden = true;
      formError.textContent = '';
      return;
    }
    formError.hidden = false;
    formError.textContent = message;
  }

  function setLoading(isLoading) {
    loadingEl.hidden = !isLoading;
    if (isLoading) {
      emptyEl.hidden = true;
      listEl.innerHTML = '';
    }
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
    saveBtn.textContent = 'Save job';
    showFormError('');
  }

  function openForm(job) {
    resetForm();
    formPanel.hidden = false;
    newBtn.disabled = true;
    if (!job) {
      document.getElementById('job-title').focus();
      formPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    formTitle.textContent = 'Edit job';
    saveBtn.textContent = 'Save changes';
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
    formPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function closeForm() {
    formPanel.hidden = true;
    newBtn.disabled = false;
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

    if (jobs.length === 0) {
      emptyCopy.textContent = 'No jobs yet. Create a job to add an opening.';
      emptyEl.hidden = false;
    } else if (rows.length === 0) {
      emptyCopy.textContent = 'No jobs match this filter.';
      emptyEl.hidden = false;
    } else {
      emptyEl.hidden = true;
    }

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

  async function loadJobs(successMessage) {
    setLoading(true);
    try {
      const response = await fetch('/api/admin-jobs', { headers: authHeaders(), cache: 'no-store' });
      const data = await response.json().catch(() => ({}));
      if (response.status === 401 || response.status === 429 || response.status === 503) {
        setToken('');
        showLogin(loginMessage(response.status, data.error));
        return;
      }
      if (!response.ok) {
        showEditor();
        emptyEl.hidden = true;
        showBanner(safeAdminMessage(data.error, 'Jobs could not be loaded.'), 'error');
        return;
      }
      jobs = Array.isArray(data.jobs) ? data.jobs : [];
      showEditor();
      render();
      if (successMessage) showBanner(successMessage, 'success');
      else showBanner('');
    } catch (_) {
      showEditor();
      showBanner('Jobs could not be loaded. Check your connection and try again.', 'error');
    } finally {
      setLoading(false);
    }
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
      showLogin(loginMessage(401, data.error));
      return null;
    }
    if (!response.ok) {
      const message = safeAdminMessage(data.error, 'The job could not be saved.');
      showFormError(message);
      showBanner(message, 'error');
      return null;
    }
    return data.job;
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
    await loadJobs();
    loginSubmit.disabled = false;
    loginSubmit.textContent = 'Open jobs';
  });

  document.getElementById('admin-signout').addEventListener('click', () => {
    setToken('');
    jobs = [];
    listEl.innerHTML = '';
    closeForm();
    showBanner('');
    const tokenInput = document.getElementById('admin-token');
    if (tokenInput) tokenInput.value = '';
    showLogin();
  });

  newBtn.addEventListener('click', () => openForm());
  document.getElementById('admin-job-cancel').addEventListener('click', closeForm);
  filterEl.addEventListener('change', () => {
    showBanner('');
    render();
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    showFormError('');
    const payload = formPayload();
    const editing = Boolean(payload.id);
    saveBtn.disabled = true;
    saveBtn.textContent = 'Saving…';
    try {
      const job = await saveJob(payload, editing ? 'PATCH' : 'POST');
      if (!job) return;
      closeForm();
      const message = job.status === 'published'
        ? (editing ? 'Job updated. It is visible on the careers page.' : 'Job saved. It now appears on the careers page.')
        : (editing ? 'Job updated and kept unpublished.' : 'Job saved as unpublished.');
      await loadJobs(message);
    } catch (_) {
      showFormError('The job could not be saved. Check your connection and try again.');
    } finally {
      saveBtn.disabled = false;
      saveBtn.textContent = document.getElementById('job-id').value ? 'Save changes' : 'Save job';
    }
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
      publishBtn.disabled = true;
      try {
        const job = await saveJob({ id, status }, 'PATCH');
        if (job) {
          await loadJobs(
            status === 'published'
              ? 'Job published. It now appears on the careers page.'
              : 'Job unpublished. It is hidden from the careers page.'
          );
        }
      } catch (_) {
        showBanner('The job could not be updated. Check your connection and try again.', 'error');
      } finally {
        publishBtn.disabled = false;
      }
      return;
    }

    const featureBtn = e.target.closest('[data-feature]');
    if (featureBtn && !featureBtn.disabled) {
      const id = featureBtn.getAttribute('data-feature');
      featureBtn.disabled = true;
      try {
        const job = await saveJob({ id, featured: true }, 'PATCH');
        if (job) await loadJobs('Job marked as featured.');
      } catch (_) {
        showBanner('The job could not be featured. Check your connection and try again.', 'error');
      } finally {
        featureBtn.disabled = false;
      }
    }
  });

  stripTokenFromUrl();

  if (token()) loadJobs();
  else showLogin();
});
