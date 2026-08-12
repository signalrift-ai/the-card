/**
 * Thin IndexedDB layer. The whole ledger lives as one document in `kv` (it stays
 * small — a few hundred KB even after years) while receipt photos go in their own
 * store as Blobs so they never bloat the document we read and write on every edit.
 */

const DB_NAME = 'the-card';
const DB_VERSION = 1;
const KV = 'kv';
const RECEIPTS = 'receipts';
const DOC_KEY = 'app-data';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(KV)) db.createObjectStore(KV);
      if (!db.objectStoreNames.contains(RECEIPTS)) db.createObjectStore(RECEIPTS);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('Database upgrade blocked by another open tab.'));
  });
  return dbPromise;
}

function run<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(store, mode);
        const req = fn(tx.objectStore(store));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
        tx.onabort = () => reject(tx.error);
      }),
  );
}

export function loadDoc<T>(): Promise<T | undefined> {
  return run<T | undefined>(KV, 'readonly', (s) => s.get(DOC_KEY) as IDBRequest<T | undefined>);
}

export function saveDoc<T>(value: T): Promise<void> {
  return run<IDBValidKey>(KV, 'readwrite', (s) => s.put(value, DOC_KEY)).then(() => undefined);
}

export function putReceipt(id: string, blob: Blob): Promise<void> {
  return run<IDBValidKey>(RECEIPTS, 'readwrite', (s) => s.put(blob, id)).then(() => undefined);
}

export function getReceipt(id: string): Promise<Blob | undefined> {
  return run<Blob | undefined>(RECEIPTS, 'readonly', (s) => s.get(id) as IDBRequest<Blob | undefined>);
}

export function deleteReceipt(id: string): Promise<void> {
  return run<undefined>(RECEIPTS, 'readwrite', (s) => s.delete(id)).then(() => undefined);
}

export function allReceiptIds(): Promise<string[]> {
  return run<IDBValidKey[]>(RECEIPTS, 'readonly', (s) => s.getAllKeys()).then((keys) => keys.map(String));
}

/** Ask the browser not to evict our data when storage runs low. */
export async function requestPersistence(): Promise<boolean> {
  if (!navigator.storage?.persist) return false;
  if (await navigator.storage.persisted()) return true;
  try {
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

export async function storageEstimate(): Promise<{ usage: number; quota: number } | null> {
  if (!navigator.storage?.estimate) return null;
  const { usage = 0, quota = 0 } = await navigator.storage.estimate();
  return { usage, quota };
}
