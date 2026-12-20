const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { handleJobs, handleApplications, handleAdmin, handleAdminJobs } = require('../lib/handlers');
const { clientIp, LOCAL_CLIENT_IP_HEADER } = require('../lib/http');
const { resetRateLimits } = require('../lib/rate-limit');
const { MAX_REQUEST_BYTES, MAX_RESUME_BYTES } = require('../lib/limits');
const { safeFilename, assertSafeResumeKey } = require('../lib/store');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'baltej-careers-'));

before(() => {
  process.env.CAREERS_DATA_DIR = dataDir;
  process.env.CAREERS_ADMIN_TOKEN = 'test-admin-token';
  delete process.env.BLOB_READ_WRITE_TOKEN;
  delete process.env.BLOB_STORE_ID;
  delete process.env.VERCEL;
});

beforeEach(() => {
  resetRateLimits();
  process.env.CAREERS_ADMIN_TOKEN = 'test-admin-token';
  delete process.env.VERCEL;
  delete process.env.BLOB_READ_WRITE_TOKEN;
  delete process.env.BLOB_STORE_ID;
  delete process.env.CAREERS_APPLY_RATE_LIMIT;
  delete process.env.CAREERS_ADMIN_RATE_LIMIT;
  const jobsFile = path.join(dataDir, 'jobs.json');
  if (fs.existsSync(jobsFile)) fs.unlinkSync(jobsFile);
});

after(() => {
  fs.rmSync(dataDir, { recursive: true, force: true });
});

function jsonRequest(url, options) {
  return new Request(url, options);
}

function applyForm(overrides = {}) {
  const form = new FormData();
  form.set('jobId', overrides.jobId || 'site-engineer');
  form.set('name', overrides.name || 'Asha Verma');
  form.set('email', overrides.email || 'asha@example.com');
  form.set('phone', overrides.phone || '9816961415');
  form.set('location', overrides.location || 'Panchkula');
  form.set('cover', overrides.cover || 'Available immediately.');
  form.set('consent', 'true');
  if (overrides.honeypot) form.set('company_website', overrides.honeypot);
  if (overrides.resume !== null) {
    form.set(
      'resume',
      overrides.resume ||
        new File(['%PDF-1.4 sample'], 'asha-resume.pdf', { type: 'application/pdf' })
    );
  }
  return form;
}

function localIpHeaders(ip) {
  return {
    [LOCAL_CLIENT_IP_HEADER]: ip,
    'x-forwarded-for': '198.51.100.1',
  };
}

function applyRequest(form, ip = '203.0.113.10') {
  return jsonRequest('http://localhost/api/applications', {
    method: 'POST',
    headers: localIpHeaders(ip),
    body: form,
  });
}

function assertApiHeaders(response) {
  assert.match(response.headers.get('cache-control') || '', /no-store/);
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
}

test('GET /api/jobs lists published roles', async () => {
  const response = await handleJobs(jsonRequest('http://localhost/api/jobs'));
  assert.equal(response.status, 200);
  assertApiHeaders(response);
  const data = await response.json();
  assert.equal(data.jobs.length, 6);
  assert.equal(data.jobs[0].id, 'site-engineer');
  assert.equal(data.jobs[0].status, undefined);
});

test('GET /api/jobs?id= returns one role by id or title', async () => {
  const byId = await handleJobs(jsonRequest('http://localhost/api/jobs?id=qaqc'));
  assert.equal(byId.status, 200);
  const idBody = await byId.json();
  assert.equal(idBody.job.title, 'QA / QC Engineer');

  const byTitle = await handleJobs(
    jsonRequest('http://localhost/api/jobs?id=' + encodeURIComponent('QA / QC Engineer'))
  );
  assert.equal(byTitle.status, 200);
});

