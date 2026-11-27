import { renderLayout, $, $$, esc, stateBox, setupNotice, normalizeKePhone } from './ui.js';
import { supabase } from './supabase.js';
import { getSession } from './auth.js';
import { getCategories } from './api.js';
import { validateFile, compressImage, uploadFile, enhanceFileInputs } from './files.js';

renderLayout();

// Every stage explained in plain language so a fundi always knows where they stand.
const STAGES = {
  DRAFT: ['Draft', 'Your application has been started but not submitted.'],
  SUBMITTED: ['Submitted', 'We have received your application. It is waiting for a reviewer.'],
  UNDER_REVIEW: ['Under review', 'A reviewer is checking your details and documents.'],
  CHANGES_REQUESTED: ['Changes requested', 'The reviewer needs more information. Read the message, update your details or documents, then resubmit.'],
  APPROVED_PENDING_VERIFICATION: ['Approved, pending verification', 'Your application passed the first review. Identity and evidence checks are next.'],
  PAYMENT_PENDING: ['Payment pending', 'Complete the verification payment so your listing can be activated.'],
  VERIFIED_ACTIVE: ['Verified and active', 'Your profile is verified and visible to customers.'],
  REJECTED: ['Not approved', 'Your application was not approved. See the reviewer\'s feedback below.'],
  SUSPENDED: ['Suspended', 'Your profile is hidden from customers. See the message below.'],
};
const FLOW = ['SUBMITTED', 'UNDER_REVIEW', 'APPROVED_PENDING_VERIFICATION', 'VERIFIED_ACTIVE'];
const SHOW_MESSAGE = ['CHANGES_REQUESTED', 'REJECTED', 'SUSPENDED'];
const DOC_LABEL = { identity: 'Identity document', certificate: 'Certificate', work_evidence: 'Work evidence' };
const fmt = (d) => new Date(d).toLocaleString('en-KE', { dateStyle: 'medium', timeStyle: 'short' });

const S = { session: null, f: null, profile: null, extras: [], docs: [], portfolio: [], notes: [], views: 0, payments: [], fee: { active: false, amount_kes: 0 }, cats: [], counties: [], tab: 'overview' };

function toast(msg, err = false) {
  const t = document.createElement('div'); t.className = `toast${err ? ' toast--err' : ''}`; t.setAttribute('role', err ? 'alert' : 'status'); t.textContent = msg;
  $('#toast-root').append(t); setTimeout(() => t.remove(), 4200);
}
const busy = (btn, on) => { if (!btn) return; btn.disabled = on; on ? btn.setAttribute('aria-busy', 'true') : btn.removeAttribute('aria-busy'); };
const setErr = (id, m) => { const e = $(`#e-${id}`); if (e) e.textContent = m || ''; $(`#${id}`)?.setAttribute('aria-invalid', m ? 'true' : 'false'); return !m; };

