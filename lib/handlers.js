const { json, error, requireAdmin } = require('./http');
const { listPublishedJobs, getPublishedJob } = require('./jobs');
const {
  saveApplication,
  listApplications,
  updateApplicationStatus,
  readResume,
} = require('./store');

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
  const url = new URL(request.url);
  const id = url.searchParams.get('id');
  if (id) {
    const job = getPublishedJob(id);
    if (!job) return error('Role not found', 404);
    return json({ job: publicJob(job) });
  }
  return json({ jobs: listPublishedJobs().map(publicJob) });
}

function clean(value, max = 200) {
  return String(value || '')
    .trim()
    .slice(0, max);
}

function validEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

async function handleApplications(request) {
  if (request.method !== 'POST') return error('Method not allowed', 405);

  let form;
  try {
    form = await request.formData();
  } catch (_) {
    return error('Submit the application as form data, including the resume file.', 400);
  }

  const jobId = clean(form.get('jobId') || form.get('role'), 120);
  const job = getPublishedJob(jobId);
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
    console.error('Application submit failed:', err);
    return error(err.message || 'The application could not be saved.', err.status || 500);
  }
}

async function handleAdmin(request) {
  const denied = requireAdmin(request);
  if (denied) return denied;

  const url = new URL(request.url);
  const resumeId = url.searchParams.get('resume');

  if (request.method === 'GET' && resumeId) {
    try {
      const { application, bytes } = await readResume(resumeId);
      return new Response(bytes, {
        status: 200,
        headers: {
          'content-type': 'application/octet-stream',
          'content-disposition': `attachment; filename="${application.resumeName.replace(/"/g, '')}"`,
          'cache-control': 'no-store',
        },
      });
    } catch (err) {
      return error(err.message || 'Resume could not be loaded.', err.status || 500);
    }
  }

  if (request.method === 'GET') {
    try {
      const applications = await listApplications();
      return json({ applications });
    } catch (err) {
      console.error('Admin list failed:', err);
      return error(err.message || 'Applications could not be loaded.', err.status || 500);
    }
  }

  if (request.method === 'PATCH') {
    let body;
    try {
      body = await request.json();
    } catch (_) {
      return error('Send JSON with id and status.', 400);
    }
    try {
      const application = await updateApplicationStatus(body.id, body.status);
      return json({ application });
    } catch (err) {
      return error(err.message || 'Status could not be updated.', err.status || 500);
    }
  }

  return error('Method not allowed', 405);
}

module.exports = {
  handleJobs,
  handleApplications,
  handleAdmin,
};
