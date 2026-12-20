(function () {
  const reduced =
    window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
    document.body.getAttribute('data-reduced-motion') === 'true';

  if (reduced) return;

  document.body.classList.add('is-entering');
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      document.body.classList.remove('is-entering');
      document.body.classList.add('is-entered');
    });
  });
})();