test('POST /api/applications stores a resume and admin can read it', async () => {
  const created = await handleApplications(applyRequest(applyForm(), '203.0.113.11'));
  assert.equal(created.status, 201);
  assertApiHeaders(created);
  const createdBody = await created.json();
  assert.equal(createdBody.ok, true);
  assert.equal(createdBody.role, 'Site Engineer — Highways');

  const denied = await handleAdmin(
    jsonRequest('http://localhost/api/admin', { headers: localIpHeaders('203.0.113.11') })
  );
  assert.equal(denied.status, 401);

  const listed = await handleAdmin(
    jsonRequest('http://localhost/api/admin', {
      headers: { authorization: 'Bearer test-admin-token' },
    })
  );
  assert.equal(listed.status, 200);
  const listedBody = await listed.json();
  assert.equal(listedBody.applications.length, 1);
  assert.equal(listedBody.applications[0].email, 'asha@example.com');

  const resumeDenied = await handleAdmin(
    jsonRequest(`http://localhost/api/admin?resume=${createdBody.id}`, {
      headers: localIpHeaders('203.0.113.12'),
    })
  );
  assert.equal(resumeDenied.status, 401);

  const resume = await handleAdmin(
    jsonRequest(`http://localhost/api/admin?resume=${createdBody.id}`, {
      headers: { authorization: 'Bearer test-admin-token' },
    })
  );
  assert.equal(resume.status, 200);
  assertApiHeaders(resume);
  assert.match(resume.headers.get('cache-control') || '', /private/);
  const bytes = Buffer.from(await resume.arrayBuffer());
  assert.equal(bytes.toString(), '%PDF-1.4 sample');

  const patched = await handleAdmin(
    jsonRequest('http://localhost/api/admin', {
      method: 'PATCH',
      headers: {
        authorization: 'Bearer test-admin-token',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ id: createdBody.id, status: 'reviewing' }),
    })
  );
  assert.equal(patched.status, 200);
  const patchedBody = await patched.json();
  assert.equal(patchedBody.application.status, 'reviewing');
});

test('POST /api/applications rejects a missing resume', async () => {
  const response = await handleApplications(
    applyRequest(applyForm({ resume: null, jobId: 'hr', name: 'No Resume', email: 'none@example.com' }), '203.0.113.13')
  );
  assert.equal(response.status, 400);
});

test('POST /api/applications rejects an oversized body before parsing', async () => {
  const body = Buffer.alloc(MAX_REQUEST_BYTES + 1, 1);
  const response = await handleApplications(
    jsonRequest('http://localhost/api/applications', {
      method: 'POST',
      headers: {
        'content-type': 'multipart/form-data; boundary=oversized',
        'content-length': String(body.length),
        ...localIpHeaders('203.0.113.14'),
      },
      body,
    })
  );
  assert.equal(response.status, 413);
  const payload = await response.json();
  assert.equal(payload.error, 'Request body is too large.');
  assert.equal(payload.stack, undefined);
});

test('POST /api/applications rejects a resume larger than 4 MB', async () => {
  const huge = new File([Buffer.alloc(MAX_RESUME_BYTES + 1, 2)], 'huge.pdf', {
    type: 'application/pdf',
  });
  const response = await handleApplications(
    applyRequest(applyForm({ resume: huge, email: 'huge@example.com' }), '203.0.113.15')
  );
  assert.equal(response.status, 400);
  const payload = await response.json();
  assert.match(payload.error, /4 MB/);
});

test('POST /api/applications rejects a non-multipart content type', async () => {
  const response = await handleApplications(
    jsonRequest('http://localhost/api/applications', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...localIpHeaders('203.0.113.16'),
      },
      body: JSON.stringify({ name: 'Nope' }),
    })
  );
  assert.equal(response.status, 415);
});

test('POST /api/applications rejects a disallowed resume type', async () => {
  const exe = new File(['MZ'], 'malware.exe', { type: 'application/x-msdownload' });
  const badExt = await handleApplications(
    applyRequest(applyForm({ resume: exe, email: 'exe@example.com' }), '203.0.113.17')
  );
  assert.equal(badExt.status, 400);

  const mismatched = new File(['<html></html>'], 'notes.pdf', { type: 'text/html' });
  const badMime = await handleApplications(
    applyRequest(applyForm({ resume: mismatched, email: 'html@example.com' }), '203.0.113.18')
  );
  assert.equal(badMime.status, 400);
});

