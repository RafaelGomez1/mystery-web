import type { ReactNode } from 'react'
import '../styles/perfprobe.css'
import type { SpanName } from './perf'
import type { KeyKind } from './perfRecorder'
import { usePerfRecorder } from './usePerfRecorder'
import { useMediaQuery } from './useMediaQuery'

/** The plan's target for the LG (docs/plan-display-tv-performance.md): no key and no freeze takes longer. */
const TARGET_MS = 100

const KEYS: Record<KeyKind, string> = { portrait: 'Cambiar de retrato', other: 'Otras teclas' }
const SPANS: Record<SpanName, string> = {
  portrait: 'Cambio de retrato',
  ticketPrint: 'Mensaje: impresión',
  ticketFly: 'Mensaje: vuelo',
  postitAdd: 'Post-it: escribir',
  postitEdit: 'Post-it: corregir',
  postitRemove: 'Post-it: tirar',
  bookAdd: 'Libreta: escribir',
  bookEdit: 'Libreta: corregir',
  bookRemove: 'Libreta: borrar',
  phone: 'Teléfono',
  unlock: 'Etapa nueva',
  solution: 'Solución',
  accusation: 'Acusación',
  finale: 'Final',
}

/** "Chrome 120", and the TV system when it says so: what decides which code a TV can run. */
function browserOf(ua: string): string {
  const engine = /(Chrom(?:e|ium)|Firefox|Version)\/(\d+)/.exec(ua)
  const tv = /(Web0S|webOS|Tizen)[^;)]*/.exec(ua)
  return [engine ? `${engine[1] === 'Version' ? 'Safari' : engine[1]} ${engine[2]}` : ua.slice(0, 60), tv?.[0].trim()].filter(Boolean).join(' · ')
}

const ms = (value: number) => Math.round(value).toString()

function Time({ value }: { value: number }) {
  return <td className={value > TARGET_MS ? 'is-over' : undefined}>{ms(value)}</td>
}

function Table({ head, children }: { head: string[]; children: ReactNode }) {
  return (
    <table>
      <thead>
        <tr>
          {head.map((h) => (
            <th key={h} scope="col">
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  )
}

/**
 * A readout for finding out how well a TV moves: open any Display address with `?perf`, play for a minute and
 * photograph it. It only reports: nothing on it can be focused or clicked, and nothing leaves the screen.
 */
export default function PerfProbe() {
  const { keys, spans } = usePerfRecorder()
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)')
  const keyRows = (Object.keys(KEYS) as KeyKind[]).flatMap((kind) => (keys[kind] ? [{ kind, ...keys[kind] }] : []))
  const spanRows = (Object.keys(SPANS) as SpanName[]).flatMap((name) => (spans[name] ? [{ name, ...spans[name] }] : []))

  return (
    <aside className="perfprobe" aria-hidden="true">
      <p>
        {browserOf(navigator.userAgent)} · versión {__COMMIT__}
      </p>
      <p>
        {window.innerWidth}×{window.innerHeight} a {Number(window.devicePixelRatio.toFixed(2))}x · {navigator.hardwareConcurrency ?? '?'} núcleos
        {reduced ? ' · movimiento reducido' : ''}
      </p>
      {keyRows.length === 0 && spanRows.length === 0 ? <p>Usa el tablero con el mando: aquí saldrán las medidas.</p> : null}
      {keyRows.length > 0 ? (
        <Table head={[`Tecla (meta ${TARGET_MS} ms)`, 'Veces', 'Mediana', 'Peor']}>
          {keyRows.map((row) => (
            <tr key={row.kind}>
              <th scope="row">{KEYS[row.kind]}</th>
              <td>{row.count}</td>
              <Time value={row.median} />
              <Time value={row.worst} />
            </tr>
          ))}
        </Table>
      ) : null}
      {spanRows.length > 0 ? (
        <Table head={[`Parón (meta ${TARGET_MS} ms)`, 'Veces', 'Mediana', 'Peor', 'Perdido']}>
          {spanRows.map((row) => (
            <tr key={row.name}>
              <th scope="row">{SPANS[row.name]}</th>
              <td>{row.count}</td>
              <Time value={row.median} />
              <Time value={row.freeze} />
              <td>{Math.round(row.lost * 100)}%</td>
            </tr>
          ))}
        </Table>
      ) : null}
    </aside>
  )
}
