import { useRef, useLayoutEffect } from 'react'
declare function YzControls(root: HTMLElement): { destroy: () => void }
export function useControls<T extends HTMLElement>(id: string) {
  const ref = useRef<T>(null)
  useLayoutEffect(() => {
    if (!ref.current) return
    const control = YzControls(ref.current)
    return () => control.destroy()
  }, [id])
  return ref
}
