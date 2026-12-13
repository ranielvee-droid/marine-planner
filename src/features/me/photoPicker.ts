/**
 * Profile photo input: a picked file (file picker) or, on Android, a camera shot through
 * @capacitor/camera. Both end as bytes that `prepareProfilePhoto` compresses (JPEG, longest side
 * 800 px) before `setProfilePhoto` stores them. Offline: the camera result is read from the device's
 * own file system; nothing is fetched.
 */
import { AttachmentError, prepareScan, type ImageEncoder, type PreparedFile } from '@/data/attachments'
import { isNative } from '@/data/platform/capacitor'
import { fromBase64, removeTempFile, toBytes } from '@/data/platform/files'

/** Longest side of a stored profile photo (a circle of at most 96 dp, and the CV). */
export const PHOTO_MAX_EDGE = 800
export const PHOTO_JPEG_QUALITY = 0.8

export interface PickedImage {
  bytes: Uint8Array
  fileName: string
  mime?: string
}

/** Compresses a picked image for the profile (PDFs are refused). */
export async function prepareProfilePhoto(input: PickedImage, encoder?: ImageEncoder): Promise<PreparedFile> {
  const prepared = await prepareScan(input, { maxEdge: PHOTO_MAX_EDGE, quality: PHOTO_JPEG_QUALITY, encoder })
  if (prepared.mime === 'application/pdf') throw new AttachmentError('unsupported_type', 'A profile photo must be an image')
  return prepared
}

export async function readPickedFile(file: File): Promise<PickedImage> {
  return { bytes: toBytes(await file.arrayBuffer()), fileName: file.name || 'photo.jpg', mime: file.type || undefined }
}

/** True where the camera plugin can take a photo (Android build). */
export function canUseCamera(): boolean {
  return isNative()
}

/** Takes a photo with the device camera; null when the user closes the camera. */
export async function takeCameraPhoto(): Promise<PickedImage | null> {
  const [{ Camera }, { Filesystem }] = await Promise.all([import('@capacitor/camera'), import('@capacitor/filesystem')])
  let uri: string | undefined
  try {
    const result = await Camera.takePhoto({ quality: 85, targetWidth: 1600, targetHeight: 1600, correctOrientation: true, saveToGallery: false })
    uri = result.uri
  } catch {
    // Closing the camera rejects; that is not an error for the user.
    return null
  }
  if (!uri) return null
  try {
    const file = await Filesystem.readFile({ path: uri })
    const bytes = typeof file.data === 'string' ? fromBase64(file.data) : toBytes(await file.data.arrayBuffer())
    return { bytes, fileName: 'photo.jpg', mime: 'image/jpeg' }
  } finally {
    // The camera's full-size JPEG sits in the app cache; only the compressed copy is kept.
    await removeTempFile(uri, Filesystem)
  }
}