// ---------- data ----------
async function loadAll() {
  const uid = S.session.user.id;
  const fp = await supabase.from('fundi_profiles')
    .select('id,reference_no,application_status,verification_status,admin_message,submitted_at,business_name,description,years_experience,town,locality,service_areas,phone_number,whatsapp_number,is_available,main_category_id,county_id,main:service_categories!main_category_id(slug,name),county:locations!county_id(slug,name)')
    .eq('user_id', uid).maybeSingle();
  if (fp.error) throw fp.error;
  S.f = fp.data;
  const [pr, nf, cats, cn] = await Promise.all([
    supabase.from('profiles').select('full_name,avatar_url,phone,email').eq('id', uid).maybeSingle(),
    supabase.from('notifications').select('id,title,message,is_read,created_at').order('created_at', { ascending: false }).limit(50),
    getCategories(),
    supabase.from('locations').select('id,slug,name,type,parent_id').eq('is_active', true).in('type', ['county', 'town', 'locality']),
  ]);
  S.profile = pr.data || {}; S.notes = nf.data || []; S.cats = cats.data;
  const locs = cn.data || [];
  S.counties = locs.filter((l) => l.type === 'county').map((c) => {
    const towns = locs.filter((t) => t.type === 'town' && t.parent_id === c.id);
    return { ...c, towns: towns.map((t) => t.name), areas: Object.fromEntries(towns.map((t) => [t.name, locs.filter((a) => a.type === 'locality' && a.parent_id === t.id).map((a) => a.name)])) };
  });
  if (!S.f) return;
  const id = S.f.id;
  const [ex, dc, pf, vw, pay, fee] = await Promise.all([
    supabase.from('fundi_services').select('category:service_categories!category_id(slug,name)').eq('fundi_id', id),
    supabase.from('verification_documents').select('id,doc_type,storage_path,status,reviewer_note,created_at').eq('fundi_id', id).order('created_at', { ascending: false }),
    supabase.from('portfolio_images').select('id,image_url,caption').eq('fundi_id', id).order('created_at', { ascending: false }),
    supabase.from('profile_views').select('id', { count: 'exact', head: true }).eq('fundi_id', id),
    supabase.from('payments').select('id,amount_kes,status,created_at,mpesa_receipt').eq('fundi_id', id).order('created_at', { ascending: false }),
    supabase.rpc('verification_fee_info'),
  ]);
  S.extras = (ex.data || []).map((r) => r.category).filter((c) => c && c.slug !== S.f.main?.slug);
  S.docs = dc.data || []; S.portfolio = pf.data || []; S.views = vw.count || 0; S.payments = pay.data || [];
  S.fee = fee.data || S.fee;
}

// ---------- completeness ----------
function completeness() {
  const f = S.f;
  const items = [
    ['Profile photo', !!S.profile.avatar_url],
    ['Detailed description (100+ characters)', (f.description || '').length >= 100],
    ['WhatsApp number', !!f.whatsapp_number],
    ['At least one additional service', S.extras.length > 0],
    ['At least 3 work photos', S.portfolio.length >= 3],
    ['A certificate or work evidence uploaded', S.docs.some((d) => d.doc_type !== 'identity')],
    ['Identity document uploaded', S.docs.some((d) => d.doc_type === 'identity')],
  ];
  return { items, pct: Math.round((items.filter((i) => i[1]).length / items.length) * 100) };
}

