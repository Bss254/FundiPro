import { renderLayout, $, esc, stateBox, setupNotice, setMeta, telLink, waLink, normalizeKePhone } from './ui.js';
import { getFundi, getPortfolio, getReviews, recordProfileView } from './api.js';
import { avatar, ratingHtml } from './fundi-card.js';

renderLayout();
const root = $('#profile');
const id = new URLSearchParams(location.search).get('id');

const stars = (n) => '★'.repeat(n) + '☆'.repeat(5 - n);

(async () => {
  if (!id) { root.innerHTML = stateBox('empty', 'No fundi selected', 'Choose a fundi from the directory.', '<a class="btn btn--primary btn--sm" href="find-a-fundi.html">Find a Fundi</a>'); return; }
  const res = await getFundi(id);
  if (res.notConfigured) { root.innerHTML = setupNotice(); return; }
  if (res.error) { console.error(res.error); root.innerHTML = stateBox('error', 'Could not load this profile', 'Please check your connection and refresh.'); return; }
  const f = res.data;
  if (!f) { root.innerHTML = stateBox('empty', 'Profile not available', 'This fundi may not be verified or active.', '<a class="btn btn--primary btn--sm" href="find-a-fundi.html">Find a Fundi</a>'); return; }

  const name = f.business_name || f.display_name;
  const place = [f.locality, f.town, f.county_name && `${f.county_name} County`].filter(Boolean).join(', ');
  const tel = telLink(f.phone_number);
  const wa = waLink(f.whatsapp_number || f.phone_number);
  const phoneShown = normalizeKePhone(f.phone_number);
  setMeta({
    title: `${name} | ${f.main_category_name} in ${f.town || f.county_name} | FundiPro`,
    description: `${name} is a verified ${(f.main_category_name || 'fundi').toLowerCase()} in ${place}. Call or WhatsApp directly on FundiPro.`,
    image: f.avatar_url || undefined,
  });

  recordProfileView(f.id);
  const [pf, rv] = await Promise.all([getPortfolio(f.id), getReviews(f.id)]);
  const skills = (f.skills || []).filter((s) => s !== f.main_category_name);

  root.innerHTML = `<div class="profile">
    <article class="card profile__main">
      <div class="profile__top">${avatar(f, 'avatar--xl')}
        <div><h1 style="margin-bottom:4px">${esc(name)}</h1>
          ${f.business_name && f.display_name ? `<p class="muted" style="margin:0">${esc(f.display_name)}</p>` : ''}
          <p style="margin:4px 0;color:var(--blue);font-weight:600">${esc(f.main_category_name || '')}</p>
          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center"><span class="badge badge--verified">✔ Verified</span>${f.is_available ? '<span class="badge badge--avail">Available</span>' : ''}${ratingHtml(f)}</div>
        </div></div>
      <p class="muted">📍 ${esc(place)}${f.years_experience ? ` · ${esc(f.years_experience)} years experience` : ''}</p>
      ${f.description ? `<h2>About</h2><p>${esc(f.description).replace(/\n/g, '<br>')}</p>` : ''}
      ${skills.length ? `<h2>Additional services</h2><ul class="chips">${skills.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>` : ''}
      ${pf.data?.length ? `<h2>Previous work</h2><div class="gallery">${pf.data.map((p) => `<img src="${esc(p.image_url)}" alt="${esc(p.caption || 'Work by ' + name)}" loading="lazy">`).join('')}</div>` : ''}
      <h2>Customer reviews</h2>
      ${rv.data?.length ? rv.data.map((r) => `<div class="review"><span class="rating" aria-label="${r.rating} out of 5">${stars(r.rating)}</span> <b>${esc(r.reviewer_name || 'Customer')}</b>
        <span class="muted small">· ${new Date(r.created_at).toLocaleDateString('en-KE')}</span>${r.comment ? `<p style="margin:4px 0 0">${esc(r.comment)}</p>` : ''}</div>`).join('') : '<p class="muted">No reviews yet.</p>'}
    </article>
    <aside class="card profile__side">
      <h2 style="margin:0">Contact ${esc(f.display_name?.split(' ')[0] || 'this fundi')}</h2>
      ${phoneShown ? `<p class="muted" style="margin:0">${esc(phoneShown)}</p>` : ''}
      ${tel ? `<a class="btn btn--primary btn--lg" href="${tel}">📞 Call Fundi</a>` : ''}
      ${wa ? `<a class="btn btn--wa btn--lg" href="${wa}" target="_blank" rel="noopener">💬 Chat on WhatsApp</a>` : ''}
      <p class="small muted" style="margin:0">Agree on the job and price directly with the fundi. FundiPro never shares private ID documents or home addresses.</p>
    </aside></div>`;

  $('#mobile-contact').innerHTML = (tel || wa) ? `<div class="mobile-contact">${tel ? `<a class="btn btn--primary" href="${tel}">Call</a>` : ''}${wa ? `<a class="btn btn--wa" href="${wa}" target="_blank" rel="noopener">WhatsApp</a>` : ''}</div>` : '';
})();
