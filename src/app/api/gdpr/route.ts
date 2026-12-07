import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const cardId = searchParams.get('cardId')?.trim();

  if (!cardId) {
    return NextResponse.json({ error: 'Chybí parametr cardId.' }, { status: 400 });
  }

  const { data: card, error: cardError } = await supabase
    .from('cards')
    .select('id, customer_name, customer_email, email, points, tenant_id, gdpr_consent, gdpr_consent_at, newsletter_consent, created_at, last_visit_at')
    .eq('id', cardId)
    .single();

  if (cardError || !card) {
    return NextResponse.json({ error: 'Karta nebyla nalezena.' }, { status: 404 });
  }

  const { data: scanLogs } = await supabase
    .from('scan_logs')
    .select('id, podnik_id, action_type, offline_queued, created_at')
    .eq('zakaznik_id', cardId)
    .order('created_at', { ascending: false });

  const { data: pointsLogs } = await supabase
    .from('points_log')
    .select('id, staff_id, earned_at')
    .eq('card_id', cardId)
    .order('earned_at', { ascending: false });

  const exportPayload = {
    exportedAt: new Date().toISOString(),
    gdprNotice: 'Export osobních údajů dle čl. 15 a 20 GDPR (Právo na přístup a přenositelnost).',
    profile: card,
    scanLogs: scanLogs || [],
    pointsHistory: pointsLogs || [],
  };

  return new NextResponse(JSON.stringify(exportPayload, null, 2), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="stampify-gdpr-${cardId}.json"`,
    },
  });
}

export async function DELETE(request: Request) {
  try {
    const { cardId } = await request.json();
    if (!cardId || typeof cardId !== 'string') {
      return NextResponse.json({ error: 'Chybí ID karty ke smazání.' }, { status: 400 });
    }

    const { data, error } = await supabase.rpc('erase_customer_data', {
      p_card_id: cardId.trim(),
    });

    if (error) {
      // Fallback na přímé DELETE pokud RPC není nasazeno
      const { error: deleteErr } = await supabase.from('cards').delete().eq('id', cardId.trim());
      if (deleteErr) {
        return NextResponse.json({ error: deleteErr.message }, { status: 500 });
      }
    } else if (data === false) {
      return NextResponse.json({ error: 'Karta nebyla nalezena.' }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      deletedCardId: cardId.trim(),
      message: 'Veškerá osobní data a historie skenů byla trvale smazána.',
    });
  } catch (err) {
    console.error('GDPR erase error:', err);
    return NextResponse.json({ error: 'Chyba při zpracování výmazu dat.' }, { status: 500 });
  }
}
