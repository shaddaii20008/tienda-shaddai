'use client'

import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import EtiquetaCodigoBarras, { EtiquetaImpresion } from './EtiquetaCodigoBarras'

// Tamaños de etiqueta. "ticket": ticketera de rollo, etiquetas una debajo de otra a todo el ancho del papel (usa el papel que elijas en la ventana de impresión). "rollo": una etiqueta por página del tamaño exacto del sticker. "hoja": varias por hoja carta.
const TAMANOS = [
  { id: 'ticket80', nombre: 'Ticketera 80 mm (Epson TM-T20)', ancho: 72, alto: 32, tipo: 'ticket' },
  { id: '50x30', nombre: '50 × 30 mm (rollo)', ancho: 50, alto: 30, tipo: 'rollo' },
  { id: '40x25', nombre: '40 × 25 mm (rollo)', ancho: 40, alto: 25, tipo: 'rollo' },
  { id: '60x40', nombre: '60 × 40 mm (rollo)', ancho: 60, alto: 40, tipo: 'rollo' },
  { id: '38x25', nombre: '38 × 25 mm (rollo)', ancho: 38, alto: 25, tipo: 'rollo' },
  { id: 'hoja', nombre: 'Hoja carta (varias por hoja)', ancho: 50, alto: 30, tipo: 'hoja' },
]

function tamanoGuardado() {
  try {
    const id = typeof window !== 'undefined' ? window.localStorage.getItem('etiqueta_tamano') : null
    return TAMANOS.some((t) => t.id === id) ? id : 'ticket80'
  } catch {
    return 'ticket80'
  }
}

export default function ModalImprimirEtiquetas({ open, onOpenChange, productos }) {
  const [tamanoId, setTamanoId] = useState(tamanoGuardado)
  const tamano = TAMANOS.find((t) => t.id === tamanoId) || TAMANOS[0]
  const esRollo = tamano.tipo === 'rollo'
  const esTicket = tamano.tipo === 'ticket'

  function cambiarTamano(id) {
    setTamanoId(id)
    try { window.localStorage.setItem('etiqueta_tamano', id) } catch {}
  }

  function imprimir() {
    window.print()
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>Etiquetas a imprimir ({productos.length})</DialogTitle>
        </DialogHeader>

        <label className="flex items-center gap-2 text-sm text-neutral-700">
          Tamaño de la etiqueta
          <select
            value={tamanoId}
            onChange={(e) => cambiarTamano(e.target.value)}
            className="h-9 rounded-control border border-neutral-300 bg-white px-2 text-sm"
          >
            {TAMANOS.map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}
          </select>
        </label>

        <div className="flex flex-wrap gap-3 justify-center py-2 max-h-[45dvh] overflow-y-auto">
          {productos.map((p) => (
            <EtiquetaCodigoBarras key={p.id} producto={p} />
          ))}
        </div>

        <Button onClick={imprimir} className="w-full">
          {esRollo ? `Imprimir (${productos.length} etiqueta${productos.length === 1 ? '' : 's'}, una por página)` : 'Imprimir'}
        </Button>
      </DialogContent>

      {/* Lo único que sale en papel: solo las etiquetas, sin el resto de la pantalla. Se oculta en pantalla. */}
      {open && typeof document !== 'undefined' && createPortal(
        <div id="zona-impresion">
          <style>{esRollo
            ? `@page { size: ${tamano.ancho}mm ${tamano.alto}mm; margin: 0; }`
            : esTicket
              ? `@page { margin: 0; }`
              : `@page { size: letter; margin: 8mm; }`}
          </style>
          <div className={esRollo ? 'zona-rollo' : esTicket ? 'zona-ticket' : 'zona-hoja'}>
            {productos.map((p) => (
              <EtiquetaImpresion key={p.id} producto={p} anchoMm={tamano.ancho} altoMm={tamano.alto} modo={tamano.tipo} />
            ))}
          </div>
        </div>,
        document.body
      )}
    </Dialog>
  )
}