// ---------- tabs ----------
function renderOverview() {
  const f = S.f; const [label, text] = STAGES[f.application_status];
  const idx = FLOW.indexOf(f.application_status === 'PAYMENT_PENDING' ? 'APPROVED_PENDING_VERIFICATION' : f.application_status);
  const c = completeness();
  const canResubmit = f.application_status === 'CHANGES_REQUESTED';
  const payLine = S.payments.length
    ? S.payments.map((p) => `<div class="doc-row"><span>KSh ${Number(p.amount_kes).toLocaleString('en-KE')} · ${esc(fmt(p.created_at))}</span><span class="badge ${p.status === 'SUCCESSFUL' || p.status === 'WAIVED' ? 'badge--verified' : p.status === 'PENDING' ? 'badge--warn' : 'badge--bad'}">${esc(p.status.toLowerCase())}</span></div>`).join('')
    : S.fee.active ? `<p>A verification fee of <strong>KSh ${Number(S.fee.amount_kes).toLocaleString('en-KE')}</strong> applies. You will be told how to pay once your application is approved.</p>`
      : '<p>No payment is due right now. Registration and verification are free during the pilot.</p>';

  $('#panel').innerHTML = `<div class="dash-grid dash-grid--2">
    <div class="dash-grid">
      <section class="card panel"><h2>Application status</h2>
        <p><span class="badge ${f.application_status === 'VERIFIED_ACTIVE' ? 'badge--verified' : f.application_status === 'REJECTED' || f.application_status === 'SUSPENDED' ? 'badge--bad' : f.application_status === 'CHANGES_REQUESTED' ? 'badge--warn' : 'badge--avail'}">${esc(label)}</span></p>
        <p>${esc(text)}</p>
        ${SHOW_MESSAGE.includes(f.application_status) && f.admin_message ? `<div class="notice"><strong>Message from the reviewer</strong><br>${esc(f.admin_message)}</div>` : ''}
        ${canResubmit ? '<button class="btn btn--primary" id="resubmit">Resubmit for review</button><p class="small muted">Update your profile or documents first, then resubmit.</p>' : ''}
        <ol class="stage-list">${FLOW.map((s, i) => `<li class="${i < idx ? 'is-done' : i === idx ? 'is-current' : ''}">${i < idx ? '✔' : i === idx ? '●' : '○'} ${esc(STAGES[s][0])}</li>`).join('')}</ol>
        <p class="small muted" style="margin:12px 0 0">Reference ${esc(f.reference_no)} · Verification: ${f.verification_status === 'VERIFIED' ? 'verified' : 'not yet verified'}${f.submitted_at ? ` · Submitted ${esc(fmt(f.submitted_at))}` : ''}</p>
        ${f.application_status === 'VERIFIED_ACTIVE' ? `<p style="margin-top:12px"><a class="btn btn--primary btn--sm" href="fundi.html?id=${encodeURIComponent(f.id)}">View my public profile</a></p>` : ''}
      </section>
      <section class="card panel"><h2>Payment</h2>${payLine}</section>
    </div>
    <div class="dash-grid">
      <section class="card panel"><h2>Profile completeness</h2>
        <p style="margin:0 0 8px"><strong>${c.pct}%</strong> complete</p>
        <div class="meter" role="progressbar" aria-valuenow="${c.pct}" aria-valuemin="0" aria-valuemax="100"><span style="width:${c.pct}%"></span></div>
        <ul class="todo">${c.items.map(([t, ok]) => `<li><span class="${ok ? 'ok' : 'no'}" aria-hidden="true">${ok ? '✔' : '○'}</span><span>${esc(t)}${ok ? '' : '<span class="sr-only"> (missing)</span>'}</span></li>`).join('')}</ul></section>
      <section class="card panel"><h2>Profile views</h2>
        <div class="statline"><div class="stat"><b>${S.views}</b><span>total views by customers</span></div></div>
        ${f.application_status === 'VERIFIED_ACTIVE' ? '' : '<p class="small muted" style="margin-top:10px">Views are counted once your profile is public.</p>'}</section>
    </div></div>`;
  $('#resubmit')?.addEventListener('click', async (e) => {
    busy(e.target, true);
    const { error } = await supabase.from('fundi_profiles').update({ application_status: 'SUBMITTED' }).eq('id', f.id);
    busy(e.target, false);
    if (error) { toast(error.message, true); return; }
    toast('Application resubmitted for review.'); await refresh();
  });
}

