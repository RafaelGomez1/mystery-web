import { useEffect, useId, useRef, useState, type ComponentType, type ReactNode } from 'react'

type Variant = 'ghost' | 'secondary' | 'primary' | 'danger'

type Props = {
  icon: ComponentType<{ size?: number }>
  /** Accessible name. Say the action and, when it is not obvious, the object. */
  label: string
  /** Short visible tooltip when the accessible name is long (for example it quotes a whole note). `false` shows none. */
  tip?: string | false
  /** Why the button is disabled; shown in the tooltip and announced as its description. */
  reason?: string
  variant?: Variant
  size?: number
  /** Visible text next to the icon, for the one active or primary item. */
  text?: ReactNode
  disabled?: boolean
  pressed?: boolean
  type?: 'button' | 'submit'
  className?: string
  /** Class for the wrapper, for grid placement. */
  wrapClassName?: string
  /** Which edge the tooltip lines up with: `end` opens leftwards (right-placed buttons), `start` rightwards. */
  tipAlign?: 'start' | 'end'
  onClick?: () => void
  buttonRef?: (el: HTMLButtonElement | null) => void
}

const LONG_PRESS_MS = 450
const TOUCH_TIP_MS = 1800

/**
 * Icon-only action. The name is always available to assistive tech; sighted users get a tooltip on hover and keyboard
 * focus, and a long-press shows it on touch (where hover does not exist). A long-press only reads the label: the click
 * that follows it is swallowed. Target stays at the 44px floor.
 */
export function IconButton({
  icon: Icon,
  label,
  tip,
  reason,
  variant = 'ghost',
  size = 22,
  text,
  disabled,
  pressed,
  type = 'button',
  className,
  wrapClassName,
  tipAlign = 'end',
  onClick,
  buttonRef,
}: Props) {
  const tipId = useId()
  const [touchTip, setTouchTip] = useState(false)
  const timers = useRef<{ press?: number; hide?: number }>({})
  const touching = useRef(false)
  const longPressed = useRef(false)
  useEffect(() => {
    const t = timers.current
    return () => {
      window.clearTimeout(t.press)
      window.clearTimeout(t.hide)
    }
  }, [])

  const cancelPress = () => window.clearTimeout(timers.current.press)
  const tipText = (disabled && reason) || tip || label
  // Described only when the tip adds something the name does not already say.
  const describe = tipText !== label
  const hasTip = !text && tip !== false

  return (
    <span
      className={`icon-btn-wrap${wrapClassName ? ` ${wrapClassName}` : ''}`}
      // On the wrapper so a disabled button (which swallows pointer events) can still be long-pressed.
      onPointerDown={(e) => {
        touching.current = e.pointerType === 'touch'
        longPressed.current = false
        if (!touching.current || !hasTip) return
        timers.current.press = window.setTimeout(() => {
          longPressed.current = true
          setTouchTip(true)
          timers.current.hide = window.setTimeout(() => setTouchTip(false), TOUCH_TIP_MS)
        }, LONG_PRESS_MS)
      }}
      onPointerUp={cancelPress}
      onPointerCancel={cancelPress}
      onPointerLeave={cancelPress}
      onContextMenu={(e) => touching.current && e.preventDefault()}
      onKeyDown={(e) => e.key === 'Escape' && setTouchTip(false)}
    >
      <button
        ref={buttonRef}
        type={type}
        className={`icon-btn icon-btn--${variant}${text ? ' icon-btn--text' : ''}${className ? ` ${className}` : ''}`}
        aria-label={text ? undefined : label}
        aria-describedby={!hasTip || !describe ? undefined : tipId}
        aria-pressed={pressed}
        disabled={disabled}
        onClick={(e) => {
          if (longPressed.current) {
            longPressed.current = false
            e.preventDefault()
            return
          }
          onClick?.()
        }}
      >
        <Icon size={size} />
        {text && <span className="icon-btn__text">{text}</span>}
      </button>
      {hasTip && (
        <span
          id={tipId}
          role="tooltip"
          className={`icon-btn__tip icon-btn__tip--${tipAlign}${touchTip ? ' is-shown' : ''}`}
        >
          {tipText}
        </span>
      )}
    </span>
  )
}
