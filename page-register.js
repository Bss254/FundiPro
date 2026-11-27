import { renderLayout, $, $$, esc, normalizeKePhone, setupNotice } from './ui.js';
import { keyIsSecret } from './config.js';
import { getCategories, getCounties } from './api.js';
import { supabase } from './supabase.js';
import { signUp, signIn, getSession, authMessage } from './auth.js';
import { validateFile, compressImage, uploadFile, enhanceFileInputs } from './files.js';

renderLayout();

const TOTAL = 5;
let step = 1;
const STEP_KEY = 'fundipro_register_step';
let categories = [];
let counties = [];
let submitting = false;

const val = (id) => ($(`#${id}`)?.value ?? '').trim();
const files = (id) => [...($(`#${id}`)?.files || [])];
const setErr = (id, msg) => {
  const e = $(`#e-${id}`); if (e) e.textContent = msg || '';
  const f = $(`#${id}`); if (f) f.setAttribute('aria-invalid', msg ? 'true' : 'false');
  return !msg;
};

// ---------- draft (text only; never passwords or files) ----------
const DRAFT_KEY = 'fundipro_register_draft';
const DRAFT_FIELDS = ['full_name', 'gender', 'email', 'phone_number', 'whatsapp_number', 'business_name', 'main_category', 'years_experience', 'description', 'county', 'town', 'locality', 'id_type'];
const saveDraft = () => {
  try { localStorage.setItem(DRAFT_KEY, JSON.stringify(Object.fromEntries(DRAFT_FIELDS.map((k) => [k, $(`#${k}`).value])))); } catch { /* storage unavailable */ }
};
const loadDraft = () => { try { return JSON.parse(localStorage.getItem(DRAFT_KEY) || '{}'); } catch { return {}; } };
const clearDraft = () => { try { localStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ } };

// ---------- setup ----------
async function init() {
  enhanceFileInputs($('#wizard'));
  // Without a backend the form still works so you can try it; only the final submit is blocked.
  if (!supabase) $('#backend-notice').innerHTML = setupNotice();
  const [c, l] = await Promise.all([getCategories(), getCounties()]);
  categories = c.data; counties = l.data;

  $('#main_category').innerHTML = '<option value="">Select your main service</option>' + categories.map((x) => `<option value="${esc(x.slug)}">${esc(x.name)}</option>`).join('');
  $('#extra-cats').innerHTML = categories.map((x) => `<label><input type="checkbox" name="extra" value="${esc(x.slug)}"> ${esc(x.name)}</label>`).join('');
  $('#county').innerHTML = '<option value="">Select county</option>' + counties.map((x) => `<option value="${esc(x.slug)}">${esc(x.name)}</option>`).join('');
  $('#areas').innerHTML = counties.flatMap((cn) => cn.towns.map((t) => `<label><input type="checkbox" name="area" value="${esc(t)}"> ${esc(t)} <span class="muted small">(${esc(cn.name)})</span></label>`)).join('');

  const d = loadDraft();
  for (const k of DRAFT_FIELDS) if (d[k] != null && $(`#${k}`)) $(`#${k}`).value = d[k];
  fillTowns(d.town);
  $('#wa_same').checked = !d.whatsapp_number || d.whatsapp_number === d.phone_number;
  syncWa();
  $('#desc-count').textContent = $('#description').value.length;

  try { const s = +sessionStorage.getItem(STEP_KEY); if (s > 1 && s < TOTAL) step = s; } catch { /* ignore */ } // phone killed the page (e.g. camera app): come back to the same step
  const session = await getSession();
  if (session) { // already signed in (e.g. a previous attempt created the account): no password needed
    $('#email').value = session.user.email; $('#email').readOnly = true;
    $('#password').closest('.field').hidden = true; $('#confirm_password').closest('.field').hidden = true;
  }
  render();
}