function renderProfile() {
  const f = S.f; const p = S.profile;
  const opt = (v, l, sel) => `<option value="${esc(v)}"${sel ? ' selected' : ''}>${esc(l)}</option>`;
  const county = S.counties.find((c) => c.id === f.county_id);
  const extraSlugs = new Set(S.extras.map((c) => c.slug));
  $('#panel').innerHTML = `<form class="card panel" id="profile-form" novalidate><h2>Edit profile</h2>
    <div class="form-grid">
      <div class="field"><label for="p_name">Full name</label><input class="input" id="p_name" value="${esc(p.full_name || '')}" autocomplete="name"><p class="err" id="e-p_name"></p></div>
      <div class="field"><label for="p_business">Business name</label><input class="input" id="p_business" value="${esc(f.business_name || '')}"></div>
      <div class="field"><label for="p_phone">Phone number</label><input class="input" id="p_phone" type="tel" inputmode="tel" value="${esc(f.phone_number || '')}"><p class="err" id="e-p_phone"></p></div>
      <div class="field"><label for="p_wa">WhatsApp number</label><input class="input" id="p_wa" type="tel" inputmode="tel" value="${esc(f.whatsapp_number || '')}"><p class="err" id="e-p_wa"></p></div>
      <div class="field"><label for="p_main">Main service</label><select class="input" id="p_main">${S.cats.map((c) => opt(c.id, c.name, c.slug === f.main?.slug)).join('')}</select></div>
      <div class="field"><label for="p_years">Years of experience</label><input class="input" id="p_years" type="number" min="0" max="70" value="${esc(f.years_experience)}"><p class="err" id="e-p_years"></p></div>
      <div class="field"><label for="p_county">County</label><select class="input" id="p_county">${S.counties.map((c) => opt(c.id, c.name, c.id === f.county_id)).join('')}</select></div>
      <div class="field"><label for="p_town">Town</label><select class="input" id="p_town"></select></div>
      <div class="field field--full"><label for="p_locality">Estate, village or locality</label><input class="input" id="p_locality" list="p-locality-list" autocomplete="off" value="${esc(f.locality || '')}"><datalist id="p-locality-list"></datalist><p class="err" id="e-p_locality"></p></div>
      <div class="field field--full"><label>Additional services (up to 5)</label><div class="checks" id="p_extra">${S.cats.map((c) => `<label><input type="checkbox" value="${esc(c.id)}" data-slug="${esc(c.slug)}"${extraSlugs.has(c.slug) ? ' checked' : ''}> ${esc(c.name)}</label>`).join('')}</div></div>
      <div class="field field--full"><label for="p_desc">Description</label><textarea class="input" id="p_desc" rows="5" maxlength="2000">${esc(f.description || '')}</textarea><p class="err" id="e-p_desc"></p></div>
      <div class="field field--full"><label for="p_photo">Change profile photo</label><input class="input" id="p_photo" type="file" accept="image/jpeg,image/png,image/webp" data-capture="1"><p class="err" id="e-p_photo"></p></div>
      <div class="field field--full"><label class="check"><input type="checkbox" id="p_avail"${f.is_available ? ' checked' : ''}> I am currently available for new jobs</label></div>
    </div>
    <p class="err err--block" id="e-p_form" role="alert"></p>
    <button class="btn btn--primary" type="submit" id="save-profile">Save changes</button>
    ${f.application_status === 'VERIFIED_ACTIVE' ? '<p class="small muted">Your profile is live. Changes show to customers straight away.</p>' : ''}</form>`;

  const fillTowns = (sel) => {
    const c = S.counties.find((x) => x.id === $('#p_county').value);
    $('#p_town').innerHTML = (c?.towns || []).map((t) => opt(t, t, t === sel)).join('');
    fillAreas();
  };
  const fillAreas = () => {
    const c = S.counties.find((x) => x.id === $('#p_county').value);
    $('#p-locality-list').innerHTML = (c?.areas?.[$('#p_town').value] || []).map((a) => `<option value="${esc(a)}"></option>`).join('');
  };
  fillTowns(f.town); if (county) $('#p_county').value = county.id;
  $('#p_county').addEventListener('change', () => fillTowns());
  $('#p_town').addEventListener('change', fillAreas);
  $('#p_extra').addEventListener('change', (e) => { if ($$('#p_extra input:checked').length > 5) { e.target.checked = false; toast('You can choose up to 5 additional services.', true); } });
  $('#profile-form').addEventListener('submit', saveProfile);
}

