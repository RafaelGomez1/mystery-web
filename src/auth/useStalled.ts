import { useEffect, useState } from 'react'

/** True once `waiting` has been true for `ms` without interruption. A new `attempt` starts the wait again. */
export function useStalled(waiting: boolean, ms: number, attempt = 0) {
  const [stalled, setStalled] = useState(false)
  useEffect(() => {
    if (!waiting) return
    const id = setTimeout(() => setStalled(true), ms)
    return () => {
      clearTimeout(id)
      setStalled(false)
    }
  }, [waiting, ms, attempt])
  return stalled
}
