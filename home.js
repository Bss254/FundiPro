import { renderLayout, $, esc, stateBox, setupNotice, skeletonCards } from './ui.js';
import { getCategories, getCounties, getFeaturedFundis } from './api.js';
import { fundiCard } from './fundi-card.js';
import { IMAGES, POPULAR_SLUGS } from './seed.js';

renderLayout();

const opt = (v, l) => `<option value="${esc(v)}">${esc(l)}</option>`;

async function initSearch() {
  const [cats, counties] = await Promise.all([getCategories(), getCounties()]);
  $('#h-category').insertAdjacentHTML('beforeend', cats.data.map((c) => opt(c.slug, c.name)).join(''));
  $('#h-county').insertAdjacentHTML('beforeend', counties.data.map((c) => opt(c.slug, c.name)).join(''));
  $('#h-county').addEventListener('change', (e) => {
    const c = counties.data.find((x) => x.slug === e.target.value);
    $('#h-town').innerHTML = opt('', c ? 'All towns' : 'Select a county first') + (c ? c.towns.map((t) => opt(t, t)).join('') : '');
    $('#h-town').disabled = !c;
  });
  // Build a clean URL without empty params
  $('#hero-search').addEventListener('submit', (e) => {
    e.preventDefault();
    const p = new URLSearchParams();
    for (const el of e.currentTarget.elements) if (el.name && el.value) p.set(el.name, el.value);
    location.href = `find-a-fundi.html${p.toString() ? '?' + p : ''}`;
  });

  const popular = POPULAR_SLUGS.map((s) => cats.data.find((c) => c.slug === s)).filter(Boolean);
  $('#popular').innerHTML = popular.map((c) => `<a class="cat-photo" href="category.html?slug=${encodeURIComponent(c.slug)}">
      <img src="${IMAGES[c.slug]}" alt="" loading="lazy" width="368" height="490"><span>${esc(c.name)}<small>View fundis →</small></span></a>`).join('');
}

async function initFeatured() {
  const box = $('#featured');
  box.innerHTML = skeletonCards(3);
  const res = await getFeaturedFundis(6);
  if (res.notConfigured) { box.innerHTML = setupNotice(); return; }
  if (res.error) { console.error(res.error); box.innerHTML = stateBox('error', 'Could not load featured fundis', 'Please refresh the page to try again.'); return; }
  box.innerHTML = res.data.length
    ? res.data.map(fundiCard).join('')
    : stateBox('empty', 'Featured fundis coming soon', 'Verified fundis will appear here once they are approved and featured by our team.', '<a class="btn btn--primary btn--sm" href="find-a-fundi.html">Browse all fundis</a>');
}

initSearch();
initFeatured();

if ('IntersectionObserver' in window) {
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.12 });
  document.querySelectorAll('.section .card, .why__list li, .cta').forEach((el) => { el.classList.add('reveal'); io.observe(el); });
}
