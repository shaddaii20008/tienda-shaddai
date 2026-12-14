'use client'

import { useSyncExternalStore } from 'react'

// true cuando la pantalla es angosta (celular). Sirve para dibujar solo UNA versión de una lista larga
// (tarjetas en el celular, tabla en la computadora) en vez de las dos a la vez.
const CONSULTA = '(max-width: 767px)'

function suscribir(avisar) {
  const m = window.matchMedia(CONSULTA)
  m.addEventListener('change', avisar)
  return () => m.removeEventListener('change', avisar)
}

export function usePantallaChica() {
  return useSyncExternalStore(
    suscribir,
    () => window.matchMedia(CONSULTA).matches,
    () => false
  )
}