test('POST /api/applications sanitizes path traversal in resume filenames', async () => {
  const resume = new File(['%PDF-1.4 traversal'], '../../etc/passwd.pdf', {
    type: 'application/pdf',
  });
  const created = await handleApplications(
    applyRequest(applyForm({ resume, email: 'path@example.com' }), '203.0.113.19')
  );
  assert.equal(created.status, 201);
  const createdBody = await created.json();
  assert.equal(createdBody.resumeName, 'passwd.pdf');

  const stored = fs.readdirSync(path.join(dataDir, 'resumes'));
  assert.equal(stored.some((name) => name.includes('..') || name.includes('/') || name.includes('\\')), false);
  assert.equal(fs.existsSync('/etc/passwd.pdf'), false);

  assert.equal(safeFilename('../../etc/passwd.pdf').includes('..'), false);
  assert.throws(() => assertSafeResumeKey('../applications.json'));
});

test('POST /api/applications rejects a filled honeypot field', async () => {
  const response = await handleApplications(
    applyRequest(applyForm({ honeypot: 'https://spam.example', email: 'bot@example.com' }), '203.0.113.20')
  );
  assert.equal(response.status, 400);

  const listed = await handleAdmin(
    jsonRequest('http://localhost/api/admin', {
      headers: { authorization: 'Bearer test-admin-token' },
    })
  );
  const listedBody = await listed.json();
  assert.equal(
    listedBody.applications.some((item) => item.email === 'bot@example.com'),
    false
  );
});

test('POST /api/applications is rate-limited per IP', async () => {
  process.env.CAREERS_APPLY_RATE_LIMIT = '2';
  const ip = '203.0.113.21';
  const first = await handleApplications(applyRequest(applyForm({ email: 'one@example.com' }), ip));
  const second = await handleApplications(applyRequest(applyForm({ email: 'two@example.com' }), ip));
  const third = await handleApplications(applyRequest(applyForm({ email: 'three@example.com' }), ip));
  assert.equal(first.status, 201);
  assert.equal(second.status, 201);
  assert.equal(third.status, 429);
  assert.ok(third.headers.get('retry-after'));
});

test('admin routes require CAREERS_ADMIN_TOKEN and reject a missing bearer token', async () => {
  const missing = await handleAdmin(
    jsonRequest('http://localhost/api/admin', { headers: localIpHeaders('203.0.113.22') })
  );
  assert.equal(missing.status, 401);

  const wrong = await handleAdmin(
    jsonRequest('http://localhost/api/admin', {
      headers: {
        authorization: 'Bearer wrong-token',
        ...localIpHeaders('203.0.113.22'),
      },
    })
  );
  assert.equal(wrong.status, 401);

  delete process.env.CAREERS_ADMIN_TOKEN;
  const unconfigured = await handleAdmin(jsonRequest('http://localhost/api/admin'));
  assert.equal(unconfigured.status, 503);
  const body = await unconfigured.json();
  assert.match(body.error, /Hiring access is not configured/);
  assert.equal(String(body.error).includes('CAREERS_ADMIN_TOKEN'), false);
  assert.equal(JSON.stringify(body).includes('test-admin-token'), false);
});

test('failed admin auth is rate-limited per IP', async () => {
  process.env.CAREERS_ADMIN_RATE_LIMIT = '2';
  const ip = '203.0.113.23';
  const headers = { authorization: 'Bearer nope', ...localIpHeaders(ip) };
  const first = await handleAdmin(jsonRequest('http://localhost/api/admin', { headers }));
  const second = await handleAdmin(jsonRequest('http://localhost/api/admin', { headers }));
  const third = await handleAdmin(jsonRequest('http://localhost/api/admin', { headers }));
  assert.equal(first.status, 401);
  assert.equal(second.status, 401);
  assert.equal(third.status, 429);
});

