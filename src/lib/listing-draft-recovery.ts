// Files are structured-cloned by IndexedDB. The draft in sessionStorage holds
// the key, so recovery is scoped to the originating tab, account and market.
const EXPIRY = 7 * 86400000;

type Recovery<Media> = { expiresAt: number; media: Media; encoding?: 1 };

// Store file bytes and metadata explicitly rather than relying on browser-specific
// IndexedDB File cloning behavior. Existing records remain readable.
async function encodeMedia(value: unknown): Promise<unknown> {
  if (value instanceof File) {
    return { __draftFile: true, bytes: await value.arrayBuffer(), name: value.name, type: value.type, lastModified: value.lastModified };
  }
  if (Array.isArray(value)) return Promise.all(value.map(encodeMedia));
  if (value && typeof value === "object") {
    return Object.fromEntries(await Promise.all(Object.entries(value).map(async ([key, item]) => [key, await encodeMedia(item)])));
  }
  return value;
}

function decodeMedia(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(decodeMedia);
  if (value && typeof value === "object") {
    const item = value as Record<string, unknown>;
    if (item.__draftFile === true && item.bytes instanceof ArrayBuffer && typeof item.name === "string") {
      return new File([item.bytes], item.name, { type: String(item.type ?? ""), lastModified: Number(item.lastModified) });
    }
    return Object.fromEntries(Object.entries(item).map(([key, child]) => [key, decodeMedia(child)]));
  }
  return value;
}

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
    request.onblocked = () => reject(new Error("Draft recovery database is blocked"));
  });
  try {
    return await new Promise<Result>((resolve, reject) => {
      const transaction = db.transaction("drafts", mode);
      const request = operation(transaction.objectStore("drafts"));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error ?? new Error("Draft recovery transaction aborted"));
      transaction.onerror = () => reject(transaction.error ?? request.error ?? new Error("Draft recovery transaction failed"));
    });
  } finally {
    db.close();
  }
}

export async function saveListingRecovery<Media>(draftKey: string, media: Media) {
  // Use secure random bytes on browsers without randomUUID support.
  const nonce = typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, "0")).join("");
  const key = `${draftKey}:${nonce}`;
  const encoded = await encodeMedia(media);
  const now = Date.now();
  await withRecoveryStore("readwrite", (store) => {
    const expired = store.index("expiresAt").openCursor(IDBKeyRange.upperBound(now));
    expired.onsuccess = () => {
      const cursor = expired.result;
      if (!cursor) return;
      cursor.delete();
      cursor.continue();
    };
    return store.add({ expiresAt: now + EXPIRY, media: encoded, encoding: 1 }, key);
  });
  return key;
}

export async function readListingRecovery<Media>(key: string): Promise<Media | undefined> {
  const record: Recovery<Media> | undefined = await withRecoveryStore("readonly", (store) => store.get(key));
  if (record && record.expiresAt > Date.now()) return record.encoding === 1 ? decodeMedia(record.media) as Media : record.media;
}

export async function removeListingRecovery(key: string) {
  await withRecoveryStore("readwrite", (store) => store.delete(key));
}
