document.addEventListener('DOMContentLoaded', () => {
  initNavbar();
  initStatsCounter();
  initA11yHub();
  initGallery();
  loadPortfolioData();
  loadOpenRoles();
  initContactForm();
  initCarousel();
});

function prefersReducedMotion() {
  return (
    window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
    document.body.getAttribute('data-reduced-motion') === 'true'
  );
}

// --- 1. Sticky Navbar ---
function initNavbar() {
  const navbar = document.getElementById('navbar');
  if (navbar) {
    window.addEventListener('scroll', () => {
      navbar.classList.toggle('scrolled', window.scrollY > 12);
    });
  }

  const mobileToggle = document.querySelector('.mobile-toggle');
  const navLinks = document.querySelector('.nav-links');
  if (mobileToggle && navLinks) {
    const setOpen = (open) => {
      navLinks.classList.toggle('open', open);
      mobileToggle.setAttribute('aria-expanded', String(open));
      mobileToggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    };

    mobileToggle.addEventListener('click', () => {
      setOpen(!navLinks.classList.contains('open'));
    });
    navLinks.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => setOpen(false));
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') setOpen(false);
    });
  }
}

// --- 2. Stats Counter ---
function initStatsCounter() {
  const counters = document.querySelectorAll('.stat-number');
  if (!counters.length) return;

  const showFinal = (counter) => {
    counter.textContent = counter.getAttribute('data-target');
    counter.dataset.counted = 'done';
  };

  if (prefersReducedMotion()) {
    counters.forEach(showFinal);
    return;
  }

  const speed = 200;
  const animateCounters = (entries, observer) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      const counter = entry.target;
      const target = +counter.getAttribute('data-target');
      counter.textContent = '0';

      const updateCount = () => {
        const count = +counter.textContent;
        const inc = target / speed;
        if (count < target) {
          counter.textContent = String(Math.ceil(count + inc));
          setTimeout(updateCount, 15);
        } else {
          showFinal(counter);
        }
      };

      updateCount();
      observer.unobserve(counter);
    });
  };

  const observer = new IntersectionObserver(animateCounters, { threshold: 0.5 });
  counters.forEach((counter) => observer.observe(counter));
}

// --- 5. Portfolio ---
let allProjects = [];

function getProjectNumericValue(proj) {
  const parseVal = (str) => {
    if (!str || typeof str !== 'string') return 0;
    const cleanStr = str.toLowerCase();

    if (
      cleanStr.includes('under progress') ||
      cleanStr.includes('n/a') ||
      cleanStr.includes('completed as per')
    ) {
      return 0;
    }

    let multiplier = 1;
    if (cleanStr.includes('cr') || cleanStr.includes('crore')) {
      multiplier = 10000000;
    } else if (
      cleanStr.includes('lakh') ||
      cleanStr.includes('lac') ||
      cleanStr.includes('lcs')
    ) {
      multiplier = 100000;
    }

    const match = cleanStr.match(/\d[\d,.]*/);
    if (!match) return 0;

    let numStr = match[0].replace(/,/g, '');
    if (numStr.endsWith('.')) numStr = numStr.slice(0, -1);
    const num = parseFloat(numStr);
    if (isNaN(num)) return 0;

    return num * multiplier;
  };

  const gross = parseVal(proj.gross_value);
  const awarded = parseVal(proj.awarded_value);

  return Math.max(gross, awarded);
}

async function loadPortfolioData() {
  const container = document.getElementById('projects-container');
  if (!container) return;
  try {
    const response = await fetch('data.json');
    if (!response.ok) throw new Error('Network response was not ok');
    allProjects = await response.json();
    allProjects.sort((a, b) => getProjectNumericValue(b) - getProjectNumericValue(a));

    const defaultProjects = allProjects.filter((p) => getProjectNumericValue(p) >= 10000000);
    renderProjects(defaultProjects);
    applyPortfolioStats(allProjects);
    initFilters();
  } catch (error) {
    console.error('Error loading portfolio data:', error);
    container.innerHTML = '<p>Projects could not be loaded. Reload the page or email balltejinfra@gmail.com.</p>';
  }
}

// Keeps the headline figures tied to the project records rather than to hardcoded claims.
function applyPortfolioStats(projects) {
  const counts = {
    projects: projects.length,
    'in-progress': projects.filter((p) => /progress/i.test(p.status || '')).length,
  };

  Object.entries(counts).forEach(([key, value]) => {
    const el = document.querySelector(`.stat-number[data-stat="${key}"]`);
    if (!el) return;
    el.setAttribute('data-target', String(value));
    if (el.dataset.counted === 'done') el.textContent = String(value);
  });
}