test('local rate limiting ignores spoofed X-Forwarded-For', async () => {
  process.env.CAREERS_APPLY_RATE_LIMIT = '1';
  const headers = {
    [LOCAL_CLIENT_IP_HEADER]: '203.0.113.30',
    'x-forwarded-for': '198.51.100.30',
  };
  const first = await handleApplications(
    jsonRequest('http://localhost/api/applications', {
      method: 'POST',
      headers,
      body: applyForm({ email: 'local-one@example.com' }),
    })
  );
  const second = await handleApplications(
    jsonRequest('http://localhost/api/applications', {
      method: 'POST',
      headers: {
        [LOCAL_CLIENT_IP_HEADER]: '203.0.113.30',
        'x-forwarded-for': '198.51.100.31',
      },
      body: applyForm({ email: 'local-two@example.com' }),
    })
  );
  assert.equal(first.status, 201);
  assert.equal(second.status, 429);
  assert.equal(
    clientIp(jsonRequest('http://localhost/api/jobs', { headers: { 'x-forwarded-for': '198.51.100.99' } })),
    'unknown'
  );
});

test('Vercel rate limiting trusts forwarded client IPs', async () => {
  process.env.VERCEL = '1';
  process.env.CAREERS_ADMIN_RATE_LIMIT = '1';
  const first = await handleAdmin(
    jsonRequest('http://localhost/api/admin', {
      headers: { authorization: 'Bearer nope', 'x-forwarded-for': '203.0.113.40' },
    })
  );
  const secondSame = await handleAdmin(
    jsonRequest('http://localhost/api/admin', {
      headers: { authorization: 'Bearer nope', 'x-forwarded-for': '203.0.113.40' },
    })
  );
  const otherIp = await handleAdmin(
    jsonRequest('http://localhost/api/admin', {
      headers: { authorization: 'Bearer nope', 'x-forwarded-for': '203.0.113.41' },
    })
  );
  assert.equal(first.status, 401);
  assert.equal(secondSame.status, 429);
  assert.equal(otherIp.status, 401);
});

test('application save failures stay generic and name the public contact email', async () => {
  const { publicFailure } = require('../lib/http');
  const leaked = new Error("EACCES: permission denied, open '/workspace/data/careers/applications.json'");
  const response = publicFailure(
    leaked,
    'The application could not be saved. If this keeps happening, email balltejinfra@gmail.com.'
  );
  const payload = await response.json();
  assert.equal(response.status, 500);
  assert.match(payload.error, /balltejinfra@gmail\.com/);
  assert.equal(String(payload.error).includes('EACCES'), false);
  assert.equal(String(payload.error).includes('/workspace'), false);
  assert.equal(String(payload.error).includes('applications.json'), false);
});

test('Vercel refuses disk writes when Blob is not configured', async () => {
  process.env.VERCEL = '1';
  const response = await handleApplications(
    applyRequest(applyForm({ email: 'vercel@example.com' }), '203.0.113.24')
  );
  assert.equal(response.status, 503);
  const payload = await response.json();
  assert.match(payload.error, /Blob/);
  assert.equal(payload.stack, undefined);
  assert.equal(String(payload.error).includes(dataDir), false);
});

