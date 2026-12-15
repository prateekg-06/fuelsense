import {
  SUPABASE_URL,
  SUPABASE_ANON_KEY,
  SUPABASE_CDN_URL,
  isConfigured,
} from './config.js';
import { validateQueueReport } from './reportValidation.js';

let cachedClient = null;

async function getClient() {
  if (!isConfigured()) {
    return null;
  }
  if (cachedClient) {
    return cachedClient;
  }
  try {
    const { createClient } = await import(SUPABASE_CDN_URL);
    cachedClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    return cachedClient;
  } catch {
    return null;
  }
}

/**
 * Sends a magic-link sign-in email via Supabase Auth.
 * @param {string} email
 * @returns {Promise<{ ok: boolean, unavailable?: boolean, message: string }>}
 */
export async function signInWithMagicLink(email) {
  const trimmed = typeof email === 'string' ? email.trim() : '';
  if (!trimmed || !trimmed.includes('@')) {
    return { ok: false, message: 'Please enter a valid email address.' };
  }

  const client = await getClient();
  if (!client) {
    return {
      ok: false,
      unavailable: true,
      message: 'Queue report service is unavailable.',
    };
  }

  try {
    const redirectTo = globalThis.location?.origin;
    const { error } = await client.auth.signInWithOtp({
      email: trimmed,
      options: redirectTo ? { emailRedirectTo: redirectTo } : undefined,
    });
    if (error) {
      return {
        ok: false,
        message: error.message || 'Unable to send sign-in link.',
      };
    }
    return {
      ok: true,
      message: 'Magic sign-in link sent! Check your email and return here.',
    };
  } catch {
    return {
      ok: false,
      unavailable: true,
      message: 'Queue report service is unavailable.',
    };
  }
}

/**
 * Signs out the current user.
 * @returns {Promise<{ ok: boolean, unavailable?: boolean, message: string }>}
 */
export async function signOut() {
  const client = await getClient();
  if (!client) {
    return {
      ok: false,
      unavailable: true,
      message: 'Queue report service is unavailable.',
    };
  }

  try {
    const { error } = await client.auth.signOut();
    if (error) {
      return { ok: false, message: error.message || 'Unable to sign out.' };
    }
    return { ok: true, message: 'Signed out.' };
  } catch {
    return {
      ok: false,
      unavailable: true,
      message: 'Queue report service is unavailable.',
    };
  }
}

/**
 * Gets the currently signed-in user, or null if signed out or unavailable.
 * @returns {Promise<{ ok: boolean, unavailable?: boolean, user: object|null }>}
 */
export async function getCurrentUser() {
  const client = await getClient();
  if (!client) {
    return { ok: false, unavailable: true, user: null };
  }

  try {
    const { data, error } = await client.auth.getUser();
    if (error) {
      return { ok: true, user: null };
    }
    return { ok: true, user: data?.user ?? null };
  } catch {
    return { ok: false, unavailable: true, user: null };
  }
}

/**
 * Submits a crowdsourced queue report (station id, counts, and server timestamp only).
 * Never stores user location or coordinates.
 * @param {{ stationId: string, vehiclesWaiting: number, activeBays: number }} input
 * @returns {Promise<{
 *   ok: boolean,
 *   unavailable?: boolean,
 *   notSignedIn?: boolean,
 *   rateLimited?: boolean,
 *   message: string
 * }>}
 */
export async function submitQueueReport({
  stationId,
  vehiclesWaiting,
  activeBays,
}) {
  const validationError = validateQueueReport({
    stationId,
    vehiclesWaiting,
    activeBays,
  });
  if (validationError) {
    return { ok: false, message: validationError };
  }

  const client = await getClient();
  if (!client) {
    return {
      ok: false,
      unavailable: true,
      message: 'Queue report service is unavailable.',
    };
  }

  const authState = await getCurrentUser();
  if (authState.unavailable) {
    return {
      ok: false,
      unavailable: true,
      message: 'Queue report service is unavailable.',
    };
  }
  if (!authState.user) {
    return {
      ok: false,
      notSignedIn: true,
      message: 'Please sign in before submitting a queue report.',
    };
  }

  try {
    const { error } = await client.from('queue_reports').insert({
      station_id: stationId,
      vehicles_waiting: vehiclesWaiting,
      active_bays: activeBays,
    });

    if (error) {
      const msg = String(error.message ?? '').toLowerCase();
      if (
        error.code === '42501' ||
        msg.includes('row-level security') ||
        msg.includes('policy')
      ) {
        return {
          ok: false,
          rateLimited: true,
          message:
            'You already reported this station within the last 5 minutes.',
        };
      }
      return {
        ok: false,
        unavailable: true,
        message: 'Queue report service is unavailable.',
      };
    }

    return {
      ok: true,
      message: 'Thank you! Your queue report has been submitted.',
    };
  } catch {
    return {
      ok: false,
      unavailable: true,
      message: 'Queue report service is unavailable.',
    };
  }
}

/**
 * Fetches reports from the last 2 hours for a list of station IDs in one request.
 * Returns each report with its age in minutes.
 * @param {string[]} stationIds
 * @param {Date} [now=new Date()]
 * @returns {Promise<{
 *   ok: boolean,
 *   unavailable: boolean,
 *   reports: Array<object>,
 *   message?: string
 * }>}
 */
export async function fetchRecentReports(stationIds, now = new Date()) {
  if (!Array.isArray(stationIds) || stationIds.length === 0) {
    return { ok: true, unavailable: false, reports: [] };
  }

  const client = await getClient();
  if (!client) {
    return {
      ok: false,
      unavailable: true,
      reports: [],
      message: 'Queue report service is unavailable.',
    };
  }

  const nowMs = now instanceof Date ? now.getTime() : new Date(now).getTime();
  const twoHoursAgoIso = new Date(nowMs - 2 * 60 * 60 * 1000).toISOString();

  try {
    const { data, error } = await client
      .from('queue_reports')
      .select('id, station_id, vehicles_waiting, active_bays, reported_at')
      .in('station_id', stationIds)
      .gte('reported_at', twoHoursAgoIso)
      .order('reported_at', { ascending: false });

    if (error) {
      return {
        ok: false,
        unavailable: true,
        reports: [],
        message: 'Queue report service is unavailable.',
      };
    }

    const reports = (Array.isArray(data) ? data : []).map((row) => {
      const reportedMs = new Date(row.reported_at).getTime();
      const ageMinutes = Number.isFinite(reportedMs)
        ? Math.max(0, (nowMs - reportedMs) / 60000)
        : Infinity;
      return {
        id: row.id,
        stationId: row.station_id,
        vehiclesWaiting: row.vehicles_waiting,
        activeBays: row.active_bays,
        reportedAt: row.reported_at,
        ageMinutes,
      };
    });

    return { ok: true, unavailable: false, reports };
  } catch {
    return {
      ok: false,
      unavailable: true,
      reports: [],
      message: 'Queue report service is unavailable.',
    };
  }
}
