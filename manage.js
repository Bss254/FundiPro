// Reference-data management and read-only logs: categories, locations, customers, payments, reviews, notifications, activity.
import { supabase, $, $$, esc, fmtDate, fmtKes, slugify, pager, errBox, toast, rpc, busy, confirmDialog } from './shared.js';

const SIZE = 25;
const table = (head, rows) => `<div class="tablewrap"><table class="tbl"><thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;

export async function render(view, key, _p, qs) {
  const fn = { categories, locations, customers, payments, reviews, notifications, activity }[key];
  await fn(view, key, qs);
}

// ---------- paginated read-only list helper ----------
async function pagedList(view, { title, note = '', fetchPage, head, row, empty }) {
  let page = 0;
  view.innerHTML = `<div class="vhead"><h1>${esc(title)}</h1></div>${note ? `<p class="notice" style="margin:0">${note}</p>` : ''}<section class="card panel"><div id="pl"></div><div id="pg"></div></section>`;
  async function load() {
    const { data, error, count } = await fetchPage(page * SIZE, page * SIZE + SIZE - 1);
    if (error) { $('#pl').innerHTML = errBox(error.message); return; }
    $('#pl').innerHTML = data.length ? table(head, data.map(row)) : `<p class="muted">${esc(empty)}</p>`;
    $('#pg').innerHTML = data.length || page ? pager(count ?? data.length, page, SIZE) : '';
    $$('[data-pg]', view).forEach((b) => b.addEventListener('click', () => { page += +b.dataset.pg; load(); }));
  }
  await load();
}

// ---------- service categories (no code changes needed to add one) ----------
async function categories(view) {
  async function load() {
    const { data, error } = await supabase.from('service_categories').select('id,slug,name,icon,sort_order,is_active').order('sort_order');
    if (error) { view.innerHTML = errBox(error.message); return; }
    view.innerHTML = `<div class="vhead"><h1>Service categories</h1></div>
      <form class="card inline-form" id="cat-add" novalidate><div class="field"><label for="c-name">New category name</label><input class="input" id="c-name" maxlength="60"><p class="err" id="e-c-name"></p></div>
        <div class="field"><label for="c-icon">Icon (emoji)</label><input class="input" id="c-icon" maxlength="4" value="🛠️"></div>
        <div class="field"><label for="c-order">Order</label><input class="input" id="c-order" type="number" value="${(data.at(-1)?.sort_order ?? 0) + 1}"></div>
        <button class="btn btn--primary" type="submit">Add category</button></form>
      <section class="card panel"><div class="tablewrap"><table class="tbl"><thead><tr><th>Icon</th><th>Name</th><th>Slug</th><th>Order</th><th>Active</th><th></th></tr></thead><tbody>
        ${data.map((c) => `<tr data-id="${esc(c.id)}"><td><input class="input" data-f="icon" value="${esc(c.icon || '')}" style="width:64px" aria-label="Icon for ${esc(c.name)}"></td>
          <td><input class="input" data-f="name" value="${esc(c.name)}" aria-label="Name"></td><td class="small muted">${esc(c.slug)}</td>
          <td><input class="input" data-f="sort_order" type="number" value="${c.sort_order}" style="width:80px" aria-label="Order"></td>
          <td><input type="checkbox" data-f="is_active" ${c.is_active ? 'checked' : ''} style="width:20px;height:20px" aria-label="Active"></td>
          <td><button class="btn btn--ghost btn--sm" data-save>Save</button></td></tr>`).join('')}</tbody></table></div>
        <p class="small muted">Turning a category off hides it from the site but keeps existing fundi data.</p></section>`;
    $('#cat-add').addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = $('#c-name').value.trim(); const slug = slugify(name);
      if (name.length < 3) { $('#e-c-name').textContent = 'Enter a category name (3+ characters).'; return; }
      $('#e-c-name').textContent = '';
      const btn = e.submitter; busy(btn, true);
      const { error: er } = await supabase.from('service_categories').insert({ name, slug, icon: $('#c-icon').value.trim() || null, sort_order: +$('#c-order').value || 0 });
      busy(btn, false);
      if (er) { toast(er.code === '23505' ? 'A category with that name already exists.' : er.message, true); return; }
      toast('Category added.'); load();
    });
    $$('[data-save]', view).forEach((b) => b.addEventListener('click', async () => {
      const tr = b.closest('tr'); const g = (f) => $(`[data-f=${f}]`, tr);
      const name = g('name').value.trim(); if (name.length < 3) { toast('Name is too short.', true); return; }
      busy(b, true);
      const { error: er } = await supabase.from('service_categories').update({ name, icon: g('icon').value.trim() || null, sort_order: +g('sort_order').value || 0, is_active: g('is_active').checked }).eq('id', tr.dataset.id);
      busy(b, false);
      er ? toast(er.message, true) : toast('Saved.');
    }));
  }
  await load();
}

// ---------- counties and towns ----------
async function locations(view) {
  async function load() {
    const { data, error } = await supabase.from('locations').select('id,name,slug,type,parent_id,is_active').in('type', ['county', 'town', 'locality']).order('name');
    if (error) { view.innerHTML = errBox(error.message); return; }
    const counties = data.filter((l) => l.type === 'county');
    const towns = data.filter((l) => l.type === 'town');
    view.innerHTML = `<div class="vhead"><h1>Counties and locations</h1></div>
      <form class="card inline-form" id="loc-add" novalidate>
        <div class="field"><label for="l-name">Name</label><input class="input" id="l-name" maxlength="60"><p class="err" id="e-l-name"></p></div>
        <div class="field"><label for="l-type">Add as</label><select class="input" id="l-type"><option value="town">Town (needs a county)</option><option value="locality">Area or estate (needs a town)</option><option value="county">County</option></select></div>
        <div class="field" id="l-parent-wrap"><label for="l-parent">County</label><select class="input" id="l-parent">${counties.map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}</select></div>
        <div class="field" id="l-town-wrap" hidden><label for="l-town">Town</label><select class="input" id="l-town">${towns.map((t) => `<option value="${esc(t.id)}">${esc(t.name)} (${esc(counties.find((c) => c.id === t.parent_id)?.name || '')})</option>`).join('')}</select></div>
        <button class="btn btn--primary" type="submit">Add</button></form>
      ${counties.map((c) => `<section class="card panel"><div class="vhead"><h2 style="margin:0">${esc(c.name)} County</h2>
          <label class="switch"><input type="checkbox" data-loc="${esc(c.id)}" ${c.is_active ? 'checked' : ''}> Active</label></div>
        <div style="margin-top:12px;display:grid;gap:10px">${towns.filter((t) => t.parent_id === c.id).map((t) => `<div><label class="pill" style="display:inline-flex;gap:6px;align-items:center;font-weight:600"><input type="checkbox" data-loc="${esc(t.id)}" ${t.is_active ? 'checked' : ''}> ${esc(t.name)}</label>
          ${data.filter((a) => a.parent_id === t.id).map((a) => `<label class="pill small" style="display:inline-flex;gap:6px;align-items:center;margin:4px 0 0 8px"><input type="checkbox" data-loc="${esc(a.id)}" ${a.is_active ? 'checked' : ''}> ${esc(a.name)}</label>`).join('')}</div>`).join('') || '<span class="muted small">No towns yet.</span>'}</div></section>`).join('')}`;
    const syncType = () => { const t = $('#l-type').value; $('#l-parent-wrap').hidden = t !== 'town'; $('#l-town-wrap').hidden = t !== 'locality'; };
    $('#l-type').addEventListener('change', syncType); syncType();
    $('#loc-add').addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = $('#l-name').value.trim(); const type = $('#l-type').value;
      if (name.length < 2) { $('#e-l-name').textContent = 'Enter a name.'; return; }
      $('#e-l-name').textContent = '';
      const btn = e.submitter; busy(btn, true);
      const { error: er } = await supabase.from('locations').insert({ name, slug: slugify(name), type, parent_id: type === 'town' ? $('#l-parent').value : type === 'locality' ? $('#l-town').value : null });
      busy(btn, false);
      if (er) { toast(er.code === '23505' ? 'That location already exists.' : er.message, true); return; }
      toast(`${type === 'county' ? 'County' : type === 'town' ? 'Town' : 'Area'} added.`); load();
    });
    $$('[data-loc]', view).forEach((cb) => cb.addEventListener('change', async () => {
      const { error: er } = await supabase.from('locations').update({ is_active: cb.checked }).eq('id', cb.dataset.loc);
      if (er) { toast(er.message, true); cb.checked = !cb.checked; } else toast(cb.checked ? 'Enabled.' : 'Disabled.');
    }));
  }
  await load();
}

const customers = (view) => pagedList(view, {
  title: 'Customers', empty: 'No customer accounts yet. Customers can browse without signing up.',
  note: 'Read-only. To disable or delete an account, use Authentication → Users in the Supabase dashboard.',
  fetchPage: (a, b) => supabase.from('profiles').select('id,full_name,email,phone,created_at', { count: 'exact' }).eq('role', 'customer').order('created_at', { ascending: false }).range(a, b),
  head: ['Name', 'Email', 'Phone', 'Joined'],
  row: (c) => `<tr><td>${esc(c.full_name || '—')}</td><td>${esc(c.email || '')}</td><td>${esc(c.phone || '—')}</td><td>${esc(fmtDate(c.created_at))}</td></tr>`,
});

// ---------- payments + verification fee setting ----------
async function payments(view) {
  const { data: set, error } = await supabase.rpc('admin_get_settings');
  if (error) { view.innerHTML = errBox(error.message); return; }
  const fee = set?.verification_fee || { active: false, amount_kes: 500 };
  view.innerHTML = `<div class="vhead"><h1>Payments</h1></div>
    <form class="card panel" id="fee-form" novalidate style="display:grid;gap:12px;max-width:560px"><h2 style="margin:0">Verification fee</h2>
      <label class="switch"><input type="checkbox" id="fee-on" ${fee.active ? 'checked' : ''}> Charge a verification fee</label>
      <div class="field"><label for="fee-amt">Amount (KSh)</label><input class="input" id="fee-amt" type="number" min="0" max="100000" value="${esc(fee.amount_kes)}"><p class="err" id="e-fee-amt"></p></div>
      <p class="small muted">While off, verification is free. When on, a fundi must pay or have the fee waived before they can be verified. Online payment is not part of this version, so keep this off. Fees can only be waived by an administrator.</p>
      <button class="btn btn--primary" type="submit" style="justify-self:start">Save fee settings</button></form>
    <div id="plist"></div>`;
  $('#fee-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const amt = Number($('#fee-amt').value);
    if (!Number.isFinite(amt) || amt < 0 || amt > 100000) { $('#e-fee-amt').textContent = 'Enter an amount between 0 and 100,000.'; return; }
    $('#e-fee-amt').textContent = '';
    const on = $('#fee-on').checked;
    const ok = await confirmDialog({ title: on ? 'Switch the verification fee on?' : 'Switch the verification fee off?', body: on ? `New verifications will require KSh ${amt.toLocaleString('en-KE')} (paid or waived).` : 'Verification becomes free for everyone.', confirmLabel: 'Save' });
    if (ok) await rpc('admin_set_setting', { p_key: 'verification_fee', p_value: { active: on, amount_kes: amt } }, 'Fee settings saved.');
  });
  const box = document.createElement('div'); $('#plist').append(box);
  await pagedList(box, {
    title: 'Payment records', empty: 'No payment records yet.',
    fetchPage: (a, b) => supabase.from('payments').select('id,amount_kes,status,method,mpesa_receipt,waived_reason,created_at,fundi_profiles!fundi_id(id,reference_no,profiles!user_id(full_name))', { count: 'exact' }).order('created_at', { ascending: false }).range(a, b),
    head: ['Date', 'Fundi', 'Amount', 'Method', 'Status', 'Receipt / reason'],
    row: (p) => `<tr><td>${esc(fmtDate(p.created_at))}</td><td><a href="#application/${esc(p.fundi_profiles?.id)}">${esc(p.fundi_profiles?.profiles?.full_name || '')}</a><br><span class="small muted">${esc(p.fundi_profiles?.reference_no || '')}</span></td><td>${esc(fmtKes(p.amount_kes))}</td><td>${esc(p.method)}</td><td><span class="badge ${['SUCCESSFUL', 'WAIVED'].includes(p.status) ? 'badge--verified' : 'badge--warn'}">${esc(p.status.toLowerCase())}</span></td><td class="small">${esc(p.mpesa_receipt || p.waived_reason || '—')}</td></tr>`,
  });
}

// ---------- review moderation ----------
async function reviews(view, _k, qs) {
  const filter = qs?.get('f') || 'pending';
  const FILTERS = [['pending', 'Pending'], ['reported', 'Reported'], ['published', 'Published'], ['hidden', 'Hidden']];
  view.innerHTML = `<div class="vhead"><h1>Reviews</h1></div><div class="pill-row">${FILTERS.map(([k, l]) => `<button class="pill" data-f="${k}" aria-pressed="${k === filter}">${l}</button>`).join('')}</div><div id="rv"></div>`;
  $$('[data-f]', view).forEach((b) => b.addEventListener('click', () => { location.hash = `#reviews?f=${b.dataset.f}`; }));
  const box = $('#rv');
  await pagedList(box, {
    title: `${FILTERS.find((f) => f[0] === filter)[1]} reviews`, empty: 'Nothing here.',
    fetchPage: (a, b) => {
      let q = supabase.from('reviews').select('id,rating,comment,status,reported,created_at,customer:profiles!customer_id(full_name),fundi_profiles!fundi_id(id,profiles!user_id(full_name))', { count: 'exact' });
      q = filter === 'reported' ? q.eq('reported', true) : q.eq('status', filter);
      return q.order('created_at', { ascending: false }).range(a, b);
    },
    head: ['Date', 'Fundi', 'Customer', 'Rating', 'Comment', ''],
    row: (r) => `<tr><td>${esc(fmtDate(r.created_at))}</td><td><a href="#application/${esc(r.fundi_profiles?.id)}">${esc(r.fundi_profiles?.profiles?.full_name || '')}</a></td><td>${esc(r.customer?.full_name || '')}</td><td>${'★'.repeat(r.rating)}${'☆'.repeat(5 - r.rating)}</td><td>${esc(r.comment || '')}</td>
      <td><div class="actions">${r.status !== 'published' ? `<button class="btn btn--ok btn--sm" data-rs="${esc(r.id)}" data-v="published">Publish</button>` : ''}${r.status !== 'hidden' ? `<button class="btn btn--ghost btn--sm" data-rs="${esc(r.id)}" data-v="hidden">Hide</button>` : ''}</div></td></tr>`,
  });
  box.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-rs]'); if (!b) return;
    busy(b, true);
    if (await rpc('admin_set_review_status', { p_review: b.dataset.rs, p_status: b.dataset.v }, b.dataset.v === 'published' ? 'Review published.' : 'Review hidden.')) reviews(view, _k, qs); else busy(b, false);
  });
  box.querySelector('.vhead')?.remove();
}

