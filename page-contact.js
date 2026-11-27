import { renderLayout, $, esc, normalizeKePhone, telLink, waLink } from './ui.js';
import { SITE } from './config.js';
import { supabase } from './supabase.js';

renderLayout();
const c = SITE.contact || {};
const items = [];
if (c.phones?.length) items.push(['📞', 'Call us', c.phones.map((p) => `<a href="${esc(telLink(p) || '#')}">${esc(p)}</a>`).join(' · ')]);
if (c.whatsapp) items.push(['💬', 'WhatsApp', `<a href="${esc(waLink(c.whatsapp, 'Hello FundiPro, I have a question.') || '#')}" target="_blank" rel="noopener">Chat on WhatsApp</a>`]);
if (c.email) items.push(['✉️', 'Email', `<a href="mailto:${esc(c.email)}">${esc(c.email)}</a>`]);
if (c.address) items.push(['📍', 'Where we are', esc(c.address)]);
if (c.hours) items.push(['🕗', 'Open', esc(c.hours)]);
$('#contact-list').innerHTML = items.map(([i, t, v]) => `<li><span aria-hidden="true" style="font-size:1.4rem">${i}</span><div><b>${t}</b>${v}</div></li>`).join('');

const setErr = (id, m) => { $(`#e-${id}`).textContent = m || ''; };
$('#contact-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  ['name', 'contact', 'msg', 'form'].forEach((k) => setErr(k, ''));
  $('#c-ok').hidden = true;
  if ($('#c-hp').value) return; // honeypot: bots fill this
  const name = $('#c-name').value.trim(); const email = $('#c-email').value.trim(); const phoneRaw = $('#c-phone').value.trim(); const message = $('#c-msg').value.trim();
  let bad = false;
  if (name.length < 2) { setErr('name', 'Enter your name.'); bad = true; }
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
  const phone = normalizeKePhone(phoneRaw);
  if (!email && !phoneRaw) { setErr('contact', 'Give an email or a phone number so we can reply.'); bad = true; }
  else if (email && !emailOk) { setErr('contact', 'That email address does not look right.'); bad = true; }
  else if (phoneRaw && !phone) { setErr('contact', 'Enter a valid Kenyan phone number, e.g. 0712 345 678.'); bad = true; }
  if (message.length < 10) { setErr('msg', 'Please write at least 10 characters.'); bad = true; }
  if (bad) return;
  if (!supabase) { setErr('form', `The message service is not connected yet. Please email ${c.email} or call ${c.phones?.[0] || ''}.`); return; }
  const btn = $('#c-send'); btn.disabled = true; btn.setAttribute('aria-busy', 'true');
  const { error } = await supabase.from('contact_messages').insert({ name, email: email || null, phone: phone || null, message });
  btn.disabled = false; btn.removeAttribute('aria-busy');
  if (error) { console.error(error); setErr('form', `We could not send your message. Please email ${c.email} instead.`); return; }
  $('#contact-form').reset(); $('#c-ok').hidden = false;
});
