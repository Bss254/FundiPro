// Public data layer. Every function returns { data, error, notConfigured }.
// Public fundi reads go through the `public_fundi_directory` view (created in Stage 2),
// which only exposes approved, verified and active fundis and never private fields.
import { supabase } from './supabase.js';
import { CATEGORIES, COUNTIES, AREAS } from './seed.js';
import { SITE } from './config.js';

const NOT_CONFIGURED = { data: [], error: null, notConfigured: true };
const DIRECTORY_COLUMNS =
  'id,display_name,business_name,avatar_url,main_category_name,main_category_slug,county_name,county_slug,town,locality,description,phone_number,whatsapp_number,skills,is_available,rating_avg,rating_count,is_featured,years_experience';

export async function getCategories() {
  if (!supabase) return { data: CATEGORIES, error: null, notConfigured: true };
  const { data, error } = await supabase
    .from('service_categories')
    .select('id,slug,name,icon,sort_order')
    .eq('is_active', true)
    .order('sort_order');
  if (error || !data?.length) return { data: CATEGORIES, error, notConfigured: false };
  return { data, error: null };
}

const areasFor = (c) => Object.fromEntries(c.towns.map((t) => [t, AREAS[t] || []]));

export async function getCounties() {
  if (!supabase) return { data: COUNTIES.map((c) => ({ ...c, areas: areasFor(c) })), error: null, notConfigured: true };
  const { data, error } = await supabase
    .from('locations')
    .select('id,name,slug,type,parent_id')
    .eq('is_active', true)
    .in('type', ['county', 'town', 'locality'])
    .order('name');
  if (error || !data?.length) return { data: COUNTIES.map((c) => ({ ...c, areas: areasFor(c) })), error, notConfigured: false };
  const counties = data.filter((l) => l.type === 'county').map((c) => ({
    slug: c.slug,
    name: c.name,
    towns: data.filter((t) => t.type === 'town' && t.parent_id === c.id).map((t) => t.name),
    areas: Object.fromEntries(data.filter((t) => t.type === 'town' && t.parent_id === c.id).map((t) => [t.name, data.filter((a) => a.type === 'locality' && a.parent_id === t.id).map((a) => a.name)])),
  }));
  return { data: counties, error: null };
}

export async function searchFundis({ q, category, county, town, locality, available, page = 0, pageSize = SITE.pageSize } = {}) {
  if (!supabase) return { ...NOT_CONFIGURED, count: 0 };
  let query = supabase.from('public_fundi_directory').select(DIRECTORY_COLUMNS, { count: 'exact' });
  if (category) query = query.or(`main_category_slug.eq.${category},skills_slugs.cs.{${category}}`);
  if (county) query = query.eq('county_slug', county);
  if (town) query = query.eq('town', town);
  if (locality) query = query.ilike('locality', `%${locality.replace(/[%,]/g, '')}%`);
  if (available) query = query.eq('is_available', true);
  if (q) {
    const safe = q.replace(/[%,()]/g, ' ').trim();
    if (safe) query = query.or(`display_name.ilike.%${safe}%,business_name.ilike.%${safe}%,description.ilike.%${safe}%`);
  }
  const from = page * pageSize;
  const { data, error, count } = await query
    .order('is_featured', { ascending: false })
    .order('rating_avg', { ascending: false, nullsFirst: false })
    .range(from, from + pageSize - 1);
  return { data: data || [], error, count: count || 0 };
}

export async function getFeaturedFundis(limit = 6) {
  if (!supabase) return NOT_CONFIGURED;
  const { data, error } = await supabase
    .from('public_fundi_directory')
    .select(DIRECTORY_COLUMNS)
    .eq('is_featured', true)
    .limit(limit);
  return { data: data || [], error };
}

export async function getFundi(id) {
  if (!supabase) return { data: null, error: null, notConfigured: true };
  const { data, error } = await supabase
    .from('public_fundi_directory')
    .select(DIRECTORY_COLUMNS)
    .eq('id', id)
    .maybeSingle();
  return { data, error };
}

export async function getPortfolio(fundiId) {
  if (!supabase) return NOT_CONFIGURED;
  const { data, error } = await supabase
    .from('public_portfolio_images')
    .select('id,image_url,caption')
    .eq('fundi_id', fundiId)
    .order('created_at', { ascending: false });
  return { data: data || [], error };
}

export async function getReviews(fundiId) {
  if (!supabase) return NOT_CONFIGURED;
  const { data, error } = await supabase
    .from('public_reviews')
    .select('id,rating,comment,reviewer_name,created_at')
    .eq('fundi_id', fundiId)
    .order('created_at', { ascending: false })
    .limit(20);
  return { data: data || [], error };
}

// Counts a public profile view (once per browser session per fundi). Failures are ignored on purpose.
export async function recordProfileView(fundiId) {
  if (!supabase) return;
  try {
    const key = `fl_viewed_${fundiId}`;
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, '1');
    await supabase.rpc('record_profile_view', { p_fundi: fundiId });
  } catch { /* analytics must never break the page */ }
}
