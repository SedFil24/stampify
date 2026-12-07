export const TOTP_STEP_SECONDS = 30;
export const QR_PREFIX = 'STAMPIFY1';
export const GW_QR_PREFIX = 'STAMPIFYGW';
export const WALLET_QR_PREFIX = 'STAMPIFYW';

export interface ParsedQrToken {
  format: 'pwa' | 'google_wallet' | 'wallet_signed';
  cardId: string;
  tenantId: string;
  window: number;
  signature: string;
}

export type TokenVerificationResult =
  | { valid: true; parsed: ParsedQrToken }
  | {
      valid: false;
      code: 'TOKEN_INVALID' | 'TOKEN_EXPIRED' | 'STATIC_QR_REJECTED';
      message: string;
      parsed?: ParsedQrToken;
    };

export function getCurrentWindow(nowMs: number = Date.now()): number {
  return Math.floor(nowMs / (TOTP_STEP_SECONDS * 1000));
}

export function getRemainingSeconds(nowMs: number = Date.now()): number {
  const elapsedInWindow = Math.floor(nowMs / 1000) % TOTP_STEP_SECONDS;
  return TOTP_STEP_SECONDS - elapsedInWindow;
}

function toHex(bytes: Uint8Array): string {
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < clean.length; i += 2) {
    out[i / 2] = parseInt(clean.slice(i, i + 2), 16);
  }
  return out;
}

/** Převede tajný klíč karty na hexadecimální řetězec vyžadovaný Google Wallet TOTP */
export function cardSecretToHexKey(cardSecret: string): string {
  const clean = cardSecret.trim();
  if (/^[0-9a-fA-F]{16,}$/.test(clean) && clean.length % 2 === 0) {
    return clean.toLowerCase();
  }
  return toHex(new TextEncoder().encode(clean));
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

// ============================================================================
// Pure-JS SHA-256 & SHA-1 fallback pro HTTP LAN dev (kdy crypto.subtle chybí)
// ============================================================================
const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function rotr(x: number, n: number): number {
  return (x >>> n) | (x << (32 - n));
}

function rotl(x: number, n: number): number {
  return (x << n) | (x >>> (32 - n));
}

function sha256Bytes(data: Uint8Array): Uint8Array {
  const bitLen = data.length * 8;
  const paddedLen = Math.ceil((data.length + 9) / 64) * 64;
  const buf = new Uint8Array(paddedLen);
  buf.set(data);
  buf[data.length] = 0x80;
  const view = new DataView(buf.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
  let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
  const w = new Uint32Array(64);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g; g = f; f = e; e = (d + temp1) >>> 0;
      d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
  }

  const out = new Uint8Array(32);
  const outView = new DataView(out.buffer);
  [h0, h1, h2, h3, h4, h5, h6, h7].forEach((val, idx) => outView.setUint32(idx * 4, val, false));
  return out;
}

function sha1Bytes(data: Uint8Array): Uint8Array {
  const bitLen = data.length * 8;
  const paddedLen = Math.ceil((data.length + 9) / 64) * 64;
  const buf = new Uint8Array(paddedLen);
  buf.set(data);
  buf[data.length] = 0x80;
  const view = new DataView(buf.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x67452301, h1 = 0xefcdab89, h2 = 0x98badcfe, h3 = 0x10325476, h4 = 0xc3d2e1f0;
  const w = new Uint32Array(80);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 80; i++) {
      w[i] = rotl(w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16], 1) >>> 0;
    }

    let a = h0, b = h1, c = h2, d = h3, e = h4;
    for (let i = 0; i < 80; i++) {
      let f = 0, k = 0;
      if (i < 20) { f = (b & c) | (~b & d); k = 0x5a827999; }
      else if (i < 40) { f = b ^ c ^ d; k = 0x6ed9eba1; }
      else if (i < 60) { f = (b & c) | (b & d) | (c & d); k = 0x8f1bbcdc; }
      else { f = b ^ c ^ d; k = 0xca62c1d6; }
      const temp = (rotl(a, 5) + f + e + k + w[i]) >>> 0;
      e = d; d = c; c = rotl(b, 30) >>> 0; b = a; a = temp;
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0; h4 = (h4 + e) >>> 0;
  }

  const out = new Uint8Array(20);
  const outView = new DataView(out.buffer);
  [h0, h1, h2, h3, h4].forEach((val, idx) => outView.setUint32(idx * 4, val, false));
  return out;
}

