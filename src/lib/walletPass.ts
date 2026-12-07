import crypto from 'node:crypto';
import https from 'node:https';
import zlib from 'node:zlib';

export interface WalletPassInput {
  cardId: string;
  customerName: string;
  points: number;
  tenantId: string;
  tenantName: string;
  brandColor: string;
  stampsRequired: number;
  rewardName: string;
  address?: string | null;
  logoUrl?: string | null;
  origin?: string;
  cardSecret?: string;
  qrPayload: string;
}

export function hexToRgbString(hex: string): string {
  const cleaned = hex.replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return 'rgb(234, 88, 12)';
  }
  const r = parseInt(cleaned.slice(0, 2), 16);
  const g = parseInt(cleaned.slice(2, 4), 16);
  const b = parseInt(cleaned.slice(4, 6), 16);
  return `rgb(${r}, ${g}, ${b})`;
}

export function buildApplePassJson(input: WalletPassInput) {
  return {
    formatVersion: 1,
    passTypeIdentifier: process.env.APPLE_PASS_TYPE_ID || 'pass.cz.stampify.loyalty',
    teamIdentifier: process.env.APPLE_TEAM_ID || 'TEAMID0000',
    serialNumber: `stampify-${input.tenantId}-${input.cardId}`,
    organizationName: input.tenantName,
    description: `Věrnostní karta ${input.tenantName}`,
    logoText: input.tenantName,
    foregroundColor: 'rgb(255, 255, 255)',
    backgroundColor: hexToRgbString(input.brandColor),
    labelColor: 'rgb(255, 237, 213)',
    storeCard: {
      headerFields: [
        {
          key: 'stamps',
          label: 'RAZÍTKA',
          value: `${input.points} / ${input.stampsRequired}`,
        },
      ],
      primaryFields: [
        {
          key: 'reward',
          label: 'ODMĚNA',
          value: input.points >= input.stampsRequired ? `K DISPOZICI: ${input.rewardName}` : input.rewardName,
        },
      ],
      secondaryFields: [
        {
          key: 'holder',
          label: 'DRŽITEL KARTY',
          value: input.customerName || 'Věrný zákazník',
        },
        {
          key: 'card_id',
          label: 'ID KARTY',
          value: input.cardId,
        },
      ],
      backFields: [
        {
          key: 'location',
          label: 'Provozovna',
          value: `${input.tenantName}${input.address ? ` — ${input.address}` : ''}`,
        },
        {
          key: 'security',
          label: 'Zabezpečení',
          value: 'Pro načtení bodů na kase použijte dynamický 30s QR kód v aplikaci.',
        },
      ],
    },
    barcode: {
      message: input.qrPayload,
      format: 'PKBarcodeFormatQR',
      messageEncoding: 'iso-8859-1',
      altText: `Karta #${input.cardId}`,
    },
    barcodes: [
      {
        message: input.qrPayload,
        format: 'PKBarcodeFormatQR',
        messageEncoding: 'iso-8859-1',
        altText: `Karta #${input.cardId}`,
      },
    ],
  };
}

export function buildAppleManifest(files: Record<string, Buffer>): Record<string, string> {
  const manifest: Record<string, string> = {};
  for (const [filename, buf] of Object.entries(files)) {
    manifest[filename] = crypto.createHash('sha1').update(buf).digest('hex');
  }
  return manifest;
}

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      const mask = -(crc & 1);
      crc = (crc >>> 1) ^ (0xedb88320 & mask);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/** Minimální čistý ZIP builder pro .pkpass bez externích knihoven */
export function createZipBuffer(entries: Array<{ name: string; data: Buffer }>): Buffer {
  const localChunks: Buffer[] = [];
  const centralChunks: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const compressed = zlib.deflateRawSync(entry.data);
    const crc = crc32(entry.data);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 6);
    localHeader.writeUInt16LE(8, 8); // deflate
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(entry.data.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localChunks.push(localHeader, nameBuf, compressed);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0, 8);
    centralHeader.writeUInt16LE(8, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(compressed.length, 20);
    centralHeader.writeUInt32LE(entry.data.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralChunks.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + compressed.length;
  }

  const centralDir = Buffer.concat(centralChunks);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localChunks, centralDir, eocd]);
}

function formatStampBar(points: number, stampsRequired: number): string {
  const total = Math.max(1, stampsRequired);
  return `${points} z ${total}`;
}

