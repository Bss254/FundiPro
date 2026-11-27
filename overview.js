import { supabase, esc, bars, fmtKes, errBox } from './shared.js';

export async function render(view) {
  const { data: s, error } = await supabase.rpc('admin_stats');
  if (error) { view.innerHTML = errBox(error.message); return; }
  const st = s.by_status || {};
  const n = (...k) => k.reduce((a, x) => a + (st[x] || 0), 0);
  const tiles = [
    ['Total registered fundis', s.total_fundis, '#applications', ''],
    ['Pending applications', n('SUBMITTED', 'UNDER_REVIEW'), '#applications?status=pending', 'tile--attn'],
    ['Changes requested', n('CHANGES_REQUESTED'), '#applications?status=CHANGES_REQUESTED', ''],
    ['Approved, awaiting verification', n('APPROVED_PENDING_VERIFICATION', 'PAYMENT_PENDING'), '#applications?status=approved', 'tile--attn'],
    ['Verified fundis', n('VERIFIED_ACTIVE'), '#fundis', ''],
    ['Rejected', n('REJECTED'), '#applications?status=REJECTED', ''],
    ['Suspended', n('SUSPENDED'), '#fundis', ''],
    ['Customers', s.customers, '#customers', ''],
    ['Counties covered', s.counties_covered, '#locations', ''],
    ['Payments received', fmtKes(s.payments.successful_kes), '#payments', ''],
  ];
  const week = s.weekly || []; const wmax = Math.max(1, ...week.map((w) => w.n));
  view.innerHTML = `<div class="vhead"><h1>Overview</h1></div>
    <div class="tiles">${tiles.map(([l, v, h, c]) => `<a class="card tile ${c}" href="${h}"><b${String(v).length > 6 ? ' style="font-size:1.35rem;white-space:nowrap;padding:.3rem 0"' : ''}>${esc(v)}</b><span>${esc(l)}</span></a>`).join('')}</div>
    <div class="charts">
      <section class="card panel"><h2>Applications per week</h2>
        <div class="cols" role="img" aria-label="Applications submitted in each of the last 8 weeks">${week.map((w) => `<div class="col"><b>${w.n}</b><i style="height:${(w.n / wmax) * 100}%"></i><small>${esc(w.week)}</small></div>`).join('')}</div></section>
      <section class="card panel"><h2>By county</h2>${bars(s.by_county || [], { innerKey: 'verified' })}
        <div class="legend"><span><i style="background:#9db8f5"></i>All applications</span><span><i style="background:var(--blue-2)"></i>Verified</span></div></section>
      <section class="card panel"><h2>Top services</h2>${bars(s.by_category || [])}</section>
      <section class="card panel"><h2>Payments</h2>
        <div class="tiles" style="grid-template-columns:repeat(3,1fr)">
          <div><b style="font-size:1.4rem;color:var(--navy)">${s.payments.successful}</b><br><span class="small muted">Successful</span></div>
          <div><b style="font-size:1.4rem;color:var(--navy)">${s.payments.pending}</b><br><span class="small muted">Pending</span></div>
          <div><b style="font-size:1.4rem;color:var(--navy)">${s.payments.waived}</b><br><span class="small muted">Waived</span></div></div>
        <p class="small muted" style="margin-top:12px">Registration is free during the pilot, so no fees are being collected.</p></section>
    </div>`;
}