function fillTowns(selected) {
  const c = counties.find((x) => x.slug === $('#county').value);
  $('#town').innerHTML = `<option value="">${c ? 'Select town' : 'Select a county first'}</option>` + (c ? c.towns.map((t) => `<option value="${esc(t)}"${t === selected ? ' selected' : ''}>${esc(t)}</option>`).join('') : '');
  $('#town').disabled = !c;
  fillAreas();
}
// Suggest known areas for the chosen town (the person can still type any other area)
function fillAreas() {
  const c = counties.find((x) => x.slug === $('#county').value);
  const list = c?.areas?.[$('#town').value] || [];
  $('#locality-list').innerHTML = list.map((a) => `<option value="${esc(a)}"></option>`).join('');
}
function syncWa() {
  const same = $('#wa_same').checked;
  $('#whatsapp_number').disabled = same;
  if (same) $('#whatsapp_number').value = $('#phone_number').value;
}

$('#county').addEventListener('change', () => fillTowns());
$('#town').addEventListener('change', fillAreas);
$('#wa_same').addEventListener('change', syncWa);
$('#phone_number').addEventListener('input', syncWa);
$('#description').addEventListener('input', (e) => { $('#desc-count').textContent = e.target.value.length; });
$('#wizard').addEventListener('input', saveDraft);
$('#extra-cats').addEventListener('change', (e) => {
  const picked = $$('input[name=extra]:checked');
  if (picked.length > 5) { e.target.checked = false; alert5(); }
});
const alert5 = () => { $('#e-main_category').textContent = ''; $('#step-label').textContent = 'You can pick up to 5 additional services.'; };

// ---------- validation per step ----------
const emailOk = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s);
const validators = {
  1() {
    let ok = true;
    ok = setErr('full_name', val('full_name').split(/\s+/).filter(Boolean).length >= 2 ? '' : 'Enter your full name (first and last name).') && ok;
    ok = setErr('email', emailOk(val('email')) ? '' : 'Enter a valid email address.') && ok;
    ok = setErr('phone_number', normalizeKePhone(val('phone_number')) ? '' : 'Enter a valid Kenyan number, e.g. 0712 345 678.') && ok;
    const wa = $('#wa_same').checked ? val('phone_number') : val('whatsapp_number');
    ok = setErr('whatsapp_number', normalizeKePhone(wa) ? '' : 'Enter a valid WhatsApp number.') && ok;
    const av = files('avatar')[0];
    ok = setErr('avatar', !av ? 'Add a profile photograph.' : validateFile(av, 'image') || '') && ok;
    if (!$('#password').closest('.field').hidden) {
      const p = $('#password').value;
      ok = setErr('password', p.length >= 8 && /[A-Za-z]/.test(p) && /\d/.test(p) ? '' : 'Use at least 8 characters with a letter and a number.') && ok;
      ok = setErr('confirm_password', p === $('#confirm_password').value && p ? '' : 'Passwords do not match.') && ok;
    }
    return ok;
  },
  2() {
    let ok = true;
    ok = setErr('main_category', val('main_category') ? '' : 'Choose your main service.') && ok;
    const y = $('#years_experience').value;
    ok = setErr('years_experience', y !== '' && +y >= 0 && +y <= 70 && Number.isInteger(+y) ? '' : 'Enter whole years (0 to 70).') && ok;
    ok = setErr('description', val('description').length >= 30 ? '' : 'Write at least 30 characters about your services.') && ok;
    const pf = files('portfolio');
    const pfErr = pf.length > 6 ? 'Choose at most 6 photos.' : pf.map((f) => validateFile(f, 'image')).find(Boolean) || '';
    ok = setErr('portfolio', pfErr) && ok;
    return ok;
  },
  3() {
    let ok = true;
    ok = setErr('county', val('county') ? '' : 'Choose your county.') && ok;
    ok = setErr('town', val('town') ? '' : 'Choose your town.') && ok;
    ok = setErr('locality', val('locality').length >= 2 ? '' : 'Enter your estate, village or locality.') && ok;
    return ok;
  },
  4() {
    let ok = true;
    ok = setErr('id_number', /^[A-Za-z0-9\-\/ ]{5,20}$/.test(val('id_number')) ? '' : 'Enter a valid document number (5 to 20 characters).') && ok;
    const idf = files('id_doc')[0];
    ok = setErr('id_doc', !idf ? 'Upload your identity document.' : validateFile(idf, 'doc') || '') && ok;
    for (const id of ['certs', 'evidence']) {
      const fs = files(id);
      ok = setErr(id, fs.length > 5 ? 'Choose at most 5 files.' : fs.map((f) => validateFile(f, 'doc')).find(Boolean) || '') && ok;
    }
    return ok;
  },
  5() { return setErr('agree', $('#agree').checked ? '' : 'Please confirm to continue.'); },
};

