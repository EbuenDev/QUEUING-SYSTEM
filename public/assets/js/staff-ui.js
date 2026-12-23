// Small screen helpers for the staff pages. Page switching and data stay in app.js.

// Phones: the "More" button shows the menu items that do not fit in the bottom bar.
function initMoreMenu() {
  const sidebar = document.querySelector('.admin-sidebar');
  const moreBtn = document.getElementById('nav-more-btn');
  if (!sidebar || !moreBtn) return;

  const isOpen = () => sidebar.classList.contains('is-more-open');
  const setOpen = (open) => {
    sidebar.classList.toggle('is-more-open', open);
    moreBtn.setAttribute('aria-expanded', String(open));
  };

  moreBtn.addEventListener('click', () => setOpen(!isOpen()));

  // Choosing a page or Logout closes the menu. app.js does the rest.
  sidebar.addEventListener('click', (event) => {
    if (event.target.closest('.nav-item, #menu-logout')) setOpen(false);
  });

  // A tap outside only closes the menu. It must not also press what is behind it.
  document.addEventListener('click', (event) => {
    if (!isOpen() || sidebar.contains(event.target)) return;
    event.preventDefault();
    event.stopPropagation();
    setOpen(false);
    moreBtn.focus();
  }, true);

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !isOpen()) return;
    setOpen(false);
    moreBtn.focus();
  });
}

// Phones: the Add Patient form starts closed so the queue stays in view. It stays open after adding,
// so several patients can be added in a row.
function initAddPatientToggle() {
  const card = document.querySelector('.card-add-patient');
  const toggle = document.getElementById('add-patient-toggle');
  if (!card || !toggle) return;

  toggle.addEventListener('click', () => {
    const open = card.classList.toggle('is-open');
    toggle.setAttribute('aria-expanded', String(open));
    if (open) document.getElementById('patient-name').focus();
  });
}

// Icons come from the internet. Without them, buttons show words instead (see .no-icons in staff.css).
function initIconFallback() {
  const setMissing = (missing) => document.documentElement.classList.toggle('no-icons', missing);
  const slow = setTimeout(() => setMissing(true), 3000);
  document.fonts.load('900 16px "Font Awesome 6 Free"')
    .then((fonts) => setMissing(fonts.length === 0), () => setMissing(true))
    .finally(() => clearTimeout(slow));
}

document.addEventListener('DOMContentLoaded', () => {
  initIconFallback();
  initMoreMenu();
  initAddPatientToggle();
});
