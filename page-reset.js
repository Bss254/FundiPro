import { renderLayout, $, setupNotice } from './ui.js';
import { supabase } from './supabase.js';
import { updatePassword, getSession, authMessage } from './auth.js';

renderLayout();
const setErr = (id, m) => { $(`#e-${id}`).textContent = m || ''; };

(async () => {
  if (!supabase) { $('#backend-notice').innerHTML = setupNotice(); $('#reset-form').hidden = true; return; }
  // Supabase puts the recovery session in the URL; give the client a moment to read it.
  await new Promise((r) => setTimeout(r, 400));
  if (!(await getSession())) {
    $('#reset-form').hidden = true;
    $('#backend-notice').innerHTML = '<div class="state state--error"><h3>This reset link is invalid or has expired</h3><p>Request a new link from the login page.</p><a class="btn btn--primary btn--sm" href="login.html">Back to login</a></div>';
  }
})();

$('#reset-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  setErr('form', '');
  const p = $('#password').value;
  const okPw = p.length >= 8 && /[A-Za-z]/.test(p) && /\d/.test(p);
  setErr('password', okPw ? '' : 'Use at least 8 characters with a letter and a number.');
  setErr('confirm', p === $('#confirm').value ? '' : 'Passwords do not match.');
  if (!okPw || p !== $('#confirm').value) return;
  const btn = $('#btn-reset'); btn.disabled = true; btn.setAttribute('aria-busy', 'true');
  const { error } = await updatePassword(p);
  btn.disabled = false; btn.removeAttribute('aria-busy');
  if (error) { setErr('form', authMessage(error)); return; }
  location.href = 'dashboard.html';
});
