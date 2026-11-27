import { SITE, keyIsSecret } from './config.js';
import { getSession, signOut } from './auth.js';

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Kenyan numbers -> +254XXXXXXXXX (returns null if it cannot be a valid Kenyan mobile/landline number)
export function normalizeKePhone(input) {
  if (!input) return null;
  let d = String(input).replace(/[^\d+]/g, '');
  if (d.startsWith('+')) d = d.slice(1);
  if (d.startsWith('254')) d = d.slice(3);
  else if (d.startsWith('0')) d = d.slice(1);
  return /^[17]\d{8}$/.test(d) ? `+254${d}` : null;
}
export const telLink = (p) => { const n = normalizeKePhone(p); return n ? `tel:${n}` : null; };
export const waLink = (p, text = 'Hello, I found you on FundiPro and would like your help with a job.') => {
  const n = normalizeKePhone(p);
  return n ? `https://wa.me/${n.slice(1)}?text=${encodeURIComponent(text)}` : null;
};

export const initials = (name) => (name || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('');

export function setMeta({ title, description, image }) {
  if (title) {
    document.title = title;
    document.querySelector('meta[property="og:title"]')?.setAttribute('content', title);
  }
  if (description) {
    document.querySelector('meta[name="description"]')?.setAttribute('content', description);
    document.querySelector('meta[property="og:description"]')?.setAttribute('content', description);
  }
  if (image) document.querySelector('meta[property="og:image"]')?.setAttribute('content', image);
}

export function stateBox(type, title, message, actionHtml = '') {
  const icons = { empty: '🔍', error: '⚠️', setup: '🔌' };
  return `<div class="state state--${type}" role="${type === 'error' ? 'alert' : 'status'}">
    <div class="state__icon" aria-hidden="true">${icons[type] || 'ℹ️'}</div>
    <h3>${esc(title)}</h3><p>${esc(message)}</p>${actionHtml}</div>`;
}

export const setupNotice = () => keyIsSecret
  ? stateBox('error', 'Wrong Supabase key in js/config.js',
      'The key in js/config.js is a SECRET key. Replace it with the public "anon" or "publishable" key from Supabase (Project Settings > API Keys), then upload the site again. Also rotate the secret key in Supabase, because it was exposed.')
  : stateBox('setup', 'Backend not connected yet',
    'Add your Supabase project URL and anon key in js/config.js to load live fundis and categories.');

export function skeletonCards(n = 6) {
  return Array.from({ length: n }, () => `<div class="card fundi-card skeleton" aria-hidden="true">
    <div class="sk sk--avatar"></div><div class="sk sk--line"></div><div class="sk sk--line sk--short"></div><div class="sk sk--block"></div></div>`).join('');
}

const NAV = [
  ['index.html', 'Home'],
  ['find-a-fundi.html', 'Find a Fundi'],
  ['categories.html', 'Service Categories'],
  ['index.html#how-it-works', 'How It Works'],
];

export function renderLayout() {
  const page = location.pathname.split('/').pop() || 'index.html';
  const header = $('#site-header');
  if (header) {
    header.className = 'site-header';
    header.innerHTML = `<div class="container nav">
      <a class="logo" href="index.html" id="site-logo" aria-label="FundiPro home"><span class="logo__mark" aria-hidden="true">F</span><span>Fundi<b>Pro</b></span></a>
      <button class="nav__toggle" aria-expanded="false" aria-controls="nav-menu" aria-label="Open menu"><span></span><span></span><span></span></button>
      <nav id="nav-menu" class="nav__menu" aria-label="Main">
        ${NAV.map(([href, label]) => `<a href="${href}" ${href === page ? 'aria-current="page"' : ''}>${label}</a>`).join('')}
        <a class="btn btn--primary btn--sm" href="register.html">Register as a Fundi</a>
        <a class="btn btn--ghost btn--sm" href="login.html">Login</a>
      </nav></div>`;
    // Swap "Login" for "Dashboard" + "Log out" when signed in.
    getSession().then((session) => {
      if (!session) return;
      const login = $('a[href="login.html"]', header);
      if (login) login.outerHTML = '<a class="btn btn--ghost btn--sm" href="dashboard.html">Dashboard</a><button class="btn btn--ghost btn--sm" id="logout-btn" type="button">Log out</button>';
      $('#logout-btn', header)?.addEventListener('click', async () => { await signOut(); location.href = 'index.html'; });
    }).catch(() => {});
    // Convenience shortcut (NOT security): three quick clicks on the logo open the admin sign-in.
    // A single click still behaves like a normal "home" link, after a short wait to see if more clicks follow.
    const logo = $('#site-logo', header);
    let adminClicks = 0; let adminTimer;
    logo.addEventListener('click', (e) => {
      e.preventDefault();
      adminClicks += 1; clearTimeout(adminTimer);
      if (adminClicks >= 3) { adminClicks = 0; location.href = 'admin/index.html'; return; }
      adminTimer = setTimeout(() => {
        adminClicks = 0;
        if (page === 'index.html' || page === '') window.scrollTo({ top: 0, behavior: 'smooth' }); else location.href = 'index.html';
      }, 450);
    });
    const toggle = $('.nav__toggle', header);
    toggle.addEventListener('click', () => {
      const open = header.classList.toggle('is-open');
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    });
  }
  const footer = $('#site-footer');
  if (footer) {
    footer.className = 'site-footer';
    footer.innerHTML = `<div class="container footer__grid">
      <div><a class="logo logo--light" href="index.html"><span class="logo__mark" aria-hidden="true">F</span><span>Fundi<b>Pro</b></span></a>
        <p>${esc(SITE.tagline)} FundiPro connects customers with skilled, verified fundis across Kenya, starting in Kakamega, Bungoma and Kitale.</p></div>
      <div><h4>Explore</h4><a href="find-a-fundi.html">Find a Fundi</a><a href="categories.html">Service Categories</a><a href="county.html?slug=kakamega">Kakamega County</a><a href="county.html?slug=bungoma">Bungoma County</a><a href="county.html?slug=trans-nzoia">Trans-Nzoia (Kitale)</a></div>
      <div><h4>Company</h4><a href="about.html">About FundiPro</a><a href="contact.html">Contact</a><a href="terms.html">Terms &amp; Conditions</a><a href="privacy.html">Privacy Policy</a></div>
      <div><h4>Follow us</h4>
        <a href="${SITE.social.facebook}" target="_blank" rel="noopener">Facebook</a>
        <a href="${SITE.social.instagram}" target="_blank" rel="noopener">Instagram</a>
        <a href="${SITE.social.x}" target="_blank" rel="noopener">X (Twitter)</a></div>
    </div>
    <div class="container footer__bottom"><span>© ${new Date().getFullYear()} FundiPro. All rights reserved.</span>
      <a class="powered" href="${esc(SITE.ownerUrl)}" target="_blank" rel="noopener" aria-label="Powered by ${esc(SITE.owner)}"><img src="images/quantum-logo.png" alt="" width="28" height="28"><span>Powered by <b>${esc(SITE.owner)}</b></span></a></div>`;
  }
}
