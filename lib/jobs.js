const fs = require('fs');
const path = require('path');
const seedJobs = require('../jobs.json');
const { dataDir, usingBlob, onVercel, blobClient } = require('./store');

const JOBS_BLOB_KEY = 'careers/jobs.json';
const JOB_STATUSES = new Set(['published', 'draft']);
const TEAM_LABELS = {
  engineering: 'Engineering',
  site: 'Site Operations',
  corporate: 'Corporate',
};
const LOCATION_LABELS = {
  jaipur: 'Jaipur',
  panchkula: 'Panchkula / Project sites',
  himachal: 'Himachal / Punjab corridors',
  punjab: 'Punjab corridors',
  multi: 'Multi-site',
};

const LIMITS = {
  id: 80,
  title: 120,
  team: 40,
  teamLabel: 80,
  location: 40,
  locationLabel: 120,
  type: 40,
  experience: 40,
  summary: 800,
  requirement: 200,
  requirements: 12,
};

function cloneSeed() {
  if (!Array.isArray(seedJobs)) {
    throw new Error('jobs.json must contain an array');
  }
  return JSON.parse(JSON.stringify(seedJobs)).map(normalizeStoredJob);
}

function jobsIndexPath() {
  return path.join(dataDir(), 'jobs.json');
}

function ensureLocalDir() {
  fs.mkdirSync(dataDir(), { recursive: true });
}

function slugify(value, max = LIMITS.id) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, max);
}

function clean(value, max) {
  return String(value == null ? '' : value)
    .trim()
    .slice(0, max);
}

function asBoolean(value) {
  if (value === true || value === 'true' || value === 'on' || value === 1 || value === '1') {
    return true;
  }
  return false;
}

function parseRequirements(value) {
  if (Array.isArray(value)) {
    return value.map((item) => clean(item, LIMITS.requirement)).filter(Boolean);
  }
  return String(value || '')
    .split(/\r?\n/)
    .map((item) => clean(item, LIMITS.requirement))
    .filter(Boolean);
}

function labelFor(map, key, provided, max) {
  const custom = clean(provided, max);
  if (custom) return custom;
  return map[key] || key;
}

function fail(message, status = 400) {
  const err = new Error(message);
  err.status = status;
  throw err;
}

function normalizeStoredJob(job) {
  const team = slugify(job && job.team, LIMITS.team) || 'engineering';
  const location = slugify(job && job.location, LIMITS.location) || 'multi';
  const status = JOB_STATUSES.has(job && job.status) ? job.status : 'draft';
  return {
    id: slugify(job && job.id, LIMITS.id) || slugify(job && job.title, LIMITS.id) || 'role',
    title: clean(job && job.title, LIMITS.title),
    team,
    teamLabel: labelFor(TEAM_LABELS, team, job && job.teamLabel, LIMITS.teamLabel),
    location,
    locationLabel: labelFor(LOCATION_LABELS, location, job && job.locationLabel, LIMITS.locationLabel),
    type: clean(job && job.type, LIMITS.type) || 'Full-time',
    experience: clean(job && job.experience, LIMITS.experience),
    status,
    featured: Boolean(job && job.featured),
    summary: clean(job && job.summary, LIMITS.summary),
    requirements: parseRequirements(job && job.requirements).slice(0, LIMITS.requirements),
  };
}

function uniqueId(base, jobs, ignoreId) {
  const root = slugify(base, LIMITS.id) || 'role';
  let candidate = root;
  let n = 2;
  const taken = new Set(
    jobs.filter((job) => job.id !== ignoreId).map((job) => job.id)
  );
  while (taken.has(candidate)) {
    const suffix = `-${n}`;
    candidate = `${root.slice(0, Math.max(1, LIMITS.id - suffix.length))}${suffix}`;
    n += 1;
  }
  return candidate;
}

function validateJobInput(input, { creating, jobs, existing }) {
  const source = input && typeof input === 'object' ? input : {};
  const title = clean(source.title != null ? source.title : existing && existing.title, LIMITS.title);
  if (!title) fail('Title is required.');

  const teamRaw = source.team != null ? source.team : existing && existing.team;
  const team = slugify(teamRaw, LIMITS.team);
  if (!team) fail('Team is required.');

  const locationRaw = source.location != null ? source.location : existing && existing.location;
  const location = slugify(locationRaw, LIMITS.location);
  if (!location) fail('Location is required.');

  const type = clean(source.type != null ? source.type : existing && existing.type, LIMITS.type);
  if (!type) fail('Job type is required.');

  const experience = clean(
    source.experience != null ? source.experience : existing && existing.experience,
    LIMITS.experience
  );
  if (!experience) fail('Experience is required.');

  const summary = clean(
    source.summary != null ? source.summary : existing && existing.summary,
    LIMITS.summary
  );
  if (!summary) fail('Summary is required.');

  const requirements = parseRequirements(
    source.requirements != null ? source.requirements : existing && existing.requirements
  );
  if (!requirements.length) fail('Add at least one requirement.');
  if (requirements.length > LIMITS.requirements) {
    fail(`Use at most ${LIMITS.requirements} requirements.`);
  }

  let status = existing ? existing.status : 'draft';
  if (source.status != null && source.status !== '') {
    status = clean(source.status, 20).toLowerCase();
    if (status === 'unpublished') status = 'draft';
    if (!JOB_STATUSES.has(status)) fail('Status must be published or draft.');
  }

  const featured =
    source.featured != null ? asBoolean(source.featured) : Boolean(existing && existing.featured);

  let id = existing ? existing.id : slugify(source.id, LIMITS.id);
  if (creating) {
    id = uniqueId(id || title, jobs);
  }

  return {
    id,
    title,
    team,
    teamLabel: labelFor(
      TEAM_LABELS,
      team,
      source.teamLabel != null ? source.teamLabel : existing && existing.teamLabel,
      LIMITS.teamLabel
    ),
    location,
    locationLabel: labelFor(
      LOCATION_LABELS,
      location,
      source.locationLabel != null ? source.locationLabel : existing && existing.locationLabel,
      LIMITS.locationLabel
    ),
    type,
    experience,
    status,
    featured,
    summary,
    requirements,
  };
}

