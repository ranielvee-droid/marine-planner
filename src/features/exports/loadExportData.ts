/**
 * Reads what the exports print, for the first (only) person on the device. Bank accounts are
 * never read here: the export data has no place for them.
 */
import type { AttachmentFileStore } from '@/data/attachments'
import { getDefaultAttachmentStore, readAttachmentFile } from '@/data/attachments'
import type { Executor } from '@/data/repositories'
import {
  getFirstPerson,
  getPersonProfile,
  listAssignmentsForPerson,
  listCertificates,
  listNextOfKin,
  listSeaServiceEntries,
  listShips,
} from '@/data/repositories'
import { mergeSeaService, type SeaServiceSettings } from '@/domain/seaService'
import type { Ymd } from '@/domain/types'

import type { ExportData } from './model'

export interface LoadExportOptions {
  today: Ymd
  seaServiceSettings: SeaServiceSettings
  /** Read the profile photo's bytes (only when the CV includes it). */
  includePhoto?: boolean
  /** Attachment file store (tests); default the platform store. */
  store?: AttachmentFileStore
}

export class NoPersonError extends Error {
  constructor() {
    super('No profile on this device')
    this.name = 'NoPersonError'
  }
}

function isImage(bytes: Uint8Array): boolean {
  const png = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
  const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8
  return png || jpeg
}

export async function loadExportData(db: Executor, options: LoadExportOptions): Promise<ExportData> {
  const person = await getFirstPerson(db)
  if (!person) throw new NoPersonError()
  const [profile, nextOfKin, certificates, assignments, ships, entries] = await Promise.all([
    getPersonProfile(db, person.id),
    listNextOfKin(db, person.id),
    listCertificates(db, person.id, { includeSuperseded: true }),
    listAssignmentsForPerson(db, person.id),
    listShips(db),
    listSeaServiceEntries(db, person.id),
  ])
  let photo: Uint8Array | null = null
  if (options.includePhoto && profile?.photoAttachmentId) {
    const file = await readAttachmentFile(db, options.store ?? getDefaultAttachmentStore(), profile.photoAttachmentId)
    if (file && isImage(file.bytes)) photo = file.bytes
  }
  return {
    person: { fullName: person.fullName, rank: person.rank },
    profile: profile
      ? {
          dateOfBirth: profile.dateOfBirth,
          placeOfBirth: profile.placeOfBirth,
          nationality: profile.nationality,
          address: profile.address,
          mobile: profile.mobile,
          email: profile.email,
          crewId: profile.crewId,
          heightCm: profile.heightCm,
          weightKg: profile.weightKg,
          coverallSize: profile.coverallSize,
          boilersuitSize: profile.boilersuitSize,
          shoeSize: profile.shoeSize,
        }
      : null,
    nextOfKin: nextOfKin.map((k) => ({ name: k.name, relationship: k.relationship, address: k.address, phone: k.phone, phoneAlt: k.phoneAlt, email: k.email })),
    certificates,
    seaService: mergeSeaService(assignments, ships, entries, options.today),
    seaServiceSettings: options.seaServiceSettings,
    photo,
  }
}
