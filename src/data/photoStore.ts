export interface StoredPhotoRecord {
  id: string
  guestId: string
  caption: string
  width: number
  height: number
  createdAt: string
  displayBlob: Blob
  thumbBlob: Blob
}

const DB_NAME = 'bachparty-moments-db'
const STORE_NAME = 'photos'
const DB_VERSION = 1

const memoryStore = new Map<string, StoredPhotoRecord>()

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB unavailable'))
      return
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('IndexedDB open failed'))
  })
}

export async function putStoredPhoto(record: StoredPhotoRecord): Promise<void> {
  memoryStore.set(record.id, record)
  try {
    const db = await openDatabase()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      tx.objectStore(STORE_NAME).put(record)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB write failed'))
    })
    db.close()
  } catch {
    // Fallback remains in memoryStore
  }
}

export async function getAllStoredPhotos(): Promise<StoredPhotoRecord[]> {
  try {
    const db = await openDatabase()
    const records = await new Promise<StoredPhotoRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly')
      const req = tx.objectStore(STORE_NAME).getAll()
      req.onsuccess = () =>
        resolve((req.result as StoredPhotoRecord[] | undefined) ?? [])
      req.onerror = () => reject(req.error ?? new Error('IndexedDB read failed'))
    })
    db.close()
    for (const r of records) {
      memoryStore.set(r.id, r)
    }
    return records.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  } catch {
    return Array.from(memoryStore.values()).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt),
    )
  }
}

export async function getStoredPhotoById(
  id: string,
): Promise<StoredPhotoRecord | null> {
  const mem = memoryStore.get(id)
  if (mem) return mem
  try {
    const db = await openDatabase()
    const record = await new Promise<StoredPhotoRecord | null>(
      (resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly')
        const req = tx.objectStore(STORE_NAME).get(id)
        req.onsuccess = () =>
          resolve((req.result as StoredPhotoRecord | undefined) ?? null)
        req.onerror = () =>
          reject(req.error ?? new Error('IndexedDB get failed'))
      },
    )
    db.close()
    if (record) {
      memoryStore.set(record.id, record)
    }
    return record
  } catch {
    return null
  }
}

export async function removeStoredPhoto(id: string): Promise<void> {
  memoryStore.delete(id)
  try {
    const db = await openDatabase()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      tx.objectStore(STORE_NAME).delete(id)
      tx.oncomplete = () => resolve()
      tx.onerror = () =>
        reject(tx.error ?? new Error('IndexedDB delete failed'))
    })
    db.close()
  } catch {
    // Already removed from memoryStore
  }
}
