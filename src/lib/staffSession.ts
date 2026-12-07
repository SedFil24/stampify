import crypto from 'node:crypto';
import { cookies } from 'next/headers';

export const STAFF_COOKIE_NAME = 'stampify_staff_session';

export interface StaffSession {
  staffId: string;
  staffName: string;
  staffRole: string;
  tenantId: string;
  tenantName: string;
  brandColor: string;
  stampsRequired: number;
  rewardName: string;
  exp: number;
}

function getServerSecret(): string {
  return (
    process.env.STAMPIFY_SESSION_SECRET ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    'stampify-dev-session-secret'
  );
}

export function getOfflineSigningKeyForStaff(staffId: string, tenantId: string): string {
  return crypto
    .createHmac('sha256', getServerSecret())
    .update(`offline:${staffId}:${tenantId}`)
    .digest('hex');
}

export function signStaffSessionToken(session: Omit<StaffSession, 'exp'>, ttlSeconds = 60 * 60 * 14): string {
  const payload: StaffSession = {
    ...session,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getServerSecret()).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyStaffSessionToken(token: string): StaffSession | null {
  try {
    const [encoded, sig] = token.split('.');
    if (!encoded || !sig) return null;
    const expectedSig = crypto
      .createHmac('sha256', getServerSecret())
      .update(encoded)
      .digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as StaffSession;
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function getStaffSessionFromCookies(): Promise<StaffSession | null> {
  const store = await cookies();
  const raw = store.get(STAFF_COOKIE_NAME)?.value;
  if (!raw) return null;
  return verifyStaffSessionToken(raw);
}
