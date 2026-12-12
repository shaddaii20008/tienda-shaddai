'use client'

import { useState, useMemo, useEffect } from 'react'
import { coincide, palabras } from '@/lib/buscar'
import { Minus, Plus, ShoppingBag, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'

export default function ListaProductosSinCodigo({ open, onOpenChange, productos, onConfirmar, textoConfirmar = 'Agregar' }) {
  const [cantidades, setCantidades] = useState({})
  const [busqueda, setBusqueda] = useState('')

  // Siempre arranca en cero cada vez que se abre, aunque el modal no se haya
  // "recargado" del todo por dentro — así nunca queda pegada una cantidad vieja.
  useEffect(() => {
    if (open) {
      setCantidades({})
      setBusqueda('')
    }
  }, [open])

  const sinCodigo = useMemo(
    () => productos.filter((p) => !p.codigo_barras || !p.codigo_barras.trim()),
    [productos]
  )

  // Busca por palabras sueltas, sin importar mayúsculas, tildes ni el orden ("max club" encuentra "Galletas Club Max")
  const filtrados = useMemo(() => {
    const ps = palabras(busqueda)
    if (ps.length === 0) return sinCodigo
    return sinCodigo.filter((p) => coincide(ps, p.nombre, p.categorias?.nombre))
  }, [sinCodigo, busqueda])

  function ajustar(id, delta) {
    setCantidades((c) => {
      const actual = c[id] || 0
      const nueva = Math.max(0, actual + delta)
      return { ...c, [id]: nueva }
    })
  }

  const totalSeleccionado = Object.values(cantidades).reduce((s, c) => s + c, 0)

  function confirmar() {
    const seleccion = Object.entries(cantidades)
      .filter(([, cantidad]) => cantidad > 0)
      .map(([id, cantidad]) => ({ producto: sinCodigo.find((p) => p.id === id), cantidad }))
      .filter((s) => s.producto)

    if (seleccion.length === 0) return

    onConfirmar(seleccion)
    setCantidades({})
    onOpenChange(false)
  }

  function cerrar() {
    setCantidades({})
    setBusqueda('')
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && cerrar()}>
      <DialogContent className="rounded-2xl max-w-md">
        <DialogHeader>
          <DialogTitle>Productos sin código</DialogTitle>
        </DialogHeader>
        <p className="text-xs text-neutral-400 -mt-2">Pan, huevos, dulces y otros productos sueltos</p>

        {sinCodigo.length > 0 && (
          <div className="relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
            <Input
              placeholder="Buscar por nombre..."
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              className="pl-9"
              autoFocus
            />
          </div>
        )}

        {sinCodigo.length === 0 ? (
          <p className="text-sm text-neutral-400 py-6 text-center">
            No tienes productos sin código de barras registrados todavía.
          </p>
        ) : filtrados.length === 0 ? (
          <p className="text-sm text-neutral-400 py-6 text-center">
            Ningún producto coincide con "{busqueda}"
          </p>
        ) : (
          <div className="max-h-96 overflow-y-auto divide-y divide-neutral-100 -mx-1">
            {filtrados.map((p) => {
              const cantidad = cantidades[p.id] || 0
              return (
                <div key={p.id} className="flex items-center gap-3 px-1 py-2.5">
                  <div className="w-10 h-10 rounded-lg bg-neutral-100 shrink-0 overflow-hidden flex items-center justify-center">
                    {p.imagen_url ? (
                      <img referrerPolicy="no-referrer" src={p.imagen_url} alt={p.nombre} className="w-full h-full object-cover" />
                    ) : (
                      <ShoppingBag size={16} className="text-neutral-300" />
                    )}
                  </div>
                  <span className="flex-1 text-sm text-neutral-700 truncate">{p.nombre}</span>
                  <div className="flex items-center gap-1.5 bg-neutral-100 rounded-md px-1 py-1 shrink-0">
                    <button
                      onClick={() => ajustar(p.id, -1)}
                      disabled={cantidad === 0}
                      className="w-6 h-6 rounded-md flex items-center justify-center text-neutral-500 disabled:opacity-30"
                    >
                      <Minus size={13} />
                    </button>
                    <span className="text-sm font-semibold w-5 text-center">{cantidad}</span>
                    <button
                      onClick={() => ajustar(p.id, 1)}
                      className="w-6 h-6 rounded-md flex items-center justify-center text-neutral-500"
                    >
                      <Plus size={13} />
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}

        <Button
          onClick={confirmar}
          disabled={totalSeleccionado === 0}
          className="bg-neutral-900 hover:bg-neutral-800 w-full"
        >
          {textoConfirmar} ({totalSeleccionado})
        </Button>
      </DialogContent>
    </Dialog>
  )
}
