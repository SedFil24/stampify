import { NextResponse } from 'next/server';
import nodemailer from 'nodemailer';
import { supabase } from '@/lib/supabase';
import { normalizeShowcaseTenant, type ShowcaseTenant } from '@/lib/tenantBranding';

function getVocative(name: string): string {
  if (!name) return '';
  
  // Rozdělíme na slova, budeme skloňovat jen křestní (první) slovo
  const parts = name.trim().split(' ');
  const firstName = parts[0];
  
  if (firstName.endsWith('a')) {
    // Adéla -> Adélo, Monika -> Moniko
    parts[0] = firstName.slice(0, -1) + 'o';
  } else if (firstName.endsWith('as') || firstName.endsWith('es')) {
    // Ponecháme beze změny (Lukas, Thomas apod.)
  } else if (firstName.match(/[bcdďfghjklmnňpqrřsštťvwxzž]$/i)) {
    // Velmi zjednodušené pravidlo pro souhlásky: Petr -> Petře/Petru, ale pro jednoduchost zatím ponecháme původní tvar
    // nebo bychom mohli plošně přidávat 'e', ale vznikly by nesmysly jako "Michale" (správně), ale "Marek" -> "Mareke" (špatně, má být Marku).
    // Takže raději ponecháme původní, nebo jen velmi specifické.
  }
  
  return parts.join(' ');
}

export async function POST(request: Request) {
  try {
    const { subject, message, targetEmails } = await request.json();

    if (!subject || !message) {
      return NextResponse.json({ error: 'Chybí předmět nebo zpráva' }, { status: 400 });
    }

    let query = supabase
      .from('cards')
      .select('id, email, customer_name, tenant_id')
      .not('email', 'is', null)
      .eq('newsletter_consent', true);

    if (targetEmails && Array.isArray(targetEmails) && targetEmails.length > 0) {
      query = query.in('email', targetEmails);
    }

    const { data: customers, error } = await query;

    if (error) {
      console.error('Detail chyby DB:', error);
      return NextResponse.json({ error: `Chyba při načítání dat z databáze: ${error.message || JSON.stringify(error)}` }, { status: 500 });
    }

    if (!customers || customers.length === 0) {
      return NextResponse.json({ error: 'Nenalezeni žádní zákazníci s e-mailem' }, { status: 404 });
    }

    if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
      throw new Error('Chybí přihlašovací údaje (SMTP_USER nebo SMTP_PASS) v proměnných prostředí.');
    }

    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST || 'smtp.seznam.cz',
      port: Number(process.env.SMTP_PORT) || 465,
      secure: process.env.SMTP_SECURE !== 'false',
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });

    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000';
    const contactEmail = process.env.SMTP_FROM_EMAIL || 'info@stampify.cz';

    const { data: tenantsData } = await supabase.from('tenants').select('*');
    const tenantMap = new Map<string, ShowcaseTenant>();
    for (const t of tenantsData || []) {
      tenantMap.set(t.id, normalizeShowcaseTenant(t));
    }

    let sentCount = 0;
    const sentEmails: string[] = [];

    for (const customer of customers) {
      if (!customer.email) continue;

      const tenant = normalizeShowcaseTenant(tenantMap.get(customer.tenant_id || 'default-kebab'));
      const tenantName = tenant.name || 'Stampify';
      const contactLine = [tenant.phone ? `Tel: ${tenant.phone}` : null, `E-mail: ${contactEmail}`]
        .filter(Boolean)
        .join(' | ');

      const greeting = customer.customer_name ? `Dobrý den ${getVocative(customer.customer_name)},` : 'Dobrý den,';
      const cardLink = `${baseUrl}/${customer.id}`;

      const mailOptions = {
        from: `"${process.env.SMTP_FROM_NAME || 'Stampify'}" <${process.env.SMTP_FROM_EMAIL || process.env.SMTP_USER}>`,
        to: customer.email,
        subject: subject,
        text: `${greeting}\n\n${message}\n\nTvoje věrnostní karta: ${cardLink}\n\nS pozdravem,\n${tenantName}\n\n---\n${tenantName}${tenant.address ? `\n${tenant.address}` : ''}\n${contactLine}\n\nTento e-mail jste obdrželi, protože jste členem našeho věrnostního programu a souhlasili jste s odběrem novinek.\nPro odhlášení z odběru navštivte svou věrnostní kartu: ${cardLink}?action=unsubscribe`,
        html: `
          <div style="font-family: sans-serif; max-w: 600px; margin: 0 auto; padding: 20px; color: #333;">
            <h2 style="color: #ea580c;">${greeting}</h2>
            <p style="white-space: pre-wrap; font-size: 16px; line-height: 1.5;">${message}</p>
            <div style="margin-top: 30px; text-align: center;">
              <a href="${cardLink}" style="background-color: #ea580c; color: white; padding: 14px 28px; text-decoration: none; border-radius: 12px; font-weight: bold; font-size: 16px; display: inline-block;">
                Otevřít mojí věrnostní kartu
              </a>
            </div>
            <hr style="margin-top: 40px; border: none; border-top: 1px solid #eee;" />
            <div style="margin-top: 20px; font-size: 13px; color: #888; text-align: center; line-height: 1.6;">
              <p style="margin: 0; font-weight: bold; color: #555;">${tenantName}</p>
              ${tenant.address ? `<p style="margin: 0;">${tenant.address}</p>` : ''}
              <p style="margin: 0;">${contactLine}</p>
              <p style="margin-top: 15px; font-size: 11px;">
                Tento e-mail jste obdrželi, protože jste členem našeho věrnostního programu a souhlasili jste s odběrem novinek.<br/>
                Pokud si již nepřejete dostávat tyto e-maily, můžete se <a href="${cardLink}?action=unsubscribe" style="color: #ea580c; text-decoration: underline;">odhlásit z odběru zde</a>.
              </p>
            </div>
          </div>
        `,
      };

      try {
        await transporter.sendMail(mailOptions);
        sentCount++;
        sentEmails.push(customer.email);
      } catch (mailErr) {
        console.error(`Chyba při odesílání na ${customer.email}:`, mailErr);
      }
    }

    return NextResponse.json({ success: true, sentCount, recipients: sentEmails });
  } catch (err: unknown) {
    console.error('Newsletter error:', err);
    const message = err instanceof Error ? err.message : 'Neznámá chyba';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
