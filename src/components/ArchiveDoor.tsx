import { useEffect, useEffectEvent, useRef, type ReactNode } from 'react'

/**
 * A police officer seen from the front, hands on hips: peaked cap with visor, ears, neck, broad shoulders, arms bent
 * out to the elbows (the gaps between arm and body are cut out with even-odd), duty belt with holster and pouch, legs
 * apart. An original drawing for this scene. The same path is his soft shadow behind the frosted glass and his sharp
 * silhouette in the office once the door opens.
 */
const OFFICER =
  'M150 30 C166 30 182 31 188 35 C191 37 190 41 186 45 L177 56 L178 62 C182 64 182 68 178 70 C175 72 172 73 169 73 C172 76 174 80 174 84 C177 84 179 88 178 93 C177 98 175 99 172 99 C171 106 167 112 161 115 L164 126 C175 130 192 135 208 141 C218 145 224 155 225 168 C230 196 252 226 268 244 C274 251 272 264 262 268 C246 274 226 282 212 287 C206 289 200 288 197 286 L197 293 C204 294 206 308 199 311 C198 318 198 326 197 336 C198 380 202 430 205 480 C208 540 214 580 218 605 C228 606 237 612 236 621 C236 627 231 630 222 630 L192 630 C188 630 186 627 187 622 L188 606 C184 570 174 520 168 480 C162 430 157 380 153 352 C152 344 148 344 147 352 C143 380 138 430 132 480 C126 520 116 570 112 606 L113 622 C114 627 112 630 108 630 L78 630 C69 630 64 627 64 621 C64 612 72 606 82 605 C86 580 92 540 95 480 C98 430 102 380 103 336 C102 330 101 322 100 316 C92 318 86 312 87 300 C88 292 94 290 101 291 L103 286 C100 288 94 289 88 287 C74 282 54 274 38 268 C28 264 26 251 32 244 C48 226 70 196 75 168 C76 155 82 145 92 141 C108 135 125 130 136 126 L139 115 C133 112 129 106 128 99 C125 99 123 98 122 93 C121 88 123 84 126 84 C126 80 128 76 131 73 C128 73 125 72 122 70 C118 68 118 64 122 62 L123 56 L114 45 C110 41 109 37 112 35 C118 31 134 30 150 30 Z M194 196 C206 214 224 232 240 246 C230 254 216 264 206 272 C201 250 197 224 194 196 Z M106 196 C94 214 76 232 60 246 C70 254 84 264 94 272 C99 250 103 224 106 196 Z'

/** How far the officer's shadow drifts toward the pointer, as a share of the door frame's width (each way). */
const DRIFT = 0.16

function Officer() {
  return (
    <svg viewBox="0 0 300 640" preserveAspectRatio="xMidYMin meet" focusable="false">
      <path fillRule="evenodd" d={OFFICER} />
    </svg>
  )
}

/** Nickel lever handle on a tall rosette plate with a keyhole, lit from the upper left. */
function Handle() {
  return (
    <div className="door-scene__handle" aria-hidden="true">
      <svg className="door-scene__plate" viewBox="0 0 34 170" focusable="false">
        <defs>
          <linearGradient id="door-ni-plate" x1="0" x2="1">
            <stop offset="0" stopColor="#55585b" />
            <stop offset=".2" stopColor="#cfd1d3" />
            <stop offset=".48" stopColor="#8f9295" />
            <stop offset=".82" stopColor="#4c4f52" />
            <stop offset="1" stopColor="#2e3032" />
          </linearGradient>
        </defs>
        <rect x="1" y="1" width="32" height="168" rx="16" fill="url(#door-ni-plate)" stroke="#202224" />
        <rect x="4.5" y="4.5" width="25" height="161" rx="12.5" fill="none" stroke="#fff" strokeOpacity=".22" />
        <circle cx="17" cy="16" r="2.6" fill="#3b3d3f" />
        <path d="M15 16h4" stroke="#1c1d1e" />
        <circle cx="17" cy="154" r="2.6" fill="#3b3d3f" />
        <path d="M15.5 152.6l3 2.8" stroke="#1c1d1e" />
        <circle cx="17" cy="120" r="4.4" fill="#0c0c0c" />
        <path d="M14.4 122h5.2l1.3 12.5h-7.8z" fill="#0c0c0c" />
      </svg>
      <span className="door-scene__lever">
        <svg viewBox="0 0 96 30" focusable="false">
          <defs>
            <linearGradient id="door-ni-arm" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#e3e5e6" />
              <stop offset=".35" stopColor="#a3a6a9" />
              <stop offset=".7" stopColor="#5f6265" />
              <stop offset="1" stopColor="#36383a" />
            </linearGradient>
            <radialGradient id="door-ni-rose" cx=".38" cy=".32" r=".75">
              <stop offset="0" stopColor="#f2f3f4" />
              <stop offset=".45" stopColor="#9a9da0" />
              <stop offset="1" stopColor="#3a3c3e" />
            </radialGradient>
          </defs>
          <path
            d="M81 9 C60 8 32 7.5 12 9 C5 9.6 2 12 2 15 C2 18 5 20.4 12 21 C32 22.5 60 22 81 21 Z"
            fill="url(#door-ni-arm)"
            stroke="#2a2c2e"
            strokeWidth=".8"
          />
          <path d="M14 11.6 C34 10.4 58 10.4 77 11" fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="1.2" strokeLinecap="round" />
          <circle cx="81" cy="15" r="13" fill="url(#door-ni-rose)" stroke="#2a2c2e" strokeWidth=".8" />
          <circle cx="81" cy="15" r="8.5" fill="none" stroke="#fff" strokeOpacity=".25" />
        </svg>
      </span>
    </div>
  )
}

