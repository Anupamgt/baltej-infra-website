const {
  json,
  error,
  tooMany,
  requireAdmin,
  withSecurityHeaders,
  publicFailure,
  readBodyBytes,
  contentType,
  clientIp,
} = require('./http');
const {
  listPublishedJobs,
  getPublishedJob,
  listAllJobs,
  createJob,
  updateJob,
} = require('./jobs');
const {
  saveApplication,
  listApplications,
  updateApplicationStatus,
  readResume,
} = require('./store');
const { hit } = require('./rate-limit');
const {
  MAX_REQUEST_BYTES,
  MAX_ADMIN_JSON_BYTES,
  MAX_ADMIN_JOB_JSON_BYTES,
  HONEYPOT_FIELD,
  applyRateLimit,
  applyRateWindowMs,
} = require('./limits');

const CONTACT_EMAIL = 'balltejinfra@gmail.com';
const SAVE_FAILED_MESSAGE = `The application could not be saved. If this keeps happening, email ${CONTACT_EMAIL}.`;

function publicJob(job) {
  return {
    id: job.id,
    title: job.title,
    team: job.team,
    teamLabel: job.teamLabel,
    location: job.location,
    locationLabel: job.locationLabel,
    type: job.type,
    experience: job.experience,
    featured: Boolean(job.featured),
    summary: job.summary,
    requirements: job.requirements || [],
  };
}

async function handleJobs(request) {
  if (request.method !== 'GET') return error('Method not allowed', 405);
  try {
    const url = new URL(request.url);
    const id = url.searchParams.get('id');
    if (id) {
      const job = await getPublishedJob(id);
      if (!job) return error('Role not found', 404);
      return json({ job: publicJob(job) });
    }
    const jobs = await listPublishedJobs();
    return json({ jobs: jobs.map(publicJob) });
  } catch (err) {
    return publicFailure(err, 'Roles could not be loaded.');
  }
}

function clean(value, max = 200) {
  return String(value || '')
    .trim()
    .slice(0, max);
}

function validEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function honeypotTripped(form) {
  return Boolean(clean(form.get(HONEYPOT_FIELD), 200));
}

async function parseApplicationForm(request) {
  const type = contentType(request);
  if (type !== 'multipart/form-data') {
    const err = new Error('Submit the application as form data, including the resume file.');
    err.status = 415;
    throw err;
  }

  let bytes;
  try {
    bytes = await readBodyBytes(request, MAX_REQUEST_BYTES);
  } catch (err) {
    if (err.status === 413) throw err;
    const parseErr = new Error('Submit the application as form data, including the resume file.');
    parseErr.status = 400;
    throw parseErr;
  }

  try {
    const headers = new Headers(request.headers);
    return await new Request(request.url, {
      method: 'POST',
      headers,
      body: bytes,
    }).formData();
  } catch (_) {
    const err = new Error('Submit the application as form data, including the resume file.');
    err.status = 400;
    throw err;
  }
}

async function handleApplications(request) {
  if (request.method !== 'POST') return error('Method not allowed', 405);

  const ip = clientIp(request);
  const limited = hit(`apply:${ip}`, applyRateLimit(), applyRateWindowMs());
  if (!limited.allowed) return tooMany(limited.retryAfterSec);

  let form;
  try {
    form = await parseApplicationForm(request);
  } catch (err) {
    return publicFailure(err, 'Submit the application as form data, including the resume file.');
  }

  if (honeypotTripped(form)) {
    return error('The application could not be submitted.', 400);
  }

  const jobId = clean(form.get('jobId') || form.get('role'), 120);
  const job = await getPublishedJob(jobId);
  if (!job) return error('This role is no longer open.', 400);

  const name = clean(form.get('name'), 120);
  const email = clean(form.get('email'), 160).toLowerCase();
  const phone = clean(form.get('phone'), 40);
  const location = clean(form.get('location'), 120);
  const cover = clean(form.get('cover'), 2000);
  const consent = String(form.get('consent') || '') === 'true' || form.get('consent') === 'on';
  const resume = form.get('resume');

  if (!name || !email || !phone) {
    return error('Name, email, and phone are required.', 400);
  }
  if (!validEmail(email)) {
    return error('Enter a valid email address.', 400);
  }
  if (!consent) {
    return error('Please agree to be contacted about this role.', 400);
  }
  if (!resume || typeof resume === 'string') {
    return error('Please upload a resume (PDF or Word, max 4 MB).', 400);
  }

  try {
    const application = await saveApplication(
      {
        jobId: job.id,
        role: job.title,
        name,
        email,
        phone,
        location,
        cover,
      },
      resume
    );
    return json(
      {
        ok: true,
        id: application.id,
        role: application.role,
        resumeName: application.resumeName,
      },
      201
    );
  } catch (err) {
    return publicFailure(err, SAVE_FAILED_MESSAGE);
  }
}

