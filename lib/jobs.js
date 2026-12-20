const jobs = require('../jobs.json');

function readJobsFile() {
  if (!Array.isArray(jobs)) {
    throw new Error('jobs.json must contain an array');
  }
  return jobs;
}

function listPublishedJobs() {
  return readJobsFile().filter((job) => job.status === 'published');
}

function getPublishedJob(idOrTitle) {
  const needle = String(idOrTitle || '').trim();
  if (!needle) return null;
  return (
    listPublishedJobs().find((job) => job.id === needle || job.title === needle) || null
  );
}

module.exports = {
  listPublishedJobs,
  getPublishedJob,
};
