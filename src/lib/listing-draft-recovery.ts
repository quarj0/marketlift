// Files are structured-cloned by IndexedDB. The draft in sessionStorage holds
// the key, so recovery is scoped to the originating tab, account and market.
const EXPIRY = 7 * 86400000;

type Recovery<Media> = { expiresAt: number; media: Media };

async function withRecoveryStore<Result>(
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<Result>,
): Promise<Result> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("marketlift-listing-recovery", 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("drafts").createIndex("expiresAt", "expiresAt");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise<Result>((resolve, reject) => {
      const transaction = db.transaction("drafts", mode);
      const request = operation(transaction.objectStore("drafts"));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

export async function saveListingRecovery<Media>(draftKey: string, media: Media) {
  const key = `${draftKey}:${crypto.randomUUID()}`;
  const now = Date.now();
  await withRecoveryStore("readwrite", (store) => {
    const expired = store.index("expiresAt").openCursor(IDBKeyRange.upperBound(now));
    expired.onsuccess = () => {
      const cursor = expired.result;
      if (!cursor) return;
      cursor.delete();
      cursor.continue();
    };
    return store.add({ expiresAt: now + EXPIRY, media }, key);
  });
  return key;
}

export async function readListingRecovery<Media>(key: string): Promise<Media | undefined> {
  const record: Recovery<Media> | undefined = await withRecoveryStore("readonly", (store) => store.get(key));
  if (record && record.expiresAt > Date.now()) return record.media;
}

export async function removeListingRecovery(key: string) {
  await withRecoveryStore("readwrite", (store) => store.delete(key));
}
