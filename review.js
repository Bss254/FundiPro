// Single application review: details, documents, and the status actions.
import { supabase, $, $$, esc, statusBadge, fmtDate, fmtKes, errBox, toast, rpc, confirmDialog, busy, signedUrl } from './shared.js';

const DOC = { identity: 'Identity document', certificate: 'Certificate', work_evidence: 'Work evidence' };
const DOCST = { PENDING: ['Waiting for review', 'badge--warn'], ACCEPTED: ['Accepted', 'badge--verified'], REJECTED: ['Rejected', 'badge--bad'] };

// What an admin can do from each status. `msg` = a message to the fundi is required.
const ACTIONS = {
  SUBMITTED: [['UNDER_REVIEW', 'Start review', 'primary'], ['CHANGES_REQUESTED', 'Request more information', 'ghost', 'msg'], ['REJECTED', 'Reject', 'danger', 'msg']],
  UNDER_REVIEW: [['APPROVED_PENDING_VERIFICATION', 'Approve application', 'ok'], ['CHANGES_REQUESTED', 'Request more information', 'ghost', 'msg'], ['REJECTED', 'Reject', 'danger', 'msg']],
  CHANGES_REQUESTED: [['REJECTED', 'Reject', 'danger', 'msg']],
  APPROVED_PENDING_VERIFICATION: [['VERIFIED_ACTIVE', 'Mark as verified', 'ok'], ['PAYMENT_PENDING', 'Request verification payment', 'ghost', null, 'fee'], ['CHANGES_REQUESTED', 'Request more information', 'ghost', 'msg'], ['REJECTED', 'Reject', 'danger', 'msg']],
  PAYMENT_PENDING: [['VERIFIED_ACTIVE', 'Mark as verified', 'ok'], ['APPROVED_PENDING_VERIFICATION', 'Back to approved', 'ghost'], ['REJECTED', 'Reject', 'danger', 'msg']],
  VERIFIED_ACTIVE: [['SUSPENDED', 'Suspend account', 'danger', 'msg']],
  SUSPENDED: [['VERIFIED_ACTIVE', 'Reactivate account', 'ok']],
  REJECTED: [['UNDER_REVIEW', 'Reconsider (back to review)', 'primary']],
};
const COPY = {
  UNDER_REVIEW: ['Start reviewing this application?', 'The fundi is notified that review has started.'],
  APPROVED_PENDING_VERIFICATION: ['Approve this application?', 'Approval means the first review passed. It does not make the fundi verified or public.'],
  CHANGES_REQUESTED: ['Request more information', 'Tell the fundi exactly what to correct. They will see this message on their dashboard.'],
  REJECTED: ['Reject this application?', 'The fundi is notified and sees your reason.'],
  PAYMENT_PENDING: ['Request the verification payment?', 'The fundi is told to pay before verification is completed.'],
  VERIFIED_ACTIVE: ['Mark as verified?', 'The profile becomes public immediately. Only continue if you have checked the identity document and other evidence.'],
  SUSPENDED: ['Suspend this account?', 'The profile is hidden from customers and the fundi sees your reason.'],
};

