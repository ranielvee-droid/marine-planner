import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router'

import { useDb, useRepos, useSettings } from '@/app/providers'
import { AttachmentError, clearProfilePhoto, getDefaultAttachmentStore, setProfilePhoto } from '@/data/attachments'
import { reportError } from '@/data/platform/errorReporting'
import { haptics } from '@/data/platform/haptics'
import type { PersonProfilePatch } from '@/data/repositories'
import {
  AutosaveIndicator,
  Button,
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  DateField,
  SelectField,
  Segmented,
  toast,
} from '@/design/components'
import { Camera, Image as ImageIcon } from '@/design/icons'
import type { Person, PersonProfile } from '@/domain/types'
import { addMonthsYmd } from '@/domain/ymd'
import { SUPPORTED_LANGUAGES, type LanguageCode } from '@/i18n'
import { AutosaveField } from '@/features/ship/AutosaveField'

import {
  BLOOD_TYPE_VALUES,
  bloodTypeChoice,
  bloodTypeLabel,
  readEmail,
  readMeasure,
  readOptional,
  readPhone,
  readText,
  SEX_VALUES,
  sexChoice,
  showNumber,
  type BloodTypeValue,
  type SexValue,
} from './fields'
import { canUseCamera, prepareProfilePhoto, readPickedFile, takeCameraPhoto, type PickedImage } from './photoPicker'
import { Avatar } from './ProfilePhoto'
import { useAttachmentUrl } from './useAttachmentUrl'
import { ConfirmDelete, NoProfile, SectionPage } from './ui'
import { useMe } from './useMeData'
import { useSaveStatus } from './useSaveStatus'

const SEX_KEYS: Record<SexValue, string> = { Male: 'male', Female: 'female', 'Not stated': 'notStated' }

/**
 * Profile (`/me/profile`): every brief field, each saved on its own. Full name and rank stay on
 * `person` (one source of truth with Home and onboarding); the rest is `person_profile`.
 */
export default function ProfileScreen() {
  const { t } = useTranslation('me')
  const navigate = useNavigate()
  const location = useLocation()
  const db = useDb()
  const repos = useRepos()
  const { data, patch, today, autosaveDelay } = useMe()
  const { person, profile } = data

  // /me/profile#sizes (from the hub's Sizes card) scrolls to the sizes card.
  useEffect(() => {
    if (location.hash !== '#sizes') return
    document.getElementById('sizes')?.scrollIntoView?.({ block: 'start' })
  }, [location.hash])

  const savePerson = useCallback(
    async (id: string, change: { fullName?: string; rank?: string }): Promise<void> => {
      const updated = await repos.persons.update(db, id, change)
      patch((d) => ({ ...d, person: updated }))
    },
    [db, repos, patch],
  )

  const saveProfile = useCallback(
    async (personId: string, change: PersonProfilePatch): Promise<void> => {
      const updated = await repos.personProfiles.upsert(db, personId, change)
      patch((d) => ({ ...d, profile: updated }))
    },
    [db, repos, patch],
  )

  if (!person) {
    return (
      <SectionPage testId="me-profile-screen">
        <NoProfile onStart={() => void navigate('/onboarding')} />
      </SectionPage>
    )
  }

  const save = (change: PersonProfilePatch) => saveProfile(person.id, change)
  const common = { delay: autosaveDelay, source: 'me.profile', formatError: (key: string) => t(`errors.${key}`) }

  return (
    <SectionPage testId="me-profile-screen">
      <IdentityCard person={person} profile={profile} savePerson={savePerson} save={save} common={common} />
      <PersonalCard profile={profile} save={save} common={common} today={today} />

      <Card as="section" aria-labelledby="me-contact-title" className="@container">
        <CardHeader>
          <CardTitle id="me-contact-title" as="h2">
            {t('contact.title')}
          </CardTitle>
          <CardDescription>{t('contact.description')}</CardDescription>
        </CardHeader>
        <div className="mt-4 grid grid-cols-1 gap-4 @min-[640px]:grid-cols-2">
          <AutosaveField
            {...common}
            label={t('contact.mobile')}
            hint={t('contact.mobileHint')}
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            numeric
            initial={profile?.mobile ?? ''}
            parse={readPhone}
            save={(mobile) => save({ mobile })}
            data-testid="me-field-mobile"
          />
          <AutosaveField
            {...common}
            label={t('contact.email')}
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            initial={profile?.email ?? ''}
            parse={readEmail}
            save={(email) => save({ email })}
            data-testid="me-field-email"
          />
          <AutosaveField
            {...common}
            label={t('contact.address')}
            autoComplete="street-address"
            enterKeyHint="done"
            containerClassName="@min-[640px]:col-span-2"
            initial={profile?.address ?? ''}
            parse={readOptional(1000)}
            save={(address) => save({ address })}
            data-testid="me-field-address"
          />
        </div>
      </Card>

      <Card as="section" id="sizes" aria-labelledby="me-sizes-title" className="@container scroll-mt-4" data-testid="me-sizes">
        <CardHeader>
          <CardTitle id="me-sizes-title" as="h2">
            {t('sizes.title')}
          </CardTitle>
          <CardDescription>{t('sizes.description')}</CardDescription>
        </CardHeader>
        <div className="mt-4 grid grid-cols-1 gap-4 @min-[640px]:grid-cols-3">
          <AutosaveField
            {...common}
            label={t('sizes.coverall')}
            hint={t('sizes.coverallHint')}
            autoCapitalize="characters"
            autoComplete="off"
            numeric
            initial={profile?.coverallSize ?? ''}
            parse={readOptional(20)}
            save={(coverallSize) => save({ coverallSize })}
            data-testid="me-field-coverall"
          />
          <AutosaveField
            {...common}
            label={t('sizes.boilersuit')}
            hint={t('sizes.coverallHint')}
            autoCapitalize="characters"
            autoComplete="off"
            numeric
            initial={profile?.boilersuitSize ?? ''}
            parse={readOptional(20)}
            save={(boilersuitSize) => save({ boilersuitSize })}
            data-testid="me-field-boilersuit"
          />
          <AutosaveField
            {...common}
            label={t('sizes.shoe')}
            hint={t('sizes.shoeHint')}
            autoCapitalize="characters"
            autoComplete="off"
            enterKeyHint="done"
            numeric
            initial={profile?.shoeSize ?? ''}
            parse={readOptional(20)}
            save={(shoeSize) => save({ shoeSize })}
            data-testid="me-field-shoe"
          />
        </div>
      </Card>

      <LanguageCard />
    </SectionPage>
  )
}

