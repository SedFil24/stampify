import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { generateDynamicQrToken } from '@/lib/totp';
import { buildGoogleWalletClaims, ensureGoogleWalletPassObjects, signRs256Jwt } from '@/lib/walletPass';
import { normalizeShowcaseTenant } from '@/lib/tenantBranding';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const { searchParams } = new URL(request.url);
    const previewMode = searchParams.get('preview') === '1';

    const { data: card, error } = await supabase
      .from('cards')
      .select('id, customer_name, points, tenant_id, card_secret')
      .eq('id', id)
      .single();

    if (error || !card) {
      return NextResponse.json({ error: 'Karta nebyla nalezena.' }, { status: 404 });
    }

    const { data: tenant } = await supabase
      .from('tenants')
      .select('*')
      .eq('id', card.tenant_id || 'default-kebab')
      .single();

    const tenantInfo = normalizeShowcaseTenant(tenant);

    const dynamicQr = await generateDynamicQrToken(
      card.id,
      tenantInfo.id,
      card.card_secret || card.id
    );

    const issuerId = process.env.GOOGLE_WALLET_ISSUER_ID || '3388000000000000000';
    const serviceEmail =
      process.env.GOOGLE_WALLET_SERVICE_ACCOUNT_EMAIL ||
      'wallet-issuer@stampify-demo.iam.gserviceaccount.com';
    const privateKey = process.env.GOOGLE_WALLET_PRIVATE_KEY;

    const claims = buildGoogleWalletClaims(
      {
        cardId: card.id,
        customerName: card.customer_name || 'Zákazník',
        points: card.points || 0,
        tenantId: tenantInfo.id,
        tenantName: tenantInfo.name,
        brandColor: tenantInfo.brand_color,
        stampsRequired: tenantInfo.stamps_required,
        rewardName: tenantInfo.reward_name,
        address: tenantInfo.address,
        logoUrl: tenantInfo.logo_url,
        origin: new URL(request.url).origin,
        cardSecret: card.card_secret || card.id,
        qrPayload: dynamicQr.token,
      },
      issuerId,
      serviceEmail
    );

    if (!previewMode && process.env.GOOGLE_WALLET_ISSUER_ID && process.env.GOOGLE_WALLET_SERVICE_ACCOUNT_EMAIL && privateKey) {
      let preSynced = false;
      try {
        await ensureGoogleWalletPassObjects(claims);
        preSynced = true;
      } catch (syncErr) {
        console.warn('Google Wallet REST pre-sync warning:', syncErr);
      }

      const objectId = (claims.payload.loyaltyObjects[0] as { id: string }).id;
      const jwtPayload = preSynced
        ? {
            iss: claims.iss,
            aud: claims.aud,
            typ: claims.typ,
            iat: claims.iat,
            origins: claims.origins,
            payload: {
              loyaltyObjects: [{ id: objectId }],
            },
          }
        : claims;
      const jwt = signRs256Jwt(jwtPayload, privateKey);
      return NextResponse.json({
        saveUrl: `https://pay.google.com/gp/v/save/${jwt}`,
        jwt,
      });
    }

    return NextResponse.json(
      {
        status: 'GOOGLE_WALLET_NOT_CONFIGURED',
        message:
          'Google Wallet LoyaltyObject payload je připraven z dat Supabase. Pro ostrý podpis RS256 nastavte Google Wallet Issuer a Service Account klíče v .env.local.',
        requiredEnv: [
          'GOOGLE_WALLET_ISSUER_ID',
          'GOOGLE_WALLET_SERVICE_ACCOUNT_EMAIL',
          'GOOGLE_WALLET_PRIVATE_KEY',
        ],
        previewSaveUrlTemplate: 'https://pay.google.com/gp/v/save/<SIGNED_RS256_JWT>',
        claims,
      },
      { status: previewMode ? 200 : 501 }
    );
  } catch (err) {
    console.error('Google Wallet route error:', err);
    return NextResponse.json({ error: 'Chyba při generování Google Wallet passu.' }, { status: 500 });
  }
}