type Props = {
  /** The redirect to Google has started: the door swings open into the office and the view walks through. */
  opening: boolean
  /** Sign in failed or stalled: the door swings shut with a thud and the officer is back behind the glass. */
  shut: boolean
  /** Painted on the frosted glass: the heading and the line under it. */
  sign: ReactNode
  /** Mounted in the bell plate on the lower panel: the Google button and any note. */
  children: ReactNode
}

/**
 * The archive's office door, seen from a dark corridor: the sign-in scene. Wood door with frosted glass and painted
 * lettering, a nickel lever, and a bell plate holding the sign-in button. Behind the glass stands an officer whose
 * shadow drifts toward the pointer. The sign and the plate are real page content that ride on the door; every other
 * layer is `aria-hidden`, and the button's `aria-busy` and the note's `role="alert"` carry the state.
 */
export function ArchiveDoor({ opening, shut, sign, children }: Props) {
  const frame = useRef<HTMLDivElement>(null)
  const isOpening = useEffectEvent(() => opening)

  // The light touch: the officer turns toward the pointer, or toward the last tap. Never while the door opens, and
  // never under reduced motion. One write per frame, to a custom property the CSS eases.
  useEffect(() => {
    const el = frame.current
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let raf = 0
    let x = 0
    const apply = () => {
      raf = 0
      if (isOpening()) return
      const r = el.getBoundingClientRect()
      const k = Math.max(-1, Math.min(1, (x - (r.left + r.width / 2)) / (window.innerWidth / 2)))
      el.style.setProperty('--door-drift', `${(k * r.width * DRIFT).toFixed(1)}px`)
    }
    const follow = (e: PointerEvent) => {
      if (isOpening()) return
      x = e.clientX
      if (!raf) raf = requestAnimationFrame(apply)
    }
    window.addEventListener('pointermove', follow, { passive: true })
    window.addEventListener('pointerdown', follow, { passive: true })
    return () => {
      window.removeEventListener('pointermove', follow)
      window.removeEventListener('pointerdown', follow)
      cancelAnimationFrame(raf)
    }
  }, [])

  const state = opening ? ' is-opening' : shut ? ' is-shut' : ''
  return (
    <div className={`door-scene${state}`}>
      <div className="door-scene__corridor">
        <div className="door-scene__wainscot" aria-hidden="true" />
        <div className="door-scene__frame" ref={frame}>
          <div className="door-scene__office" aria-hidden="true">
            <i className="door-scene__blinds" />
            <i className="door-scene__lamplight" />
            <i className="door-scene__desk" />
            <i className="door-scene__lamp" />
            <i className="door-scene__brighter" />
            <span className="door-scene__walker">
              <span className="door-scene__figure">
                <span>
                  <Officer />
                </span>
              </span>
            </span>
          </div>
          <div className="door-scene__door">
            <div className="door-scene__body">
              <div className="door-scene__bead">
                <div className="door-scene__glass">
                  <i className="door-scene__lit" aria-hidden="true" />
                  <i className="door-scene__lit-up" aria-hidden="true" />
                  <span className="door-scene__walker" aria-hidden="true">
                    <span className="door-scene__figure">
                      <span className="door-scene__far">
                        <Officer />
                      </span>
                      <span className="door-scene__near">
                        <Officer />
                      </span>
                    </span>
                  </span>
                  <i className="door-scene__frost" aria-hidden="true" />
                  <i className="door-scene__edge" aria-hidden="true" />
                  <i className="door-scene__sheen" aria-hidden="true" />
                  <div className="door-scene__sign">{sign}</div>
                </div>
              </div>
              <div className="door-scene__rail">
                <Handle />
              </div>
              <div className="door-scene__panel">
                <div className="door-scene__bell">
                  <i className="door-scene__screw" aria-hidden="true" />
                  <i className="door-scene__screw" aria-hidden="true" />
                  <i className="door-scene__screw" aria-hidden="true" />
                  <i className="door-scene__screw" aria-hidden="true" />
                  <div className="door-scene__face">{children}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div className="door-scene__flood" aria-hidden="true" />
    </div>
  )
}
