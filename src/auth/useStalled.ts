import { useEffect, useState } from 'react'

/** True once `waiting` has been true for `ms` without interruption. */
export function useStalled(waiting: boolean, ms: number) {
  const [stalled, setStalled] = useState(false)
  useEffect(() => {
    if (!waiting) return
    const id = setTimeout(() => setStalled(true), ms)
    return () => {
      clearTimeout(id)
      setStalled(false)
    }
  }, [waiting, ms])
  return stalled
}