function hmacFallback(hashFn: (b: Uint8Array) => Uint8Array, keyBytes: Uint8Array, msgBytes: Uint8Array): Uint8Array {
  const blockSize = 64;
  const k = keyBytes.length > blockSize ? hashFn(keyBytes) : keyBytes;
  const oKeyPad = new Uint8Array(blockSize);
  const iKeyPad = new Uint8Array(blockSize);
  for (let i = 0; i < blockSize; i++) {
    const kb = i < k.length ? k[i] : 0;
    oKeyPad[i] = kb ^ 0x5c;
    iKeyPad[i] = kb ^ 0x36;
  }
  const inner = new Uint8Array(blockSize + msgBytes.length);
  inner.set(iKeyPad, 0);
  inner.set(msgBytes, blockSize);
  const innerHash = hashFn(inner);

  const outer = new Uint8Array(blockSize + innerHash.length);
  outer.set(oKeyPad, 0);
  outer.set(innerHash, blockSize);
  return hashFn(outer);
}

export async function signHmacHex(secret: string, message: string, length: number = 16): Promise<string> {
  const encoder = new TextEncoder();
  const keyData = encoder.encode(secret);
  const msgData = encoder.encode(message);

  const cryptoSubtle = globalThis.crypto?.subtle;
  if (cryptoSubtle) {
    const key = await cryptoSubtle.importKey(
      'raw',
      keyData,
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
    const signature = await cryptoSubtle.sign('HMAC', key, msgData);
    return toHex(new Uint8Array(signature)).slice(0, length);
  }

  // Fallback pro nezabezpečenou lokální síť (http://192.168.x.x bez HTTPS)
  return toHex(hmacFallback(sha256Bytes, keyData, msgData)).slice(0, length);
}

/** RFC 6238 TOTP_SHA1 výpočet pro ověření Google Wallet rotatingBarcode */
export async function computeTotpSha1Code(
  hexKey: string,
  counter: number,
  digits: number = 8
): Promise<string> {
  const keyBytes = hexToBytes(hexKey);
  const counterBuf = new ArrayBuffer(8);
  const view = new DataView(counterBuf);
  view.setUint32(0, Math.floor(counter / 0x100000000));
  view.setUint32(4, counter >>> 0);
  const counterBytes = new Uint8Array(counterBuf);

  let hmac: Uint8Array;
  const cryptoSubtle = globalThis.crypto?.subtle;
  if (cryptoSubtle) {
    const key = await cryptoSubtle.importKey(
      'raw',
      keyBytes.buffer as ArrayBuffer,
      { name: 'HMAC', hash: 'SHA-1' },
      false,
      ['sign']
    );
    hmac = new Uint8Array(await cryptoSubtle.sign('HMAC', key, counterBuf));
  } else {
    hmac = hmacFallback(sha1Bytes, keyBytes, counterBytes);
  }

  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);

  const otp = binary % Math.pow(10, digits);
  return otp.toString().padStart(digits, '0');
}

export async function generateDynamicQrToken(
  cardId: string,
  tenantId: string,
  cardSecret: string,
  nowMs: number = Date.now()
): Promise<{ token: string; window: number; expiresIn: number }> {
  const win = getCurrentWindow(nowMs);
  const payload = `${cardId}:${tenantId}:${win}`;
  const sig = await signHmacHex(cardSecret, payload, 16);
  return {
    token: `${QR_PREFIX}|${cardId}|${tenantId}|${win}|${sig}`,
    window: win,
    expiresIn: getRemainingSeconds(nowMs),
  };
}

