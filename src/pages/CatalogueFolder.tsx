import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import type { CatalogueCase } from '../api/client'
import { CaseCover } from '../components/CaseCover'
import { IconCheck, IconNext } from '../components/Icons'
import { CaseFacts } from './CaseFacts'
import { formatPrice, genreLabel } from './catalogueFormat'

/** One case on the shelf: the folder opens its page (the title link stretches over the whole folder). */
export function CatalogueFolder({
  item,
  owned = false,
  eager,
  headingLevel = 2,
}: {
  item: CatalogueCase
  owned?: boolean
  eager: boolean
  /** 3 when the shelf sits under its own section heading (the empty case list). */
  headingLevel?: 2 | 3
}) {
  const { t, i18n } = useTranslation()
  const Title = headingLevel === 3 ? 'h3' : 'h2'
  return (
    <li className={`cat-folder${item.genre ? '' : ' cat-folder--untabbed'}`}>
      {item.genre && <span className="cat-folder__tab">{genreLabel(item.genre, t)}</span>}
      <CaseCover title={item.title} url={item.coverUrl} eager={eager} />
      <div className="cat-folder__body">
        <Title className="cat-folder__title">
          <Link className="cat-folder__link" to={`/lead/catalogo/${encodeURIComponent(item.id)}`}>
            {item.title}
          </Link>
        </Title>
        <CaseFacts item={item} />
        <div className="cat-folder__ticket">
          {owned ? (
            <span className="cat-owned">
              <IconCheck size={16} />
              {t('catalogue.owned')}
            </span>
          ) : (
            <span className="cat-price">
              <span className="sr-only">{t('catalogue.price')}: </span>
              {formatPrice(item.price, i18n.language)}
            </span>
          )}
          <span className="cat-folder__go" aria-hidden="true">
            <span>{t('catalogue.details')}</span>
            <IconNext size={18} />
          </span>
        </div>
      </div>
    </li>
  )
}
