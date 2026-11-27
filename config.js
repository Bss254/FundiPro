// Public Supabase settings. Only the project URL and the anon/publishable key belong here.
// NEVER put the service-role key in this file or anywhere in the frontend.
// Paste the Project URL exactly as Supabase shows it. It must look like https://abcdxyz.supabase.co
const RAW_URL = 'https://yewjchrountpxlrypxwb.supabase.co/rest/v1/';
export const SUPABASE_ANON_KEY = 'sb_publishable_1IK9Lcn_uhW7HGI3vkpzOQ_RWWK_rj_';  // anon / publishable key (the long one starting with eyJ... or sb_publishable_...)

// Forgiving: strips spaces, a trailing slash, and extra paths such as /rest/v1 that people paste by mistake
// (those cause the error "Invalid path specified in request URL").
function cleanUrl(u) {
  const t = String(u || '').trim().replace(/^['"]|['"]$/g, '');
  if (!t) return '';
  try { return new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`).origin; } catch { return ''; }
}
export const SUPABASE_URL = cleanUrl(RAW_URL);

// Safety check: a SECRET key must never be used in a browser. If one is pasted here by mistake, refuse to use it.
function isSecretKey(k) {
  const key = String(k || '').trim();
  if (/^sb_secret_/i.test(key)) return true;
  try { // legacy keys are JWTs; the middle part says which role they have
    const role = JSON.parse(atob(key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).role;
    return role === 'service_role';
  } catch { return false; }
}
export const keyIsSecret = isSecretKey(SUPABASE_ANON_KEY);
export const isConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY.trim() && !keyIsSecret);

export const SITE = {
  name: 'FundiPro',
  tagline: 'Find a Fundi. Get It Done.',
  owner: 'Quantum Creative Technologies',
  ownerUrl: 'https://quantumcreativetechnologies.netlify.app/',
  pageSize: 12,
  // Shown on the Contact page and footer. Change these to FundiPro's own details when you have them.
  contact: {
    email: 'quantumcreatives9@gmail.com',
    phones: ['+254 788026203', '+254 798158932'],
    whatsapp: '+254788026203',
    address: 'Kakamega, Kenya',
    hours: 'Monday to Saturday, 8:00 am to 6:00 pm (EAT)',
  },
  social: {
    facebook: 'https://facebook.com/',
    instagram: 'https://instagram.com/',
    x: 'https://x.com/',
  },
};