function assertJobsStorageReady() {
  if (onVercel() && !usingBlob()) {
    fail(
      'Job storage is not configured. Connect a private Blob store on this Vercel project.',
      503
    );
  }
}

function readLocalJobs() {
  const file = jobsIndexPath();
  if (!fs.existsSync(file)) return null;
  const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!Array.isArray(parsed)) fail('Stored jobs catalog is invalid.', 500);
  return parsed.map(normalizeStoredJob);
}

function writeLocalJobs(jobs) {
  ensureLocalDir();
  const file = jobsIndexPath();
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(jobs, null, 2));
  fs.renameSync(tmp, file);
}

async function readBlobJobs() {
  const { get } = await blobClient();
  const file = await get(JOBS_BLOB_KEY, { access: 'private', useCache: false });
  if (!file || file.statusCode !== 200 || !file.stream) return null;
  const text = await new Response(file.stream).text();
  if (!text) return null;
  const parsed = JSON.parse(text);
  if (!Array.isArray(parsed)) fail('Stored jobs catalog is invalid.', 500);
  return parsed.map(normalizeStoredJob);
}

async function writeBlobJobs(jobs) {
  const { put } = await blobClient();
  await put(JOBS_BLOB_KEY, JSON.stringify(jobs, null, 2), {
    access: 'private',
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: 'application/json',
  });
}

async function readCatalog({ forWrite = false } = {}) {
  if (usingBlob()) {
    try {
      const stored = await readBlobJobs();
      if (stored) return stored;
      return cloneSeed();
    } catch (err) {
      if (forWrite) throw err;
      console.error('Jobs catalog could not be read from Blob.');
      return cloneSeed();
    }
  }

  if (onVercel()) {
    if (forWrite) assertJobsStorageReady();
    return cloneSeed();
  }

  const local = readLocalJobs();
  return local || cloneSeed();
}

async function writeCatalog(jobs) {
  assertJobsStorageReady();
  if (usingBlob()) {
    await writeBlobJobs(jobs);
    return;
  }
  if (onVercel()) assertJobsStorageReady();
  writeLocalJobs(jobs);
}

function applyFeatured(jobs, featuredId) {
  return jobs.map((job) => ({
    ...job,
    featured: job.id === featuredId,
  }));
}

async function listAllJobs() {
  return readCatalog();
}

async function listPublishedJobs() {
  const jobs = await readCatalog();
  return jobs.filter((job) => job.status === 'published');
}

async function getPublishedJob(idOrTitle) {
  const needle = String(idOrTitle || '').trim();
  if (!needle) return null;
  const jobs = await listPublishedJobs();
  return jobs.find((job) => job.id === needle || job.title === needle) || null;
}

async function createJob(input) {
  const jobs = await readCatalog({ forWrite: true });
  const job = validateJobInput(input, { creating: true, jobs });
  let next = jobs.concat(job);
  if (job.featured) next = applyFeatured(next, job.id);
  await writeCatalog(next);
  return next.find((item) => item.id === job.id);
}

async function updateJob(id, input) {
  const needle = clean(id, LIMITS.id);
  if (!needle) fail('Job id is required.');
  const jobs = await readCatalog({ forWrite: true });
  const index = jobs.findIndex((job) => job.id === needle);
  if (index === -1) fail('Job not found.', 404);

  const job = validateJobInput(input, {
    creating: false,
    jobs,
    existing: jobs[index],
  });

  let next = jobs.slice();
  next[index] = job;
  if (job.featured) next = applyFeatured(next, job.id);
  await writeCatalog(next);
  return next.find((item) => item.id === job.id);
}

module.exports = {
  JOB_STATUSES,
  TEAM_LABELS,
  LOCATION_LABELS,
  listAllJobs,
  listPublishedJobs,
  getPublishedJob,
  createJob,
  updateJob,
};