function adminJobsRequest(method, body, token = 'test-admin-token') {
  const headers = {};
  if (token) headers.authorization = `Bearer ${token}`;
  if (body) headers['content-type'] = 'application/json';
  return jsonRequest('http://localhost/api/admin-jobs', {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
}

const sampleJob = {
  title: 'Planning Engineer',
  team: 'engineering',
  location: 'jaipur',
  type: 'Full-time',
  experience: '4–7 yrs',
  summary: 'Prepare look-ahead programmes for highway packages.',
  requirements: ['Planning software experience', 'Site coordination'],
  status: 'published',
  featured: false,
};

test('GET /api/admin-jobs requires the admin bearer token', async () => {
  const missing = await handleAdminJobs(
    jsonRequest('http://localhost/api/admin-jobs', { headers: localIpHeaders('203.0.113.50') })
  );
  assert.equal(missing.status, 401);

  const listed = await handleAdminJobs(adminJobsRequest('GET'));
  assert.equal(listed.status, 200);
  assertApiHeaders(listed);
  const payload = await listed.json();
  assert.equal(payload.jobs.length, 6);
  assert.equal(payload.jobs.some((job) => job.status === 'published'), true);
});

test('admin can create, publish, and unpublish a job for the public listing', async () => {
  const created = await handleAdminJobs(adminJobsRequest('POST', sampleJob));
  assert.equal(created.status, 201);
  const createdBody = await created.json();
  assert.equal(createdBody.job.title, 'Planning Engineer');
  assert.equal(createdBody.job.status, 'published');
  assert.equal(createdBody.job.id, 'planning-engineer');

  const publicListed = await handleJobs(jsonRequest('http://localhost/api/jobs'));
  const publicBody = await publicListed.json();
  assert.equal(publicBody.jobs.some((job) => job.id === 'planning-engineer'), true);
  assert.equal(publicBody.jobs.find((job) => job.id === 'planning-engineer').status, undefined);

  const unpublished = await handleAdminJobs(
    adminJobsRequest('PATCH', { id: 'planning-engineer', status: 'draft' })
  );
  assert.equal(unpublished.status, 200);
  const unpublishedBody = await unpublished.json();
  assert.equal(unpublishedBody.job.status, 'draft');

  const publicAfter = await handleJobs(jsonRequest('http://localhost/api/jobs'));
  const publicAfterBody = await publicAfter.json();
  assert.equal(publicAfterBody.jobs.some((job) => job.id === 'planning-engineer'), false);

  const adminListed = await handleAdminJobs(adminJobsRequest('GET'));
  const adminBody = await adminListed.json();
  assert.equal(adminBody.jobs.some((job) => job.id === 'planning-engineer' && job.status === 'draft'), true);
});

test('admin job writes validate input and reject a missing token', async () => {
  const denied = await handleAdminJobs(
    adminJobsRequest('POST', sampleJob, '')
  );
  assert.equal(denied.status, 401);

  const invalid = await handleAdminJobs(
    adminJobsRequest('POST', { ...sampleJob, title: '', requirements: [] })
  );
  assert.equal(invalid.status, 400);
  const invalidBody = await invalid.json();
  assert.match(invalidBody.error, /Title|requirement/i);

  const updated = await handleAdminJobs(
    adminJobsRequest('PATCH', {
      id: 'hr',
      title: 'HR Coordinator',
      featured: true,
    })
  );
  assert.equal(updated.status, 200);
  const updatedBody = await updated.json();
  assert.equal(updatedBody.job.title, 'HR Coordinator');
  assert.equal(updatedBody.job.featured, true);

  const publicListed = await handleJobs(jsonRequest('http://localhost/api/jobs'));
  const publicBody = await publicListed.json();
  const featured = publicBody.jobs.filter((job) => job.featured);
  assert.equal(featured.length, 1);
  assert.equal(featured[0].id, 'hr');
  assert.equal(publicBody.jobs.find((job) => job.id === 'hr').title, 'HR Coordinator');
});

test('Vercel refuses admin job saves when Blob is not configured', async () => {
  process.env.VERCEL = '1';
  const publicListed = await handleJobs(jsonRequest('http://localhost/api/jobs'));
  assert.equal(publicListed.status, 200);
  const publicBody = await publicListed.json();
  assert.equal(publicBody.jobs.length, 6);

  const saved = await handleAdminJobs(adminJobsRequest('POST', sampleJob));
  assert.equal(saved.status, 503);
  const payload = await saved.json();
  assert.match(payload.error, /Blob/);
  assert.equal(payload.stack, undefined);
  assert.equal(fs.existsSync(path.join(dataDir, 'jobs.json')), false);
});
