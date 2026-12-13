/**
 * Getting a scan's bytes: the system camera (Android) or the file picker (images or PDF).
 * Nothing here touches the network: the camera hands back a local file uri, the picker a blob
 * (web) or a local path (Android), both read through `readFileBytes`.
 */
import { isNative } from '@/data/platform/capacitor'
import { readFileBytes, removeTempFile } from '@/data/platform/files'

export interface CapturedFile {
  bytes: Uint8Array
  fileName: string
  mime?: string
}

export type CaptureSource = 'camera' | 'image' | 'pdf'

/** Thrown (and ignored by the screen) when the officer closes the camera or picker without a file. */
export class CaptureCancelled extends Error {
  constructor() {
    super('capture cancelled')
    this.name = 'CaptureCancelled'
  }
}

function isCancel(err: unknown): boolean {
  const text = err instanceof Error ? err.message : String(err)
  return /cancel|canceled|cancelled|no image picked|user denied|dismiss/i.test(text)
}

async function pick(types: string[]): Promise<CapturedFile> {
  const { FilePicker } = await import('@capawesome/capacitor-file-picker')
  let result
  try {
    result = await FilePicker.pickFiles({ types, limit: 1, readData: isNative() })
  } catch (err) {
    if (isCancel(err)) throw new CaptureCancelled()
    throw err
  }
  const file = result.files[0]
  if (!file) throw new CaptureCancelled()
  const bytes = await readFileBytes(file)
  return { bytes, fileName: file.name || 'scan', mime: file.mimeType }
}

/**
 * The system camera app on Android (no CAMERA permission needed: the photo is taken by the camera
 * app and returned as a file). On the web, the file picker for images instead.
 */
async function takePhoto(): Promise<CapturedFile> {
  if (!isNative()) return pick(['image/*'])
  const { Camera, EncodingType } = await import('@capacitor/camera')
  let result
  try {
    result = await Camera.takePhoto({ quality: 90, correctOrientation: true, encodingType: EncodingType.JPEG, saveToGallery: false, editable: 'no' })
  } catch (err) {
    if (isCancel(err)) throw new CaptureCancelled()
    throw err
  }
  const source = result.uri ?? result.webPath
  if (!source) throw new CaptureCancelled()
  try {
    const bytes = await readFileBytes(source)
    return { bytes, fileName: 'photo.jpg', mime: 'image/jpeg' }
  } finally {
    // The camera's full-size JPEG sits in the app cache; only the compressed copy is kept.
    await removeTempFile(result.uri)
  }
}

export async function captureScan(source: CaptureSource): Promise<CapturedFile> {
  if (source === 'camera') return takePhoto()
  if (source === 'pdf') return pick(['application/pdf'])
  return pick(['image/*'])
}
