import { signHmacHex } from './totp';

const DB_NAME = 'stampify-offline-v1';
const DB_VERSION = 1;
const STORE_QUEUE = 'scan_queue';
const STORE_CARDS = 'customer_cards';

export interface OfflineScanRecord {
  id: string;
  qrToken: string;
  cardId: string;
  tenantId: string;
  staffId: string;
  staffName: string;
  actionType: 'STAMP' | 'REDEEM' | 'OVER_STAMP';
  scannedAt: string; // ISO timestamp
  offlineSignature: string;
}

export interface CachedCustomerCard {
  id: string;
  customer_name: string;
  tenant_id: string;
  points: number;
  card_secret: string;
  email?: string | null;
  customer_email?: string | null;
  newsletter_consent?: boolean;
  gdpr_consent?: boolean;
  is_banned?: boolean;
  tenant?: {
    id: string;
    name: string;
    logo_url?: string | null;
    brand_color: string;
    stamps_required: number;
    reward_name: string;
    address?: string | null;
    phone?: string | null;
  };
  cachedAt: number;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB není v tomto prohlížeči podporována.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_QUEUE)) {
        db.createObjectStore(STORE_QUEUE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_CARDS)) {
        db.createObjectStore(STORE_CARDS, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function signOfflineQueuePayload(
  staffKey: string,
  payload: { cardId: string; tenantId: string; staffId: string; actionType: string; scannedAt: string }
): Promise<string> {
  return signHmacHex(
    staffKey,
    `${payload.cardId}:${payload.tenantId}:${payload.staffId}:${payload.actionType}:${payload.scannedAt}`,
    32
  );
}

function safeUuid(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export async function enqueueOfflineScan(
  record: Omit<OfflineScanRecord, 'id' | 'offlineSignature'>,
  staffSigningKey: string
): Promise<OfflineScanRecord> {
  const id = safeUuid();
  const offlineSignature = await signOfflineQueuePayload(staffSigningKey, {
    cardId: record.cardId,
    tenantId: record.tenantId,
    staffId: record.staffId,
    actionType: record.actionType,
    scannedAt: record.scannedAt,
  });

  const fullRecord: OfflineScanRecord = { ...record, id, offlineSignature };
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_QUEUE, 'readwrite');
    tx.objectStore(STORE_QUEUE).put(fullRecord);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
  return fullRecord;
}

export async function getPendingOfflineScans(): Promise<OfflineScanRecord[]> {
  if (typeof indexedDB === 'undefined') return [];
  const db = await openDatabase();
  const items = await new Promise<OfflineScanRecord[]>((resolve, reject) => {
    const tx = db.transaction(STORE_QUEUE, 'readonly');
    const req = tx.objectStore(STORE_QUEUE).getAll();
    req.onsuccess = () => resolve((req.result as OfflineScanRecord[]) || []);
    req.onerror = () => reject(req.error);
  });
  db.close();
  return items.toSorted((a, b) => new Date(a.scannedAt).getTime() - new Date(b.scannedAt).getTime());
}

export async function removePendingOfflineScan(id: string): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_QUEUE, 'readwrite');
    tx.objectStore(STORE_QUEUE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function cacheCustomerCardOffline(card: CachedCustomerCard): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_CARDS, 'readwrite');
    tx.objectStore(STORE_CARDS).put({ ...card, cachedAt: Date.now() });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function getCachedCustomerCard(cardId: string): Promise<CachedCustomerCard | null> {
  if (typeof indexedDB === 'undefined') return null;
  const db = await openDatabase();
  const result = await new Promise<CachedCustomerCard | null>((resolve, reject) => {
    const tx = db.transaction(STORE_CARDS, 'readonly');
    const req = tx.objectStore(STORE_CARDS).get(cardId);
    req.onsuccess = () => resolve((req.result as CachedCustomerCard) ?? null);
    req.onerror = () => reject(req.error);
  });
  db.close();
  return result;
}
