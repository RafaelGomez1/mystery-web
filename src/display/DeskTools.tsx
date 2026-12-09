import type { RefObject } from 'react'

/** The marker, the pencil and the eraser, seen from above. Only ever moved by the note animations. */
type ToolRef = RefObject<HTMLDivElement | null>

export function DeskTools({ marker, pencil, eraser }: { marker: ToolRef; pencil: ToolRef; eraser: ToolRef }) {
  return (
    <div className="dk-tools" aria-hidden="true">
      <div className="dk-tool dk-tool--marker" ref={marker}>
        <svg viewBox="0 0 200 36">
          <path d="M0 18 L7 13.5 L7 22.5 Z" fill="#0d0d0d" />
          <path d="M7 12 L24 8 L24 28 L7 24 Z" fill="#6e6f73" />
          <rect x="24" y="5" width="150" height="26" rx="3" fill="#1b1b1d" />
          <rect x="28" y="8" width="142" height="3" rx="1.5" fill="#fff" opacity="0.16" />
          <rect x="174" y="4" width="24" height="28" rx="6" fill="#111" />
          <rect x="96" y="5" width="2" height="26" fill="#e8c547" opacity="0.8" />
        </svg>
      </div>
      <div className="dk-tool dk-tool--pencil" ref={pencil}>
        <svg viewBox="0 0 200 26">
          <path d="M0 13 L7 10.6 L7 15.4 Z" fill="#2a2a2e" />
          <path d="M7 10.6 L28 3 L28 23 L7 15.4 Z" fill="#d9b88d" />
          <path d="M28 3 l3 3 l3 -3 l3 3 l3 -3 v20 l-3 -3 l-3 3 l-3 -3 l-3 3 Z" fill="#2f2f34" />
          <rect x="34" y="3" width="134" height="20" fill="#2f2f34" />
          <rect x="34" y="9" width="134" height="1.2" fill="#000" opacity="0.35" />
          <rect x="34" y="16" width="134" height="1.2" fill="#000" opacity="0.35" />
          <rect x="34" y="4" width="134" height="2.4" fill="#fff" opacity="0.12" />
          <rect x="168" y="2.5" width="16" height="21" fill="#c9a23f" />
          <rect x="172" y="2.5" width="1.4" height="21" fill="#7a6112" />
          <rect x="178" y="2.5" width="1.4" height="21" fill="#7a6112" />
          <rect x="184" y="3" width="15" height="20" rx="4" fill="#d48f87" />
        </svg>
      </div>
      <div className="dk-tool dk-tool--eraser" ref={eraser}>
        <svg viewBox="0 0 120 56">
          <path d="M6 14 Q2 14 2 20 L2 44 Q2 52 10 52 L116 52 L116 14 Z" fill="#b87a72" />
          <path d="M6 6 Q2 6 2 12 L2 40 Q2 46 8 46 L116 46 L116 6 Z" fill="#e3a59c" />
          <path d="M2 30 L2 40 Q2 46 8 46 L24 46 L22 30 Z" fill="#9d8580" opacity="0.55" />
          <rect x="6" y="9" width="40" height="3" rx="1.5" fill="#fff" opacity="0.25" />
          <rect x="52" y="4" width="66" height="50" rx="2" fill="#26262a" />
          <rect x="52" y="4" width="66" height="4" fill="#fff" opacity="0.08" />
          <rect x="58" y="27" width="54" height="1.6" fill="#e8c547" opacity="0.7" />
        </svg>
      </div>
    </div>
  )
}

const WIRES = Array.from({ length: 28 }, (_, i) => {
  const a = (i / 28) * Math.PI * 2
  return `M${50 + 29 * Math.cos(a)} ${50 + 29 * Math.sin(a)}L${50 + 46 * Math.cos(a)} ${50 + 46 * Math.sin(a)}`
}).join('')

/** A wire wastebasket seen from above. The rim is its own layer so a ball dropping in goes under it. */
export function Wastebasket({ binRef, label }: { binRef: RefObject<HTMLDivElement | null>; label: string }) {
  return (
    <div className="dk-bin" ref={binRef} role="img" aria-label={label}>
      <svg className="dk-bin__in" viewBox="0 0 100 100" aria-hidden="true">
        <defs>
          <radialGradient id="dk-bin-g" cx="50%" cy="50%" r="50%">
            <stop offset="0" stopColor="#1b1b1c" />
            <stop offset="0.62" stopColor="#101011" />
            <stop offset="1" stopColor="#060606" />
          </radialGradient>
        </defs>
        <circle cx="50" cy="50" r="47" fill="url(#dk-bin-g)" />
        <path d={WIRES} stroke="#3a3b3e" strokeWidth="0.9" />
        <circle cx="50" cy="50" r="29" fill="#141415" stroke="#303134" strokeWidth="1.1" />
        <circle cx="50" cy="50" r="38" fill="none" stroke="#2b2c2f" strokeWidth="0.8" />
      </svg>
      <svg className="dk-bin__rim" viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="47" fill="none" stroke="#5a5b60" strokeWidth="4.2" />
        <path d="M14 34 A40 40 0 0 1 50 6.5" fill="none" stroke="#9a9ba0" strokeWidth="1.4" strokeLinecap="round" opacity="0.55" />
      </svg>
    </div>
  )
}