async function saveProfile(e) {
  e.preventDefault();
  const f = S.f; const btn = $('#save-profile');
  setErr('p_form', '');
  const name = $('#p_name').value.trim(); const phone = normalizeKePhone($('#p_phone').value); const wa = normalizeKePhone($('#p_wa').value);
  const years = $('#p_years').value; const desc = $('#p_desc').value.trim(); const loc = $('#p_locality').value.trim();
  const photo = $('#p_photo').files[0];
  let ok = true;
  ok = setErr('p_name', name.split(/\s+/).filter(Boolean).length >= 2 ? '' : 'Enter your full name.') && ok;
  ok = setErr('p_phone', phone ? '' : 'Enter a valid Kenyan number.') && ok;
  ok = setErr('p_wa', wa ? '' : 'Enter a valid WhatsApp number.') && ok;
  ok = setErr('p_years', years !== '' && +years >= 0 && +years <= 70 ? '' : 'Enter whole years (0 to 70).') && ok;
  ok = setErr('p_desc', desc.length >= 30 ? '' : 'Write at least 30 characters.') && ok;
  ok = setErr('p_locality', loc.length >= 2 ? '' : 'Enter your locality.') && ok;
  ok = setErr('p_photo', photo ? validateFile(photo, 'image') || '' : '') && ok;
  if (!ok) { $('[aria-invalid=true]')?.focus(); return; }

  busy(btn, true);
  try {
    let avatar_url = S.profile.avatar_url;
    if (photo) avatar_url = (await uploadFile('avatars', S.session.user.id, 'avatar', await compressImage(photo, 800))).publicUrl;
    const main = $('#p_main').value;
    const extraIds = $$('#p_extra input:checked').map((i) => i.value).filter((id) => id !== main);

    const a = await supabase.from('profiles').update({ full_name: name, phone, avatar_url }).eq('id', S.session.user.id);
    if (a.error) throw a.error;
    const b = await supabase.from('fundi_profiles').update({
      business_name: $('#p_business').value.trim() || null, description: desc, years_experience: +years, phone_number: phone, whatsapp_number: wa,
      main_category_id: main, county_id: $('#p_county').value, town: $('#p_town').value, locality: loc, is_available: $('#p_avail').checked,
    }).eq('id', f.id);
    if (b.error) throw b.error;
    // services: add the new ones, then remove the ones no longer selected (main service is always kept)
    const keep = [main, ...extraIds];
    const ins = await supabase.from('fundi_services').upsert(keep.map((category_id) => ({ fundi_id: f.id, category_id })), { onConflict: 'fundi_id,category_id', ignoreDuplicates: true });
    if (ins.error) throw ins.error;
    const del = await supabase.from('fundi_services').delete().eq('fundi_id', f.id).not('category_id', 'in', `(${keep.join(',')})`);
    if (del.error) throw del.error;
    toast('Profile saved.'); await refresh('profile');
  } catch (err) {
    console.error(err); setErr('p_form', `Could not save: ${err.message || 'please try again.'}`);
  } finally { busy(btn, false); }
}

function renderPortfolio() {
  $('#panel').innerHTML = `<section class="card panel"><h2>Portfolio</h2>
    <p class="muted">Photos of your completed work. They appear on your public profile once you are verified.</p>
    ${S.portfolio.length ? `<div class="thumbs">${S.portfolio.map((i) => `<div class="thumb"><img src="${esc(i.image_url)}" alt="${esc(i.caption || 'Work photo')}" loading="lazy"><button type="button" data-del="${esc(i.id)}" aria-label="Remove photo">Remove</button></div>`).join('')}</div>` : stateBox('empty', 'No work photos yet', 'Add photos of jobs you have completed to build trust with customers.')}
    <form id="pf-form" novalidate><div class="field"><label for="pf_files">Add photos (JPG, PNG or WebP, up to 5 MB each)</label><input class="input" id="pf_files" type="file" accept="image/jpeg,image/png,image/webp" multiple><p class="err" id="e-pf_files"></p></div>
    <button class="btn btn--primary" type="submit" id="pf-add" style="margin-top:12px">Upload photos</button></form></section>`;
  $('#pf-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const list = [...$('#pf_files').files];
    const room = 12 - S.portfolio.length;
    const msg = !list.length ? 'Choose at least one photo.' : list.length > room ? `You can add ${room} more photo${room === 1 ? '' : 's'} (limit 12).` : list.map((f) => validateFile(f, 'image')).find(Boolean) || '';
    if (!setErr('pf_files', msg)) return;
    const btn = $('#pf-add'); busy(btn, true);
    try {
      for (const file of list) {
        const up = await uploadFile('portfolio', S.session.user.id, 'work', await compressImage(file));
        const { error } = await supabase.from('portfolio_images').insert({ fundi_id: S.f.id, image_url: up.publicUrl });
        if (error) throw error;
      }
      toast(`${list.length} photo${list.length === 1 ? '' : 's'} added.`); await refresh('portfolio');
    } catch (err) { console.error(err); setErr('pf_files', err.message); busy(btn, false); }
  });
  $$('[data-del]').forEach((b) => b.addEventListener('click', async () => {
    busy(b, true);
    const item = S.portfolio.find((i) => i.id === b.dataset.del);
    const { error } = await supabase.from('portfolio_images').delete().eq('id', b.dataset.del);
    if (error) { toast(error.message, true); busy(b, false); return; }
    const m = item?.image_url.match(/\/portfolio\/(.+)$/); // also remove the stored file
    if (m) await supabase.storage.from('portfolio').remove([decodeURIComponent(m[1])]);
    toast('Photo removed.'); await refresh('portfolio');
  }));
}

