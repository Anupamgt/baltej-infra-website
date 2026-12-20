const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { handleJobs, handleApplications, handleAdmin } = require('../lib/handlers');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'baltej-careers-'));

before(() => {
  process.env.CAREERS_DATA_DIR = dataDir;
  process.env.CAREERS_ADMIN_TOKEN = 'test-admin-token';
  delete process.env.BLOB_READ_WRITE_TOKEN;
  delete process.env.VERCEL;
});

after(() => {
  fs.rmSync(dataDir, { recursive: true, force: true });
});

function jsonRequest(url, options) {
  return new Request(url, options);
}

test('GET /api/jobs lists published roles', async () => {
  const response = await handleJobs(jsonRequest('http://localhost/api/jobs'));
  assert.equal(response.status, 200);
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
  const form = new FormData();
  form.set('jobId', 'site-engineer');
  form.set('name', 'Asha Verma');
  form.set('email', 'asha@example.com');
  form.set('phone', '9816961415');
  form.set('location', 'Panchkula');
  form.set('cover', 'Available immediately.');
  form.set('consent', 'true');
  form.set('resume', new File(['%PDF-1.4 sample'], 'asha-resume.pdf', { type: 'application/pdf' }));

  const created = await handleApplications(
    jsonRequest('http://localhost/api/applications', { method: 'POST', body: form })
  );
  assert.equal(created.status, 201);
  const createdBody = await created.json();
  assert.equal(createdBody.ok, true);
  assert.equal(createdBody.role, 'Site Engineer — Highways');

  const denied = await handleAdmin(jsonRequest('http://localhost/api/admin'));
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

  const resume = await handleAdmin(
    jsonRequest(`http://localhost/api/admin?resume=${createdBody.id}`, {
      headers: { authorization: 'Bearer test-admin-token' },
    })
  );
  assert.equal(resume.status, 200);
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
  const form = new FormData();
  form.set('jobId', 'hr');
  form.set('name', 'No Resume');
  form.set('email', 'none@example.com');
  form.set('phone', '9999999999');
  form.set('consent', 'true');

  const response = await handleApplications(
    jsonRequest('http://localhost/api/applications', { method: 'POST', body: form })
  );
  assert.equal(response.status, 400);
});
