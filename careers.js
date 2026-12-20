/**
 * Baltej Infra Careers — loads published roles from the standalone careers API.
 * Falls back to jobs.json if the API is unavailable so the listing still renders.
 */

let CAREERS_JOBS = [];

function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function loadJobs() {
  try {
    const response = await fetch('/api/jobs', { cache: 'no-store' });
    if (response.ok) {
      const data = await response.json();
      if (Array.isArray(data.jobs)) return data.jobs;
    }
  } catch (_) {
    /* API may be offline on a static preview */
  }

  const fallback = await fetch('jobs.json', { cache: 'no-store' });
  if (!fallback.ok) throw new Error('Jobs could not be loaded');
  const jobs = await fallback.json();
  return Array.isArray(jobs) ? jobs.filter((job) => job.status !== 'draft') : [];
}

function applyHref(job) {
  return `apply.html?job=${encodeURIComponent(job.id)}`;
}

function updateFeatured(jobs) {
  const featured = jobs.find((job) => job.featured) || jobs[0];
  if (!featured) return;
  const titleEl = document.querySelector('.careers-featured strong');
  const applyEl = document.querySelector('.careers-featured-apply');
  if (titleEl) titleEl.textContent = featured.title;
  if (applyEl) applyEl.href = applyHref(featured);
}

document.addEventListener('DOMContentLoaded', async () => {
  let activeTeam = 'all';
  let query = '';
  let location = 'all';

  const listEl = document.getElementById('careers-job-list');
  const emptyEl = document.getElementById('careers-empty');
  const countEl = document.getElementById('careers-count');

  try {
    CAREERS_JOBS = await loadJobs();
    updateFeatured(CAREERS_JOBS);
  } catch (error) {
    console.error(error);
    if (listEl) {
      listEl.innerHTML = '';
    }
    if (emptyEl) {
      emptyEl.hidden = false;
      emptyEl.textContent =
        'Open roles could not be loaded. Email balltejinfra@gmail.com if you want to apply.';
    }
    if (countEl) countEl.textContent = 'Roles unavailable';
    return;
  }

  function matches(job) {
    const teamOk = activeTeam === 'all' || job.team === activeTeam;
    const locOk = location === 'all' || job.location === location ||
      (location === 'himachal' && (job.location === 'himachal' || job.locationLabel.toLowerCase().includes('punjab')));
    const q = query.trim().toLowerCase();
    const queryOk =
      !q ||
      job.title.toLowerCase().includes(q) ||
      job.summary.toLowerCase().includes(q) ||
      job.teamLabel.toLowerCase().includes(q) ||
      job.locationLabel.toLowerCase().includes(q) ||
      job.requirements.some((r) => r.toLowerCase().includes(q));
    return teamOk && locOk && queryOk;
  }

  function render() {
    if (!listEl) return;
    const jobs = CAREERS_JOBS.filter(matches);
    listEl.innerHTML = '';

    if (countEl) {
      countEl.textContent = `${jobs.length} opening${jobs.length === 1 ? '' : 's'}`;
    }
    if (emptyEl) {
      emptyEl.hidden = jobs.length > 0;
      emptyEl.textContent = 'No roles match your search. Try another keyword or location.';
    }

    jobs.forEach((job) => {
      const article = document.createElement('article');
      article.className = 'careers-job-card';
      article.dataset.id = job.id;

      article.innerHTML = `
        <div class="careers-job-row">
          <button type="button" class="careers-job-summary" aria-expanded="false">
            <div class="careers-job-main">
              <h3>${escapeHtml(job.title)}</h3>
              <p class="careers-job-meta">${escapeHtml(job.locationLabel)} · ${escapeHtml(job.type)} · ${escapeHtml(job.experience)}</p>
            </div>
            <span class="job-dept">${escapeHtml(job.teamLabel)}</span>
            <span class="job-toggle" aria-hidden="true">+</span>
          </button>
          <a class="btn-primary careers-apply-chip" href="${applyHref(job)}">Apply</a>
        </div>
        <div class="careers-job-detail" hidden>
          <p>${escapeHtml(job.summary)}</p>
          <ul>${job.requirements.map((r) => `<li>${escapeHtml(r)}</li>`).join('')}</ul>
          <a class="btn-primary careers-apply-link" href="${applyHref(job)}">Apply for this role</a>
          <a class="careers-portfolio-link" href="index.html#portfolio">See the packages this role supports →</a>
        </div>
      `;

      const summary = article.querySelector('.careers-job-summary');
      const detail = article.querySelector('.careers-job-detail');
      const toggle = article.querySelector('.job-toggle');
      const applyChip = article.querySelector('.careers-apply-chip');

      applyChip?.addEventListener('click', (e) => e.stopPropagation());

      summary.addEventListener('click', () => {
        const open = summary.getAttribute('aria-expanded') === 'true';
        listEl.querySelectorAll('.careers-job-card').forEach((card) => {
          if (card === article) return;
          const s = card.querySelector('.careers-job-summary');
          const d = card.querySelector('.careers-job-detail');
          const t = card.querySelector('.job-toggle');
          if (s) s.setAttribute('aria-expanded', 'false');
          if (d) d.hidden = true;
          if (t) t.textContent = '+';
          card.classList.remove('open');
        });
        summary.setAttribute('aria-expanded', String(!open));
        detail.hidden = open;
        article.classList.toggle('open', !open);
        toggle.textContent = open ? '+' : '−';
      });

      listEl.appendChild(article);
    });
  }

  document.getElementById('careers-search-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    query = document.getElementById('careers-query')?.value || '';
    location = document.getElementById('careers-location')?.value || 'all';
    render();
    document.getElementById('openings')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  document.getElementById('careers-query')?.addEventListener('input', (e) => {
    query = e.target.value;
    render();
  });

  document.getElementById('careers-location')?.addEventListener('change', (e) => {
    location = e.target.value;
    render();
  });

  document.querySelectorAll('#careers-filters .filter-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#careers-filters .filter-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      activeTeam = btn.getAttribute('data-filter') || 'all';
      render();
    });
  });

  document.querySelectorAll('.careers-team-card').forEach((card) => {
    card.addEventListener('click', () => {
      const team = card.getAttribute('data-team') || 'all';
      activeTeam = team;
      document.querySelectorAll('#careers-filters .filter-btn').forEach((b) => {
        b.classList.toggle('active', b.getAttribute('data-filter') === team);
      });
      render();
      document.getElementById('openings')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });

  render();
});