export async function render(view, _k, id) {
  const { data: f, error } = await supabase.from('fundi_profiles')
    .select('*, main:service_categories!main_category_id(name), county:locations!county_id(name), profiles!user_id!inner(full_name,email,phone,avatar_url), fundi_private(id_document_type,national_id_number)')
    .eq('id', id).maybeSingle();
  if (error) { view.innerHTML = errBox(error.message); return; }
  if (!f) { view.innerHTML = '<div class="state"><h3>Application not found</h3><a class="btn btn--primary btn--sm" href="#applications">Back to applications</a></div>'; return; }

  const [sv, dc, pf, pay, lg, nt, fee] = await Promise.all([
    supabase.from('fundi_services').select('category:service_categories!category_id(name)').eq('fundi_id', id),
    supabase.from('verification_documents').select('id,doc_type,storage_path,status,reviewer_note,created_at').eq('fundi_id', id).order('created_at', { ascending: false }),
    supabase.from('portfolio_images').select('id,image_url').eq('fundi_id', id),
    supabase.from('payments').select('id,amount_kes,status,waived_reason,created_at').eq('fundi_id', id).order('created_at', { ascending: false }),
    supabase.from('admin_activity_logs').select('id,action,details,created_at,profiles!admin_id(full_name)').eq('target_id', id).order('created_at', { ascending: false }).limit(30),
    supabase.from('notifications').select('id,title,created_at,is_read').eq('user_id', f.user_id).order('created_at', { ascending: false }).limit(10),
    supabase.rpc('admin_get_settings'),
  ]);
  const feeOn = !!fee.data?.verification_fee?.active;
  const docs = dc.data || [];
  const payments = pay.data || [];
  const paidOrWaived = payments.some((p) => ['SUCCESSFUL', 'WAIVED'].includes(p.status));
  const idAccepted = docs.some((d) => d.doc_type === 'identity' && d.status === 'ACCEPTED');
  const priv = f.fundi_private;
  const p = f.profiles;

  const acts = (ACTIONS[f.application_status] || []).filter((a) => a[4] !== 'fee' || (feeOn && !paidOrWaived));
  const canWaive = feeOn && !paidOrWaived && ['APPROVED_PENDING_VERIFICATION', 'PAYMENT_PENDING'].includes(f.application_status);

  view.innerHTML = `<div class="vhead"><div><a class="small" href="#applications">← Applications</a><h1>${esc(p.full_name)}</h1>
      <span class="small muted">${esc(f.reference_no)} · submitted ${esc(fmtDate(f.submitted_at))}</span></div>${statusBadge(f.application_status)}</div>
    <div class="review"><div style="display:grid;gap:18px;min-width:0">
      <section class="card panel"><h2>Applicant</h2><dl class="kv">
        <div><dt>Name</dt><dd>${esc(p.full_name)}${f.gender ? ` (${esc(f.gender.replace(/_/g, ' '))})` : ''}</dd></div>
        <div><dt>Email</dt><dd>${esc(p.email || '')}</dd></div><div><dt>Phone</dt><dd>${esc(f.phone_number)}</dd></div><div><dt>WhatsApp</dt><dd>${esc(f.whatsapp_number || '—')}</dd></div>
        <div><dt>Business</dt><dd>${esc(f.business_name || '—')}</dd></div><div><dt>Main service</dt><dd>${esc(f.main?.name || '')}</dd></div>
        <div><dt>Other services</dt><dd>${esc((sv.data || []).map((r) => r.category?.name).filter((n) => n && n !== f.main?.name).join(', ') || '—')}</dd></div>
        <div><dt>Experience</dt><dd>${esc(f.years_experience)} years</dd></div>
        <div><dt>Location</dt><dd>${esc(f.locality)}, ${esc(f.town)}, ${esc(f.county?.name || '')} County</dd></div>
        <div><dt>Also travels to</dt><dd>${esc((f.service_areas || []).join(', ') || '—')}</dd></div>
        <div><dt>Description</dt><dd>${esc(f.description).replace(/\n/g, '<br>')}</dd></div></dl>
        ${p.avatar_url ? `<p style="margin-top:12px"><img src="${esc(p.avatar_url)}" alt="Profile photo of ${esc(p.full_name)}" style="width:110px;height:110px;object-fit:cover;border-radius:12px"></p>` : ''}</section>
      <section class="card panel"><h2>Private identity details</h2><dl class="kv">
        <div><dt>Document type</dt><dd>${esc((priv?.id_document_type || '').replace(/_/g, ' ') || '—')}</dd></div>
        <div><dt>Document number</dt><dd>${esc(priv?.national_id_number || '—')}</dd></div></dl>
        <p class="small muted">Visible to administrators only. Never shown publicly.</p></section>
      <section class="card panel"><h2>Verification documents</h2><div class="docs" id="docs">${docs.length ? docs.map((d) => `<div class="doc" data-doc="${esc(d.id)}">
        <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><strong>${esc(DOC[d.doc_type])}</strong><span class="badge ${DOCST[d.status][1]}">${DOCST[d.status][0]}</span></div>
        <div class="doc-preview small muted">Loading preview…</div>
        <span class="small muted">Uploaded ${esc(fmtDate(d.created_at))}${d.reviewer_note ? ` · Note: ${esc(d.reviewer_note)}` : ''}</span>
        <div class="actions"><button class="btn btn--ok btn--sm" data-acc="${esc(d.id)}" ${d.status === 'ACCEPTED' ? 'disabled' : ''}>Accept</button><button class="btn btn--ghost btn--sm" data-rej="${esc(d.id)}">Reject</button><button class="btn btn--ghost btn--sm" data-open="${esc(d.storage_path)}">Open in new tab</button></div></div>`).join('') : '<p class="muted">No documents.</p>'}</div></section>
      <section class="card panel"><h2>Work photos</h2>${(pf.data || []).length ? `<div class="thumbs">${pf.data.map((i) => `<div class="thumb"><img src="${esc(i.image_url)}" alt="Work photo" loading="lazy"></div>`).join('')}</div>` : '<p class="muted">No work photos.</p>'}</section>
    </div>
    <div style="display:grid;gap:18px;min-width:0">
      <section class="card panel"><h2>Decision</h2>
        ${f.admin_message ? `<div class="notice"><strong>Last message to the fundi</strong><br>${esc(f.admin_message)}</div>` : ''}
        ${f.application_status === 'APPROVED_PENDING_VERIFICATION' || f.application_status === 'PAYMENT_PENDING' ? `<ul class="todo" style="margin:0 0 12px"><li><span class="${idAccepted ? 'ok' : 'no'}">${idAccepted ? '✔' : '○'}</span> Identity document accepted</li><li><span class="${!feeOn || paidOrWaived ? 'ok' : 'no'}">${!feeOn || paidOrWaived ? '✔' : '○'}</span> ${feeOn ? 'Fee paid or waived' : 'No fee required'}</li></ul>` : ''}
        <div class="actions" id="acts">${acts.length ? acts.map(([st, label, kind]) => `<button class="btn btn--${kind}" data-st="${st}">${esc(label)}</button>`).join('') : '<p class="muted small">No actions available for this status.</p>'}
          ${canWaive ? '<button class="btn btn--ghost" id="waive">Waive verification fee</button>' : ''}</div>
        ${f.application_status === 'CHANGES_REQUESTED' ? '<p class="small muted">Waiting for the fundi to update and resubmit.</p>' : ''}
        ${f.is_active ? `<p class="small muted" style="margin-top:12px">Public profile: <a href="../fundi.html?id=${esc(f.id)}" target="_blank" rel="noopener">view</a></p>` : ''}</section>
      <section class="card panel"><h2>Payments</h2>${payments.length ? payments.map((x) => `<div class="doc-row"><span>${esc(fmtKes(x.amount_kes))} · ${esc(fmtDate(x.created_at))}${x.waived_reason ? `<br><span class="small muted">${esc(x.waived_reason)}</span>` : ''}</span><span class="badge ${x.status === 'SUCCESSFUL' || x.status === 'WAIVED' ? 'badge--verified' : 'badge--warn'}">${esc(x.status.toLowerCase())}</span></div>`).join('') : `<p class="muted small">${feeOn ? 'No payment yet.' : 'The verification fee is switched off.'}</p>`}</section>
      <section class="card panel"><h2>History</h2>${(lg.data || []).length ? `<ul class="timeline">${lg.data.map((l) => `<li><strong>${esc(l.action.replace(/_/g, ' ').toLowerCase())}</strong>${l.details?.to ? ` → ${esc(l.details.to)}` : ''}${l.details?.message ? `<br>“${esc(l.details.message)}”` : ''}<small>${esc(l.profiles?.full_name || 'Admin')} · ${esc(fmtDate(l.created_at))}</small></li>`).join('')}</ul>` : '<p class="muted small">No admin actions yet.</p>'}</section>
      <section class="card panel"><h2>Notifications sent</h2>${(nt.data || []).length ? `<ul class="timeline">${nt.data.map((n) => `<li>${esc(n.title)}<small>${esc(fmtDate(n.created_at))} · ${n.is_read ? 'read' : 'unread'}</small></li>`).join('')}</ul>` : '<p class="muted small">None.</p>'}</section>
    </div></div>`;

  // document previews use short-lived signed URLs (the bucket is private)
  for (const d of docs) {
    const box = $(`[data-doc="${d.id}"] .doc-preview`, view);
    const url = await signedUrl(d.storage_path);
    if (!url) { box.textContent = 'Could not load the file.'; continue; }
    box.innerHTML = /\.pdf$/i.test(d.storage_path) ? '<span>PDF document. Use “Open in new tab”.</span>' : `<img src="${esc(url)}" alt="${esc(DOC[d.doc_type])}">`;
  }
  $$('[data-open]', view).forEach((b) => b.addEventListener('click', async () => { const u = await signedUrl(b.dataset.open); u ? window.open(u, '_blank', 'noopener') : toast('Could not open the file.', true); }));
  $$('[data-acc]', view).forEach((b) => b.addEventListener('click', async () => {
    busy(b, true); if (await rpc('admin_review_document', { p_doc: b.dataset.acc, p_status: 'ACCEPTED' }, 'Document accepted.')) render(view, _k, id); else busy(b, false);
  }));
  $$('[data-rej]', view).forEach((b) => b.addEventListener('click', async () => {
    const r = await confirmDialog({ title: 'Reject this document?', messageLabel: 'Reason (shown to the fundi)', messageRequired: true, confirmLabel: 'Reject document', danger: true });
    if (!r) return;
    if (await rpc('admin_review_document', { p_doc: b.dataset.rej, p_status: 'REJECTED', p_note: r.message }, 'Document rejected.')) render(view, _k, id);
  }));
  $('#waive', view)?.addEventListener('click', async () => {
    const r = await confirmDialog({ title: 'Waive the verification fee?', body: 'Use this for the launch promotion. The identity check is still required before verification.', messageLabel: 'Reason', messageRequired: true, defaultMessage: 'Launch promotion', confirmLabel: 'Waive fee' });
    if (r && await rpc('admin_waive_fee', { p_fundi: id, p_reason: r.message }, 'Fee waived.')) render(view, _k, id);
  });
  $$('[data-st]', view).forEach((b) => b.addEventListener('click', async () => {
    const st = b.dataset.st; const act = acts.find((a) => a[0] === st); const needsMsg = act[3] === 'msg';
    const warn = st === 'VERIFIED_ACTIVE' && !idAccepted ? '<p class="err" style="display:block">The identity document has not been accepted yet. Verification will be refused until it is.</p>' : '';
    const r = await confirmDialog({
      title: COPY[st][0], body: `${esc(COPY[st][1])}${warn}`, confirmLabel: act[1], danger: act[2] === 'danger',
      messageLabel: needsMsg ? (st === 'CHANGES_REQUESTED' ? 'What does the fundi need to correct?' : st === 'REJECTED' ? 'Reason for rejection' : 'Reason shown to the fundi') : null, messageRequired: needsMsg,
    });
    if (!r) return;
    busy(b, true);
    if (await rpc('admin_set_status', { p_fundi: id, p_status: st, p_message: r.message || null }, `${act[1]}: done.`)) render(view, _k, id); else busy(b, false);
  }));
}
