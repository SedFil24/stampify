import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import {
  STAFF_COOKIE_NAME,
  getOfflineSigningKeyForStaff,
  getStaffSessionFromCookies,
  signStaffSessionToken,
} from '@/lib/staffSession';

export async function GET() {
  const session = await getStaffSessionFromCookies();
  if (!session) {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }
  return NextResponse.json({
    authenticated: true,
    staff: session,
    offlineSigningKey: getOfflineSigningKeyForStaff(session.staffId, session.tenantId),
  });
}

export async function POST(request: Request) {
  try {
    const { tenantId = 'default-kebab', pin } = await request.json();

    if (!pin || !/^\d{4}$/.test(String(pin))) {
      return NextResponse.json(
        { error: 'Zadejte platný 4místný číselný PIN.' },
        { status: 400 }
      );
    }

    const { data, error } = await supabase.rpc('verify_staff_pin', {
      p_tenant_id: tenantId,
      p_pin: String(pin),
    });

    if (error) {
      console.error('verify_staff_pin RPC error:', error);
      // Fallback pouze pokud migrace ještě nebyla spuštěna a jde o výchozí provoz
      const fallbackPin = process.env.NEXT_PUBLIC_STAFF_PIN || '1234';
      if (tenantId === 'default-kebab' && String(pin) === fallbackPin) {
        const fallbackSession = {
          staffId: '00000000-0000-0000-0000-000000000001',
          staffName: 'Pokladna (Fallback)',
          staffRole: 'staff',
          tenantId: 'default-kebab',
          tenantName: 'Stampify Demo',
          brandColor: '#ea580c',
          stampsRequired: 10,
          rewardName: 'Odměna zdarma',
        };
        const token = signStaffSessionToken(fallbackSession);
        const res = NextResponse.json({
          authenticated: true,
          staff: fallbackSession,
          offlineSigningKey: getOfflineSigningKeyForStaff(fallbackSession.staffId, fallbackSession.tenantId),
          schemaWarning: 'Spusťte supabase-migration.sql v Supabase SQL Editoru pro plnou podporu RBAC.',
        });
        res.cookies.set(STAFF_COOKIE_NAME, token, {
          httpOnly: true,
          sameSite: 'lax',
          path: '/',
          maxAge: 60 * 60 * 14,
        });
        return res;
      }

      return NextResponse.json(
        { error: 'Chyba ověření PINu v databázi. Zkontrolujte migraci supabase-migration.sql.' },
        { status: 500 }
      );
    }

    const row = Array.isArray(data) ? data[0] : data;
    if (!row) {
      return NextResponse.json(
        { error: 'Nesprávný 4místný PIN pro zvolený provoz.' },
        { status: 401 }
      );
    }

    const staff = {
      staffId: row.staff_id as string,
      staffName: row.staff_name as string,
      staffRole: row.staff_role as string,
      tenantId: row.tenant_id as string,
      tenantName: row.tenant_name as string,
      brandColor: row.brand_color as string,
      stampsRequired: Number(row.stamps_required) || 10,
      rewardName: row.reward_name as string,
    };

    const token = signStaffSessionToken(staff);
    const res = NextResponse.json({
      authenticated: true,
      staff,
      offlineSigningKey: getOfflineSigningKeyForStaff(staff.staffId, staff.tenantId),
    });

    res.cookies.set(STAFF_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 14,
    });

    return res;
  } catch (err) {
    console.error('Staff auth error:', err);
    return NextResponse.json({ error: 'Neplatný požadavek.' }, { status: 400 });
  }
}

export async function DELETE() {
  const res = NextResponse.json({ authenticated: false });
  res.cookies.delete(STAFF_COOKIE_NAME);
  return res;
}
