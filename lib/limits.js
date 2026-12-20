/** Stay under Vercel's 4.5 MB function body cap. */
const VERCEL_BODY_CAP_BYTES = Math.floor(4.5 * 1024 * 1024);
const MAX_REQUEST_BYTES = VERCEL_BODY_CAP_BYTES - 1;
const MAX_RESUME_BYTES = 4 * 1024 * 1024;
const MAX_ADMIN_JSON_BYTES = 16 * 1024;
const MAX_ADMIN_JOB_JSON_BYTES = 32 * 1024;

const ALLOWED_RESUME_EXT = new Set(['pdf', 'doc', 'docx']);
const ALLOWED_RESUME_TYPES = {
  pdf: new Set(['application/pdf', 'application/x-pdf']),
  doc: new Set(['application/msword']),
  docx: new Set([
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ]),
};
const GENERIC_RESUME_TYPES = new Set(['', 'application/octet-stream', 'binary/octet-stream']);

const HONEYPOT_FIELD = 'company_website';

function intEnv(name, fallback) {
  const raw = process.env[name];
  if (raw == null || raw === '') return fallback;
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : fallback;
}

function applyRateLimit() {
  return intEnv('CAREERS_APPLY_RATE_LIMIT', 8);
}

function applyRateWindowMs() {
  return intEnv('CAREERS_APPLY_RATE_WINDOW_MS', 15 * 60 * 1000);
}

function adminRateLimit() {
  return intEnv('CAREERS_ADMIN_RATE_LIMIT', 8);
}

function adminRateWindowMs() {
  return intEnv('CAREERS_ADMIN_RATE_WINDOW_MS', 15 * 60 * 1000);
}

module.exports = {
  VERCEL_BODY_CAP_BYTES,
  MAX_REQUEST_BYTES,
  MAX_RESUME_BYTES,
  MAX_ADMIN_JSON_BYTES,
  MAX_ADMIN_JOB_JSON_BYTES,
  ALLOWED_RESUME_EXT,
  ALLOWED_RESUME_TYPES,
  GENERIC_RESUME_TYPES,
  HONEYPOT_FIELD,
  applyRateLimit,
  applyRateWindowMs,
  adminRateLimit,
  adminRateWindowMs,
};
