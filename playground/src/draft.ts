import * as v from 'valibot'

const draft = v.object({
  name: v.string(),
  code: v.string(),
  input: v.instance(Uint8Array),
  hex: v.boolean(),
  unfinished: v.optional(v.string()),
})

export type Draft = v.InferOutput<typeof draft>

const store = 'programs'

export function openStorage() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('petooh', 1)
    request.onupgradeneeded = () => request.result.createObjectStore(store)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

export async function readDraft(db: IDBDatabase) {
  const record = await new Promise<unknown>((resolve, reject) => {
    const request = db.transaction(store).objectStore(store).get('current')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  if (record !== undefined) return v.parse(draft, record)
}

export function saveDraft(db: IDBDatabase, data: Draft) {
  return new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(store, 'readwrite')
    transaction.oncomplete = () => resolve()
    transaction.onabort = () => reject(transaction.error)
    transaction.objectStore(store).put(data, 'current')
    transaction.commit()
  })
}