// ---------- navigation ----------
function render() {
  try { sessionStorage.setItem(STEP_KEY, String(step)); } catch { /* ignore */ }
  $$('.step').forEach((s) => { s.hidden = +s.dataset.step !== step; });
  $$('#progress li').forEach((li, i) => {
    li.classList.toggle('is-done', i + 1 < step); li.classList.toggle('is-current', i + 1 === step);
    if (i + 1 === step) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
  });
  $('#step-label').textContent = `Step ${step} of ${TOTAL}`;
  $('#btn-back').hidden = step === 1;
  $('#btn-next').hidden = step === TOTAL;
  $('#btn-submit').hidden = step !== TOTAL;
  if (step === TOTAL) buildSummary();
  $('#wizard').scrollIntoView({ block: 'start', behavior: 'smooth' });
}
$('#btn-next').addEventListener('click', () => { if (validators[step]()) { step += 1; render(); } else $('[aria-invalid=true]')?.focus(); });
$('#btn-back').addEventListener('click', () => { step -= 1; render(); });
$('#wizard').addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT' && step < TOTAL) { e.preventDefault(); $('#btn-next').click(); } });

const catName = (slug) => categories.find((c) => c.slug === slug)?.name || slug;
function collect() {
  const cn = counties.find((c) => c.slug === val('county'));
  return {
    full_name: val('full_name'), gender: val('gender'), email: val('email').toLowerCase(),
    phone: normalizeKePhone(val('phone_number')),
    whatsapp: normalizeKePhone($('#wa_same').checked ? val('phone_number') : val('whatsapp_number')),
    business_name: val('business_name'), main: val('main_category'),
    extras: $$('input[name=extra]:checked').map((i) => i.value).filter((s) => s !== val('main_category')),
    years: +$('#years_experience').value, description: val('description'),
    county: val('county'), countyName: cn?.name || '', town: val('town'), locality: val('locality'),
    areas: $$('input[name=area]:checked').map((i) => i.value),
    id_type: val('id_type'), id_number: val('id_number'),
  };
}
function buildSummary() {
  const d = collect();
  const rows = [
    ['Name', d.full_name], ['Email', d.email], ['Phone', d.phone], ['WhatsApp', d.whatsapp],
    ['Business', d.business_name || '—'], ['Main service', catName(d.main)],
    ['Other services', d.extras.map(catName).join(', ') || '—'], ['Experience', `${d.years} years`],
    ['Location', `${d.locality}, ${d.town}, ${d.countyName} County`], ['Also travels to', d.areas.join(', ') || '—'],
    ['Identity document', `${$('#id_type').selectedOptions[0].text}, ${d.id_number}`],
    ['Files', `${files('portfolio').length} work photos, ${files('certs').length} certificates, ${files('evidence').length} other evidence`],
  ];
  $('#summary').innerHTML = rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('');
}

