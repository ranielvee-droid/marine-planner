import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { appVersion, platform, type AppVersionInfo } from '@/data/platform/capacitor'
import { KeyValue, ListGroup, ListItem, Skeleton } from '@/design/components'
import { CloudOff, ICON_SIZES, ICON_STROKE, ShieldCheck, SwatchBook } from '@/design/icons'

import { LICENCES } from '../licences'
import { SectionFrame } from '../SectionFrame'

const PRIVACY_KEYS = ['about.privacy1', 'about.privacy2', 'about.privacy3', 'about.privacy4', 'about.privacy5'] as const

export interface AboutSectionProps {
  /** Show the component gallery link (default: dev builds only). */
  showGallery?: boolean
  /** Version source (tests). */
  getVersion?: () => Promise<AppVersionInfo>
}

/** App name and version, the privacy statement, open-source licences, and the dev gallery link. */
export function AboutSection({ showGallery = import.meta.env.DEV, getVersion = appVersion }: AboutSectionProps) {
  const { t } = useTranslation('settings')
  const navigate = useNavigate()
  const [version, setVersion] = useState<AppVersionInfo | null>(null)

  useEffect(() => {
    let alive = true
    void getVersion().then((v) => {
      if (alive) setVersion(v)
    })
    return () => {
      alive = false
    }
  }, [getVersion])

  return (
    <SectionFrame id="about" title={t('sections.about.title')}>
      {/* Reading content, flat on the background (soft-surface §5b): nothing here is acted on. */}
      <section aria-labelledby="about-app-title" className="flex flex-col gap-3">
        <header className="flex flex-col gap-1">
          <h3 id="about-app-title" className="text-title font-strong text-balance text-text">
            {t('common:app.name')}
          </h3>
          {/* The app bar no longer carries an offline pill: the fact lives here, once. */}
          <p className="flex items-start gap-2 text-body text-text-muted" data-testid="about-offline">
            <CloudOff aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className="mt-1 shrink-0" />
            <span>{t('about.offline')}</span>
          </p>
        </header>
        {version ? (
          <KeyValue
            layout="inline"
            data-testid="about-version"
            rows={[
              { label: t('about.version'), value: version.version, numeric: true },
              // Builds are numbers on device; a local web build reports a word.
              { label: t('about.build'), value: version.build, numeric: /^\d/.test(version.build) },
              { label: t('about.platform'), value: t(`about.platforms.${platform()}`) },
            ]}
          />
        ) : (
          <div aria-hidden className="flex flex-col gap-2">
            <Skeleton height={48} />
            <Skeleton height={48} />
          </div>
        )}
      </section>
      <section aria-labelledby="about-privacy-title" className="flex flex-col gap-3" data-testid="about-privacy">
        <h3 id="about-privacy-title" className="flex items-center gap-2 text-title font-strong text-balance text-text">
          <ShieldCheck aria-hidden size={ICON_SIZES.md} strokeWidth={ICON_STROKE} className="shrink-0 text-text-muted" />
          {t('about.privacyTitle')}
        </h3>
        <div className="flex max-w-[68ch] flex-col gap-3 text-left text-body text-text">
          {PRIVACY_KEYS.map((key) => (
            <p key={key}>{t(key)}</p>
          ))}
        </div>
      </section>
      <section aria-labelledby="about-licences-title" className="flex flex-col gap-3">
        <header className="flex flex-col gap-1">
          <h3 id="about-licences-title" className="text-title font-strong text-text">
            {t('about.licencesTitle')}
          </h3>
          <p className="max-w-[68ch] text-body text-text-muted">{t('about.licencesBody')}</p>
        </header>
        {/* A plain register: hairlines between rows, no surface (soft-surface §5b). */}
        <table className="w-full max-w-2xl border-collapse text-body" data-testid="about-licences">
          <thead>
            <tr className="border-b border-divider">
              <th scope="col" className="h-10 pr-3 text-left text-label font-strong text-text-muted">
                {t('about.component')}
              </th>
              <th scope="col" className="h-10 pl-3 text-right text-label font-strong text-text-muted">
                {t('about.licence')}
              </th>
            </tr>
          </thead>
          <tbody>
            {LICENCES.map((entry) => (
              <tr key={entry.name} className="border-b border-divider last:border-b-0">
                <th scope="row" className="py-2 pr-3 text-left align-top font-body break-words text-text">
                  {entry.name}
                </th>
                <td className="py-2 pl-3 text-right align-top text-label font-strong whitespace-nowrap text-text">{entry.licence}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      {showGallery ? (
        <ListGroup label={t('about.gallery')}>
          <ListItem leadingIcon={SwatchBook} title={t('about.gallery')} supporting={t('about.galleryHint')} chevron onSelect={() => void navigate('/dev/kit')} data-testid="about-gallery" />
        </ListGroup>
      ) : null}
    </SectionFrame>
  )
}
