const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const MAX_RESUME_BYTES = 4 * 1024 * 1024;
const ALLOWED_EXT = new Set(['pdf', 'doc', 'docx']);

function dataDir() {
  return process.env.CAREERS_DATA_DIR || path.join(process.cwd(), 'data', 'careers');
}

function usingBlob() {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
}

function onVercel() {
  return Boolean(process.env.VERCEL);
}

function assertStorageReady() {
  if (onVercel() && !usingBlob()) {
    const err = new Error(
      'Application storage is not configured. Set BLOB_READ_WRITE_TOKEN on the Vercel project.'
    );
    err.status = 503;
    throw err;
  }
}

function ensureLocalDir() {
  fs.mkdirSync(path.join(dataDir(), 'resumes'), { recursive: true });
}

function applicationsIndexPath() {
  return path.join(dataDir(), 'applications.json');
}

function readLocalApplications() {
  ensureLocalDir();
  const file = applicationsIndexPath();
  if (!fs.existsSync(file)) return [];
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function writeLocalApplications(applications) {
  ensureLocalDir();
  fs.writeFileSync(applicationsIndexPath(), JSON.stringify(applications, null, 2));
}

function extOf(filename) {
  const parts = String(filename || '')
    .toLowerCase()
    .split('.');
  return parts.length > 1 ? parts.pop() : '';
}

function safeFilename(filename) {
  return String(filename || 'resume')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 80);
}

function validateResume(file) {
  if (!file) {
    const err = new Error('Please upload a resume (PDF or Word, max 4 MB).');
    err.status = 400;
    throw err;
  }
  const ext = extOf(file.name);
  if (!ALLOWED_EXT.has(ext)) {
    const err = new Error('Please upload a PDF or Word file (.pdf, .doc, .docx).');
    err.status = 400;
    throw err;
  }
  if (file.size > MAX_RESUME_BYTES) {
    const err = new Error('Resume must be 4 MB or smaller.');
    err.status = 400;
    throw err;
  }
  return ext;
}

async function blobClient() {
  return import('@vercel/blob');
}

async function readBlobApplications() {
  const { get } = await blobClient();
  const file = await get('careers/applications.json', { access: 'private', useCache: false });
  if (!file || file.statusCode !== 200 || !file.stream) return [];
  const text = await new Response(file.stream).text();
  return JSON.parse(text || '[]');
}

async function writeBlobApplications(applications) {
  const { put } = await blobClient();
  await put('careers/applications.json', JSON.stringify(applications, null, 2), {
    access: 'private',
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: 'application/json',
  });
}

async function listApplications() {
  assertStorageReady();
  if (usingBlob()) return readBlobApplications();
  return readLocalApplications();
}

async function saveApplication(record, resumeFile) {
  assertStorageReady();
  const ext = validateResume(resumeFile);
  const id = crypto.randomUUID();
  const storedName = `${id}-${safeFilename(resumeFile.name)}`;
  const bytes = Buffer.from(await resumeFile.arrayBuffer());

  const application = {
    id,
    ...record,
    resumeName: resumeFile.name,
    resumeSize: resumeFile.size,
    resumeType: resumeFile.type || ext,
    resumeKey: storedName,
    status: 'new',
    submittedAt: new Date().toISOString(),
  };

  if (usingBlob()) {
    const { put } = await blobClient();
    await put(`careers/resumes/${storedName}`, bytes, {
      access: 'private',
      addRandomSuffix: false,
      contentType: resumeFile.type || 'application/octet-stream',
    });
    const applications = await readBlobApplications();
    applications.unshift(application);
    await writeBlobApplications(applications);
    return application;
  }

  ensureLocalDir();
  fs.writeFileSync(path.join(dataDir(), 'resumes', storedName), bytes);
  const applications = readLocalApplications();
  applications.unshift(application);
  writeLocalApplications(applications);
  return application;
}

async function updateApplicationStatus(id, status) {
  const allowed = new Set(['new', 'reviewing', 'shortlisted', 'rejected']);
  if (!allowed.has(status)) {
    const err = new Error('Invalid application status.');
    err.status = 400;
    throw err;
  }

  const applications = await listApplications();
  const application = applications.find((item) => item.id === id);
  if (!application) {
    const err = new Error('Application not found.');
    err.status = 404;
    throw err;
  }
  application.status = status;
  application.updatedAt = new Date().toISOString();

  if (usingBlob()) {
    await writeBlobApplications(applications);
  } else {
    writeLocalApplications(applications);
  }
  return application;
}

async function readResume(id) {
  const applications = await listApplications();
  const application = applications.find((item) => item.id === id);
  if (!application) {
    const err = new Error('Application not found.');
    err.status = 404;
    throw err;
  }

  if (usingBlob()) {
    const { get } = await blobClient();
    const file = await get(`careers/resumes/${application.resumeKey}`, {
      access: 'private',
      useCache: false,
    });
    if (!file || file.statusCode !== 200 || !file.stream) {
      const err = new Error('Resume file not found.');
      err.status = 404;
      throw err;
    }
    const bytes = Buffer.from(await new Response(file.stream).arrayBuffer());
    return { application, bytes };
  }

  const filePath = path.join(dataDir(), 'resumes', application.resumeKey);
  if (!fs.existsSync(filePath)) {
    const err = new Error('Resume file not found.');
    err.status = 404;
    throw err;
  }
  return { application, bytes: fs.readFileSync(filePath) };
}

module.exports = {
  MAX_RESUME_BYTES,
  listApplications,
  saveApplication,
  updateApplicationStatus,
  readResume,
};
