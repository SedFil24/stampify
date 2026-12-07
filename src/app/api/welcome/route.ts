import { NextResponse } from 'next/server';
import nodemailer from 'nodemailer';
import { supabase } from '@/lib/supabase';
import { normalizeShowcaseTenant } from '@/lib/tenantBranding';

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'smtp.seznam.cz',
  port: Number(process.env.SMTP_PORT) || 465,
  secure: process.env.SMTP_SECURE !== 'false',
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

export async function POST(request: Request) {
  try {
    const { email, tenantId } = await request.json();

    if (!email) {
      return NextResponse.json({ error: 'Není zadán e-mail' }, { status: 400 });
    }

    let resolvedTenantId: string = tenantId || 'default-kebab';
    if (!tenantId) {
      const { data: card } = await supabase
        .from('cards')
        .select('tenant_id')
        .or(`email.eq.${email},customer_email.eq.${email}`)
        .limit(1)
        .maybeSingle();
      if (card?.tenant_id) resolvedTenantId = card.tenant_id;
    }

    const { data: rawTenant } = await supabase
      .from('tenants')
      .select('*')
      .eq('id', resolvedTenantId)
      .maybeSingle();

    const tenant = normalizeShowcaseTenant(rawTenant);
    const tenantName = tenant.name || 'Stampify';
    const contactEmail = process.env.SMTP_FROM_EMAIL || 'info@stampify.cz';
    const contactLine = [tenant.phone ? `Tel: ${tenant.phone}` : null, `E-mail: ${contactEmail}`]
      .filter(Boolean)
      .join(' | ');

    const mailOptions = {
      from: `"${process.env.SMTP_FROM_NAME || 'Stampify'}" <${process.env.SMTP_FROM_EMAIL || process.env.SMTP_USER}>`,
      to: email,
      subject: `Vítejte ve věrnostním programu ${tenantName}!`,
      html: `
        <div style="font-family: Arial, sans-serif; padding: 20px; color: #333; max-width: 600px; margin: 0 auto;">
          <h1 style="color: #ea580c;">Vítejte v našem klubu!</h1>
          <p>Moc děkujeme za registraci do věrnostního programu <strong>${tenantName}</strong>.</p>
          <p>Připomínáme: <strong>Nasbírejte ${tenant.stamps_required} razítek a získáte: ${tenant.reward_name} 🎁</strong></p>
          <br />
          <p>Vaše věrnostní karta je nyní bezpečně spojena s tímto e-mailem a body se vám neztratí ani při ztrátě mobilu. Svou kartu vždy najdete pod stejným unikátním odkazem nebo po vyhledání vašeho ID v naší aplikaci.</p>
          <br />
          <p>Těšíme se na vaši další návštěvu!</p>
          <p><em>Tým ${tenantName}</em></p>
          <hr style="margin-top: 32px; border: none; border-top: 1px solid #eee;" />
          <div style="margin-top: 16px; font-size: 13px; color: #888; text-align: center; line-height: 1.6;">
            <p style="margin: 0; font-weight: bold; color: #555;">${tenantName}</p>
            ${tenant.address ? `<p style="margin: 0;">${tenant.address}</p>` : ''}
            <p style="margin: 0;">${contactLine}</p>
          </div>
        </div>
      `,
    };

    await transporter.sendMail(mailOptions);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Chyba při odesílání e-mailu přes Nodemailer:', error);
    return NextResponse.json({ error: 'Chyba při zpracování požadavku' }, { status: 500 });
  }
}
