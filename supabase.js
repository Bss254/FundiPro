import { SUPABASE_URL, SUPABASE_ANON_KEY, isConfigured } from './config.js';

// The library is only fetched when credentials exist, so the site still renders without a backend.
// null means "not configured"; callers must handle that.
export let supabase = null;

if (isConfigured) {
  try {
    const { createClient } = await import('https://esm.sh/@supabase/supabase-js@2.45.4');
    supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY.trim(), { auth: { persistSession: true, autoRefreshToken: true } });
  } catch (err) {
    console.error('Could not load the Supabase client', err);
  }
}
