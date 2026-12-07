import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { getOfflineSigningKeyForStaff, getStaffSessionFromCookies } from '@/lib/staffSession';
import { parseDynamicQrToken, verifyDynamicQrToken } from '@/lib/totp';
import { syncGoogleWalletLoyaltyObject } from '@/lib/walletPass';

function extractClientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0].trim();
  }
  return request.headers.get('x-real-ip') || 'local-pos';
}

function mapPgError(message: string, code?: string) {
  if (code === 'P0002' || message.includes('RATE_LIMIT_EXCEEDED')) {
    return NextResponse.json(
      {
        code: 'RATE_LIMIT_EXCEEDED',
        error: 'Překročen bezpečnostní limit: maximálně 2 razítka pro jednoho zákazníka v rozmezí 60 minut.',
      },
      { status: 429 }
    );
  }
  if (code === '23505' || message.includes('idx_scan_logs_replay_guard')) {
    return NextResponse.json(
      {
        code: 'REPLAY_DETECTED',
        error: 'Tento 30sekundový QR kód už byl naskenován. Počkejte na obnovení nového kódu.',
      },
      { status: 409 }
    );
  }
  if (code === 'P0003' || message.includes('CUSTOMER_BANNED')) {
    return NextResponse.json(
      {
        code: 'CUSTOMER_BANNED',
        error: 'Účet tohoto zákazníka je zablokován.',
      },
      { status: 403 }
    );
  }
  if (code === 'P0004' || message.includes('TENANT_MISMATCH')) {
    return NextResponse.json(
      {
        code: 'TENANT_MISMATCH',
        error: 'Tato věrnostní karta patří k jinému podniku.',
      },
      { status: 403 }
    );
  }
  if (code === 'P0006' || message.includes('INSUFFICIENT_STAMPS')) {
    return NextResponse.json(
      {
        code: 'INSUFFICIENT_STAMPS',
        error: 'Zákazník zatím nemá dostatek razítek pro uplatnění odměny.',
      },
      { status: 400 }
    );
  }
  return NextResponse.json(
    { code: 'SCAN_FAILED', error: message || 'Chyba při zpracování skenu.' },
    { status: 400 }
  );
}

