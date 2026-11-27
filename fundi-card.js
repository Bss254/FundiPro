import { esc, initials, telLink, waLink } from './ui.js';

const verifiedBadge = `<span class="badge badge--verified" title="Identity and credentials checked by FundiPro">✔ Verified</span>`;

export function avatar(f, size = '') {
  const name = f.display_name || f.business_name || 'Fundi';
  return f.avatar_url
    ? `<img class="avatar ${size}" src="${esc(f.avatar_url)}" alt="${esc(name)}" loading="lazy" width="72" height="72">`
    : `<span class="avatar avatar--fallback ${size}" aria-hidden="true">${esc(initials(name))}</span>`;
}

export function ratingHtml(f) {
  if (!f.rating_count) return '<span class="muted small">No reviews yet</span>';
  return `<span class="rating" aria-label="Rated ${Number(f.rating_avg).toFixed(1)} out of 5">★ ${Number(f.rating_avg).toFixed(1)} <span class="muted">(${f.rating_count})</span></span>`;
}

export function fundiCard(f) {
  const name = f.business_name || f.display_name;
  const skills = (f.skills || []).filter((s) => s !== f.main_category_name).slice(0, 3);
  const tel = telLink(f.phone_number);
  const wa = waLink(f.whatsapp_number || f.phone_number);
  const place = [f.locality, f.town, f.county_name && `${f.county_name} County`].filter(Boolean).join(', ');
  return `<article class="card fundi-card">
    <div class="fundi-card__head">
      ${avatar(f)}
      <div class="fundi-card__id">
        <h3><a href="fundi.html?id=${encodeURIComponent(f.id)}">${esc(name)}</a></h3>
        ${f.business_name && f.display_name ? `<p class="small muted">${esc(f.display_name)}</p>` : ''}
        <p class="fundi-card__main">${esc(f.main_category_name || '')}</p>
      </div>
      ${verifiedBadge}
    </div>
    ${skills.length ? `<ul class="chips">${skills.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>` : ''}
    <p class="fundi-card__place">📍 ${esc(place)}</p>
    ${f.description ? `<p class="fundi-card__desc">${esc(f.description)}</p>` : ''}
    <div class="fundi-card__meta">${ratingHtml(f)}${f.is_available ? '<span class="badge badge--avail">Available</span>' : ''}</div>
    <div class="fundi-card__actions">
      ${tel ? `<a class="btn btn--primary btn--sm" href="${tel}">Call</a>` : ''}
      ${wa ? `<a class="btn btn--wa btn--sm" href="${wa}" target="_blank" rel="noopener">WhatsApp</a>` : ''}
      <a class="btn btn--ghost btn--sm" href="fundi.html?id=${encodeURIComponent(f.id)}">View profile</a>
    </div>
  </article>`;
}