export async function generateWalletQrToken(
  cardId: string,
  tenantId: string,
  cardSecret: string
): Promise<string> {
  const sig = await signHmacHex(cardSecret, `wallet:${cardId}:${tenantId}`, 24);
  return `${WALLET_QR_PREFIX}|${cardId}|${tenantId}|pass|${sig}`;
}

export function parseDynamicQrToken(raw: string): ParsedQrToken | null {
  const trimmed = raw.trim();
  const parts = trimmed.split('|');
  if (parts.length !== 5) return null;

  const [prefix, cardId, tenantId, timeStr, signature] = parts;
  if (!cardId || !tenantId || !signature) return null;

  if (prefix === QR_PREFIX) {
    const win = Number(timeStr);
    if (!Number.isInteger(win)) return null;
    return { format: 'pwa', cardId, tenantId, window: win, signature };
  }

  if (prefix === GW_QR_PREFIX) {
    const tsMillis = Number(timeStr);
    if (!Number.isFinite(tsMillis) || tsMillis <= 0) return null;
    const win = Math.floor(tsMillis / (TOTP_STEP_SECONDS * 1000));
    return { format: 'google_wallet', cardId, tenantId, window: win, signature };
  }

  if (prefix === WALLET_QR_PREFIX && timeStr === 'pass') {
    return { format: 'wallet_signed', cardId, tenantId, window: getCurrentWindow(), signature };
  }

  return null;
}

export async function verifyDynamicQrToken(
  raw: string,
  cardSecret: string,
  nowMs: number = Date.now(),
  allowedSkewWindows: number = 1
): Promise<TokenVerificationResult> {
  const trimmed = raw.trim();
  const parsed = parseDynamicQrToken(trimmed);
  if (!parsed) {
    if (/^[a-zA-Z0-9_-]{4,48}$/.test(trimmed)) {
      return {
        valid: false,
        code: 'STATIC_QR_REJECTED',
        message: 'Statický QR kód nebo ID karty není z bezpečnostních důvodů povoleno. Požádejte zákazníka o dynamický QR kód.',
      };
    }
    return {
      valid: false,
      code: 'TOKEN_INVALID',
      message: 'Neplatný formát QR tokenu.',
    };
  }

  const currentWindow = getCurrentWindow(nowMs);
  if (Math.abs(currentWindow - parsed.window) > allowedSkewWindows) {
    return {
      valid: false,
      code: 'TOKEN_EXPIRED',
      message: 'Platnost QR kódu vypršela (screenshot nebo starší než 30 s). Požádejte zákazníka o čerstvý kód.',
      parsed,
    };
  }

  if (parsed.format === 'wallet_signed') {
    const expectedWalletSig = await signHmacHex(cardSecret, `wallet:${parsed.cardId}:${parsed.tenantId}`, 24);
    if (!timingSafeEqual(expectedWalletSig, parsed.signature)) {
      return {
        valid: false,
        code: 'TOKEN_INVALID',
        message: 'Neplatný podpis Wallet karty.',
        parsed,
      };
    }
    return { valid: true, parsed };
  }

  if (parsed.format === 'google_wallet') {
    const hexKey = cardSecretToHexKey(cardSecret);
    const expectedOtp = await computeTotpSha1Code(hexKey, parsed.window, 8);
    if (!timingSafeEqual(expectedOtp, parsed.signature)) {
      return {
        valid: false,
        code: 'TOKEN_INVALID',
        message: 'Neplatný TOTP podpis Google Wallet QR kódu.',
        parsed,
      };
    }
    return { valid: true, parsed };
  }

  const expected = await signHmacHex(cardSecret, `${parsed.cardId}:${parsed.tenantId}:${parsed.window}`, 16);
  if (!timingSafeEqual(expected, parsed.signature)) {
    return {
      valid: false,
      code: 'TOKEN_INVALID',
      message: 'Neplatný kryptografický podpis QR kódu.',
      parsed,
    };
  }

  return { valid: true, parsed };
}
