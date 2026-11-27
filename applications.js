// Applications list (all statuses) and the Fundis list (verified + suspended, with quick actions).
import { supabase, $, $$, esc, statusBadge, fmtDate, STATUS, pager, errBox, toast, rpc, confirmDialog, busy } from './shared.js';

const SIZE = 20;
const GROUPS = { pending: ['SUBMITTED', 'UNDER_REVIEW'], approved: ['APPROVED_PENDING_VERIFICATION', 'PAYMENT_PENDING'], live: ['VERIFIED_ACTIVE', 'SUSPENDED'] };

export async function render(view, key, _param, qs) {
  const fundisMode = key === 'fundis';
  const f = { q: '', county: '', category: '', status: fundisMode ? 'live' : (qs?.get('status') || ''), page: 0 };
  const [cn, ct] = await Promise.all([
    supabase.from('locations').select('id,name').eq('type', 'county').order('name'),
    supabase.from('service_categories').select('id,name').order('name'),
  ]);
  const statusOpts = fundisMode
    ? [['live', 'Verified and suspended'], ['VERIFIED_ACTIVE', 'Verified'], ['SUSPENDED', 'Suspended']]
    : [['', 'All statuses'], ['pending', 'Pending (submitted or under review)'], ['approved', 'Approved (awaiting verification)'], ...Object.entries(STATUS).map(([k, v]) => [k, v[0]])];
  const opt = (v, l, sel) => `<option value="${esc(v)}"${sel ? ' selected' : ''}>${esc(l)}</option>`;

  view.innerHTML = `<div class="vhead"><h1>${fundisMode ? 'Fundis' : 'Applications'}</h1></div>
    <form class="card fbar" id="fb" role="search">
      <div class="field"><label for="fq">Search name or reference</label><input class="input" id="fq" type="search" placeholder="e.g. Wanjiru or FL-2026-00012"></div>
      <div class="field"><label for="fc">County</label><select class="input" id="fc">${opt('', 'All counties')}${(cn.data || []).map((c) => opt(c.id, c.name)).join('')}</select></div>
      <div class="field"><label for="fs">Service</label><select class="input" id="fs">${opt('', 'All services')}${(ct.data || []).map((c) => opt(c.id, c.name)).join('')}</select></div>
      <div class="field"><label for="fst">Status</label><select class="input" id="fst">${statusOpts.map(([v, l]) => opt(v, l, v === f.status)).join('')}</select></div>
      <button class="btn btn--primary" type="submit">Search</button></form>
    <section class="card panel"><div id="list" class="tablewrap"></div><div id="pg"></div></section>`;

  async function load() {
    const list = $('#list'); list.innerHTML = '<div class="sk sk--block"></div>';
    let q = supabase.from('fundi_profiles')
      .select('id,reference_no,application_status,is_active,is_featured,submitted_at,town,main:service_categories!main_category_id(name),county:locations!county_id(name),profiles!user_id!inner(full_name,email)', { count: 'exact' });
    if (f.county) q = q.eq('county_id', f.county);
    if (f.category) q = q.eq('main_category_id', f.category);
    if (f.status) q = GROUPS[f.status] ? q.in('application_status', GROUPS[f.status]) : q.eq('application_status', f.status);
    if (f.q) {
      const t = f.q.replace(/[%,()]/g, ' ').trim();
      q = /^fl-/i.test(t) ? q.ilike('reference_no', `%${t}%`) : q.ilike('profiles.full_name', `%${t}%`);
    }
    const { data, error, count } = await q.order('submitted_at', { ascending: false, nullsFirst: false }).range(f.page * SIZE, f.page * SIZE + SIZE - 1);
    if (error) { list.innerHTML = errBox(error.message); $('#pg').innerHTML = ''; return; }
    if (!data.length) { list.innerHTML = '<p class="muted">No matching records.</p>'; $('#pg').innerHTML = ''; return; }
    list.innerHTML = `<table class="tbl"><thead><tr><th>Reference</th><th>Name</th><th>Service</th><th>Location</th><th>Status</th><th>Submitted</th>${fundisMode ? '<th>Featured</th>' : ''}</tr></thead><tbody>
      ${data.map((r) => `<tr><td><a href="#application/${esc(r.id)}">${esc(r.reference_no)}</a></td><td>${esc(r.profiles.full_name)}<br><span class="small muted">${esc(r.profiles.email || '')}</span></td>
        <td>${esc(r.main?.name || '')}</td><td>${esc(r.town)}, ${esc(r.county?.name || '')}</td><td>${statusBadge(r.application_status)}</td><td>${esc(fmtDate(r.submitted_at))}</td>
        ${fundisMode ? `<td>${r.is_active ? `<button class="btn btn--ghost btn--sm" data-feat="${esc(r.id)}" data-on="${r.is_featured ? 0 : 1}">${r.is_featured ? 'Unfeature' : 'Feature'}</button>` : '—'}</td>` : ''}</tr>`).join('')}</tbody></table>`;
    $('#pg').innerHTML = pager(count, f.page, SIZE);
    $$('[data-pg]').forEach((b) => b.addEventListener('click', () => { f.page += +b.dataset.pg; load(); }));
    $$('[data-feat]').forEach((b) => b.addEventListener('click', async () => {
      const on = b.dataset.on === '1';
      const ok = await confirmDialog({ title: on ? 'Feature this fundi?' : 'Remove from featured?', body: on ? 'Featured fundis appear first in search results and on the homepage.' : '', confirmLabel: on ? 'Feature' : 'Unfeature' });
      if (!ok) return;
      busy(b, true);
      if (await rpc('admin_set_featured', { p_fundi: b.dataset.feat, p_featured: on }, on ? 'Fundi featured.' : 'Removed from featured.')) load(); else busy(b, false);
    }));
  }

  $('#fb').addEventListener('submit', (e) => {
    e.preventDefault();
    Object.assign(f, { q: $('#fq').value.trim(), county: $('#fc').value, category: $('#fs').value, status: $('#fst').value, page: 0 });
    load();
  });
  load();
}
