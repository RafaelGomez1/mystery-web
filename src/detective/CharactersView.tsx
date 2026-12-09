import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Character } from '../api/client'
import { IconPeople } from '../components/Icons'

function Portrait({ character }: { character: Character }) {
  return character.imageUrl ? <img src={character.imageUrl} alt="" width={200} height={260} loading="lazy" /> : <IconPeople size={40} />
}

/** A larger card for one character: photo and name only. A bottom sheet on a phone, a modal on larger screens. */
function CharacterCard({ character, onClose }: { character?: Character; onClose: () => void }) {
  const { t } = useTranslation()
  const ref = useRef<HTMLDialogElement>(null)
  const [drag, setDrag] = useState(0)
  const start = useRef<number | null>(null)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (character && !dialog.open) dialog.showModal()
    if (!character && dialog.open) dialog.close()
  }, [character])

  const down = (e: React.PointerEvent) => {
    start.current = e.clientY
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const move = (e: React.PointerEvent) => {
    if (start.current !== null) setDrag(Math.max(0, e.clientY - start.current))
  }
  const up = () => {
    if (start.current === null) return
    start.current = null
    if (drag > 80) onClose()
    setDrag(0)
  }

  return (
    <dialog
      ref={ref}
      className="ccard"
      aria-label={character?.name}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      style={drag ? { transform: `translateY(${drag}px)`, transition: 'none' } : undefined}
    >
      <div className="ccard__handle" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} aria-hidden="true">
        <span />
      </div>
      {character && (
        <div className="ccard__body">
          <div className="ccard__photo">
            <Portrait character={character} />
          </div>
          <p className="ccard__name">{character.name}</p>
        </div>
      )}
      <button type="button" className="btn btn--primary ccard__close" onClick={onClose}>
        {t('common.close')}
      </button>
    </dialog>
  )
}

/** The Sospechosos section: who is involved. No notes (that is the board, Display and Lead only) and no accusation. */
export function CharactersView({ characters, ruledOut = [], status, onRetry }: { characters: Character[]; ruledOut?: string[]; status: 'loading' | 'error' | 'ready'; onRetry: () => void }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState<Character>()

  return (
    <section aria-labelledby="characters-title">
      <div className="masthead__row">
        <div>
          <span className="rule-red" aria-hidden="true" />
          <h2 className="display" id="characters-title">
            {t('detective.characters.title')}
          </h2>
        </div>
        {status === 'ready' && characters.length > 0 && <p className="label">{t('detective.characters.count', { count: characters.length })}</p>}
      </div>
      {status === 'loading' && <p className="panel__muted">{t('detective.characters.loading')}</p>}
      {status === 'error' && (
        <div className="notice" role="alert">
          <span>{t('detective.characters.failed')}</span>
          <button type="button" className="btn btn--secondary" onClick={onRetry}>
            {t('common.retry')}
          </button>
        </div>
      )}
      {status === 'ready' && characters.length === 0 && <p className="panel__muted">{t('detective.characters.empty')}</p>}
      <ul className="gallery">
        {characters.map((c) => (
          <li key={c.id}>
            <button type="button" className={`polaroid-d${ruledOut.includes(c.id) ? ' is-ruled-out' : ''}`} onClick={() => setOpen(c)} aria-label={ruledOut.includes(c.id) ? undefined : t('detective.characters.open', { name: c.name })}>
              <span className="polaroid-d__photo">
                <Portrait character={c} />
                {ruledOut.includes(c.id) && <span className="polaroid-d__tag">{t('detective.outcome.ruledOut')}</span>}
              </span>{' '}
              <span className="polaroid-d__name">{c.name}</span>
            </button>
          </li>
        ))}
      </ul>
      <CharacterCard character={open} onClose={() => setOpen(undefined)} />
    </section>
  )
}