function buildLoyaltyPointsPayload(points: number, stampsRequired: number, rewardName: string) {
  const remaining = Math.max(0, stampsRequired - points);
  return {
    loyaltyPoints: {
      label: `Razítka · ${rewardName}`,
      balance: {
        string: formatStampBar(points, stampsRequired),
      },
    },
    secondaryLoyaltyPoints: {
      label: 'Stav odměny',
      balance: {
        string: remaining === 0 ? '🎁 Připraveno k uplatnění!' : `Zbývá ${remaining} razítek`,
      },
    },
  };
}

export function buildGoogleWalletClaims(input: WalletPassInput, issuerId: string, serviceEmail: string) {
  const safeTenant = input.tenantId.replace(/[^a-zA-Z0-9_]/g, '_');
  const classId = `${issuerId}.stampify_${safeTenant}`;
  const objectId = `${issuerId}.stampify_${safeTenant}_${input.cardId}`;
  const envBase = process.env.NEXT_PUBLIC_BASE_URL?.replace(/\/$/, '');
  const hasHttpsBase = Boolean(envBase && /^https:\/\//i.test(envBase));
  const origins = Array.from(
    new Set([input.origin, envBase].filter((u): u is string => Boolean(u)))
  );

  // Vlastní dynamicky generované PNG logo a hero banner s razítky (vyžadují veřejnou HTTPS URL)
  const candidateLogo =
    input.logoUrl && /^https:\/\//i.test(input.logoUrl)
      ? input.logoUrl
      : hasHttpsBase
      ? `${envBase}/api/wallet/logo/${encodeURIComponent(input.tenantId)}?v=3`
      : 'https://www.gstatic.com/images/branding/product/2x/wallet_64dp.png';

  const heroBannerUri = hasHttpsBase
    ? `${envBase}/api/wallet/hero/${encodeURIComponent(input.cardId)}?pts=${input.points}&max=${input.stampsRequired}&v=${Math.floor(Date.now() / 1000)}`
    : null;

  const pointsFields = buildLoyaltyPointsPayload(input.points, input.stampsRequired, input.rewardName);
  const walletHmac = crypto
    .createHmac('sha256', input.cardSecret || input.cardId)
    .update(`wallet:${input.cardId}:${input.tenantId}`)
    .digest('hex')
    .slice(0, 24);
  const signedWalletBarcode = `STAMPIFYW|${input.cardId}|${input.tenantId}|pass|${walletHmac}`;

  const loyaltyClass: Record<string, unknown> = {
    id: classId,
    issuerName: 'Stampify',
    programName: input.tenantName,
    accountIdLabel: 'ID karty',
    accountNameLabel: 'Člen klubu',
    programLogo: {
      sourceUri: { uri: candidateLogo },
      contentDescription: {
        defaultValue: {
          language: 'cs',
          value: `Logo ${input.tenantName}`,
        },
      },
    },
    hexBackgroundColor: input.brandColor || '#141418',
    reviewStatus: 'UNDER_REVIEW',
  };

  const loyaltyObject: Record<string, unknown> = {
    id: objectId,
    classId,
    state: 'ACTIVE',
    accountId: input.cardId,
    accountName: input.customerName || 'Věrný zákazník',
    ...pointsFields,
    barcode: {
      type: 'QR_CODE',
      value: signedWalletBarcode,
      alternateText: `#${input.cardId} • ${input.customerName || 'Člen'}`,
    },
    textModulesData: [
      {
        id: 'reward_rule',
        header: 'Odměna za věrnost',
        body: `Nasbírejte ${input.stampsRequired} razítek a získejte: ${input.rewardName}.`,
      },
      {
        id: 'security_note',
        header: 'Platforma Stampify',
        body: 'Digitální věrnostní karta chráněná kryptografickým podpisem a limitem skenů.',
      },
    ],
  };

  if (heroBannerUri) {
    loyaltyObject.heroImage = {
      sourceUri: { uri: heroBannerUri },
      contentDescription: {
        defaultValue: {
          language: 'cs',
          value: `Stav razítek: ${input.points} z ${input.stampsRequired}`,
        },
      },
    };
  }

  return {
    iss: serviceEmail,
    aud: 'google',
    typ: 'savetowallet',
    iat: Math.floor(Date.now() / 1000),
    origins: origins.length > 0 ? origins : ['http://localhost:3000'],
    payload: {
      loyaltyClasses: [loyaltyClass],
      loyaltyObjects: [loyaltyObject],
    },
  };
}

export function signRs256Jwt(payload: object, privateKeyPem: string): string {
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signingInput = `${header}.${body}`;
  const signature = crypto
    .sign('RSA-SHA256', Buffer.from(signingInput), privateKeyPem.replace(/\\n/g, '\n'))
    .toString('base64url');
  return `${signingInput}.${signature}`;
}

function httpsRequestIpv4(
  urlStr: string,
  options: { method: string; headers?: Record<string, string>; body?: string }
): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const url = new URL(urlStr);
    const req = https.request(
      {
        hostname: url.hostname,
        path: `${url.pathname}${url.search}`,
        method: options.method,
        headers: options.headers,
        family: 4,
        timeout: 6000,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => {
          resolve({
            status: res.statusCode || 500,
            body: Buffer.concat(chunks).toString('utf8'),
          });
        });
      }
    );
    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy(new Error('Google Wallet API timeout'));
    });
    if (options.body) req.write(options.body);
    req.end();
  });
}

