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

document.addEventListener('DOMContentLoaded', () => {
  initMoreMenu();
});
