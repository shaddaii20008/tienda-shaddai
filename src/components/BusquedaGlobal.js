'use client'

import { useState, useEffect, useDeferredValue } from 'react'
import { Search, Package, Users } from 'lucide-react'
import Link from 'next/link'
import { useDatos } from '@/lib/DatosContext'
import { coincide, palabras } from '@/lib/buscar'
import { Dialog, DialogContent } from '@/components/ui/dialog'

export default function BusquedaGlobal({ open, onOpenChange }) {
  const [busqueda, setBusqueda] = useState('')
  const { productos, cargarProductos, clientes, cargarClientes } = useDatos()

  useEffect(() => {
    if (!open) setBusqueda('')
  }, [open])

  // Se busca en los productos y clientes que ya están cargados (instantáneo, sin tildes, por palabras sueltas)
  useEffect(() => {
    if (open) {
      cargarProductos()
      cargarClientes()
    }
  }, [open])

  const busquedaDiferida = useDeferredValue(busqueda)
  const ps = palabras(busquedaDiferida)
  const resultados = ps.length === 0
    ? { productos: [], clientes: [] }
    : {
        productos: productos.filter((p) => coincide(ps, p.nombre, p.codigo_barras)).slice(0, 6),
        clientes: clientes.filter((c) => coincide(ps, c.nombre, c.telefono)).slice(0, 6),
      }
  const buscando = false

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-card p-0 overflow-hidden max-w-lg top-[20%] translate-y-0">
        <div className="relative border-b border-neutral-100">
          <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-500" />
          <input
            autoFocus
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar productos, clientes..."
            className="w-full pl-11 pr-4 py-4 text-sm outline-none"
          />
          <span className="absolute right-4 top-1/2 -translate-y-1/2 text-[10px] font-medium text-neutral-500 bg-neutral-100 rounded px-1.5 py-0.5">
            ESC
          </span>
        </div>

        <div className="max-h-80 overflow-y-auto">
          {!busqueda.trim() ? (
            <p className="text-sm text-neutral-500 p-6 text-center">Escribe para buscar productos o clientes</p>
          ) : buscando ? (
            <p className="text-sm text-neutral-500 p-4">Buscando...</p>
          ) : resultados.productos.length === 0 && resultados.clientes.length === 0 ? (
            <p className="text-sm text-neutral-500 p-4">Sin resultados para "{busqueda}"</p>
          ) : (
            <>
              {resultados.productos.length > 0 && (
                <div>
                  <p className="text-[11px] font-semibold text-neutral-500 uppercase px-4 pt-3 pb-1">Productos</p>
                  {resultados.productos.map((p) => (
                    <Link
                      key={p.id}
                      href="/inventario"
                      onClick={() => onOpenChange(false)}
                      className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-neutral-700 hover:bg-neutral-50"
                    >
                      <Package size={14} className="text-neutral-500" /> {p.nombre}
                    </Link>
                  ))}
                </div>
              )}
              {resultados.clientes.length > 0 && (
                <div>
                  <p className="text-[11px] font-semibold text-neutral-500 uppercase px-4 pt-3 pb-1">Clientes</p>
                  {resultados.clientes.map((c) => (
                    <Link
                      key={c.id}
                      href="/clientes"
                      onClick={() => onOpenChange(false)}
                      className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-neutral-700 hover:bg-neutral-50"
                    >
                      <Users size={14} className="text-neutral-500" /> {c.nombre}
                    </Link>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
