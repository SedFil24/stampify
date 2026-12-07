import { ImageResponse } from 'next/og';
import { supabase } from '@/lib/supabase';
import { normalizeShowcaseTenant } from '@/lib/tenantBranding';

export async function GET(
  request: Request,
  context: { params: Promise<{ tenantId: string }> }
) {
  const { tenantId } = await context.params;
  const { searchParams } = new URL(request.url);

  const { data: rawTenant } = await supabase
    .from('tenants')
    .select('*')
    .eq('id', tenantId)
    .single();

  const tenant = normalizeShowcaseTenant(rawTenant);
  const bg = searchParams.get('color') || tenant.brand_color || '#141418';
  const name = searchParams.get('name') || tenant.name || 'Stampify';
  const letter = name.trim().slice(0, 1).toUpperCase() || 'S';

  return new ImageResponse(
    (
      <div
        style={{
          width: '660px',
          height: '660px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: `linear-gradient(135deg, ${bg} 0%, #09090b 100%)`,
          position: 'relative',
        }}
      >
        {/* Vnější zlatooranžový prstenec */}
        <div
          style={{
            width: '540px',
            height: '540px',
            borderRadius: '270px',
            border: '14px solid rgba(251, 146, 60, 0.85)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'rgba(255, 255, 255, 0.04)',
            boxShadow: '0 24px 60px rgba(0,0,0,0.5)',
          }}
        >
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <div
              style={{
                display: 'flex',
                fontSize: '250px',
                fontWeight: 900,
                color: '#ffffff',
                lineHeight: 1,
                letterSpacing: '-8px',
              }}
            >
              {letter}
            </div>
            <div
              style={{
                display: 'flex',
                marginTop: '12px',
                padding: '8px 26px',
                borderRadius: '999px',
                background: '#f97316',
                color: '#ffffff',
                fontSize: '34px',
                fontWeight: 800,
                letterSpacing: '4px',
              }}
            >
              STAMPIFY
            </div>
          </div>
        </div>
      </div>
    ),
    {
      width: 660,
      height: 660,
    }
  );
}
