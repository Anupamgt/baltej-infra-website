document.addEventListener('DOMContentLoaded', () => {
  initIdeaNav();
  initIdeaForm();
  initAtlas();
});

function initIdeaNav() {
  const toggle = document.querySelector('.idea-menu');
  const nav = document.querySelector('.idea-nav');
  if (!toggle || !nav) return;

  const setOpen = (open) => {
    nav.classList.toggle('open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  };

  toggle.addEventListener('click', () => setOpen(!nav.classList.contains('open')));
  nav.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', () => setOpen(false));
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') setOpen(false);
  });
}

function initIdeaForm() {
  const form = document.getElementById('idea-form');
  if (!form) return;

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const fields = [
      { id: 'idea-name', error: 'idea-name-error', message: 'Enter your full name.' },
      { id: 'idea-email', error: 'idea-email-error', message: 'Enter your email address.' },
      { id: 'idea-message', error: 'idea-message-error', message: 'Describe the scope, location, and timeline.' }
    ];

    let firstInvalid = null;
    fields.forEach((field) => {
      const input = document.getElementById(field.id);
      const error = document.getElementById(field.error);
      const empty = !input.value.trim();
      const badEmail = field.id === 'idea-email' && input.value.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.value.trim());
      const invalid = empty || badEmail;
      input.setAttribute('aria-invalid', invalid ? 'true' : 'false');
      error.hidden = !invalid;
      error.textContent = badEmail ? 'Enter an email address in the form name@example.com.' : field.message;
      if (invalid && !firstInvalid) firstInvalid = input;
    });

    const status = document.getElementById('idea-status');
    if (firstInvalid) {
      status.textContent = '';
      firstInvalid.focus();
      return;
    }

    status.textContent = 'This preview does not send enquiries. Use the contact form on the current site, or email balltejinfra@gmail.com.';
  });
}

function initAtlas() {
  const buttons = document.querySelectorAll('[data-corridor]');
  const items = document.querySelectorAll('[data-corridors]');
  const status = document.getElementById('atlas-status');
  if (!buttons.length || !items.length) return;

  const apply = (corridor) => {
    buttons.forEach((button) => {
      const on = button.getAttribute('data-corridor') === corridor;
      button.setAttribute('aria-pressed', String(on));
    });
    let shown = 0;
    items.forEach((item) => {
      const match = corridor === 'all' || item.getAttribute('data-corridors').split(' ').includes(corridor);
      item.hidden = !match;
      if (match) shown += 1;
    });
    if (status) {
      status.textContent = shown === 1 ? '1 package on this corridor' : `${shown} packages on this corridor`;
    }
  };

  buttons.forEach((button) => {
    button.addEventListener('click', () => apply(button.getAttribute('data-corridor')));
  });
}
