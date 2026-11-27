// Admin account: change the password. The current password is re-checked first.
import { supabase, $, esc, toast, busy } from './shared.js';
import { signIn, updatePassword, getSession, authMessage } from '../auth.js';

export async function render(view) {
  const session = await getSession();
  const email = session?.user?.email || '';
  view.innerHTML = `<div class="vhead"><h1>My account</h1></div>
    <section class="card panel" style="max-width:520px">
      <h2>Change password</h2>
      <p class="small muted">Signed in as <b>${esc(email)}</b>. Choose a strong password that you do not use anywhere else: at least 8 characters, with letters and numbers.</p>
      <form id="pw-form" novalidate style="display:grid;gap:14px;margin-top:14px">
        <div class="field"><label for="pw-cur">Current password</label><input class="input" id="pw-cur" type="password" autocomplete="current-password" required></div>
        <div class="field"><label for="pw-new">New password</label><input class="input" id="pw-new" type="password" autocomplete="new-password" minlength="8" required></div>
        <div class="field"><label for="pw-new2">Repeat new password</label><input class="input" id="pw-new2" type="password" autocomplete="new-password" required></div>
        <p class="err" id="pw-err" role="alert"></p>
        <button class="btn btn--primary" id="pw-go" type="submit">Update password</button>
      </form></section>`;
  const err = (m) => { $('#pw-err').textContent = m || ''; };
  $('#pw-form').addEventListener('submit', async (e) => {
    e.preventDefault(); err('');
    const cur = $('#pw-cur').value; const a = $('#pw-new').value; const b = $('#pw-new2').value;
    if (!cur) return err('Enter your current password.');
    if (a.length < 8 || !/[A-Za-z]/.test(a) || !/\d/.test(a)) return err('The new password needs at least 8 characters, with letters and numbers.');
    if (a !== b) return err('The two new passwords do not match.');
    if (a === cur) return err('The new password must be different from the current one.');
    const btn = $('#pw-go'); busy(btn, true);
    const check = await signIn(email, cur);
    if (check.error) { busy(btn, false); return err('The current password is not correct.'); }
    const { error } = await updatePassword(a);
    busy(btn, false);
    if (error) return err(authMessage(error));
    $('#pw-form').reset(); toast('Password updated.');
  });
}