function downloadName(filename) {
  return String(filename || 'resume')
    .replace(/["\r\n]/g, '')
    .slice(0, 120) || 'resume';
}

async function handleAdmin(request) {
  const denied = requireAdmin(request);
  if (denied) return denied;

  const url = new URL(request.url);
  const resumeId = url.searchParams.get('resume');

  if (request.method === 'GET' && resumeId) {
    try {
      const { application, bytes } = await readResume(resumeId);
      return withSecurityHeaders(
        new Response(bytes, {
          status: 200,
          headers: {
            'content-type': 'application/octet-stream',
            'content-disposition': `attachment; filename="${downloadName(application.resumeName)}"`,
            'cache-control': 'no-store, private',
            pragma: 'no-cache',
            'x-content-type-options': 'nosniff',
          },
        })
      );
    } catch (err) {
      return publicFailure(err, 'Resume could not be loaded.');
    }
  }

  if (request.method === 'GET') {
    try {
      const applications = await listApplications();
      return json({ applications });
    } catch (err) {
      return publicFailure(err, 'Applications could not be loaded.');
    }
  }

  if (request.method === 'PATCH') {
    const type = contentType(request);
    if (type !== 'application/json') {
      return error('Send JSON with id and status.', 415);
    }
    let body;
    try {
      const bytes = await readBodyBytes(request, MAX_ADMIN_JSON_BYTES);
      body = JSON.parse(bytes.toString('utf8') || '{}');
    } catch (err) {
      if (err && err.status === 413) return error('Request body is too large.', 413);
      return error('Send JSON with id and status.', 400);
    }
    try {
      const application = await updateApplicationStatus(body.id, body.status);
      return json({ application });
    } catch (err) {
      return publicFailure(err, 'Status could not be updated.');
    }
  }

  return error('Method not allowed', 405);
}

async function parseAdminJson(request, maxBytes) {
  const type = contentType(request);
  if (type !== 'application/json') {
    const err = new Error('Send JSON.');
    err.status = 415;
    throw err;
  }
  try {
    const bytes = await readBodyBytes(request, maxBytes);
    return JSON.parse(bytes.toString('utf8') || '{}');
  } catch (err) {
    if (err && err.status === 413) throw err;
    const parseErr = new Error('Send valid JSON.');
    parseErr.status = 400;
    throw parseErr;
  }
}

async function handleAdminJobs(request) {
  const denied = requireAdmin(request);
  if (denied) return denied;

  if (request.method === 'GET') {
    try {
      const jobs = await listAllJobs();
      return json({ jobs });
    } catch (err) {
      return publicFailure(err, 'Jobs could not be loaded.');
    }
  }

  if (request.method === 'POST') {
    let body;
    try {
      body = await parseAdminJson(request, MAX_ADMIN_JOB_JSON_BYTES);
    } catch (err) {
      if (err && err.status === 413) return error('Request body is too large.', 413);
      if (err && err.status === 415) return error('Send JSON with the job fields.', 415);
      return error('Send JSON with the job fields.', 400);
    }
    try {
      const job = await createJob(body);
      return json({ job }, 201);
    } catch (err) {
      return publicFailure(err, 'The job could not be saved.');
    }
  }

  if (request.method === 'PATCH') {
    let body;
    try {
      body = await parseAdminJson(request, MAX_ADMIN_JOB_JSON_BYTES);
    } catch (err) {
      if (err && err.status === 413) return error('Request body is too large.', 413);
      if (err && err.status === 415) return error('Send JSON with the job id and fields to update.', 415);
      return error('Send JSON with the job id and fields to update.', 400);
    }
    try {
      const job = await updateJob(body.id, body);
      return json({ job });
    } catch (err) {
      return publicFailure(err, 'The job could not be saved.');
    }
  }

  return error('Method not allowed', 405);
}

module.exports = {
  handleJobs,
  handleApplications,
  handleAdmin,
  handleAdminJobs,
};
