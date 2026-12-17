'use client'

import { useEffect, useState } from 'react'

// true en celulares/tablets (pantalla táctil como método principal) y también en ventanas angostas (menos de 768 px).
// En una PC normal con ventana ancha da false, así se esconde la cámara que ahí no se usa.
export function useEsMovil() {
  const [esMovil, setEsMovil] = useState(false)

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return
    const consulta = window.matchMedia('(pointer: coarse), (max-width: 767px)')
    const actualizar = () => setEsMovil(consulta.matches)
    actualizar()
    consulta.addEventListener('change', actualizar)
    return () => consulta.removeEventListener('change', actualizar)
  }, [])

  return esMovil
}
