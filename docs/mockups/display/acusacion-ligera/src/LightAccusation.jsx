import { useRef } from 'react'
import { Tape } from '../../../../../src/components/Tape'
import { cue, useChoreography } from '../../../../../src/display/choreography'
import { play, sleep } from '../../../../../src/display/motion'

const THROW = 'cubic-bezier(0.5, 0, 0.75, 0)'
const STRIPS = [{ y: 16, r: -7, from: -1 }, { y: 78, r: 5, from: 1 }, { y: 34, r: 11, from: -1 }, { y: 66, r: -10, from: 1 }, { y: 6, r: 3, from: 1 }, { y: 92, r: -4, from: -1 }]
/** How much longer than its 1.5 s the wide strip may stay while the suspects are still going up. */
const WAIT_MS = 1500

/**
 * The app's AccusationMoment with two differences. `onCovered` is called once the strip and the dark have really
 * finished on screen, and the strips do not leave until the promise it returns is done. And with `apart` the dark and
 * the wide strip fade on their own at the end, instead of the whole screen fading as one picture.
 */
export function LightAccusation({ attemptsLeft, apart, shake, onCovered, onDone }) {
  const root = useRef(null), dim = useRef(null), seal = useRef(null), hero = useRef(null)
  useChoreography(async (signal, reduced) => {
    const strips = [...seal.current.querySelectorAll('.moment__strip')]
    const landed = () => Promise.all([dim.current, hero.current].flatMap((el) => el.getAnimations()).map((a) => a.finished.catch(() => {})))
    const ready = () => Promise.race([landed().then(onCovered), sleep(1500 + WAIT_MS, signal)])
    if (reduced) {
      hero.current.style.opacity = '1'
      void play(dim.current, [{ opacity: 0 }, { opacity: 1 }], { duration: 300 }, signal)
      await play(seal.current, [{ opacity: 0 }, { opacity: 1 }], { duration: 300 }, signal)
      await Promise.all([ready(), sleep(2400, signal)])
      await play(root.current, [{ opacity: 1 }, { opacity: 0 }], { duration: 380 }, signal)
      return
    }
    void play(dim.current, [{ opacity: 0 }, { opacity: 0.85 }], { duration: 300 }, signal)
    strips.forEach((el, i) => {
      void play(el, [{ opacity: 1, translate: `${STRIPS[i].from * 120}% 0` }, { opacity: 1, translate: '0 0' }], { duration: 230, delay: i * 150, easing: THROW }, signal)
      cue('tapeSlap', signal, i * 150 + 120)
    })
    await sleep(STRIPS.length * 150 + 160, signal)
    void play(dim.current, [{ opacity: 0.85 }, { opacity: 1 }], { duration: 200 }, signal)
    cue('tapeThud', signal)
    if (shake) void play(seal.current, [{ translate: '0 0' }, { translate: '0.35rem 0.2rem' }, { translate: '-0.3rem -0.15rem' }, { translate: '0.15rem 0.1rem' }, { translate: '0 0' }], { duration: 260, delay: 220, easing: 'linear' }, signal)
    await play(hero.current, [{ opacity: 1, scale: '1.35', rotate: '-2deg' }, { opacity: 1, scale: '1', rotate: '-1.2deg' }], { duration: 300, easing: 'cubic-bezier(0.55, 0, 0.6, 1.3)' }, signal)
    await Promise.all([ready(), sleep(1500, signal)])
    strips.forEach((el, i) => void play(el, [{ translate: '0 0' }, { translate: `${STRIPS[i].from * 120}% 0` }], { duration: 260, delay: i * 40, easing: THROW }, signal))
    await sleep(160, signal)
    const out = apart ? [dim.current, hero.current] : [root.current]
    await Promise.all(out.map((el) => play(el, [{ opacity: 1 }, { opacity: 0 }], { duration: 380 }, signal)))
  }, onDone, 'accusation')
  return (
    <div ref={root} className="moment moment--accusation" role="status" aria-live="polite">
      <div ref={dim} className="moment__dim" />
      <div ref={seal} className="moment__seal-all">
        {STRIPS.map((s, i) => <Tape key={i} className="moment__strip" style={{ top: `${s.y}%`, rotate: `${s.r}deg` }} text="Escena del crimen · No pasar" />)}
        <Tape ref={hero} className="moment__hero">
          <div className="moment__hero-text"><strong>¿Quién fue?</strong><small>Empieza la acusación · {attemptsLeft} intentos</small></div>
        </Tape>
      </div>
      <p className="sr-only">Empieza la acusación. ¿Quién fue? Quedan {attemptsLeft} intentos.</p>
    </div>
  )
}