type Common = { delay?: number; source: string; formatError: (key: string) => string }

function IdentityCard({
  person,
  profile,
  savePerson,
  save,
  common,
}: {
  person: Person
  profile: PersonProfile | null
  savePerson: (id: string, change: { fullName?: string; rank?: string }) => Promise<void>
  save: (change: PersonProfilePatch) => Promise<void>
  common: Common
}) {
  const { t } = useTranslation('me')
  return (
    <Card as="section" aria-labelledby="me-identity-title" className="@container" data-testid="me-identity">
      <CardHeader>
        <CardTitle id="me-identity-title" as="h2">
          {t('identity.title')}
        </CardTitle>
        <CardDescription>{t('identity.description')}</CardDescription>
      </CardHeader>
      <PhotoControls personId={person.id} photoId={profile?.photoAttachmentId ?? null} />
      <div className="mt-4 grid grid-cols-1 gap-4 @min-[640px]:grid-cols-2">
        <AutosaveField
          {...common}
          label={t('profile.fullName')}
          autoComplete="name"
          initial={person.fullName}
          parse={readText(200)}
          save={(fullName) => savePerson(person.id, { fullName })}
          data-testid="me-field-name"
        />
        <AutosaveField
          {...common}
          label={t('profile.rank')}
          placeholder={t('profile.rankPlaceholder')}
          autoComplete="off"
          initial={person.rank}
          parse={readText(100)}
          save={(rank) => savePerson(person.id, { rank })}
          data-testid="me-field-rank"
        />
        <AutosaveField
          {...common}
          label={t('identity.crewId')}
          hint={t('identity.crewIdHint')}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          enterKeyHint="done"
          numeric
          initial={profile?.crewId ?? ''}
          parse={readOptional(100)}
          save={(crewId) => save({ crewId })}
          data-testid="me-field-crewId"
        />
      </div>
    </Card>
  )
}