function shortenProjectTitle(name, max = 88) {
  if (!name) return 'Project';
  const clean = String(name).replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > 50 ? cut.slice(0, lastSpace) : cut).trim()}…`;
}

const CAREERS_CROSSLINKS = {
  '95.0': {
    label: 'Hiring: Site Engineer — Highways',
    href: 'apply.html?job=site-engineer',
  },
  '67.0': {
    label: 'Open roles on highway packages',
    href: 'careers.html#openings',
  },
  '100.0': {
    label: 'Hiring: QA / QC Engineer',
    href: 'apply.html?job=qaqc',
  },
};

async function loadOpenRoles() {
  const countEl = document.querySelector('.stat-number[data-stat="open-roles"]');
  const hiringTitle = document.querySelector('.hiring-copy h2');
  const hiringMeta = document.querySelector('.hiring-copy p:last-child');
  const hiringApply = document.getElementById('hiring-apply');
  if (!countEl && !hiringTitle) return;

  try {
    let jobs = [];
    const response = await fetch('/api/jobs', { cache: 'no-store' });
    if (response.ok) {
      const data = await response.json();
      jobs = Array.isArray(data.jobs) ? data.jobs : [];
    } else {
      const fallback = await fetch('jobs.json', { cache: 'no-store' });
      if (fallback.ok) {
        const listed = await fallback.json();
        jobs = Array.isArray(listed) ? listed.filter((job) => job.status !== 'draft') : [];
      }
    }

    if (countEl) {
      countEl.setAttribute('data-target', String(jobs.length));
      if (countEl.dataset.counted === 'done') countEl.textContent = String(jobs.length);
    }

    const featured = jobs.find((job) => job.featured) || jobs[0];
    if (featured) {
      if (hiringTitle) hiringTitle.textContent = featured.title;
      if (hiringMeta) {
        hiringMeta.textContent = `${featured.summary} · ${featured.locationLabel} · ${featured.type}`;
      }
      if (hiringApply) hiringApply.href = `apply.html?job=${encodeURIComponent(featured.id)}`;
    }
  } catch (error) {
    console.error('Open roles could not be loaded:', error);
  }
}

function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderProjects(projects) {
  const container = document.getElementById('projects-container');
  const countEl = document.getElementById('portfolio-count');
  container.innerHTML = '';

  if (countEl) {
    countEl.textContent = `${projects.length} project${projects.length === 1 ? '' : 's'}`;
  }

  if (projects.length === 0) {
    container.innerHTML = '<p>No projects found for this category.</p>';
    return;
  }

  projects.forEach((p, index) => {
    const card = document.createElement('div');
    card.className = 'project-card';
    card.style.animationDelay = `${index * 0.04}s`;
    if (p.id) card.dataset.projectId = p.id;

    let gradeClass = '';
    const grade = (p.quality_grade || '').toLowerCase();
    if (grade.includes('outstanding') || grade.includes('very good')) {
      gradeClass = 'style="background:#E8F5EE;color:#1D6B3B"';
    } else if (grade.includes('good') || grade.includes('satisfactory')) {
      gradeClass = 'style="background:#EBF3FB;color:#2E75B6"';
    }

    const cross = CAREERS_CROSSLINKS[String(p.id)] || null;
    if (cross) card.classList.add('has-careers-link');
    const crossHtml = cross
      ? `<a class="project-careers-link" href="${cross.href}">${cross.label}</a>`
      : '';

    const category = p.tags && p.tags[0] ? p.tags[0] : 'Project';
    const status = p.status || '';

    card.innerHTML = `
      <div class="card-content">
        <div class="card-tag">${escapeHtml(category)}${status ? ` · ${escapeHtml(status)}` : ''}</div>
        <h3 class="card-title">${escapeHtml(p.title || shortenProjectTitle(p.name))}</h3>
        <p class="card-scope" title="${escapeHtml(p.name)}">${escapeHtml(shortenProjectTitle(p.name, 150))}</p>
        <div class="card-meta">
          <p>Client: <span>${escapeHtml(p.client || 'Not recorded')}</span></p>
          <p>Awarded value: <span>${escapeHtml(p.awarded_value || 'Not recorded')}</span></p>
          <p>Quality grade: <span class="quality-badge" ${gradeClass}>${escapeHtml(p.quality_grade || 'Not rated')}</span></p>
        </div>
        ${crossHtml}
      </div>
    `;
    container.appendChild(card);
  });
}

function initFilters() {
  const buttons = document.querySelectorAll('#portfolio-filters .filter-btn');
  buttons.forEach((btn) => {
    btn.setAttribute('aria-pressed', btn.classList.contains('active') ? 'true' : 'false');
    btn.addEventListener('click', () => {
      buttons.forEach((b) => {
        b.classList.remove('active');
        b.setAttribute('aria-pressed', 'false');
      });
      btn.classList.add('active');
      btn.setAttribute('aria-pressed', 'true');

      const filter = btn.getAttribute('data-filter');

      if (filter === 'all') {
        renderProjects(allProjects.filter((p) => getProjectNumericValue(p) >= 10000000));
      } else {
        renderProjects(
          allProjects.filter(
            (p) => p.tags && p.tags.some((tag) => tag.toLowerCase().includes(filter.toLowerCase()))
          )
        );
      }
    });
  });
}

// --- 6. Accessibility Hub ---
function initA11yHub() {
  const toggleBtn = document.getElementById('a11y-toggle');
  const menu = document.getElementById('a11y-menu');
  const htmlRoot = document.documentElement;

  // The application page does not carry the accessibility panel.
  if (!toggleBtn || !menu) return;

  toggleBtn.addEventListener('click', () => {
    const isExpanded = toggleBtn.getAttribute('aria-expanded') === 'true';
    toggleBtn.setAttribute('aria-expanded', !isExpanded);
    menu.classList.toggle('open');
  });

  const btnInc = document.getElementById('btn-font-inc');
  const btnDec = document.getElementById('btn-font-dec');
  let currentScale = 1;

  btnInc.addEventListener('click', () => {
    if (currentScale < 1.5) {
      currentScale += 0.1;
      htmlRoot.style.fontSize = `${16 * currentScale}px`;
    }
  });

  btnDec.addEventListener('click', () => {
    if (currentScale > 0.8) {
      currentScale -= 0.1;
      htmlRoot.style.fontSize = `${16 * currentScale}px`;
    }
  });

  document.getElementById('toggle-contrast').addEventListener('change', (e) => {
    document.body.setAttribute('data-theme', e.target.checked ? 'high-contrast' : 'standard');
  });

  document.getElementById('toggle-motion').addEventListener('change', (e) => {
    if (e.target.checked) {
      document.body.setAttribute('data-reduced-motion', 'true');
    } else {
      document.body.removeAttribute('data-reduced-motion');
    }
  });
}

// --- 7. Contact Form ---
const SITE_CONTACT_EMAIL = 'balltejinfra@gmail.com';
const CONTACT_LIMITS = { name: 120, email: 160, message: 2000 };

function clipField(value, max) {
  return String(value || '')
    .trim()
    .slice(0, max);
}

function initContactForm() {
  const form = document.getElementById('inquiry-form');
  if (!form) return;

  const submitBtn = form.querySelector('button[type="submit"]');
  const originalBtnText = submitBtn.innerText;
  let sending = false;

  const statusEl = document.getElementById('inquiry-status');
  const formErrorEl = document.getElementById('inquiry-error');

  const setFieldError = (id, message) => {
    const field = document.getElementById(id);
    const error = document.getElementById(`${id}-error`);
    if (!field || !error) return;
    if (message) {
      field.setAttribute('aria-invalid', 'true');
      field.setAttribute('aria-describedby', `${id}-error`);
      error.hidden = false;
      error.textContent = message;
    } else {
      field.removeAttribute('aria-invalid');
      field.removeAttribute('aria-describedby');
      error.hidden = true;
      error.textContent = '';
    }
  };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (sending) return;

    const webhookUrl =
      'https://script.google.com/macros/s/AKfycbxasFvbeiPO7q1D54C5B_WnltgAw3xVAcORYMP3Y5m3FcOA7-S226jBG05absMsjrzJOQ/exec';

    const nameEl = document.getElementById('name');
    const emailEl = document.getElementById('email');
    const messageEl = document.getElementById('message');
    const name = clipField(nameEl.value, CONTACT_LIMITS.name);
    const email = clipField(emailEl.value, CONTACT_LIMITS.email);
    const message = clipField(messageEl.value, CONTACT_LIMITS.message);

    nameEl.value = name;
    emailEl.value = email;
    messageEl.value = message;

    setFieldError('name', name ? '' : 'Enter your full name.');
    setFieldError('email', email ? '' : 'Enter your email address.');
    setFieldError('message', message ? '' : 'Describe the scope, location, and timeline.');
    if (formErrorEl) {
      formErrorEl.hidden = true;
      formErrorEl.textContent = '';
    }
    if (statusEl) statusEl.textContent = '';

    if (!name) {
      nameEl.focus();
      return;
    }
    if (!email) {
      emailEl.focus();
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setFieldError('email', 'Enter a valid email address.');
      emailEl.focus();
      return;
    }
    if (!message) {
      messageEl.focus();
      return;
    }

    if (!webhookUrl || !webhookUrl.startsWith('https://script.google.com/')) {
      if (formErrorEl) {
        formErrorEl.hidden = false;
        formErrorEl.textContent = `This form is not configured. Email ${SITE_CONTACT_EMAIL} instead.`;
      }
      return;
    }

    sending = true;
    submitBtn.disabled = true;
    submitBtn.innerText = 'Sending enquiry';

    try {
      const formDataObj = {
        name,
        email,
        message,
        submittedAt: new Date().toISOString(),
        source: 'Baltej Infra Website',
      };

      const response = await fetch(webhookUrl, {
        method: 'POST',
        body: JSON.stringify(formDataObj),
      });

      if (response.ok) {
        form.reset();
        if (statusEl) statusEl.textContent = 'Enquiry sent. We reply within two working days.';
      } else {
        throw new Error('submit-failed');
      }
    } catch (_) {
      if (formErrorEl) {
        formErrorEl.hidden = false;
        formErrorEl.textContent = `The enquiry did not send. An ad-blocker can block this request. Try again, or email ${SITE_CONTACT_EMAIL}.`;
      }
    } finally {
      sending = false;
      submitBtn.disabled = false;
      submitBtn.innerText = originalBtnText;
    }
  });
}

// --- 8. Clients Carousel ---
function initCarousel() {
  const track = document.getElementById('client-track');
  const prevBtn = document.getElementById('client-prev');
  const nextBtn = document.getElementById('client-next');

  if (!track || !prevBtn || !nextBtn) return;

  const scrollAmount = 250;

  const behavior = prefersReducedMotion() ? 'auto' : 'smooth';

  prevBtn.addEventListener('click', () => {
    track.scrollBy({ left: -scrollAmount, behavior });
  });

  nextBtn.addEventListener('click', () => {
    track.scrollBy({ left: scrollAmount, behavior });
  });
}

const GALLERY_WORKS = {
  daniell: {
    src: 'images/art/daniell-rope-bridge.jpg',
    alt: 'Oil painting of a rope bridge across a Himalayan river, with mountains behind and a fort on a rock at the right.',
    title: 'The Rope Bridge at Serinagur, c. 1800',
    meta: 'Thomas Daniell. Yale Center for British Art. Public domain. This painting is not a photograph of a Baltej project.'
  },
  cropsey: {
    src: 'images/art/cropsey-starrucca-viaduct.jpg',
    alt: 'Landscape painting of a long stone viaduct crossing a river valley, with autumn trees and two figures on a rock in the foreground.',
    title: 'Starrucca Viaduct, Pennsylvania, 1865',
    meta: 'Jasper Francis Cropsey. Toledo Museum of Art. Public domain. This painting is not a photograph of a Baltej project.'
  },
  monet: {
    src: 'images/art/monet-highway-bridge.jpg',
    alt: 'Impressionist painting of a wooden highway bridge under repair, with people and a cart crossing above still water.',
    title: 'The Highway Bridge under repair, 1872',
    meta: 'Claude Monet. National Gallery of Canada. Public domain. This painting is not a photograph of a Baltej project.'
  },
  trouillebert: {
    src: 'images/art/trouillebert-bridge-construction.jpg',
    alt: 'Painting of workers on a timber railway bridge under construction, with a dirt road, sheds, and trees in the foreground.',
    title: 'Bridge over the Cours de Vincennes, 1888',
    meta: 'Paul Désiré Trouillebert. Cleveland Museum of Art. Public domain. This painting is not a photograph of a Baltej project.'
  },
  rakeman: {
    src: 'images/art/rakeman-macadam-road.jpg',
    alt: 'Illustration of workers breaking stone and laying a macadam road, with a horse cart and a surveyor nearby.',
    title: 'Construction of a macadam road, 1823',
    meta: 'Carl Rakeman. U.S. Bureau of Public Roads. Public domain. This painting is not a photograph of a Baltej project.'
  }
};

function initGallery() {
  const dialog = document.getElementById('art-dialog');
  const image = document.getElementById('art-dialog-image');
  const title = document.getElementById('art-dialog-title');
  const meta = document.getElementById('art-dialog-meta');
  if (!dialog || !image || !title || !meta) return;

  document.querySelectorAll('.art-open').forEach((button) => {
    button.addEventListener('click', () => {
      const work = GALLERY_WORKS[button.getAttribute('data-art')];
      if (!work) return;
      image.src = work.src;
      image.alt = work.alt;
      title.textContent = work.title;
      meta.textContent = work.meta;
      dialog.showModal();
    });
  });
}
