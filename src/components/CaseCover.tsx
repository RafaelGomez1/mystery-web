import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

type Props = {
  title: string
  /** Signed URL, or absent while the catalogue does not send covers: the frame then shows the title. */
  url?: string
  eager?: boolean
  /** Drawn over the print (the "Archivado" stamp). */
  children?: ReactNode
  className?: string
}

/** A case cover as a desk object: a tilted print with a brass pin. A missing or broken image shows the title instead. */
export function CaseCover({ title, url, eager, children, className }: Props) {
  const { t } = useTranslation()
  const [failed, setFailed] = useState(false)
  return (
    <div className={className ? `case__cover ${className}` : 'case__cover'}>
      {!url || failed ? (
        <span className="case__nocover">
          <strong>{title}</strong>
          <small>{t('cases.coverMissing')}</small>
        </span>
      ) : (
        <img
          src={url}
          alt={t('cases.coverAlt', { title })}
          width={300}
          height={400}
          loading={eager ? 'eager' : 'lazy'}
          onError={() => setFailed(true)}
        />
      )}
      {children}
    </div>
  )
}
