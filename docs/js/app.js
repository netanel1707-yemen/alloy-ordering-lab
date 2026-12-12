/* Router: builds the table of contents, renders a chapter, mounts the shared live lab. */
(() => {
  const toc = document.getElementById('toc'), main = document.getElementById('main');
  const lab = new Lab(); window.__lab = lab;   // exposed for debugging from the console
  let current = null;

  let lastGroup = null;
  CHAPTERS.forEach((c, i) => {
    if (c.group !== lastGroup) { toc.insertAdjacentHTML('beforeend', `<div class="group">${c.group}</div>`); lastGroup = c.group; }
    toc.insertAdjacentHTML('beforeend', `<a href="#${c.id}" data-id="${c.id}" class="${c.star ? 'star' : ''}"><span class="n">${i}</span>${c.title}</a>`);
  });

  function show(id) {
    const i = Math.max(0, CHAPTERS.findIndex(c => c.id === id)), ch = CHAPTERS[i];
    if (current && current.leave) current.leave(lab);
    current = ch; lab.unlistenAll();
    toc.querySelectorAll('a').forEach(a => a.classList.toggle('active', a.dataset.id === ch.id));
    const prev = CHAPTERS[i - 1], next = CHAPTERS[i + 1];
    main.innerHTML = `<section class="chapter">${ch.html()}
      <div class="chapnav">
        ${next ? `<a class="btn primary" href="#${next.id}">הבא: ${next.title}</a>` : '<span></span>'}
        ${prev ? `<a class="btn" href="#${prev.id}">הקודם: ${prev.title}</a>` : '<span></span>'}
      </div>
      <footer>Alloy Ordering Lab · מודל איזינג + מונטה קרלו · כל המספרים בכלי מוסברים בפרק "מתחת למכסה".</footer></section>`;
    const h1 = main.querySelector('h1');
    if (h1 && ch.tq) h1.insertAdjacentHTML('afterend', `<p class="tq"><span>השאלה על המעבר</span>${ch.tq}</p>`);
    const slot = main.querySelector('.labslot');
    queueMicrotask(() => a11y(main));
    if (slot && ch.preset) lab.mount(slot, ch.preset);
    else if (!slot) { lab.pause(); if (lab.el.parentNode) lab.el.remove(); }
    main.querySelectorAll('.showme').forEach(b => b.onclick = () => {
      lab.mount(main.querySelector('.labslot'), { reload: true, ...JSON.parse(b.dataset.preset) });
      lab.el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
    });
    ch.setup && ch.setup(main, lab);
    window.dispatchEvent(new CustomEvent('chapter', { detail: { id: ch.id, index: i, root: main } }));   // skins (forge.js) decorate the chapter
    window.scrollTo({ top: 0 });
  }

  window.addEventListener('hashchange', () => show(location.hash.slice(1)));
  document.getElementById('theme').onclick = () => {
    const d = document.documentElement, dark = d.dataset.theme !== 'dark';
    d.dataset.theme = dark ? 'dark' : ''; localStorage.setItem('theme', dark ? 'dark' : '');
    show(current.id);
  };
  document.getElementById('present').onclick = () => document.body.classList.toggle('present');
  document.addEventListener('keydown', e => {
    // keys typed into a control (or Space on a focused button) belong to that control
    const t = e.target.closest ? e.target : document.body;
    if (t.closest('select,textarea,[contenteditable]') || (t.closest('input') && t.type !== 'range')) return;
    if (t.closest('input[type=range]')) return;                                                  // arrows / PageUp / PageDown move the slider
    if ((e.key === ' ' || e.key === 'Enter') && t.closest('button,summary,a,[role=button]')) return;                                     // Space clicks the focused button
    const i = CHAPTERS.indexOf(current);
    if (e.key === 'PageDown' || (e.key === 'ArrowLeft' && e.altKey)) location.hash = CHAPTERS[Math.min(i + 1, CHAPTERS.length - 1)].id;
    if (e.key === 'PageUp' || (e.key === 'ArrowRight' && e.altKey)) location.hash = CHAPTERS[Math.max(i - 1, 0)].id;
    if (e.key === ' ' && lab.el.isConnected) { e.preventDefault(); lab.running ? lab.pause() : lab.run(); }
  });
  if (localStorage.getItem('theme') === 'dark') document.documentElement.dataset.theme = 'dark';
  show(location.hash.slice(1) || CHAPTERS[0].id);
})();

// Accessibility pass after each chapter renders: clickable cards become keyboard buttons,
// sliders get their visible caption as an accessible name, the theme colour follows the look.
function a11y(root) {
  root.querySelectorAll('.world, .limits .card, .strip .frame').forEach(el => {
    if (el.getAttribute('role') === 'button') return;
    el.setAttribute('role', 'button'); el.tabIndex = 0;
    el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el.click(); } });
  });
  root.querySelectorAll('input[type=range]:not([aria-label])').forEach(inp => {
    const cap = inp.closest('.sl')?.querySelector('span');
    if (cap) inp.setAttribute('aria-label', cap.textContent.trim());
  });
  syncThemeColor();
}
function syncThemeColor() {
  const m = document.querySelector('meta[name=theme-color]');
  if (m) requestAnimationFrame(() => { m.content = getComputedStyle(document.body).backgroundColor; });
}
new MutationObserver(syncThemeColor).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-skin'] });

