'use client'

import { useEffect, useState } from 'react'

// true solo en celulares/tablets (pantalla táctil como método principal).
// En una PC normal da false, así se esconde la cámara que ahí no se usa.
export function useEsMovil() {
  const [esMovil, setEsMovil] = useState(false)

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return
    const consulta = window.matchMedia('(pointer: coarse)')
    const actualizar = () => setEsMovil(consulta.matches)
    actualizar()
    consulta.addEventListener('change', actualizar)
    return () => consulta.removeEventListener('change', actualizar)
  }, [])

  return esMovil
}
