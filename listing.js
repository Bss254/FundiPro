// Shared "browse fundis" logic used by Find a Fundi, category pages and county pages.
import { $, esc, stateBox, setupNotice, skeletonCards } from './ui.js';
import { getCategories, getCounties, searchFundis } from './api.js';
import { fundiCard } from './fundi-card.js';
import { SITE } from './config.js';

const opt = (value, label, selected) => `<option value="${esc(value)}"${selected ? ' selected' : ''}>${esc(label)}</option>`;

export async function initListing({ fixed = {}, showFilters = true, serviceName = '' } = {}) {
  const grid = $('#results');
  const countEl = $('#result-count');
  const moreBtn = $('#load-more');
  const form = $('#filters');
  const params = new URLSearchParams(location.search);
  const state = {
    q: params.get('q') || '', category: fixed.category || params.get('category') || '',
    county: fixed.county || params.get('county') || '', town: params.get('town') || '',
    locality: params.get('locality') || '', available: params.get('available') === '1', page: 0,
  };

  const [cats, counties] = await Promise.all([getCategories(), getCounties()]);

  if (form && showFilters) {
    $('#f-category').innerHTML = opt('', 'All services') + cats.data.map((c) => opt(c.slug, c.name, c.slug === state.category)).join('');
    $('#f-county').innerHTML = opt('', 'All counties') + counties.data.map((c) => opt(c.slug, c.name, c.slug === state.county)).join('');
    const fillAreas = () => {
      const c = counties.data.find((x) => x.slug === (fixed.county || $('#f-county').value));
      const towns = $('#f-town').value ? [$('#f-town').value] : (c?.towns || []);
      const names = [...new Set(towns.flatMap((t) => c?.areas?.[t] || []))];
      const dl = $('#f-locality-list'); if (dl) dl.innerHTML = names.map((a) => `<option value="${a.replace(/"/g, '&quot;')}"></option>`).join('');
    };
    const fillTowns = () => {
      const c = counties.data.find((x) => x.slug === state.county);
      $('#f-town').innerHTML = opt('', c ? 'All towns' : 'Select a county first') + (c ? c.towns.map((t) => opt(t, t, t === state.town)).join('') : '');
      $('#f-town').disabled = !c;
      fillAreas();
    };
    fillTowns();
    $('#f-q').value = state.q;
    $('#f-locality').value = state.locality;
    $('#f-available').checked = state.available;
    if (fixed.category) $('#f-category').disabled = true;
    if (fixed.county) $('#f-county').disabled = true;

    $('#f-county').addEventListener('change', (e) => { state.county = e.target.value; state.town = ''; fillTowns(); });
    $('#f-town').addEventListener('change', fillAreas);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      Object.assign(state, {
        q: $('#f-q').value.trim(), category: fixed.category || $('#f-category').value,
        county: fixed.county || $('#f-county').value, town: $('#f-town').value,
        locality: $('#f-locality').value.trim(), available: $('#f-available').checked, page: 0,
      });
      syncUrl();
      load(false);
    });
    $('#f-reset')?.addEventListener('click', () => { location.href = location.pathname + (location.search.includes('slug=') ? `?slug=${params.get('slug')}` : ''); });
  }

  function syncUrl() {
    const p = new URLSearchParams(location.search);
    for (const [k, v] of Object.entries({ q: state.q, category: fixed.category ? '' : state.category, county: fixed.county ? '' : state.county, town: state.town, locality: state.locality, available: state.available ? '1' : '' })) {
      v ? p.set(k, v) : p.delete(k);
    }
    history.replaceState(null, '', `${location.pathname}${p.toString() ? '?' + p : ''}`);
  }

  let shown = 0;
  async function load(append) {
    if (!append) { grid.innerHTML = skeletonCards(6); shown = 0; moreBtn.hidden = true; countEl.textContent = 'Searching…'; }
    else { moreBtn.disabled = true; moreBtn.textContent = 'Loading…'; }
    grid.setAttribute('aria-busy', 'true');

    const res = await searchFundis(state);
    grid.setAttribute('aria-busy', 'false');
    if (!append) grid.innerHTML = '';
    moreBtn.disabled = false; moreBtn.textContent = 'Load more';

    if (res.notConfigured) { grid.innerHTML = setupNotice(); countEl.textContent = ''; return; }
    if (res.error) {
      console.error(res.error);
      if (!append) grid.innerHTML = stateBox('error', 'We could not load fundis', 'Please check your connection and try again.', '<button class="btn btn--primary btn--sm" id="retry">Try again</button>');
      $('#retry')?.addEventListener('click', () => load(false));
      countEl.textContent = '';
      return;
    }
    if (!res.data.length && !append) {
      const filtered = state.q || state.town || state.locality || state.available || (!fixed.category && state.category) || (!fixed.county && state.county);
      const others = cats.data.filter((c) => c.slug !== state.category).slice(0, 6).map((c) => `<a href="category.html?slug=${encodeURIComponent(c.slug)}">${esc(c.name)}</a>`).join('');
      grid.innerHTML = stateBox('empty',
        filtered ? 'No fundis match these filters' : (serviceName ? `No verified ${serviceName.toLowerCase()} fundis yet` : 'No verified fundis yet'),
        filtered ? 'Try removing a filter, or search a nearby town.' : 'We are verifying fundis in Kakamega, Bungoma and Kitale right now. Profiles appear here as soon as they are approved.',
        `<div class="empty-cta"><a class="btn btn--primary btn--sm" href="register.html">${serviceName ? `Are you a ${esc(serviceName.toLowerCase())} fundi? Register free` : 'Are you a fundi? Register free'}</a><a class="btn btn--ghost btn--sm" href="find-a-fundi.html">Browse all fundis</a></div><div class="chips" aria-label="Other services">${others}</div>`);
      countEl.textContent = '0 fundis';
      return;
    }
    grid.insertAdjacentHTML('beforeend', res.data.map(fundiCard).join(''));
    shown += res.data.length;
    countEl.textContent = `${res.count} verified ${res.count === 1 ? 'fundi' : 'fundis'} found`;
    moreBtn.hidden = shown >= res.count;
  }

  moreBtn.addEventListener('click', () => { state.page += 1; load(true); });
  load(false);
}

export { SITE };
