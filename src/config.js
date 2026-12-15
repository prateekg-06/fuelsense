// Fill in your Supabase project URL and public anon key (never use service_role here).
export const SUPABASE_URL = 'https://sxhvjrvcscpultmjuunz.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_QqYogDM86iA_gTloZVpRMw_wlE6Z1MX';

// Pinned jsDelivr CDN version of @supabase/supabase-js (never "latest").
export const SUPABASE_CDN_URL =
  'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.1/+esm';

/**
 * Returns true when Supabase URL and anon key have been configured.
 * @returns {boolean}
 */
export function isConfigured() {
  return (
    typeof SUPABASE_URL === 'string' &&
    typeof SUPABASE_ANON_KEY === 'string' &&
    SUPABASE_URL.trim().length > 0 &&
    SUPABASE_ANON_KEY.trim().length > 0 &&
    !SUPABASE_URL.includes('YOUR_SUPABASE_URL') &&
    !SUPABASE_ANON_KEY.includes('YOUR_SUPABASE_ANON_KEY')
  );
}