const notifications = (view) => pagedList(view, {
  title: 'Notification history', empty: 'No notifications have been sent yet.',
  fetchPage: (a, b) => supabase.from('notifications').select('id,title,message,is_read,emailed_at,created_at,profiles!user_id(full_name,email)', { count: 'exact' }).order('created_at', { ascending: false }).range(a, b),
  head: ['Sent', 'To', 'Title', 'Message', 'Read', 'Emailed'],
  row: (n) => `<tr><td>${esc(fmtDate(n.created_at))}</td><td>${esc(n.profiles?.full_name || '')}<br><span class="small muted">${esc(n.profiles?.email || '')}</span></td><td>${esc(n.title)}</td><td class="small">${esc(n.message)}</td><td>${n.is_read ? 'Yes' : 'No'}</td><td>${n.emailed_at ? esc(fmtDate(n.emailed_at)) : '—'}</td></tr>`,
});

const activity = (view) => pagedList(view, {
  title: 'Activity log', empty: 'No administrator actions recorded yet.',
  note: 'Written by the database itself, so it cannot be edited from the website.',
  fetchPage: (a, b) => supabase.from('admin_activity_logs').select('id,action,target_type,target_id,details,created_at,profiles!admin_id(full_name)', { count: 'exact' }).order('created_at', { ascending: false }).range(a, b),
  head: ['When', 'Admin', 'Action', 'Target', 'Details'],
  row: (l) => `<tr><td>${esc(fmtDate(l.created_at))}</td><td>${esc(l.profiles?.full_name || '—')}</td><td>${esc(l.action.replace(/_/g, ' ').toLowerCase())}</td>
    <td>${l.target_type === 'fundi_profile' && l.target_id ? `<a href="#application/${esc(l.target_id)}">fundi application</a>` : esc(l.target_type)}</td>
    <td class="small">${esc(l.details?.to ? `${l.details.from || ''} → ${l.details.to}${l.details.message ? ` · “${l.details.message}”` : ''}` : l.details?.reason || l.details?.status || l.details?.row?.name || '')}</td></tr>`,
});
