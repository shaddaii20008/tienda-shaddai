'use client'

import { useEffect, useRef } from 'react'
import JsBarcode from 'jsbarcode'

export default function EtiquetaCodigoBarras({ producto }) {
  const svgRef = useRef(null)

  useEffect(() => {
    if (svgRef.current && producto.codigo_barras) {
      try {
        JsBarcode(svgRef.current, producto.codigo_barras, {
          format: 'CODE128',
          width: 1.6,
          height: 40,
          fontSize: 12,
          margin: 4,
          displayValue: true,
        })
      } catch (err) {
        console.error('Error al generar código de barras', err)
      }
    }
  }, [producto.codigo_barras])

  return (
    <div className="etiqueta-imprimir border border-neutral-300 rounded-control p-2 flex flex-col items-center justify-center w-[200px] h-[110px] break-inside-avoid">
      <p className="text-[11px] font-semibold text-neutral-800 text-center line-clamp-1 w-full">{producto.nombre}</p>
      <svg ref={svgRef} className="w-full" />
      <p className="text-xs font-bold text-neutral-900">Q{Number(producto.precio_venta).toFixed(2)}</p>
    </div>
  )
}