// ---------- submit ----------
$('#wizard').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (submitting) return;
  for (let s = 1; s <= TOTAL; s++) {
    if (!validators[s]()) { step = s; render(); $('[aria-invalid=true]')?.focus(); return; }
  }
  const btn = $('#btn-submit'); const status = $('#upload-status');
  setErr('submit', '');
  if (!supabase) { setErr('submit', keyIsSecret ? 'A secret Supabase key is in js/config.js, so the site refused to use it. Replace it with the public anon or publishable key.' : 'This copy of FundiPro is not connected to a backend yet, so the application cannot be sent. Add your Supabase URL and key in js/config.js.'); return; }
  submitting = true; btn.disabled = true; btn.setAttribute('aria-busy', 'true');
  const d = collect();
  let stage = 'creating your account';
  try {
    status.textContent = 'Creating your account…';
    let session = await getSession();
    if (!session) {
      let { data, error } = await signUp({ email: d.email, password: $('#password').value, fullName: d.full_name, phone: d.phone, role: 'fundi' });
      if (error && /already (been )?registered/i.test(error.message || '')) {
        // An earlier attempt created the account but did not finish (weak connection). Continue it with the same password.
        const again = await signIn(d.email, $('#password').value);
        if (again.error) throw new Error('This email already has an account from an earlier attempt. Enter the same password you chose before to continue, or use Log in.');
        data = again.data; error = null;
      }
      if (error) throw new Error(authMessage(error));
      session = data.session;
      if (!session) { // project requires email confirmation
        $('#wizard').hidden = true; $('#confirm-email').hidden = false; $('#confirm-addr').textContent = d.email;
        return;
      }
    }
    const uid = session.user.id;

    stage = 'uploading your profile photo';
    status.textContent = 'Uploading your photo…';
    const av = await uploadFile('avatars', uid, 'avatar', await compressImage(files('avatar')[0], 800));

    stage = 'uploading your work photos';
    const portfolio = [];
    const pf = files('portfolio');
    for (let i = 0; i < pf.length; i++) {
      status.textContent = `Uploading work photo ${i + 1} of ${pf.length}…`;
      portfolio.push({ image_url: (await uploadFile('portfolio', uid, 'work', await compressImage(pf[i]))).publicUrl });
    }

    stage = 'uploading your ID document';
    const docs = [];
    const queue = [['identity', files('id_doc')], ['certificate', files('certs')], ['work_evidence', files('evidence')]];
    let n = 0; const total = queue.reduce((a, [, f]) => a + f.length, 0);
    for (const [type, list] of queue) {
      for (const f of list) {
        n += 1; status.textContent = `Uploading verification document ${n} of ${total}…`;
        const up = await uploadFile('verification-docs', uid, type, await compressImage(f, 2000, 0.85));
        docs.push({ doc_type: type, storage_path: up.path });
      }
    }

    stage = 'saving your application';
    status.textContent = 'Submitting your application…';
    const { data: ref, error } = await supabase.rpc('register_fundi', {
      p: {
        gender: d.gender, business_name: d.business_name, description: d.description, years_experience: d.years,
        county_slug: d.county, town: d.town, locality: d.locality, service_areas: d.areas,
        phone_number: d.phone, whatsapp_number: d.whatsapp, main_category_slug: d.main, additional_category_slugs: d.extras,
        national_id_number: d.id_number, id_document_type: d.id_type, avatar_url: av.publicUrl, documents: docs, portfolio,
      },
    });
    if (error) throw new Error(error.message);

    clearDraft(); try { sessionStorage.removeItem(STEP_KEY); } catch { /* ignore */ }
    status.textContent = '';
    $('#wizard').hidden = true; $('#done').hidden = false; $('#ref-no').textContent = ref;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } catch (err) {
    console.error(err);
    status.textContent = '';
    setErr('submit', `Failed while ${stage}. ${friendlyError(err)} Your details are kept. Press Submit again to continue.`);
  } finally {
    submitting = false; btn.disabled = false; btn.removeAttribute('aria-busy');
  }
});

function friendlyError(err) {
  const m = String(err?.message || '').toLowerCase();
  if (m.includes('invalid path')) return 'The site cannot reach its database. The Supabase Project URL in js/config.js looks wrong. It must look like https://yourproject.supabase.co with nothing after .co.';
  if (m.includes('bucket not found')) return 'Storage is not set up. The site owner must run the 002_security.sql file in Supabase.';
  if (m.includes('could not find the function') || m.includes('register_fundi')) return 'The database is not fully set up. The site owner must run the SQL files 001 to 008 in Supabase, in order.';
  if (m.includes('secret api key')) return 'You pasted the SECRET Supabase key into js/config.js. Use the public anon or publishable key instead.';
  if (m.includes('invalid api key') || m.includes('apikey')) return 'The Supabase anon key in js/config.js is wrong or missing.';
  if (m.includes('failed to fetch') || m.includes('networkerror') || m.includes('load failed')) return 'The connection dropped or is too slow. Move to a stronger signal (or switch between Wi-Fi and mobile data) and try again.';
  return err?.message || 'Something went wrong.';
}

init();