function renderDocuments() {
  const st = { PENDING: ['Waiting for review', 'badge--warn'], ACCEPTED: ['Accepted', 'badge--verified'], REJECTED: ['Rejected', 'badge--bad'] };
  const canDelete = ['DRAFT', 'CHANGES_REQUESTED'].includes(S.f.application_status);
  $('#panel').innerHTML = `<section class="card panel"><h2>Verification documents</h2>
    <p class="notice">These files are private. Only the FundiPro review team can open them.</p>
    ${S.docs.length ? S.docs.map((d) => `<div class="doc-row"><div><strong>${esc(DOC_LABEL[d.doc_type])}</strong><br><span class="small muted">Uploaded ${esc(fmt(d.created_at))}</span>${d.reviewer_note ? `<br><span class="small">Reviewer: ${esc(d.reviewer_note)}</span>` : ''}</div>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span class="badge ${st[d.status][1]}">${st[d.status][0]}</span>
      <button class="btn btn--ghost btn--sm" data-view="${esc(d.storage_path)}">View</button>${canDelete && d.status !== 'ACCEPTED' ? `<button class="btn btn--ghost btn--sm" data-rm="${esc(d.id)}">Remove</button>` : ''}</div></div>`).join('') : '<p class="muted">No documents uploaded.</p>'}
    <h2 style="margin-top:22px">Add a document</h2>
    <form id="doc-form" novalidate><div class="form-grid">
      <div class="field"><label for="d_type">Type</label><select class="input" id="d_type"><option value="identity">Identity document</option><option value="certificate">Certificate or qualification</option><option value="work_evidence">Work evidence</option></select></div>
      <div class="field"><label for="d_file">File (JPG, PNG or PDF, up to 8 MB)</label><input class="input" id="d_file" type="file" accept="image/jpeg,image/png,image/webp,application/pdf"><p class="err" id="e-d_file"></p></div></div>
    <button class="btn btn--primary" type="submit" id="doc-add" style="margin-top:12px">Upload document</button></form></section>`;
  $('#doc-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const file = $('#d_file').files[0];
    if (!setErr('d_file', !file ? 'Choose a file.' : validateFile(file, 'doc') || '')) return;
    const btn = $('#doc-add'); busy(btn, true);
    try {
      const up = await uploadFile('verification-docs', S.session.user.id, $('#d_type').value, await compressImage(file, 2000, 0.85));
      const { error } = await supabase.from('verification_documents').insert({ fundi_id: S.f.id, doc_type: $('#d_type').value, storage_path: up.path });
      if (error) throw error;
      toast('Document uploaded.'); await refresh('documents');
    } catch (err) { console.error(err); setErr('d_file', err.message); busy(btn, false); }
  });
  $$('[data-view]').forEach((b) => b.addEventListener('click', async () => {
    busy(b, true);
    const { data, error } = await supabase.storage.from('verification-docs').createSignedUrl(b.dataset.view, 120);
    busy(b, false);
    if (error) { toast('Could not open the document.', true); return; }
    window.open(data.signedUrl, '_blank', 'noopener');
  }));
  $$('[data-rm]').forEach((b) => b.addEventListener('click', async () => {
    busy(b, true);
    const { error } = await supabase.from('verification_documents').delete().eq('id', b.dataset.rm);
    if (error) { toast(error.message, true); busy(b, false); return; }
    toast('Document removed.'); await refresh('documents');
  }));
}

