import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { generateDynamicQrToken } from '@/lib/totp';
import { buildAppleManifest, buildApplePassJson, createZipBuffer } from '@/lib/walletPass';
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

    const passObject = buildApplePassJson({
      cardId: card.id,
      customerName: card.customer_name || 'Zákazník',
      points: card.points || 0,
      tenantId: tenantInfo.id,
      tenantName: tenantInfo.name,
      brandColor: tenantInfo.brand_color,
      stampsRequired: tenantInfo.stamps_required,
      rewardName: tenantInfo.reward_name,
      address: tenantInfo.address,
      qrPayload: dynamicQr.token,
    });

    const passJsonBuffer = Buffer.from(JSON.stringify(passObject, null, 2), 'utf8');
    const iconPath = path.join(process.cwd(), 'public', 'icon-512x512.png');
    const iconBuffer = fs.existsSync(iconPath)
      ? fs.readFileSync(iconPath)
      : Buffer.from('');

    const filesForManifest: Record<string, Buffer> = {
      'pass.json': passJsonBuffer,
    };
    if (iconBuffer.length > 0) {
      filesForManifest['icon.png'] = iconBuffer;
      filesForManifest['icon@2x.png'] = iconBuffer;
      filesForManifest['logo.png'] = iconBuffer;
    }

    const manifestObj = buildAppleManifest(filesForManifest);
    const manifestBuffer = Buffer.from(JSON.stringify(manifestObj, null, 2), 'utf8');

    const certPem = process.env.APPLE_PASS_CERT_PEM;
    const keyPem = process.env.APPLE_PASS_KEY_PEM;
    const wwdrPem = process.env.APPLE_WWDR_CERT_PEM;

    if (!previewMode && certPem && keyPem && wwdrPem) {
      // Podepsání manifest.json pomocí PKCS#7 / CMS přes OpenSSL a vrácení plnohodnotného .pkpass ZIPu
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pkpass-'));
      try {
        const certFile = path.join(tmpDir, 'cert.pem');
        const keyFile = path.join(tmpDir, 'key.pem');
        const wwdrFile = path.join(tmpDir, 'wwdr.pem');
        const manifestFile = path.join(tmpDir, 'manifest.json');
        const sigFile = path.join(tmpDir, 'signature');

        fs.writeFileSync(certFile, certPem.replace(/\\n/g, '\n'));
        fs.writeFileSync(keyFile, keyPem.replace(/\\n/g, '\n'));
        fs.writeFileSync(wwdrFile, wwdrPem.replace(/\\n/g, '\n'));
        fs.writeFileSync(manifestFile, manifestBuffer);

        execFileSync('openssl', [
          'smime',
          '-binary',
          '-sign',
          '-certfile',
          wwdrFile,
          '-signer',
          certFile,
          '-inkey',
          keyFile,
          '-in',
          manifestFile,
          '-out',
          sigFile,
          '-outform',
          'DER',
        ]);

        const signatureBuffer = fs.readFileSync(sigFile);
        const zipBuffer = createZipBuffer([
          ...Object.entries(filesForManifest).map(([name, data]) => ({ name, data })),
          { name: 'manifest.json', data: manifestBuffer },
          { name: 'signature', data: signatureBuffer },
        ]);

        return new NextResponse(new Uint8Array(zipBuffer), {
          status: 200,
          headers: {
            'Content-Type': 'application/vnd.apple.pkpass',
            'Content-Disposition': `attachment; filename="stampify-${card.id}.pkpass"`,
            'Cache-Control': 'no-store',
          },
        });
      } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      }
    }

    return NextResponse.json(
      {
        status: 'APPLE_CERTIFICATES_NOT_CONFIGURED',
        message:
          'Návrh Apple Wallet (.pkpass) je připraven z dat Supabase. Pro stažení podepsaného .pkpass přidejte do .env.local certifikáty Apple Developer Pass Type ID.',
        requiredEnv: [
          'APPLE_PASS_TYPE_ID',
          'APPLE_TEAM_ID',
          'APPLE_PASS_CERT_PEM',
          'APPLE_PASS_KEY_PEM',
          'APPLE_WWDR_CERT_PEM',
        ],
        passJson: passObject,
        manifestJson: manifestObj,
      },
      { status: previewMode ? 200 : 501 }
    );
  } catch (err) {
    console.error('Apple Wallet route error:', err);
    return NextResponse.json({ error: 'Chyba při generování Apple Wallet passu.' }, { status: 500 });
  }
}