async function getGoogleWalletAccessToken(serviceEmail: string, privateKeyPem: string): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const assertion = signRs256Jwt(
    {
      iss: serviceEmail,
      scope: 'https://www.googleapis.com/auth/wallet_object.issuer',
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
    },
    privateKeyPem
  );

  const formBody = new URLSearchParams({
    grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
    assertion,
  }).toString();

  const res = await httpsRequestIpv4('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Content-Length': String(Buffer.byteLength(formBody)),
    },
    body: formBody,
  });

  if (res.status < 200 || res.status >= 300) {
    throw new Error(`Google OAuth2 failed: HTTP ${res.status} ${res.body}`);
  }
  const data = JSON.parse(res.body) as { access_token?: string };
  if (!data.access_token) {
    throw new Error('Missing access_token in Google OAuth2 response');
  }
  return data.access_token;
}

/** Zajistí existenci LoyaltyClass & LoyaltyObject v Google Wallet REST API před vrácením saveUrl */
export async function ensureGoogleWalletPassObjects(
  claims: ReturnType<typeof buildGoogleWalletClaims>
): Promise<void> {
  const serviceEmail = process.env.GOOGLE_WALLET_SERVICE_ACCOUNT_EMAIL;
  const privateKey = process.env.GOOGLE_WALLET_PRIVATE_KEY;
  if (!serviceEmail || !privateKey) return;

  const accessToken = await getGoogleWalletAccessToken(serviceEmail, privateKey);
  const authHeaders = (jsonBody: string) => ({
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
    'Content-Length': String(Buffer.byteLength(jsonBody)),
  });

  const loyaltyClass = claims.payload.loyaltyClasses[0] as Record<string, unknown> & { id: string };
  const classCheck = await httpsRequestIpv4(
    `https://walletobjects.googleapis.com/walletobjects/v1/loyaltyClass/${encodeURIComponent(loyaltyClass.id)}`,
    { method: 'GET', headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (classCheck.status === 404) {
    const body = JSON.stringify(loyaltyClass);
    const createdClass = await httpsRequestIpv4('https://walletobjects.googleapis.com/walletobjects/v1/loyaltyClass', {
      method: 'POST',
      headers: authHeaders(body),
      body,
    });
    if (createdClass.status >= 300) {
      throw new Error(`LoyaltyClass POST failed (${createdClass.status}): ${createdClass.body}`);
    }
  } else if (classCheck.status === 200) {
    const patchBody = JSON.stringify({
      issuerName: loyaltyClass.issuerName,
      programName: loyaltyClass.programName,
      accountIdLabel: loyaltyClass.accountIdLabel,
      accountNameLabel: loyaltyClass.accountNameLabel,
      programLogo: loyaltyClass.programLogo,
      hexBackgroundColor: loyaltyClass.hexBackgroundColor,
      reviewStatus: 'UNDER_REVIEW',
    });
    const patchedClass = await httpsRequestIpv4(
      `https://walletobjects.googleapis.com/walletobjects/v1/loyaltyClass/${encodeURIComponent(loyaltyClass.id)}`,
      {
        method: 'PATCH',
        headers: authHeaders(patchBody),
        body: patchBody,
      }
    );
    if (patchedClass.status >= 300) {
      throw new Error(`LoyaltyClass PATCH failed (${patchedClass.status}): ${patchedClass.body}`);
    }
  } else {
    throw new Error(`LoyaltyClass GET failed (${classCheck.status}): ${classCheck.body}`);
  }

  const loyaltyObject = claims.payload.loyaltyObjects[0] as Record<string, unknown> & { id: string };
  const objCheck = await httpsRequestIpv4(
    `https://walletobjects.googleapis.com/walletobjects/v1/loyaltyObject/${encodeURIComponent(loyaltyObject.id)}`,
    { method: 'GET', headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (objCheck.status === 404) {
    const body = JSON.stringify(loyaltyObject);
    const createdObj = await httpsRequestIpv4('https://walletobjects.googleapis.com/walletobjects/v1/loyaltyObject', {
      method: 'POST',
      headers: authHeaders(body),
      body,
    });
    if (createdObj.status >= 300) {
      throw new Error(`LoyaltyObject POST failed (${createdObj.status}): ${createdObj.body}`);
    }
  } else if (objCheck.status === 200) {
    const patchPayload: Record<string, unknown> = {
      accountName: loyaltyObject.accountName,
      loyaltyPoints: loyaltyObject.loyaltyPoints,
      secondaryLoyaltyPoints: loyaltyObject.secondaryLoyaltyPoints,
      textModulesData: loyaltyObject.textModulesData,
      barcode: loyaltyObject.barcode,
      rotatingBarcode: null,
    };
    if (loyaltyObject.heroImage) {
      patchPayload.heroImage = loyaltyObject.heroImage;
    }
    const body = JSON.stringify(patchPayload);
    const patchedObj = await httpsRequestIpv4(
      `https://walletobjects.googleapis.com/walletobjects/v1/loyaltyObject/${encodeURIComponent(loyaltyObject.id)}`,
      {
        method: 'PATCH',
        headers: authHeaders(body),
        body,
      }
    );
    if (patchedObj.status >= 300) {
      throw new Error(`LoyaltyObject PATCH failed (${patchedObj.status}): ${patchedObj.body}`);
    }
  } else {
    throw new Error(`LoyaltyObject GET failed (${objCheck.status}): ${objCheck.body}`);
  }
}

/** Synchronizuje nový počet razítek do uložené karty v Google Wallet (best-effort) */
export async function syncGoogleWalletLoyaltyObject(params: {
  cardId: string;
  tenantId: string;
  points: number;
  stampsRequired: number;
  rewardName: string;
}): Promise<void> {
  const issuerId = process.env.GOOGLE_WALLET_ISSUER_ID;
  const serviceEmail = process.env.GOOGLE_WALLET_SERVICE_ACCOUNT_EMAIL;
  const privateKey = process.env.GOOGLE_WALLET_PRIVATE_KEY;
  if (!issuerId || !serviceEmail || !privateKey) return;

  const safeTenant = params.tenantId.replace(/[^a-zA-Z0-9_]/g, '_');
  const objectId = `${issuerId}.stampify_${safeTenant}_${params.cardId}`;
  const accessToken = await getGoogleWalletAccessToken(serviceEmail, privateKey);
  const envBase = process.env.NEXT_PUBLIC_BASE_URL?.replace(/\/$/, '');
  const hasHttpsBase = Boolean(envBase && /^https:\/\//i.test(envBase));
  const syncPayload: Record<string, unknown> = {
    ...buildLoyaltyPointsPayload(params.points, params.stampsRequired, params.rewardName),
  };
  if (hasHttpsBase) {
    syncPayload.heroImage = {
      sourceUri: {
        uri: `${envBase}/api/wallet/hero/${encodeURIComponent(params.cardId)}?pts=${params.points}&max=${params.stampsRequired}&v=${Math.floor(Date.now() / 1000)}`,
      },
      contentDescription: {
        defaultValue: {
          language: 'cs',
          value: `Stav razítek: ${params.points} z ${params.stampsRequired}`,
        },
      },
    };
  }
  const body = JSON.stringify(syncPayload);

  await httpsRequestIpv4(
    `https://walletobjects.googleapis.com/walletobjects/v1/loyaltyObject/${encodeURIComponent(objectId)}`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
        'Content-Length': String(Buffer.byteLength(body)),
      },
      body,
    }
  );
}
