// Helpers shared by every admin view.
import { supabase } from '../supabase.js';
import { esc } from '../ui.js';

export { supabase, esc };
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];

export const STATUS = {
  DRAFT: ['Draft', 'badge--warn'], SUBMITTED: ['Submitted', 'badge--avail'], UNDER_REVIEW: ['Under review', 'badge--avail'],
  CHANGES_REQUESTED: ['Changes requested', 'badge--warn'], APPROVED_PENDING_VERIFICATION: ['Approved', 'badge--avail'],
  PAYMENT_PENDING: ['Payment pending', 'badge--warn'], VERIFIED_ACTIVE: ['Verified', 'badge--verified'],
  REJECTED: ['Rejected', 'badge--bad'], SUSPENDED: ['Suspended', 'badge--bad'],
};
export const statusBadge = (s) => `<span class="badge ${STATUS[s]?.[1] || ''}">${esc(STATUS[s]?.[0] || s)}</span>`;
export const fmtDate = (d) => (d ? new Date(d).toLocaleString('en-KE', { dateStyle: 'medium', timeStyle: 'short' }) : '—');
export const fmtKes = (n) => `KSh ${Number(n || 0).toLocaleString('en-KE')}`;
export const slugify = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

export function toast(msg, err = false) {
  const t = document.createElement('div'); t.className = `toast${err ? ' toast--err' : ''}`; t.setAttribute('role', err ? 'alert' : 'status'); t.textContent = msg;
  $('#toast-root').append(t); setTimeout(() => t.remove(), 4500);
}
export const busy = (btn, on) => { if (!btn) return; btn.disabled = on; on ? btn.setAttribute('aria-busy', 'true') : btn.removeAttribute('aria-busy'); };
export const errBox = (msg) => `<div class="state state--error"><h3>Something went wrong</h3><p>${esc(msg)}</p></div>`;

// confirm() is unavailable in many embedded views, so confirmations are built into the page.
// Resolves to { message } when confirmed, or null when cancelled.
export function confirmDialog({ title, body = '', confirmLabel = 'Confirm', danger = false, messageLabel = null, messageRequired = false, defaultMessage = '' }) {
  return new Promise((resolve) => {
    const bg = document.createElement('div'); bg.className = 'modal-bg';
    bg.innerHTML = `<div class="card modal" role="dialog" aria-modal="true" aria-labelledby="dlg-t"><h2 id="dlg-t">${esc(title)}</h2>
      ${body ? `<div class="small">${body}</div>` : ''}
      ${messageLabel ? `<div class="field"><label for="dlg-msg">${esc(messageLabel)}${messageRequired ? ' *' : ''}</label><textarea class="input" id="dlg-msg" rows="4" maxlength="1000">${esc(defaultMessage)}</textarea><p class="err" id="dlg-err"></p></div>` : ''}
      <div class="actions"><button class="btn btn--ghost" type="button" data-x>Cancel</button><button class="btn ${danger ? 'btn--danger' : 'btn--primary'}" type="button" data-ok>${esc(confirmLabel)}</button></div></div>`;
    const prev = document.activeElement;
    const close = (v) => { bg.remove(); document.removeEventListener('keydown', onKey); prev?.focus?.(); resolve(v); };
    const onKey = (e) => { if (e.key === 'Escape') close(null); };
    document.addEventListener('keydown', onKey);
    bg.addEventListener('click', (e) => { if (e.target === bg) close(null); });
    $('[data-x]', bg).addEventListener('click', () => close(null));
    $('[data-ok]', bg).addEventListener('click', () => {
      const msg = $('#dlg-msg', bg)?.value.trim() || '';
      if (messageRequired && !msg) { $('#dlg-err', bg).textContent = 'This message is required.'; $('#dlg-msg', bg).focus(); return; }
      close({ message: msg });
    });
    document.body.append(bg); ($('#dlg-msg', bg) || $('[data-ok]', bg)).focus();
  });
}

// Calls a database function and reports the result. Returns true on success.
export async function rpc(name, args, okMsg) {
  const { error } = await supabase.rpc(name, args);
  if (error) { toast(error.message, true); return false; }
  if (okMsg) toast(okMsg);
  return true;
}

export async function signedUrl(path) {
  const { data, error } = await supabase.storage.from('verification-docs').createSignedUrl(path, 300);
  return error ? null : data.signedUrl;
}

export function bars(items, { valueKey = 'total', innerKey = null } = {}) {
  const max = Math.max(1, ...items.map((i) => i[valueKey]));
  if (!items.length) return '<p class="muted small">No data yet.</p>';
  return `<div class="bars">${items.map((i) => `<div class="bar"><span class="bar__label" title="${esc(i.name)}">${esc(i.name)}</span>
    <span class="bar__track"><span class="bar__fill" style="width:${(i[valueKey] / max) * 100}%"></span>${innerKey ? `<span class="bar__fill bar__fill--in" style="width:${(i[innerKey] / max) * 100}%"></span>` : ''}</span>
    <span class="bar__val">${i[valueKey]}${innerKey ? ` <span class="muted small">/ ${i[innerKey]}</span>` : ''}</span></div>`).join('')}</div>`;
}

export function pager(total, page, size) {
  const pages = Math.max(1, Math.ceil(total / size));
  return `<div class="pager"><span>${total} result${total === 1 ? '' : 's'} · page ${page + 1} of ${pages}</span><span class="actions"><button class="btn btn--ghost btn--sm" data-pg="-1" ${page === 0 ? 'disabled' : ''}>Previous</button><button class="btn btn--ghost btn--sm" data-pg="1" ${page + 1 >= pages ? 'disabled' : ''}>Next</button></span></div>`;
}
