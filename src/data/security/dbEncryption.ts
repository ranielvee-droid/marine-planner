import { CapacitorSQLite } from '@capacitor-community/sqlite'

import { isAndroid } from '@/data/platform/capacitor'

/**
 * Database encryption (SQLCipher through @capacitor-community/sqlite), Android only.
 *
 * Planned flow, owned together with the data module's openDatabase():
 *   1. `setEncryptionSecret(secret)` once. The plugin keeps the passphrase in its own
 *      secure store (Android EncryptedSharedPreferences); the app never persists it.
 *   2. Close every connection, then reopen `seafarer` once with
 *      `createConnection(name, true, 'encryption', 1, false)` to encrypt the existing file.
 *   3. From then on open with `encrypted: true, mode: 'secret'`.
 *   4. Flip the `security.dbEncrypted` setting only after step 3 succeeded.
 *
 * NOT YET VERIFIED ON A DEVICE. Keep the settings toggle hidden while
 * DB_ENCRYPTION_VERIFIED_ON_DEVICE is false: a failed step 2 would leave the user
 * with a database the app can no longer open, and only a backup would recover it.
 * Web (jeep-sqlite) has no encryption; every call reports `unsupported` there.
 */
export const DB_ENCRYPTION_VERIFIED_ON_DEVICE = false

export type DbEncryptionResult =
  | { ok: true }
  | { ok: false; code: 'unsupported' | 'invalid-secret' | 'error'; message: string }

export interface DbEncryptionApi {
  /** True only where SQLCipher is available (Android build with androidIsEncryption). */
  isSupported(): boolean
  /** True when the plugin's secure store already holds a passphrase. */
  isSecretStored(): Promise<boolean>
  /** Stores the passphrase; only once per install (see the flow above). */
  setEncryptionSecret(secret: string): Promise<DbEncryptionResult>
  /** Replaces the passphrase and re-keys databases that use the stored secret. */
  changeEncryptionSecret(newSecret: string, oldSecret: string): Promise<DbEncryptionResult>
  /** Whether the named database file is currently encrypted. */
  isDatabaseEncrypted(databaseName: string): Promise<boolean>
}

/** The plugin methods this module touches, so tests and other platforms can substitute. */
export type EncryptionPlugin = Pick<
  typeof CapacitorSQLite,
  'isSecretStored' | 'setEncryptionSecret' | 'changeEncryptionSecret' | 'isDatabaseEncrypted'
>

export interface DbEncryptionDeps {
  isSupported: () => boolean
  plugin: () => EncryptionPlugin
}

const MIN_SECRET_LENGTH = 16

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** Random passphrase for the secure store; the user never types it, so length beats memorability. */
export function generateEncryptionSecret(byteLength = 32): string {
  const bytes = crypto.getRandomValues(new Uint8Array(Math.max(MIN_SECRET_LENGTH, byteLength)))
  return toBase64Url(bytes)
}

export function createDbEncryption(deps: DbEncryptionDeps): DbEncryptionApi {
  const unsupported: DbEncryptionResult = {
    ok: false,
    code: 'unsupported',
    message: 'Database encryption is only available in the Android app',
  }

  async function guarded(run: (plugin: EncryptionPlugin) => Promise<void>): Promise<DbEncryptionResult> {
    if (!deps.isSupported()) return unsupported
    try {
      await run(deps.plugin())
      return { ok: true }
    } catch (error) {
      return { ok: false, code: 'error', message: messageOf(error) }
    }
  }

  return {
    isSupported: () => deps.isSupported(),

    async isSecretStored() {
      if (!deps.isSupported()) return false
      try {
        return (await deps.plugin().isSecretStored()).result === true
      } catch {
        return false
      }
    },

    async setEncryptionSecret(secret) {
      if (!deps.isSupported()) return unsupported
      if (secret.length < MIN_SECRET_LENGTH) {
        return { ok: false, code: 'invalid-secret', message: `Secret must be at least ${MIN_SECRET_LENGTH} characters` }
      }
      return guarded((plugin) => plugin.setEncryptionSecret({ passphrase: secret }))
    },

    async changeEncryptionSecret(newSecret, oldSecret) {
      if (!deps.isSupported()) return unsupported
      if (newSecret.length < MIN_SECRET_LENGTH || oldSecret.length === 0) {
        return { ok: false, code: 'invalid-secret', message: `Secret must be at least ${MIN_SECRET_LENGTH} characters` }
      }
      return guarded((plugin) => plugin.changeEncryptionSecret({ passphrase: newSecret, oldpassphrase: oldSecret }))
    },

    async isDatabaseEncrypted(databaseName) {
      if (!deps.isSupported()) return false
      try {
        return (await deps.plugin().isDatabaseEncrypted({ database: databaseName })).result === true
      } catch {
        return false
      }
    },
  }
}

/** Production instance: Android only, talking to the real plugin. */
export const dbEncryption: DbEncryptionApi = createDbEncryption({
  isSupported: isAndroid,
  plugin: () => CapacitorSQLite,
})
