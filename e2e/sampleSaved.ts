/// <reference lib="dom" />
import { expect, type Page } from '@playwright/test'

/**
 * The web demo writes its database to IndexedDB 300 ms after a change (Android writes at once), so a page left sooner
 * opens on the first-run screen. Waits until the stored image holds the sample record.
 */
export async function sampleSaved(page: Page): Promise<void> {
  await expect
    .poll(
      () =>
        page.evaluate(async (needle) => {
          const names = (await indexedDB.databases()).map((d) => d.name ?? '')
          for (const name of names) {
            const db = await new Promise<IDBDatabase>((ok, no) => {
              const request = indexedDB.open(name)
              request.onsuccess = () => ok(request.result)
              request.onerror = () => no(request.error)
            })
            try {
              for (const store of Array.from(db.objectStoreNames)) {
                const values = await new Promise<unknown[]>((ok, no) => {
                  const request = db.transaction(store).objectStore(store).getAll()
                  request.onsuccess = () => ok(request.result)
                  request.onerror = () => no(request.error)
                })
                if (values.some((v) => v instanceof Uint8Array && new TextDecoder('latin1').decode(v).includes(needle))) return true
              }
            } finally {
              db.close()
            }
          }
          return false
        }, 'Sample: arrival stations and cargo survey.'),
      { message: 'the sample record is stored', timeout: 15_000 },
    )
    .toBe(true)
}
