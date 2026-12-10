import { getSetting, setSetting } from './settings';
import { getDeviceId } from './device';
import { FREE_DAILY_LIMIT, consumeOne, remainingToday, todayState, type FreeDayState } from './freePlan';

const UNLIMITED_EMAILS = ['kubra.bozkurt96@gmail.com'];

/** How long a meeting that used a free transcription may keep calling the transcribe endpoints. */
const MEETING_ALLOWANCE_MS = 3 * 60 * 60 * 1000;

export interface LicenseStatus {
  type: 'free' | 'limit' | 'licensed';
  usedToday?: number;
  dailyLimit?: number;
  remainingToday?: number;
}

function isLicensed(): boolean {
  if (getSetting('license_key')) return true;
  const accountEmail = getSetting('account_email');
  return !!accountEmail && UNLIMITED_EMAILS.includes(accountEmail.toLowerCase());
}

function readFreeState(): FreeDayState {
  return todayState({ day: getSetting('free_day') ?? '', used: Number(getSetting('free_used') ?? 0) }, new Date());
}

export function getLicenseStatus(): LicenseStatus {
  if (isLicensed()) return { type: 'licensed' };
  const state = readFreeState();
  const remaining = remainingToday(state, FREE_DAILY_LIMIT);
  return {
    type: remaining > 0 ? 'free' : 'limit',
    usedToday: state.used,
    dailyLimit: FREE_DAILY_LIMIT,
    remainingToday: remaining,
  };
}

let meetingAllowanceUntil = 0;

/**
 * Called once per meeting, when a recording is stopped and about to be transcribed.
 * Free plan: uses one of today's transcriptions, or refuses when none are left.
 */
export function startMeetingTranscription(): { ok: boolean; status: LicenseStatus } {
  if (isLicensed()) return { ok: true, status: { type: 'licensed' } };
  const result = consumeOne(readFreeState(), new Date(), FREE_DAILY_LIMIT);
  if (result.ok) {
    setSetting('free_day', result.state.day);
    setSetting('free_used', String(result.state.used));
    meetingAllowanceUntil = Date.now() + MEETING_ALLOWANCE_MS;
  }
  return { ok: result.ok, status: getLicenseStatus() };
}

/**
 * Guard for the transcribe IPC handlers. Free users may transcribe while they still have a
 * transcription left today (live chunks during a recording) or during the meeting that used one.
 */
export function assertCanTranscribe(): void {
  if (isLicensed()) return;
  if (Date.now() < meetingAllowanceUntil) return;
  if (remainingToday(readFreeState(), FREE_DAILY_LIMIT) > 0) return;
  throw new Error('FREE_DAILY_LIMIT');
}

export async function activateLicense(key: string): Promise<{ success: boolean; error?: string }> {
  const trimmed = key.trim().toLowerCase();
  if (UNLIMITED_EMAILS.includes(trimmed)) {
    setSetting('account_email', trimmed);
    return { success: true };
  }

  try {
    const deviceId = getDeviceId();
    const res = await fetch('https://velnot-backend.onrender.com/api/license/activate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ license_key: key, device_id: deviceId }),
    });

    const data = await res.json() as {
      success?: boolean;
      error?: string;
      plan?: string;
      expires_at?: number | null;
    };

    if (data.success) {
      setSetting('license_key', key);
      if (data.plan) setSetting('license_plan', data.plan);
      return { success: true };
    }

    return { success: false, error: data.error ?? 'Geçersiz lisans anahtarı.' };
  } catch (e: any) {
    return { success: false, error: 'Bağlantı hatası: ' + (e?.message ?? '') };
  }
}
