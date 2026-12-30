import apiClient from '../api/apiClient';

const DB_NAME = 'bfab_home_gallery_cache';
const DB_VERSION = 1;
const STORE_METADATA = 'metadata';
const STORE_IMAGES = 'images';
const MAX_CONCURRENT_DOWNLOADS = 3;

const memoryObjectUrls = new Map(); // url -> { objectUrl, versionKey }
const inFlightFetches = new Map(); // cacheRequestKey -> Promise<string>

let dbPromise = null;
let activeDownloads = 0;
const downloadQueue = [];

function openCacheDb() {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  if (dbPromise) {
    return dbPromise;
  }

  dbPromise = new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = (event) => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains(STORE_METADATA)) {
          db.createObjectStore(STORE_METADATA, { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains(STORE_IMAGES)) {
          db.createObjectStore(STORE_IMAGES, { keyPath: 'url' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

  return dbPromise;
}

function idbGet(storeName, key) {
  return openCacheDb().then((db) => {
    if (!db) return null;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(storeName, 'readonly');
        const store = tx.objectStore(storeName);
        const req = store.get(key);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  });
}

function idbPut(storeName, value) {
  return openCacheDb().then((db) => {
    if (!db) return;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(storeName, 'readwrite');
        tx.objectStore(storeName).put(value);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  });
}

function idbDelete(storeName, key) {
  return openCacheDb().then((db) => {
    if (!db) return;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(storeName, 'readwrite');
        tx.objectStore(storeName).delete(key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  });
}

function idbGetAllKeys(storeName) {
  return openCacheDb().then((db) => {
    if (!db) return [];
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(storeName, 'readonly');
        const req = tx.objectStore(storeName).getAllKeys();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });
  });
}

function enqueueDownload(task) {
  return new Promise((resolve, reject) => {
    downloadQueue.push({ task, resolve, reject });
    drainDownloadQueue();
  });
}

function drainDownloadQueue() {
  while (activeDownloads < MAX_CONCURRENT_DOWNLOADS && downloadQueue.length > 0) {
    const { task, resolve, reject } = downloadQueue.shift();
    activeDownloads += 1;
    Promise.resolve()
      .then(task)
      .then(resolve, reject)
      .finally(() => {
        activeDownloads -= 1;
        drainDownloadQueue();
      });
  }
}

export function buildPhotoVersionKey(record, photo) {
  return `${photo?.id ?? ''}:${photo?.fileSize ?? ''}:${record?.updatedAt ?? ''}`;
}

export async function getCachedGalleryData() {
  const [categoriesEntry, recordsEntry] = await Promise.all([
    idbGet(STORE_METADATA, 'categories'),
    idbGet(STORE_METADATA, 'records'),
  ]);
  return {
    categories: Array.isArray(categoriesEntry?.data) ? categoriesEntry.data : null,
    records: Array.isArray(recordsEntry?.data) ? recordsEntry.data : null,
    updatedAt: recordsEntry?.updatedAt || null,
  };
}

export async function getCachedLatestProjects() {
  const [latestEntry, recordsEntry] = await Promise.all([
    idbGet(STORE_METADATA, 'latest_records'),
    idbGet(STORE_METADATA, 'records'),
  ]);
  if (Array.isArray(latestEntry?.data)) {
    return {
      records: latestEntry.data.slice(0, 3),
      updatedAt: latestEntry.updatedAt || null,
    };
  }
  if (Array.isArray(recordsEntry?.data)) {
    const sorted = [...recordsEntry.data].sort((a, b) => {
      const timeDiff =
        new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
      if (timeDiff !== 0) return timeDiff;
      return (b.id || 0) - (a.id || 0);
    });
    return {
      records: sorted.slice(0, 3),
      updatedAt: recordsEntry.updatedAt || null,
    };
  }
  return { records: null, updatedAt: null };
}

export async function saveCachedGalleryData(categories, records, resolveUrlFn, latestRecords = null) {
  const now = Date.now();
  const writes = [
    idbPut(STORE_METADATA, { key: 'categories', data: categories, updatedAt: now }),
    idbPut(STORE_METADATA, { key: 'records', data: records, updatedAt: now }),
  ];
  if (Array.isArray(latestRecords)) {
    writes.push(
      idbPut(STORE_METADATA, {
        key: 'latest_records',
        data: latestRecords.slice(0, 3),
        updatedAt: now,
      })
    );
  }
  await Promise.all(writes);

  const combinedLatest = Array.isArray(latestRecords)
    ? latestRecords
    : (await idbGet(STORE_METADATA, 'latest_records'))?.data || [];
  await reconcileCachedImages([...(records || []), ...combinedLatest], resolveUrlFn);
}

export async function saveCachedLatestProjects(latestRecords, resolveUrlFn) {
  const now = Date.now();
  const trimmed = Array.isArray(latestRecords) ? latestRecords.slice(0, 3) : [];
  await idbPut(STORE_METADATA, { key: 'latest_records', data: trimmed, updatedAt: now });
  const existingCatalog = (await idbGet(STORE_METADATA, 'records'))?.data || [];
  await reconcileCachedImages([...existingCatalog, ...trimmed], resolveUrlFn);
}

/**
 * Removes cached image blobs for deleted/unpublished photos and invalidates modified entries.
 * Never runs when backend fetch fails, preserving offline cache.
 */
async function reconcileCachedImages(records, resolveUrlFn) {
  const activePhotos = new Map();
  for (const record of records || []) {
    for (const photo of record.photos || []) {
      const url = resolveUrlFn(photo.imageUrl);
      if (url) {
        activePhotos.set(url, buildPhotoVersionKey(record, photo));
      }
    }
  }

  const storedUrls = await idbGetAllKeys(STORE_IMAGES);
  for (const url of storedUrls) {
    // Only reconcile dynamic backend photo endpoints; preserve cached static assets
    if (typeof url === 'string' && !url.includes('/api/photos/')) {
      continue;
    }
    if (!activePhotos.has(url)) {
      await idbDelete(STORE_IMAGES, url);
      const mem = memoryObjectUrls.get(url);
      if (mem) {
        URL.revokeObjectURL(mem.objectUrl);
        memoryObjectUrls.delete(url);
      }
      continue;
    }

    const expectedVersion = activePhotos.get(url);
    const entry = await idbGet(STORE_IMAGES, url);
    if (entry && entry.versionKey && entry.versionKey !== expectedVersion) {
      await idbDelete(STORE_IMAGES, url);
      const mem = memoryObjectUrls.get(url);
      if (mem && mem.versionKey !== expectedVersion) {
        URL.revokeObjectURL(mem.objectUrl);
        memoryObjectUrls.delete(url);
      }
    }
  }
}

/**
 * Reads an image from memory/IndexedDB first; if not cached, fetches it via concurrency queue and persists the Blob.
 */
export async function getOrFetchCachedImageUrl(url, versionKey = '') {
  if (!url) {
    throw new Error('Missing image URL');
  }

  const mem = memoryObjectUrls.get(url);
  if (mem && (!versionKey || mem.versionKey === versionKey)) {
    return mem.objectUrl;
  }

  const cached = await idbGet(STORE_IMAGES, url);
  if (cached?.blob) {
    if (!versionKey || !cached.versionKey || cached.versionKey === versionKey) {
      const objectUrl = URL.createObjectURL(cached.blob);
      if (mem) {
        URL.revokeObjectURL(mem.objectUrl);
      }
      memoryObjectUrls.set(url, { objectUrl, versionKey: cached.versionKey || versionKey });
      return objectUrl;
    }
  }

  const flightKey = `${url}|${versionKey}`;
  if (inFlightFetches.has(flightKey)) {
    return inFlightFetches.get(flightKey);
  }

  const promise = enqueueDownload(async () => {
    const isAbsolute = url.startsWith('http://') || url.startsWith('https://');
    const response = await apiClient.get(url, {
      ...(isAbsolute ? {} : { baseURL: '' }),
      responseType: 'blob',
    });

    const blob = response.data;
    const contentType = blob?.type || response.headers?.['content-type'] || '';
    if (!contentType.startsWith('image/')) {
      throw new Error('Response is not a valid image');
    }
    if (!blob || blob.size === 0) {
      throw new Error('Empty image blob');
    }

    await idbPut(STORE_IMAGES, {
      url,
      blob,
      contentType,
      versionKey,
      updatedAt: Date.now(),
    });

    const objectUrl = URL.createObjectURL(blob);
    const existingMem = memoryObjectUrls.get(url);
    if (existingMem) {
      URL.revokeObjectURL(existingMem.objectUrl);
    }
    memoryObjectUrls.set(url, { objectUrl, versionKey });
    return objectUrl;
  }).finally(() => {
    inFlightFetches.delete(flightKey);
  });

  inFlightFetches.set(flightKey, promise);
  return promise;
}
