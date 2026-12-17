'use client'

// Botón "Recarga" de Ventas: catálogo de paquetes Claro / Tigo para consultar (precio, qué ofrece y código completo)
// y agregar al ticket. Los códigos se marcan en otro teléfono, por eso aquí solo se muestran.
import { useState, useEffect, useMemo } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import { Plus, Search, Settings, Clock } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { COMPANIAS, formatoQ } from '@/components/RecargasConfig'

function normalizar(t) {
  return (t || '').toString().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
}

function TarjetaPaquete({ p, color, onAgregar }) {
  return (
    <div className="relative tarjeta p-3 pt-3.5 flex flex-col gap-1.5 overflow-hidden shadow-card">
      <span className="absolute inset-x-0 top-0 h-1" style={{ backgroundColor: color }} />
      <div className="flex items-start justify-between gap-2">
        <span className="font-display text-2xl font-bold leading-none text-neutral-900">{formatoQ(p.precio)}</span>
        {p.vigencia && (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-neutral-600 bg-neutral-100 rounded-full px-2 py-0.5 shrink-0">
            <Clock size={11} /> {p.vigencia}
          </span>
        )}
      </div>
      <p className="text-sm font-semibold text-neutral-900 leading-snug">{p.nombre}</p>
      {p.descripcion && <p className="text-xs text-neutral-500 leading-snug">{p.descripcion}</p>}
      <div className="mt-auto pt-1.5 flex items-end justify-between gap-2">
        <span className="font-mono text-xs leading-snug font-semibold text-neutral-800 bg-neutral-100 rounded px-1.5 py-1 break-all">{p.codigo || 'Sin código'}</span>
        <button
          type="button"
          onClick={() => onAgregar(p)}
          className="shrink-0 w-8 h-8 rounded-control bg-primary-700 text-white hover:bg-primary-800 flex items-center justify-center transition-colors"
          aria-label={`Agregar ${p.nombre} al ticket`}
          title="Agregar al ticket"
        >
          <Plus size={16} />
        </button>
      </div>
    </div>
  )
}

function FilaConsulta({ p }) {
  return (
    <div className="flex items-center justify-between gap-3 border border-neutral-200 rounded-control px-3 py-2 bg-neutral-50">
      <div className="min-w-0">
        <p className="text-sm font-medium text-neutral-800">{p.nombre}</p>
        {p.descripcion && <p className="text-xs text-neutral-500">{p.descripcion}</p>}
      </div>
      <span className="font-mono text-[11px] font-semibold text-neutral-700 bg-white border border-neutral-200 rounded px-1.5 py-1 break-all text-right">{p.codigo}</span>
    </div>
  )
}