export async function POST(request: Request) {
  try {
    const session = await getStaffSessionFromCookies();
    if (!session) {
      return NextResponse.json(
        { code: 'UNAUTHORIZED', error: 'Neautorizovaný přístup k pokladně. Přihlaste se 4místným PINem.' },
        { status: 401 }
      );
    }

    const body = await request.json();
    const actionType: 'STAMP' | 'REDEEM' | 'OVER_STAMP' = body.actionType || 'STAMP';
    const offlineQueued = Boolean(body.offlineQueued);
    const scannedAtIso: string | undefined = body.scannedAt;
    const offlineSignature: string | undefined = body.offlineSignature;
    const clientIp = extractClientIp(request);

    let cardId: string = body.cardId || '';
    let tokenWindow: number | null = null;

    if (actionType === 'STAMP' || actionType === 'OVER_STAMP') {
      const qrToken: string = body.qrToken || '';
      if (!qrToken) {
        return NextResponse.json(
          { code: 'TOKEN_INVALID', error: 'Chybí dynamický QR token zákazníka.' },
          { status: 400 }
        );
      }

      const parsed = parseDynamicQrToken(qrToken);
      if (!parsed) {
        const isLegacyId = /^[a-zA-Z0-9_-]{4,48}$/.test(qrToken.trim());
        return NextResponse.json(
          {
            code: isLegacyId ? 'STATIC_QR_REJECTED' : 'TOKEN_INVALID',
            error: isLegacyId
              ? 'Statický QR kód nebo ruční ID není pro připsání razítka povoleno. Naskenujte živý 30s QR kód zákazníka.'
              : 'Neplatný formát QR kódu.',
          },
          { status: 400 }
        );
      }

      cardId = parsed.cardId;
      tokenWindow = parsed.window;

      if (parsed.tenantId !== session.tenantId) {
        return NextResponse.json(
          {
            code: 'TENANT_MISMATCH',
            error: `Tato karta patří jinému podniku (${parsed.tenantId}), než na jakém jste přihlášeni.`,
          },
          { status: 403 }
        );
      }

      // Načteme card_secret ze Supabase pro ověření HMAC podpisu TOTP tokenu
      const { data: card, error: cardErr } = await supabase
        .from('cards')
        .select('id, tenant_id, card_secret, is_banned')
        .eq('id', cardId)
        .single();

      if (cardErr || !card) {
        return NextResponse.json(
          { code: 'CARD_NOT_FOUND', error: 'Zákaznická karta nebyla v databázi nalezena.' },
          { status: 404 }
        );
      }

      if (card.is_banned) {
        return NextResponse.json(
          { code: 'CUSTOMER_BANNED', error: 'Účet zákazníka je pozastaven.' },
          { status: 403 }
        );
      }

      // Ověření kryptografického podpisu offline fronty, pokud šlo o offline synchronizaci
      let verificationTimestampMs = Date.now();
      let skewWindows = 1;
      if (offlineQueued) {
        if (!scannedAtIso || !offlineSignature) {
          return NextResponse.json(
            { code: 'OFFLINE_SIGNATURE_INVALID', error: 'Offline záznamu chybí časové razítko nebo kryptografický podpis.' },
            { status: 400 }
          );
        }
        const signingKey = getOfflineSigningKeyForStaff(session.staffId, session.tenantId);
        const expectedOfflineSig = crypto
          .createHmac('sha256', signingKey)
          .update(`${cardId}:${session.tenantId}:${session.staffId}:${actionType}:${scannedAtIso}`)
          .digest('hex')
          .slice(0, 32);

        if (expectedOfflineSig !== offlineSignature) {
          return NextResponse.json(
            { code: 'OFFLINE_SIGNATURE_INVALID', error: 'Neplatný kryptografický podpis offline záznamu.' },
            { status: 403 }
          );
        }
        verificationTimestampMs = new Date(scannedAtIso).getTime();
        skewWindows = 2;
      }

      const verifyRes = await verifyDynamicQrToken(
        qrToken,
        card.card_secret,
        verificationTimestampMs,
        skewWindows
      );

      if (!verifyRes.valid) {
        return NextResponse.json(
          { code: verifyRes.code, error: verifyRes.message },
          { status: verifyRes.code === 'TOKEN_EXPIRED' ? 401 : 400 }
        );
      }
    } else if (actionType === 'REDEEM') {
      if (!cardId) {
        return NextResponse.json(
          { code: 'CARD_NOT_FOUND', error: 'Chybí ID karty pro uplatnění odměny.' },
          { status: 400 }
        );
      }
    }

    const { data: rpcResult, error: rpcError } = await supabase.rpc('process_loyalty_scan', {
      p_zakaznik_id: cardId,
      p_obsluha_id: session.staffId,
      p_podnik_id: session.tenantId,
      p_action_type: actionType,
      p_token_window: actionType === 'STAMP' ? tokenWindow : null,
      p_location_ip: clientIp,
      p_offline_queued: offlineQueued,
      p_offline_signature: offlineSignature || null,
      p_scanned_at: scannedAtIso || new Date().toISOString(),
    });

    if (rpcError) {
      return mapPgError(rpcError.message, rpcError.code);
    }

    // Best-effort synchronizace aktualizovaných razítek do Google Wallet
    if (rpcResult && typeof rpcResult === 'object') {
      const resultObj = rpcResult as {
        new_points?: number;
        stamps_required?: number;
        reward_name?: string;
      };
      syncGoogleWalletLoyaltyObject({
        cardId,
        tenantId: session.tenantId,
        points: resultObj.new_points ?? 0,
        stampsRequired: resultObj.stamps_required ?? session.stampsRequired,
        rewardName: resultObj.reward_name ?? session.rewardName,
      }).catch(() => {});
    }

    return NextResponse.json(rpcResult);
  } catch (err) {
    console.error('Scan API error:', err);
    return NextResponse.json({ code: 'SERVER_ERROR', error: 'Interní chyba serveru při skenování.' }, { status: 500 });
  }
}
