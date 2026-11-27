import { renderLayout, $, setMeta, stateBox } from './ui.js';
import { getCategories } from './api.js';
import { initListing } from './listing.js';
import { BANNERS, BLURBS } from './seed.js';

renderLayout();
const slug = new URLSearchParams(location.search).get('slug') || '';

(async () => {
  const { data } = await getCategories();
  const cat = data.find((c) => c.slug === slug);
  if (!cat) {
    $('#page-title').textContent = 'Category not found';
    $('#page-sub').textContent = 'That service category does not exist.';
    $('#filters').hidden = true;
    $('#results').innerHTML = stateBox('empty', 'Category not found', 'Choose a service from our categories page.', '<a class="btn btn--primary btn--sm" href="categories.html">View categories</a>');
    return;
  }
  $('#page-title').textContent = `${cat.name} fundis in Kakamega, Bungoma & Kitale`;
  $('#page-sub').textContent = `${BLURBS[cat.slug] || `Verified ${cat.name.toLowerCase()} professionals you can call or WhatsApp directly.`}`;
  if (BANNERS[cat.slug]) { const h = document.querySelector('.page-head'); h.classList.add('page-head--photo'); h.style.setProperty('--head-img', `url('${new URL(BANNERS[cat.slug], location.href).href}')`); }
  $('#crumb').textContent = cat.name;
  setMeta({
    title: `${cat.name} Fundis in Kakamega, Bungoma & Kitale | FundiPro`,
    description: `Find verified ${cat.name.toLowerCase()} fundis near you in Kakamega, Bungoma and Kitale. Call or WhatsApp them directly on FundiPro.`,
  });
  initListing({ fixed: { category: cat.slug }, serviceName: cat.name });
})();
