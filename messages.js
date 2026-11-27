// Messages sent through the public Contact form.
import { supabase, $, $$, esc, fmtDate, errBox, pager, toast } from './shared.js';

const SIZE = 20;
export async function render(view) {
  let page = 0; let onlyNew = false;
  view.innerHTML = `<div class="vhead"><h1>Messages</h1></div>
    <section class="card panel"><label class="check" style="margin-bottom:12px"><input type="checkbox" id="only-new"> Show unread only</label><div id="list"></div><div id="pg"></div></section>`;
  async function load() {
    const list = $('#list'); list.innerHTML = '<div class="sk sk--block"></div>';
    let q = supabase.from('contact_messages').select('*', { count: 'exact' });
    if (onlyNew) q = q.eq('is_read', false);
    const { data, error, count } = await q.order('created_at', { ascending: false }).range(page * SIZE, page * SIZE + SIZE - 1);
    if (error) { list.innerHTML = errBox(error.message); return; }
    if (!data.length) { list.innerHTML = '<p class="muted">No messages yet.</p>'; $('#pg').innerHTML = ''; return; }
    list.innerHTML = data.map((m) => `<article style="padding:14px 0;border-bottom:1px solid var(--line)">
      <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap"><b>${esc(m.name)}</b><span class="small muted">${esc(fmtDate(m.created_at))}</span></div>
      <div class="small muted">${[m.email && `<a href="mailto:${esc(m.email)}">${esc(m.email)}</a>`, m.phone && esc(m.phone)].filter(Boolean).join(' · ')}</div>
      <p style="white-space:pre-wrap;margin:8px 0">${esc(m.message)}</p>
      <button class="btn btn--ghost btn--sm" data-read="${esc(m.id)}" data-v="${m.is_read ? 0 : 1}">${m.is_read ? 'Mark as unread' : 'Mark as read'}</button></article>`).join('');
    $('#pg').innerHTML = pager(count, page, SIZE);
    $$('[data-pg]').forEach((b) => b.addEventListener('click', () => { page += +b.dataset.pg; load(); }));
    $$('[data-read]').forEach((b) => b.addEventListener('click', async () => {
      const { error: e } = await supabase.from('contact_messages').update({ is_read: b.dataset.v === '1' }).eq('id', b.dataset.read);
      if (e) toast(e.message, true); else load();
    }));
  }
  $('#only-new').addEventListener('change', (e) => { onlyNew = e.target.checked; page = 0; load(); });
  load();
}