function PersonalCard({ profile, save, common, today }: { profile: PersonProfile | null; save: (change: PersonProfilePatch) => Promise<void>; common: Common; today: string }) {
  const { t } = useTranslation('me')
  const dob = useSaveStatus('me.profile')
  const sex = useSaveStatus('me.profile')
  const blood = useSaveStatus('me.profile')
  const storedSex = profile?.sex ?? null
  const sexValue = sexChoice(storedSex)
  const bloodValue = bloodTypeChoice(profile?.bloodType ?? null)
  const sexOptions = SEX_VALUES.map((value) => ({ value, label: t(`personal.sexOptions.${SEX_KEYS[value]}`) }))
  const bloodOptions = BLOOD_TYPE_VALUES.map((value) => ({ value, label: value === 'Unknown' ? t('personal.bloodUnknown') : bloodTypeLabel(value) }))

  return (
    <Card as="section" aria-labelledby="me-personal-title" className="@container" data-testid="me-personal">
      <CardHeader>
        <CardTitle id="me-personal-title" as="h2">
          {t('personal.title')}
        </CardTitle>
        <CardDescription>{t('personal.description')}</CardDescription>
      </CardHeader>
      <div className="mt-4 grid grid-cols-1 gap-4 @min-[640px]:grid-cols-2">
        <div data-testid="me-field-dob" data-value={profile?.dateOfBirth ?? ''}>
          <DateField
            label={t('personal.dateOfBirth')}
            value={profile?.dateOfBirth ?? null}
            max={today}
            today={today}
            defaultPickerDate={addMonthsYmd(today, -12 * 25) ?? today}
            clearable
            autosave={<AutosaveIndicator status={dob.status} onRetry={dob.retry} />}
            onChange={(dateOfBirth) => void dob.run(() => save({ dateOfBirth }))}
          />
        </div>
        <AutosaveField
          {...common}
          label={t('personal.placeOfBirth')}
          autoComplete="off"
          initial={profile?.placeOfBirth ?? ''}
          parse={readOptional(200)}
          save={(placeOfBirth) => save({ placeOfBirth })}
          data-testid="me-field-placeOfBirth"
        />
        <AutosaveField
          {...common}
          label={t('personal.nationality')}
          placeholder={t('personal.nationalityPlaceholder')}
          autoComplete="off"
          initial={profile?.nationality ?? ''}
          parse={readOptional(100)}
          save={(nationality) => save({ nationality })}
          data-testid="me-field-nationality"
        />
        <div className="flex flex-col gap-1 @min-[640px]:col-span-2" data-testid="me-field-sex">
          <div className="flex min-h-5 items-end justify-between gap-3">
            <span id="me-sex-label" className="text-label font-strong text-text-muted">
              {t('personal.sex')}
            </span>
            <AutosaveIndicator status={sex.status} onRetry={sex.retry} />
          </div>
          <Segmented<SexValue>
            label={t('personal.sex')}
            options={sexOptions}
            value={(sexValue ?? '') as SexValue}
            onChange={(value) => void sex.run(() => save({ sex: value }))}
            fullWidth
          />
          {storedSex && !sexValue ? <p className="text-label text-text-muted">{t('personal.sexStored', { value: storedSex })}</p> : null}
        </div>
        <AutosaveField
          {...common}
          label={t('personal.height')}
          inputMode="decimal"
          numeric
          spellCheck={false}
          suffix={t('personal.heightUnit')}
          autoComplete="off"
          initial={showNumber(profile?.heightCm ?? null)}
          parse={readMeasure(300)}
          display={showNumber}
          save={(heightCm) => save({ heightCm })}
          data-testid="me-field-height"
        />
        <AutosaveField
          {...common}
          label={t('personal.weight')}
          inputMode="decimal"
          numeric
          spellCheck={false}
          suffix={t('personal.weightUnit')}
          autoComplete="off"
          enterKeyHint="done"
          initial={showNumber(profile?.weightKg ?? null)}
          parse={readMeasure(500)}
          display={showNumber}
          save={(weightKg) => save({ weightKg })}
          data-testid="me-field-weight"
        />
        <SelectField<BloodTypeValue>
          label={t('personal.bloodType')}
          sheetTitle={t('personal.bloodTypeSheet')}
          placeholder={t('notSet')}
          options={bloodOptions}
          value={bloodValue}
          onChange={(bloodType) => void blood.run(() => save({ bloodType }))}
          autosave={<AutosaveIndicator status={blood.status} onRetry={blood.retry} />}
        />
      </div>
    </Card>
  )
}

