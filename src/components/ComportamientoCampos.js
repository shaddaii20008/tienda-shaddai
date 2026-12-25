'use client'

// Reglas que valen en TODO el sistema (se instalan una sola vez, no hay que tocar cada pantalla):
//
// 1) Campos de código y barras de búsqueda:
//    - Después de escanear (o de dar Enter) el campo queda "usado": lo siguiente que escribas o escanees
//      EMPIEZA DE CERO (no se pegan dos códigos).
//    - Al entrar al campo, el contenido queda seleccionado: si escribes, lo reemplaza.
//    - Para EDITAR un código ya escrito: doble clic.
// 2) Números: no se pueden escribir negativos (ni precios, ni costos, ni cantidades). El stock solo baja por ventas.
import { useEffect } from 'react'

const ES_CODIGO = /c[oó]d|buscar|escane|barras|sku/i

function esCampoCodigo(el) {
  if (!el || el.tagName !== 'INPUT') return false
  const tipo = (el.getAttribute('type') || 'text').toLowerCase()
  if (tipo !== 'text' && tipo !== 'search') return false
  if (el.hasAttribute('data-sin-borrado')) return false
  if (el.hasAttribute('data-codigo') || el.hasAttribute('data-buscar') || tipo === 'search') return true
  const pista = `${el.getAttribute('placeholder') || ''} ${el.getAttribute('aria-label') || ''} ${el.getAttribute('name') || ''}`
  return ES_CODIGO.test(pista)
}

function esCampoNumero(el) {
  if (!el || el.tagName !== 'INPUT') return false
  if (el.hasAttribute('data-permitir-negativo') || esCampoCodigo(el)) return false
  const tipo = (el.getAttribute('type') || 'text').toLowerCase()
  if (tipo === 'number') return true
  const modo = (el.getAttribute('inputmode') || '').toLowerCase()
  return tipo === 'text' && (modo === 'decimal' || modo === 'numeric')
}

export default function ComportamientoCampos() {
  useEffect(() => {
    let ultimaTecla = 0
    let rafaga = 0
    let temporizador = null
    let recienEnfocado = null

    const alEnfocar = (e) => {
      const el = e.target
      if (esCampoNumero(el) && el.getAttribute('type') === 'number' && el.min === '') el.min = '0'
      if (!esCampoCodigo(el)) return
      // OJO: aqui NO se marca como "usado". Si el foco llega con la primera tecla del escaner (Ventas enfoca el
      // buscador al detectar la primera tecla), marcarlo hacia que la segunda tecla borrara la primera.
      // Basta con seleccionar: lo que escribas o escanees reemplaza el contenido anterior.
      delete el.dataset.usado
      recienEnfocado = el
      try { el.select() } catch {}
    }

    // Un clic al enfocar no debe quitar la selección (si no, el siguiente texto se pegaría al anterior)
    const alSoltarMouse = (e) => {
      if (recienEnfocado && e.target === recienEnfocado && esCampoCodigo(e.target)) {
        e.preventDefault()
      }
      recienEnfocado = null
    }

    const alDobleClic = (e) => {
      const el = e.target
      if (!esCampoCodigo(el)) return
      delete el.dataset.usado
      try { const n = el.value.length; el.setSelectionRange(n, n) } catch {}
    }

    const alTeclear = (e) => {
      const el = e.target
      // ---- negativos
      if (esCampoNumero(el) && (e.key === '-' || e.key === '+' || e.key === 'e' || e.key === 'E')) {
        if (el.getAttribute('type') === 'number' || e.key === '-') e.preventDefault()
        return
      }
      if (!esCampoCodigo(el)) return
      if (e.key === 'Enter') {
        el.dataset.usado = '1'
        // CAUSA REAL de "se abre el producto y se cierra / se guarda solo": al dar Enter en el buscador la pantalla abre una
        // ventana y el cursor salta a su primer campo; el navegador entonces termina ese mismo Enter ahi y "envia" el formulario.
        // Cancelando la accion por defecto del Enter en buscadores/codigos (los handlers de cada pantalla siguen funcionando).
        if (!el.form) e.preventDefault()
        return
      }
      const imprimible = e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey
      if (!imprimible) return

      // Si el campo estaba "usado" (ya se escaneó o se dio Enter), esta tecla reemplaza todo lo anterior
      if (el.dataset.usado === '1') {
        delete el.dataset.usado
        try { el.select() } catch {}
      }

      // Detecta una ráfaga rápida de teclas (= escáner) para marcar el campo como usado cuando termina
      const ahora = Date.now()
      rafaga = ahora - ultimaTecla < 60 ? rafaga + 1 : 1
      ultimaTecla = ahora
      clearTimeout(temporizador)
      temporizador = setTimeout(() => {
        if (rafaga >= 5 && document.activeElement === el) el.dataset.usado = '1'
        rafaga = 0
      }, 250)
    }

    const alPegar = (e) => {
      const el = e.target
      if (!esCampoNumero(el)) return
      const texto = (e.clipboardData?.getData('text') || '').trim()
      if (texto.startsWith('-')) e.preventDefault()
    }

    // Respaldo: si por cualquier otro camino llega un negativo a un campo de número, se quita el signo
    const alCambiar = (e) => {
      const el = e.target
      if (!esCampoNumero(el) || el.getAttribute('type') === 'number') return
      if (typeof el.value === 'string' && el.value.includes('-')) {
        const limpio = el.value.replace(/-/g, '')
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
        setter.call(el, limpio)
        el.dispatchEvent(new Event('input', { bubbles: true }))
      }
    }

    document.addEventListener('focusin', alEnfocar, true)
    document.addEventListener('mouseup', alSoltarMouse, true)
    document.addEventListener('dblclick', alDobleClic, true)
    document.addEventListener('keydown', alTeclear, true)
    document.addEventListener('paste', alPegar, true)
    document.addEventListener('input', alCambiar, true)
    return () => {
      clearTimeout(temporizador)
      document.removeEventListener('focusin', alEnfocar, true)
      document.removeEventListener('mouseup', alSoltarMouse, true)
      document.removeEventListener('dblclick', alDobleClic, true)
      document.removeEventListener('keydown', alTeclear, true)
      document.removeEventListener('paste', alPegar, true)
      document.removeEventListener('input', alCambiar, true)
    }
  }, [])

  return null
}