export default function RecargaModal({ onCerrar, onAgregar }) {
  const [paquetes, setPaquetes] = useState(null) // null = cargando
  const [compania, setCompania] = useState('')
  const [categoria, setCategoria] = useState('') // '' = todas
  const [busqueda, setBusqueda] = useState('')

  useEffect(() => {
    supabase.from('recargas_paquetes').select('*').eq('activo', true).order('orden', { ascending: true }).order('precio', { ascending: true })
      .then(({ data }) => {
        const lista = data || []
        setPaquetes(lista)
        setCompania((c) => c || lista[0]?.compania || '')
      })
  }, [])

  const companiasConPaquetes = Object.keys(COMPANIAS).filter((c) => (paquetes || []).some((p) => p.compania === c))
  const deCompania = useMemo(() => (paquetes || []).filter((p) => p.compania === compania), [paquetes, compania])

  // Categorías en el orden en que se cargaron, con su cantidad
  const categorias = useMemo(() => {
    const mapa = new Map()
    deCompania.forEach((p) => {
      const c = p.categoria || 'Otros'
      mapa.set(c, (mapa.get(c) || 0) + 1)
    })
    return [...mapa.entries()]
  }, [deCompania])

  const texto = normalizar(busqueda.trim()).replace(/^q(?=\d)/, '') // "Q35" busca el precio 35
  const filtrados = deCompania.filter((p) => {
    if (categoria && (p.categoria || 'Otros') !== categoria) return false
    if (!texto) return true
    return normalizar(`${p.nombre} ${p.descripcion} ${p.vigencia} ${p.categoria} ${p.codigo} ${p.precio}`).includes(texto)
  })

  // Agrupa por categoría respetando el orden
  const grupos = []
  filtrados.forEach((p) => {
    const c = p.categoria || 'Otros'
    let g = grupos.find((x) => x.categoria === c)
    if (!g) { g = { categoria: c, items: [] }; grupos.push(g) }
    g.items.push(p)
  })

  function elegirCompania(c) {
    setCompania(c)
    setCategoria('')
  }

  const color = COMPANIAS[compania]?.color

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && onCerrar()}>
      <DialogContent size="xl">
        <DialogHeader><DialogTitle>Recarga</DialogTitle></DialogHeader>

        {paquetes === null ? (
          <p className="text-sm text-neutral-500 py-6 text-center">Cargando paquetes...</p>
        ) : paquetes.length === 0 ? (
          <div className="py-4 text-center grid gap-3">
            <p className="text-sm text-neutral-500">Todavía no hay paquetes. Corre el archivo 6-recargas.sql en Supabase o agrégalos en Ajustes.</p>
            <Link href="/configuracion" className="justify-self-center">
              <Button variant="outline"><Settings size={15} /> Ir a Ajustes</Button>
            </Link>
          </div>
        ) : (
          <div className="grid gap-3 min-w-0">
            <div className="flex gap-2">
              {companiasConPaquetes.map((c) => (
                <button key={c} type="button" onClick={() => elegirCompania(c)} className={`chip flex-1 !h-11 text-base ${compania === c ? 'chip-on' : 'chip-off'}`}>
                  <span className="w-3 h-3 rounded-full" style={{ backgroundColor: COMPANIAS[c].color }} />
                  {COMPANIAS[c].nombre}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
              <input
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar por precio, GB, días o código…"
                className="w-full h-10 rounded-control border border-neutral-200 bg-white pl-9 pr-3 text-sm outline-none focus:border-primary-600 focus:ring-2 focus:ring-primary-700/20"
              />
            </div>

            <div className="flex gap-1.5 overflow-x-auto pb-1">
              <button type="button" onClick={() => setCategoria('')} className={`chip shrink-0 ${categoria === '' ? 'chip-on' : 'chip-off'}`}>
                Todos <span className="opacity-60">{deCompania.length}</span>
              </button>
              {categorias.map(([c, n]) => (
                <button key={c} type="button" onClick={() => setCategoria(c)} className={`chip shrink-0 ${categoria === c ? 'chip-on' : 'chip-off'}`}>
                  {c} <span className="opacity-60">{n}</span>
                </button>
              ))}
            </div>

            <div className="max-h-[56vh] overflow-y-auto pr-1 grid gap-5">
              {grupos.length === 0 && <p className="text-sm text-neutral-500 text-center py-6">No hay paquetes con ese filtro.</p>}
              {grupos.map((g) => {
                const vendibles = g.items.filter((p) => Number(p.precio) > 0)
                const consultas = g.items.filter((p) => !(Number(p.precio) > 0))
                return (
                  <section key={g.categoria}>
                    {(!categoria || grupos.length > 1) && (
                      <h3 className="text-xs font-bold uppercase tracking-wide text-neutral-500 mb-2">{g.categoria}</h3>
                    )}
                    {vendibles.length > 0 && (
                      <div className="grid gap-2.5 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
                        {vendibles.map((p) => <TarjetaPaquete key={p.id} p={p} color={color} onAgregar={onAgregar} />)}
                      </div>
                    )}
                    {consultas.length > 0 && (
                      <div className={`grid gap-1.5 ${vendibles.length ? 'mt-2.5' : ''}`}>
                        {consultas.map((p) => <FilaConsulta key={p.id} p={p} />)}
                      </div>
                    )}
                  </section>
                )
              })}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
