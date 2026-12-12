import { App } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { Device, type DeviceInfo } from '@capacitor/device'
import { Preferences } from '@capacitor/preferences'

/** Platforms the shell can run on. Anything unknown is treated as `web`. */
export type Platform = 'android' | 'ios' | 'web'

/** Preferences key holding the generated per-install id on web (native uses the OS id). */
export const DEVICE_ID_KEY = 'sa.deviceId'

export function platform(): Platform {
  const name = Capacitor.getPlatform()
  return name === 'android' || name === 'ios' ? name : 'web'
}

export function isNative(): boolean {
  return Capacitor.isNativePlatform()
}

export function isAndroid(): boolean {
  return platform() === 'android'
}

export interface AppVersionInfo {
  /** Human-readable version, e.g. `0.1.0` (Android `versionName`). */
  version: string
  /** Build identifier: Android `versionCode`, or the Vite mode on web. */
  build: string
  /** Display name reported by the platform. */
  name: string
  /** Application id (Android package name), or `web`. */
  id: string
}

function envString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null
}

/**
 * Web fallback. Vite only exposes `VITE_*` keys, so the integrator defines
 * `VITE_APP_VERSION` / `VITE_APP_BUILD` from package.json in vite.config.ts
 * (see docs/integration-notes/security.md). Until then the version reads 0.0.0.
 */
function webAppVersion(): AppVersionInfo {
  const env: Record<string, unknown> = import.meta.env
  return {
    version: envString(env.VITE_APP_VERSION) ?? '0.0.0',
    build: envString(env.VITE_APP_BUILD) ?? envString(env.MODE) ?? 'web',
    name: envString(env.VITE_APP_NAME) ?? 'Seafarer Assistant',
    id: 'web',
  }
}

/** App version from the native shell; on web from `import.meta.env`. Never throws. */
export async function appVersion(): Promise<AppVersionInfo> {
  if (!isNative()) return webAppVersion()
  try {
    const info = await App.getInfo()
    return { version: info.version, build: info.build, name: info.name, id: info.id }
  } catch {
    return webAppVersion()
  }
}

export interface DeviceSummary {
  /** Stable per-install identifier: OS-provided on native, generated and persisted on web. */
  deviceId: string
  platform: Platform
  model: string
  manufacturer: string
  osVersion: string
  /** User-visible device name when the OS exposes it (Android 7.1+). */
  name?: string
  isVirtual: boolean
}

function randomUuid(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  // RFC 4122 v4 layout from 16 random bytes, for WebViews without randomUUID.
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

let pendingDeviceId: Promise<string> | null = null

/**
 * Concurrent first-launch callers (boot + backup manifest) share one read/generate/write,
 * so they cannot each mint a different id and persist only the last one.
 */
function persistedDeviceId(): Promise<string> {
  pendingDeviceId ??= readOrCreateDeviceId().finally(() => {
    pendingDeviceId = null
  })
  return pendingDeviceId
}

async function readOrCreateDeviceId(): Promise<string> {
  try {
    const stored = await Preferences.get({ key: DEVICE_ID_KEY })
    if (stored.value && stored.value.length > 0) return stored.value
  } catch {
    // Storage unavailable: fall through and hand out a fresh id for this session.
  }
  const fresh = randomUuid()
  try {
    await Preferences.set({ key: DEVICE_ID_KEY, value: fresh })
  } catch {
    // Could not persist; the id stays valid for this session only.
  }
  return fresh
}

/** Device summary for the About screen and backup manifests. Never throws. */
export async function deviceInfo(): Promise<DeviceSummary> {
  let base: Partial<DeviceInfo> = {}
  try {
    base = await Device.getInfo()
  } catch {
    // Plugin unavailable: report unknowns rather than failing the caller.
  }

  let deviceId: string
  if (isNative()) {
    try {
      deviceId = (await Device.getId()).identifier
    } catch {
      deviceId = await persistedDeviceId()
    }
  } else {
    deviceId = await persistedDeviceId()
  }

  return {
    deviceId,
    platform: platform(),
    model: base.model ?? 'unknown',
    manufacturer: base.manufacturer ?? 'unknown',
    osVersion: base.osVersion ?? 'unknown',
    name: base.name,
    isVirtual: base.isVirtual ?? false,
  }
}
