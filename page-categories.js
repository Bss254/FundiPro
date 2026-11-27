import { renderLayout, $, esc } from './ui.js';
import { getCategories } from './api.js';
import { IMAGES } from './seed.js';

renderLayout();
getCategories().then(({ data }) => {
  $('#cats').innerHTML = data.map((c) => {
    const img = IMAGES[c.slug];
    const href = `category.html?slug=${encodeURIComponent(c.slug)}`;
    return img
      ? `<a class="card cat-tile cat-tile--photo" href="${href}"><img src="${img}" alt="" loading="lazy"><span class="t">${esc(c.name)}</span></a>`
      : `<a class="card cat-tile" href="${href}"><span class="cat-tile__icon" aria-hidden="true">${esc(c.icon || '🛠️')}</span>${esc(c.name)}</a>`;
  }).join('');
});
