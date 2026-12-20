/**
 * Job application page. Submits to the standalone careers API.
 * Route: apply.html?job=<id>  (legacy apply.html?role=<title> still works)
 * Wrapped so helpers do not collide with app.js on the same page.
 */

(function () {
const MAX_RESUME_BYTES = 4 * 1024 * 1024;
const ALLOWED_EXT = ['pdf', 'doc', 'docx'];
const ALLOWED_MIME = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/octet-stream',
  '',
];
const CONTACT_EMAIL = 'balltejinfra@gmail.com';
const FIELD_LIMITS = {
  name: 120,
  email: 160,
  phone: 40,
  location: 120,
  cover: 2000,
};

function clipField(value, max) {
  return String(value || '')
    .trim()
    .slice(0, max);
}

function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function saveFailedMessage() {
  return `The application could not be saved. If this keeps happening, email ${CONTACT_EMAIL}.`;
}

document.addEventListener('DOMContentLoaded', async () => {
  const params = new URLSearchParams(window.location.search);
  const requested = params.get('job') || params.get('role') || params.get('id') || '';

  initResumeUpload();

  const job = await loadJob(requested);
  if (!job) {
    showUnavailable(
      requested
        ? `This role is not open. Choose another opening, or email ${CONTACT_EMAIL}.`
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
    <span>${escapeHtml(job.locationLabel)}</span>
    <span>${escapeHtml(job.type)}</span>
    <span>${escapeHtml(job.experience)}</span>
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

function resumeRejectReason(file) {
  if (!file) return 'Please upload a resume (PDF or Word, max 4 MB).';
  if (!file.size) return 'The resume file is empty. Choose a PDF or Word file.';
  const ext = extOf(file.name);
  if (!ALLOWED_EXT.includes(ext)) {
    return 'Please upload a PDF or Word file (.pdf, .doc, .docx).';
  }
  const mime = String(file.type || '').toLowerCase();
  if (!ALLOWED_MIME.includes(mime)) {
    return 'Please upload a PDF or Word file (.pdf, .doc, .docx).';
  }
  if (file.size > MAX_RESUME_BYTES) return 'Resume must be 4 MB or smaller.';
  return '';
}

function extOf(name) {
  const parts = String(name || '')
    .toLowerCase()
    .split('.');
  return parts.length > 1 ? parts.pop() : '';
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

    const reason = resumeRejectReason(file);
    if (reason) {
      showError(reason);
      setFile(null);
      return;
    }

    clearError();
    selectedFile = file;
    nameEl.textContent = file.name;
    sizeEl.textContent = formatSize(file.size);
    if (iconEl) iconEl.textContent = extOf(file.name).toUpperCase();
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

function readApplicationFields() {
  const fields = {
    name: clipField(document.getElementById('apply-name').value, FIELD_LIMITS.name),
    email: clipField(document.getElementById('apply-email').value, FIELD_LIMITS.email).toLowerCase(),
    phone: clipField(document.getElementById('apply-phone').value, FIELD_LIMITS.phone),
    location: clipField(document.getElementById('apply-location').value, FIELD_LIMITS.location),
    cover: clipField(document.getElementById('apply-cover').value, FIELD_LIMITS.cover),
  };

  document.getElementById('apply-name').value = fields.name;
  document.getElementById('apply-email').value = fields.email;
  document.getElementById('apply-phone').value = fields.phone;
  document.getElementById('apply-location').value = fields.location;
  document.getElementById('apply-cover').value = fields.cover;
  return fields;
}

function initApplicationForm(job) {
  const form = document.getElementById('job-application-form');
  const formView = document.getElementById('apply-form-view');
  const success = document.getElementById('apply-success');
  const successCopy = document.getElementById('apply-success-copy');
  const resumeError = document.getElementById('resume-error');
  const formError = document.getElementById('apply-form-error');
  const submitBtn = document.getElementById('apply-submit');
  let submitting = false;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (submitting) return;
    submitting = true;
    submitBtn.disabled = true;
    formError.hidden = true;

    const resume = window.__getResumeFile?.();
    const resumeReason = resumeRejectReason(resume);
    if (resumeReason) {
      resumeError.hidden = false;
      resumeError.textContent = resumeReason;
      document.getElementById('resume-dropzone')?.focus();
      submitting = false;
      submitBtn.disabled = false;
      return;
    }

    const fields = readApplicationFields();
    if (!fields.name || !fields.email || !fields.phone) {
      formError.hidden = false;
      formError.textContent = 'Name, email, and phone are required.';
      submitting = false;
      submitBtn.disabled = false;
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email)) {
      formError.hidden = false;
      formError.textContent = 'Enter a valid email address.';
      submitting = false;
      submitBtn.disabled = false;
      return;
    }
    if (!document.getElementById('apply-consent').checked) {
      formError.hidden = false;
      formError.textContent = 'Please agree to be contacted about this role.';
      submitting = false;
      submitBtn.disabled = false;
      return;
    }

    if (!form.checkValidity()) {
      form.reportValidity();
      submitting = false;
      submitBtn.disabled = false;
      return;
    }

    const payload = new FormData();
    payload.set('jobId', job.id);
    payload.set('name', fields.name);
    payload.set('email', fields.email);
    payload.set('phone', fields.phone);
    payload.set('location', fields.location);
    payload.set('cover', fields.cover);
    payload.set('consent', 'true');
    const honeypot = document.getElementById('apply-company-website');
    payload.set('company_website', honeypot ? honeypot.value : '');
    payload.set('resume', resume, resume.name);

    submitBtn.textContent = 'Submitting…';

    try {
      const response = await fetch('/api/applications', {
        method: 'POST',
        body: payload,
      });
      if (!response.ok) {
        throw new Error('submit-failed');
      }
      await response.json().catch(() => ({}));

      successCopy.textContent = `Application received for “${job.title}”, with ${resume.name}. The hiring team will reply by email.`;
      formView.hidden = true;
      success.hidden = false;
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (_) {
      formError.hidden = false;
      formError.textContent = saveFailedMessage();
    } finally {
      submitting = false;
      submitBtn.disabled = false;
      submitBtn.textContent = 'Submit application';
    }
  });
}
})();
