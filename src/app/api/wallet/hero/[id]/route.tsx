import { ImageResponse } from 'next/og';
import { supabase } from '@/lib/supabase';
import { normalizeShowcaseTenant } from '@/lib/tenantBranding';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { searchParams } = new URL(request.url);

  const { data: card } = await supabase
    .from('cards')
    .select('id, customer_name, points, tenant_id')
    .eq('id', id)
    .single();

  const { data: rawTenant } = await supabase
    .from('tenants')
    .select('*')
    .eq('id', card?.tenant_id || 'default-kebab')
    .single();

  const tenant = normalizeShowcaseTenant(rawTenant);

  const points = searchParams.has('pts')
    ? Number(searchParams.get('pts'))
    : card?.points ?? 2;
  const total = Math.min(
    12,
    Math.max(1, searchParams.has('max') ? Number(searchParams.get('max')) : tenant.stamps_required || 10)
  );
  const accent = '#f97316';
  const cols = total <= 6 ? total : Math.ceil(total / 2);
  const row1 = Array.from({ length: cols }, (_, i) => i);
  const row2 = total > cols ? Array.from({ length: total - cols }, (_, i) => i + cols) : [];

  return new ImageResponse(
    (
      <div
        style={{
          width: '1032px',
          height: '336px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '28px 44px',
          background: 'linear-gradient(135deg, #18181b 0%, #09090b 55%, #271306 100%)',
          color: '#ffffff',
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        {/* Dekorativní záře */}
        <div
          style={{
            position: 'absolute',
            right: '-80px',
            top: '-90px',
            width: '320px',
            height: '320px',
            borderRadius: '160px',
            background: 'rgba(249, 115, 22, 0.22)',
            display: 'flex',
          }}
        />

        {/* Horní hlavička */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            width: '100%',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div
              style={{
                display: 'flex',
                padding: '6px 16px',
                borderRadius: '999px',
                background: 'rgba(249, 115, 22, 0.2)',
                border: '2px solid rgba(249, 115, 22, 0.6)',
                color: '#fdba74',
                fontSize: '20px',
                fontWeight: 800,
                letterSpacing: '2px',
              }}
            >
              VĚRNOSTNÍ KARTA
            </div>
            <div style={{ display: 'flex', fontSize: '22px', color: '#d4d4d8', fontWeight: 600 }}>
              {tenant.reward_name}
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              padding: '6px 20px',
              borderRadius: '999px',
              background: 'rgba(255,255,255,0.1)',
              fontSize: '24px',
              fontWeight: 800,
              color: '#ffffff',
            }}
          >
            {`${points} / ${total} RAZÍTEK`}
          </div>
        </div>

        {/* Vizuální razítka */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '16px',
            alignItems: 'center',
            justifyContent: 'center',
            width: '100%',
            marginTop: '6px',
            marginBottom: '4px',
          }}
        >
          {[row1, ...(row2.length > 0 ? [row2] : [])].map((row, rIdx) => (
            <div
              key={rIdx}
              style={{
                display: 'flex',
                gap: '22px',
                justifyContent: 'center',
                width: '100%',
              }}
            >
              {row.map((idx) => {
                const filled = idx < points;
                const isLast = idx === total - 1;
                return (
                  <div
                    key={idx}
                    style={{
                      width: row2.length > 0 ? '88px' : '112px',
                      height: row2.length > 0 ? '88px' : '112px',
                      borderRadius: '999px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      background: filled
                        ? `linear-gradient(135deg, ${accent} 0%, #f59e0b 100%)`
                        : 'rgba(255, 255, 255, 0.06)',
                      border: filled
                        ? '3px solid #fed7aa'
                        : isLast
                        ? '3px dashed rgba(251, 146, 60, 0.65)'
                        : '2px solid rgba(255, 255, 255, 0.18)',
                      boxShadow: filled ? '0 8px 24px rgba(249, 115, 22, 0.45)' : 'none',
                      color: filled ? '#ffffff' : isLast ? '#fb923c' : 'rgba(255,255,255,0.38)',
                      fontSize: '28px',
                      fontWeight: 800,
                    }}
                  >
                    {filled ? (
                      <svg width="42" height="42" viewBox="0 0 24 24" fill="none">
                        <path
                          d="M20 6L9 17L4 12"
                          stroke="#ffffff"
                          strokeWidth="3.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    ) : isLast ? (
                      <svg width="36" height="36" viewBox="0 0 24 24" fill="#fb923c">
                        <path d="M12 2L15.09 8.26L22 9.27L17 14.14L18.18 21.02L12 17.77L5.82 21.02L7 14.14L2 9.27L8.91 8.26L12 2Z" />
                      </svg>
                    ) : (
                      String(idx + 1)
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    ),
    {
      width: 1032,
      height: 336,
    }
  );
}
