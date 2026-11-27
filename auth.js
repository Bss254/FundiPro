// Authentication helpers (Supabase Auth). Every function returns { data, error }.
import { supabase } from './supabase.js';

const NO_BACKEND = { data: null, error: { message: 'The FundiPro backend is not connected yet.' }, notConfigured: true };

export const hasBackend = () => Boolean(supabase);

export async function getSession() {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session;
}

export async function signUp({ email, password, fullName, phone, role = 'fundi' }) {
  if (!supabase) return NO_BACKEND;
  return supabase.auth.signUp({
    email, password,
    options: { data: { full_name: fullName, phone, signup_role: role }, emailRedirectTo: new URL('login.html', location.href).href },
  });
}

export async function signIn(email, password) {
  if (!supabase) return NO_BACKEND;
  return supabase.auth.signInWithPassword({ email, password });
}

export async function signOut() {
  if (!supabase) return NO_BACKEND;
  return supabase.auth.signOut();
}

export async function sendPasswordReset(email) {
  if (!supabase) return NO_BACKEND;
  return supabase.auth.resetPasswordForEmail(email, { redirectTo: new URL('reset-password.html', location.href).href });
}

export async function updatePassword(password) {
  if (!supabase) return NO_BACKEND;
  return supabase.auth.updateUser({ password });
}

export async function getMyProfile() {
  if (!supabase) return NO_BACKEND;
  const session = await getSession();
  if (!session) return { data: null, error: null };
  return supabase.from('profiles').select('id,full_name,email,role,avatar_url').eq('id', session.user.id).maybeSingle();
}

// Friendly messages for common Supabase Auth errors.
export function authMessage(error) {
  const m = (error?.message || '').toLowerCase();
  if (m.includes('invalid login')) return 'Wrong email or password. Please try again.';
  if (m.includes('already registered') || m.includes('already been registered')) return 'An account with this email already exists. Log in instead.';
  if (m.includes('email not confirmed')) return 'Please confirm your email first. Check your inbox for the link.';
  if (m.includes('rate limit') || m.includes('too many')) return 'Too many attempts. Please wait a few minutes and try again.';
  if (m.includes('password')) return error.message;
  if (m.includes('network') || m.includes('fetch')) return 'Network problem. Check your connection and try again.';
  return error?.message || 'Something went wrong. Please try again.';
}
