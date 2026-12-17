'use client'

import { useEffect, useRef } from 'react'
import JsBarcode from 'jsbarcode'

// Dibuja el código de barras ajustado al espacio disponible (el SVG se escala, no se desborda).
function useCodigoBarras(codigo, opciones) {
  const svgRef = useRef(null)
  useEffect(() => {
    const svg = svgRef.current
    if (!svg || !codigo) return
    try {
      JsBarcode(svg, codigo, { format: 'CODE128', displayValue: true, ...opciones })
      const w = svg.getAttribute('width')
      const h = svg.getAttribute('height')
      if (w && h) {
        svg.setAttribute('viewBox', `0 0 ${parseFloat(w)} ${parseFloat(h)}`)
        svg.removeAttribute('width')
        svg.removeAttribute('height')
      }
    } catch (err) {
      console.error('Error al generar código de barras', err)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [codigo])
  return svgRef
}

// Vista previa en pantalla
export default function EtiquetaCodigoBarras({ producto }) {
  const svgRef = useCodigoBarras(producto.codigo_barras, { width: 1.6, height: 40, fontSize: 12, margin: 4 })

  return (
    <div className="border border-neutral-300 rounded-control p-2 flex flex-col items-center justify-center w-[200px] h-[110px]">
      <p className="text-[11px] font-semibold text-neutral-800 text-center line-clamp-1 w-full">{producto.nombre}</p>
      <svg ref={svgRef} className="w-full min-h-0 flex-1" />
      <p className="text-xs font-bold text-neutral-900">Q{Number(producto.precio_venta).toFixed(2)}</p>
    </div>
  )
}

// Etiqueta para la impresora: mide ancho × alto (en milímetros). Rollo: una por página. Ticketera: a todo el ancho del papel, una debajo de otra. Hoja: varias por hoja.
export function EtiquetaImpresion({ producto, anchoMm, altoMm, modo }) {
  const svgRef = useCodigoBarras(producto.codigo_barras, { width: 2, height: 45, fontSize: 16, margin: 2 })
  const rollo = modo === 'rollo'
  const ticket = modo === 'ticket'

  return (
    <div
      className="etiqueta-impresa"
      style={{
        width: ticket ? '100%' : `${anchoMm}mm`,
        height: `${altoMm}mm`,
        pageBreakAfter: rollo ? 'always' : 'auto',
        breakAfter: rollo ? 'page' : 'auto',
        border: rollo ? 'none' : ticket ? 'none' : '0.2mm solid #999',
        // En ticketera: línea punteada para saber por dónde cortar
        borderBottom: ticket ? '0.3mm dashed #888' : undefined,
      }}
    >
      <p className="etiqueta-nombre">{producto.nombre}</p>
      <svg ref={svgRef} className="etiqueta-barras" />
      <p className="etiqueta-precio">Q{Number(producto.precio_venta).toFixed(2)}</p>
    </div>
  )
}
