/**
 * Job application page. Submits to the standalone careers API.
 * Route: apply.html?job=<id>  (legacy apply.html?role=<title> still works)
 */

const MAX_RESUME_BYTES = 4 * 1024 * 1024;
const ALLOWED_EXT = ['pdf', 'doc', 'docx'];
const CONTACT_EMAIL = 'info@baltejinfra.com';

document.addEventListener('DOMContentLoaded', async () => {
  const params = new URLSearchParams(window.location.search);
  const requested = params.get('job') || params.get('role') || params.get('id') || '';

  initResumeUpload();

  const job = await loadJob(requested);
  if (!job) {
    showUnavailable(
      requested
        ? 'This role is not open. Choose another opening, or email info@baltejinfra.com.'
        : 'Choose a role from the careers page before applying.'
    );
    return;
  }

  fillJobBanner(job);
  initApplicationForm(job);
});

async function loadJob(idOrTitle) {
  if (!idOrTitle) return null;

  try {
    const response = await fetch(`/api/jobs?id=${encodeURIComponent(idOrTitle)}`, {
      cache: 'no-store',
    });
    if (response.ok) {
      const data = await response.json();
      if (data.job) return data.job;
    }
  } catch (_) {
    /* fall through to jobs.json */
  }

  try {
    const fallback = await fetch('jobs.json', { cache: 'no-store' });
    if (!fallback.ok) return null;
    const jobs = await fallback.json();
    return (
      jobs.find(
        (job) =>
          job.status !== 'draft' && (job.id === idOrTitle || job.title === idOrTitle)
      ) || null
    );
  } catch (_) {
    return null;
  }
}

function fillJobBanner(job) {
  document.getElementById('apply-job-title').textContent = job.title;
  document.getElementById('apply-job-meta').textContent = `${job.teamLabel} · Baltej Infra LLP`;
  document.getElementById('apply-role').value = job.title;
  document.getElementById('apply-job-id').value = job.id;
  document.title = `Apply — ${job.title} | Baltej Infra`;

  const facts = document.getElementById('apply-job-facts');
  facts.innerHTML = `
    <span>${job.locationLabel}</span>
    <span>${job.type}</span>
    <span>${job.experience}</span>
  `;
}

function showUnavailable(message) {
  const formView = document.getElementById('apply-form-view');
  const unavailable = document.getElementById('apply-unavailable');
  const copy = document.getElementById('apply-unavailable-copy');
  document.getElementById('apply-job-title').textContent = 'Role unavailable';
  document.getElementById('apply-job-meta').textContent = 'Baltej Infra LLP';
  if (formView) formView.hidden = true;
  if (copy) copy.textContent = message;
  if (unavailable) unavailable.hidden = false;
}

function initResumeUpload() {
  const input = document.getElementById('apply-resume');
  const zone = document.getElementById('resume-dropzone');
  const idle = document.getElementById('resume-idle');
  const fileView = document.getElementById('resume-file');
  const nameEl = document.getElementById('resume-file-name');
  const sizeEl = document.getElementById('resume-file-size');
  const removeBtn = document.getElementById('resume-remove');
  const errorEl = document.getElementById('resume-error');
  const iconEl = document.querySelector('.resume-file-icon');

  let selectedFile = null;

  function formatSize(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  function extOf(name) {
    const parts = name.toLowerCase().split('.');
    return parts.length > 1 ? parts.pop() : '';
  }

  function showError(msg) {
    errorEl.textContent = msg;
    errorEl.hidden = false;
  }

  function clearError() {
    errorEl.hidden = true;
  }

  function setFile(file) {
    if (!file) {
      selectedFile = null;
      input.value = '';
      idle.hidden = false;
      fileView.hidden = true;
      zone.classList.remove('has-file');
      return;
    }

    const ext = extOf(file.name);
    if (!ALLOWED_EXT.includes(ext)) {
      showError('Please upload a PDF or Word file (.pdf, .doc, .docx).');
      setFile(null);
      return;
    }
    if (file.size > MAX_RESUME_BYTES) {
      showError('Resume must be 4 MB or smaller.');
      setFile(null);
      return;
    }

    clearError();
    selectedFile = file;
    nameEl.textContent = file.name;
    sizeEl.textContent = formatSize(file.size);
    if (iconEl) iconEl.textContent = ext.toUpperCase();
    idle.hidden = true;
    fileView.hidden = false;
    zone.classList.add('has-file');
  }

  zone.addEventListener('click', (e) => {
    if (e.target === removeBtn || removeBtn.contains(e.target)) return;
    input.click();
  });

  zone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      input.click();
    }
  });

  input.addEventListener('change', () => {
    const file = input.files && input.files[0];
    setFile(file || null);
  });

  ;['dragenter', 'dragover'].forEach((evt) => {
    zone.addEventListener(evt, (e) => {
      e.preventDefault();
      zone.classList.add('dragover');
    });
  });

  ;['dragleave', 'drop'].forEach((evt) => {
    zone.addEventListener(evt, (e) => {
      e.preventDefault();
      zone.classList.remove('dragover');
    });
  });

  zone.addEventListener('drop', (e) => {
    const file = e.dataTransfer?.files?.[0];
    if (file) setFile(file);
  });

  removeBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    setFile(null);
  });

  window.__getResumeFile = () => selectedFile;
}

function initApplicationForm(job) {
  const form = document.getElementById('job-application-form');
  const formView = document.getElementById('apply-form-view');
  const success = document.getElementById('apply-success');
  const successCopy = document.getElementById('apply-success-copy');
  const resumeError = document.getElementById('resume-error');
  const formError = document.getElementById('apply-form-error');
  const submitBtn = document.getElementById('apply-submit');

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    formError.hidden = true;

    const resume = window.__getResumeFile?.();
    if (!resume) {
      resumeError.hidden = false;
      resumeError.textContent = 'Please upload a resume (PDF or Word, max 4 MB).';
      document.getElementById('resume-dropzone')?.focus();
      return;
    }

    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }

    const payload = new FormData();
    payload.set('jobId', job.id);
    payload.set('name', document.getElementById('apply-name').value.trim());
    payload.set('email', document.getElementById('apply-email').value.trim());
    payload.set('phone', document.getElementById('apply-phone').value.trim());
    payload.set('location', document.getElementById('apply-location').value.trim());
    payload.set('cover', document.getElementById('apply-cover').value.trim());
    payload.set('consent', document.getElementById('apply-consent').checked ? 'true' : '');
    payload.set('resume', resume, resume.name);

    submitBtn.disabled = true;
    submitBtn.textContent = 'Submitting…';

    try {
      const response = await fetch('/api/applications', {
        method: 'POST',
        body: payload,
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || 'The application could not be saved.');
      }

      successCopy.textContent = `Application received for “${job.title}”, with ${resume.name}. The hiring team will reply by email.`;
      formView.hidden = true;
      success.hidden = false;
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (error) {
      formError.hidden = false;
      formError.textContent = `${error.message} If this keeps happening, email ${CONTACT_EMAIL}.`;
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Submit application';
    }
  });
}