/** Photo: file picker (and the camera on Android), compressed, shown as a circle; remove is confirmed. */
function PhotoControls({ personId, photoId }: { personId: string; photoId: string | null }) {
  const { t } = useTranslation('me')
  const db = useDb()
  const repos = useRepos()
  const { patch } = useMe()
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [confirmRemove, setConfirmRemove] = useState(false)
  // "Remove photo" only when a stored photo is shown (or hidden behind Show image in Night), never beside
  // the silhouette placeholder: a missing or unreadable file has nothing to remove (final review #8).
  const photo = useAttachmentUrl(photoId)
  const hasPhoto = photo.state === 'ready'

  const store = async (picked: PickedImage | null): Promise<void> => {
    if (!picked) return
    setBusy(true)
    try {
      const prepared = await prepareProfilePhoto(picked)
      const saved = await setProfilePhoto(db, getDefaultAttachmentStore(), personId, { bytes: prepared.bytes, fileName: prepared.fileName, mime: prepared.mime })
      // The profile row may have been created by the photo: read it back.
      const fresh = await repos.personProfiles.get(db, personId)
      patch((d) => ({ ...d, profile: fresh ?? (d.profile ? { ...d.profile, photoAttachmentId: saved.id } : d.profile) }))
      void haptics.success()
      toast({ message: t('photo.saved'), kind: 'success' })
    } catch (err) {
      reportError(err, { source: 'me.photo' })
      void haptics.error()
      const reason = err instanceof AttachmentError ? err.reason : 'storage'
      toast({ message: t(`photo.errors.${reason}`, { defaultValue: t('photo.errors.storage') }), kind: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const remove = async (): Promise<void> => {
    setBusy(true)
    try {
      await clearProfilePhoto(db, getDefaultAttachmentStore(), personId)
      patch((d) => ({ ...d, profile: d.profile ? { ...d.profile, photoAttachmentId: null } : d.profile }))
      setConfirmRemove(false)
      void haptics.success()
    } catch (err) {
      reportError(err, { source: 'me.photo' })
      void haptics.error()
      toast({ message: t('photo.errors.storage'), kind: 'error' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mt-4 flex flex-wrap items-center gap-4" data-testid="me-photo-controls">
      <Avatar attachmentId={photoId} photo={photo} size={96} revealInNight />
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" leadingIcon={ImageIcon} loading={busy} onClick={() => input.current?.click()} data-testid="me-photo-choose">
          {hasPhoto ? t('photo.change') : t('photo.choose')}
        </Button>
        {canUseCamera() ? (
          <Button variant="secondary" leadingIcon={Camera} disabled={busy} onClick={() => void takeCameraPhoto().then(store)}>
            {t('photo.camera')}
          </Button>
        ) : null}
        {hasPhoto ? (
          <Button variant="danger-ghost" disabled={busy} onClick={() => setConfirmRemove(true)} data-testid="me-photo-remove">
            {t('photo.remove')}
          </Button>
        ) : null}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        aria-hidden
        tabIndex={-1}
        data-testid="me-photo-input"
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (file) void readPickedFile(file).then(store)
        }}
      />
      <ConfirmDelete
        open={confirmRemove}
        title={t('photo.removeTitle')}
        body={t('photo.removeBody')}
        confirmLabel={t('photo.removeConfirm')}
        busy={busy}
        onCancel={() => setConfirmRemove(false)}
        onConfirm={() => void remove()}
      />
    </div>
  )
}

function LanguageCard() {
  const { t } = useTranslation('me')
  const { settings, setSetting } = useSettings()
  const language = useSaveStatus('me.language')
  const options = SUPPORTED_LANGUAGES.map((l) => ({ value: l.code, label: t(`common:language.${l.code}`) }))
  return (
    <Card as="section" aria-labelledby="me-language-title">
      <CardHeader>
        <CardTitle id="me-language-title" as="h2">
          {t('profile.language')}
        </CardTitle>
      </CardHeader>
      <div className="mt-4">
        <SelectField<LanguageCode>
          label={t('profile.language')}
          sheetTitle={t('profile.languageSheet')}
          options={options}
          value={settings.language}
          onChange={(code) =>
            void language.run(async () => {
              await setSetting('language', code)
            })
          }
          autosave={<AutosaveIndicator status={language.status} onRetry={language.retry} />}
        />
      </div>
    </Card>
  )
}
