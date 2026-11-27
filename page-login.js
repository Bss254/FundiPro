import { renderLayout, $, setupNotice } from './ui.js';
import { supabase } from './supabase.js';
import { signIn, sendPasswordReset, getSession, getMyProfile, authMessage } from './auth.js';

renderLayout();

const setErr = (id, msg) => { const e = $(`#e-${id}`); if (e) e.textContent = msg || ''; };
const busy = (btn, on) => { btn.disabled = on; on ? btn.setAttribute('aria-busy', 'true') : btn.removeAttribute('aria-busy'); };
const emailOk = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s);

// Where each role lands after login. Admins are sent to /admin (built in Stage 4).
async function redirectAfterLogin() {
  const { data: profile } = await getMyProfile();
  const next = new URLSearchParams(location.search).get('next');
  if (profile?.role === 'admin') { location.href = 'admin/index.html'; return; }
  location.href = next && /^[a-z0-9\-]+\.html$/i.test(next) ? next : 'dashboard.html';
}

(async () => {
  if (!supabase) { $('#backend-notice').innerHTML = setupNotice(); $('#login-form').hidden = true; return; }
  if (await getSession()) redirectAfterLogin();
})();

$('#show-forgot').addEventListener('click', (e) => { e.preventDefault(); $('#login-form').hidden = true; $('#forgot-form').hidden = false; $('#f-email').value = $('#email').value; $('#f-email').focus(); });
$('#show-login').addEventListener('click', (e) => { e.preventDefault(); $('#forgot-form').hidden = true; $('#login-form').hidden = false; });

$('#login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  setErr('form', '');
  const email = $('#email').value.trim().toLowerCase(); const pw = $('#password').value;
  setErr('email', emailOk(email) ? '' : 'Enter a valid email address.');
  setErr('password', pw ? '' : 'Enter your password.');
  if (!emailOk(email) || !pw) return;
  const btn = $('#btn-login'); busy(btn, true);
  const { error } = await signIn(email, pw);
  if (error) { setErr('form', authMessage(error)); busy(btn, false); return; }
  await redirectAfterLogin();
});

$('#forgot-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  setErr('forgot', ''); $('#forgot-ok').textContent = '';
  const email = $('#f-email').value.trim().toLowerCase();
  setErr('f-email', emailOk(email) ? '' : 'Enter a valid email address.');
  if (!emailOk(email)) return;
  const btn = $('#btn-forgot'); busy(btn, true);
  const { error } = await sendPasswordReset(email);
  busy(btn, false);
  if (error) { setErr('forgot', authMessage(error)); return; }
  // Same message whether or not the account exists, so emails cannot be probed.
  $('#forgot-ok').textContent = 'If an account exists for that email, a reset link is on its way. Check your inbox and spam folder.';
});