function renderNotifications() {
  const unread = S.notes.filter((n) => !n.is_read).length;
  $('#panel').innerHTML = `<section class="card panel"><div class="section__row" style="margin-bottom:6px"><h2 style="margin:0">Notification history</h2>
    ${unread ? '<button class="btn btn--ghost btn--sm" id="mark-read">Mark all as read</button>' : ''}</div>
    ${S.notes.length ? S.notes.map((n) => `<div class="notif ${n.is_read ? '' : 'unread'}"><b>${esc(n.title)}</b><p style="margin:2px 0">${esc(n.message)}</p><span class="small muted">${esc(fmt(n.created_at))} · ${n.is_read ? 'read' : 'unread'}</span></div>`).join('') : '<p class="muted">No notifications yet.</p>'}</section>`;
  $('#mark-read')?.addEventListener('click', async (e) => {
    busy(e.target, true);
    const { error } = await supabase.from('notifications').update({ is_read: true }).eq('user_id', S.session.user.id).eq('is_read', false);
    if (error) { toast(error.message, true); busy(e.target, false); return; }
    await refresh('notifications');
  });
}

const VIEWS = { overview: renderOverview, profile: renderProfile, portfolio: renderPortfolio, documents: renderDocuments, notifications: renderNotifications };

function show(tab) {
  S.tab = VIEWS[tab] ? tab : 'overview';
  if (location.hash !== `#${S.tab}`) history.replaceState(null, '', `#${S.tab}`);
  $$('.tab').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === S.tab)));
  const unread = S.notes.filter((n) => !n.is_read).length;
  const badge = $('#unread-count'); badge.hidden = !unread; badge.textContent = unread;
  VIEWS[S.tab]();
  enhanceFileInputs($('#panel'));
}
async function refresh(tab = S.tab) {
  try { await loadAll(); show(tab); } catch (err) { console.error(err); toast('Could not refresh. Check your connection.', true); }
}

(async function init() {
  if (!supabase) { $('#dash-notice').innerHTML = setupNotice(); $('#welcome').textContent = ''; return; }
  S.session = await getSession();
  if (!S.session) { location.href = 'login.html?next=dashboard.html'; return; }
  try { await loadAll(); } catch (err) { console.error(err); $('#dash-notice').innerHTML = stateBox('error', 'Could not load your dashboard', 'Please refresh the page.'); return; }
  if (!S.f) {
    $('#welcome').textContent = 'Welcome to FundiPro.';
    $('#dash-notice').innerHTML = stateBox('empty', 'No application yet', 'Complete the registration form to apply for a verified listing.', '<a class="btn btn--primary btn--sm" href="register.html">Start application</a>');
    return;
  }
  $('#welcome').textContent = `${S.profile.full_name || ''} · Reference ${S.f.reference_no}`;
  $('#tabs').hidden = false;
  $('#tabs').addEventListener('click', (e) => { const b = e.target.closest('.tab'); if (b) show(b.dataset.tab); });
  window.addEventListener('hashchange', () => show(location.hash.slice(1)));
  show(location.hash.slice(1) || 'overview');
})();
