import { supabase, $, $$, esc, busy } from './shared.js';
import { signIn, signOut, getSession, authMessage } from '../auth.js';
import { setupNotice } from '../ui.js';

// Views load on demand so the login screen stays small and fast.
const ROUTES = {
  overview: () => import('./overview.js'),
  applications: () => import('./applications.js'),
  fundis: () => import('./applications.js'),
  application: () => import('./review.js'),
  categories: () => import('./manage.js'),
  locations: () => import('./manage.js'),
  customers: () => import('./manage.js'),
  payments: () => import('./manage.js'),
  reviews: () => import('./manage.js'),
  notifications: () => import('./manage.js'),
  activity: () => import('./manage.js'),
  messages: () => import('./messages.js'),
  account: () => import('./account.js'),
};

const setErr = (id, m) => { const e = $(`#e-${id}`); if (e) e.textContent = m || ''; };

function showGate(msg) {
  $('#shell').hidden = true; $('#gate').hidden = false;
  $('#gate-notice').innerHTML = !supabase ? setupNotice() : '';
  if (msg) setErr('a-form', msg);
}

// The role is read from the database (profiles.role). Even if someone forced this screen open,
// every admin query and function is still refused by Row Level Security for non-admins.
async function checkAdmin() {
  const session = await getSession();
  if (!session) return null;
  const { data } = await supabase.from('profiles').select('id,full_name,email,role').eq('id', session.user.id).maybeSingle();
  return data?.role === 'admin' ? data : false;
}

async function boot() {
  if (!supabase) { showGate(); return; }
  const admin = await checkAdmin();
  if (admin === null) { showGate(); return; }
  if (admin === false) { await signOut(); showGate('This account does not have administrator access.'); return; }
  $('#gate').hidden = true; $('#shell').hidden = false;
  $('#who').textContent = admin.full_name || admin.email;
  window.addEventListener('hashchange', route);
  route();
}

async function route() {
  const raw = location.hash.slice(1) || 'overview';
  const [path, query] = raw.split('?');
  const [name, param] = path.split('/');
  const qs = new URLSearchParams(query || '');
  const key = ROUTES[name] ? name : 'overview';
  $$('#nav a').forEach((a) => (a.dataset.r === (key === 'application' ? 'applications' : key) ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  const view = $('#view');
  view.innerHTML = '<div class="card panel"><div class="sk sk--line"></div><div class="sk sk--line sk--short" style="margin-top:10px"></div></div>';
  try {
    const mod = await ROUTES[key]();
    await mod.render(view, key, param, qs);
  } catch (err) {
    console.error(err);
    view.innerHTML = `<div class="state state--error"><h3>Could not load this section</h3><p>${esc(err.message || 'Please try again.')}</p></div>`;
  }
  window.scrollTo(0, 0);
}

$('#admin-login').addEventListener('submit', async (e) => {
  e.preventDefault();
  setErr('a-form', '');
  const email = $('#a-email').value.trim().toLowerCase(); const pw = $('#a-password').value;
  setErr('a-email', /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) ? '' : 'Enter a valid email address.');
  setErr('a-password', pw ? '' : 'Enter your password.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || !pw) return;
  const btn = $('#a-submit'); busy(btn, true);
  const { error } = await signIn(email, pw);
  if (error) { setErr('a-form', authMessage(error)); busy(btn, false); return; }
  const admin = await checkAdmin();
  if (!admin) { await signOut(); setErr('a-form', 'This account does not have administrator access.'); busy(btn, false); return; }
  $('#admin-login').reset(); busy(btn, false); boot();
});

$('#a-logout').addEventListener('click', async () => { await signOut(); location.hash = ''; showGate(); });
boot();
