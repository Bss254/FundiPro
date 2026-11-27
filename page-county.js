import { renderLayout, $, setMeta, stateBox } from './ui.js';
import { getCounties } from './api.js';
import { initListing } from './listing.js';
import { COUNTY_BANNERS } from './seed.js';

renderLayout();
const slug = new URLSearchParams(location.search).get('slug') || '';

(async () => {
  const { data } = await getCounties();
  const county = data.find((c) => c.slug === slug);
  if (!county) {
    $('#page-title').textContent = 'County not found';
    $('#filters').hidden = true;
    $('#results').innerHTML = stateBox('empty', 'County not found', 'We currently cover Kakamega, Bungoma and Trans-Nzoia counties.', '<a class="btn btn--primary btn--sm" href="find-a-fundi.html">Browse all fundis</a>');
    return;
  }
  $('#page-title').textContent = `Fundis in ${county.name} County`;
  $('#page-sub').textContent = `Verified professionals across ${county.name}: ${county.towns.slice(0, 4).join(', ')} and more.`;
  $('#crumb').textContent = `${county.name} County`;
  setMeta({
    title: `Verified Fundis in ${county.name} County | FundiPro`,
    description: `Find verified plumbers, electricians, masons, mechanics and other fundis in ${county.name} County. Call or WhatsApp them directly.`,
  });
  if (COUNTY_BANNERS[county.slug]) { const h = document.querySelector('.page-head'); h.classList.add('page-head--photo'); h.style.setProperty('--head-img', `url('${new URL(COUNTY_BANNERS[county.slug], location.href).href}')`); }
  initListing({ fixed: { county: county.slug } });
})();
