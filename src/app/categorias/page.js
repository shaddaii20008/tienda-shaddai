'use client'

import { useState, useEffect } from 'react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { Plus, Star, Trash2, Pencil, Check, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/dialog'
import { ICONOS_CATEGORIA, COLORES_CATEGORIA, IconoCategoria } from '@/lib/categoriaIconos'
import ModalSugerenciasCategoriasIA from '@/components/ModalSugerenciasCategoriasIA'

export default function Categorias() {
  const [categorias, setCategorias] = useState([])
  const [cargando, setCargando] = useState(true)

  const [modalAbierto, setModalAbierto] = useState(false)
  const [editandoId, setEditandoId] = useState(null)
  const [nombre, setNombre] = useState('')
  const [fijada, setFijada] = useState(false)
  const [iconoSeleccionado, setIconoSeleccionado] = useState('ShoppingBag')
  const [colorSeleccionado, setColorSeleccionado] = useState(COLORES_CATEGORIA[0])
  const [guardando, setGuardando] = useState(false)
  const [modalIA, setModalIA] = useState(false)

  async function cargarCategorias() {
    setCargando(true)
    const { data, error } = await supabase.from('categorias').select('*').is('eliminado_en', null).order('nombre')
    if (error) toast.error('Error al cargar categorías', { description: error.message })
    setCategorias(Array.isArray(data) ? data : [])
    setCargando(false)
  }

  useEffect(() => { cargarCategorias() }, [])


  function abrirPedirIA() {
    setModalIA(true)
  }

  function abrirNueva() {
    setEditandoId(null)
    setNombre('')
    setFijada(false)
    setIconoSeleccionado('ShoppingBag')
    setColorSeleccionado(COLORES_CATEGORIA[0])
    setModalAbierto(true)
  }

  function abrirEditar(cat) {
    setEditandoId(cat.id)
    setNombre(cat.nombre)
    setFijada(cat.fijada)
    setIconoSeleccionado(cat.icono || 'ShoppingBag')
    setColorSeleccionado(cat.color || COLORES_CATEGORIA[0])
    setModalAbierto(true)
  }

  async function guardar(e) {
    e.preventDefault()
    if (!nombre.trim()) {
      toast.error('Escribe un nombre')
      return
    }
    setGuardando(true)

    const datos = { nombre: nombre.trim(), fijada, icono: iconoSeleccionado, color: colorSeleccionado }

    const { error } = editandoId
      ? await supabase.from('categorias').update(datos).eq('id', editandoId)
      : await supabase.from('categorias').insert(datos)

    if (error) {
      toast.error('Error al guardar', { description: error.message })
      setGuardando(false)
      return
    }

    toast.success(editandoId ? 'Categoría actualizada' : 'Categoría creada', { description: nombre })
    setModalAbierto(false)
    cargarCategorias()
    setGuardando(false)
  }

  async function eliminar(cat) {
    const confirmar = window.confirm(`¿Enviar "${cat.nombre}" a la papelera? Los productos que la tengan quedarán sin categoría. Puedes restaurarla después desde Papelera.`)
    if (!confirmar) return

    const { error } = await supabase.from('categorias').update({ eliminado_en: new Date().toISOString() }).eq('id', cat.id)
    if (error) {
      toast.error('Error al eliminar', { description: error.message })
      return
    }
    toast.success('Categoría enviada a la papelera')
    cargarCategorias()
  }

  return (
    <div className="w-full">
      <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-neutral-900">Categorías</h1>
          <p className="text-sm text-neutral-500 mt-1">
            {categorias.length} categoría{categorias.length !== 1 ? 's' : ''} · las fijadas aparecen siempre como acceso rápido en Ventas
          </p>
        </div>
        <div className="flex gap-2">
          <Button onClick={abrirPedirIA} variant="outline" className="border-neutral-200">
            <Sparkles size={16} className="mr-1.5 text-primary-600" /> Asignar con IA
          </Button>
          <Button onClick={abrirNueva} className="bg-neutral-900 hover:bg-neutral-800">
            <Plus size={16} className="mr-1" /> Nueva categoría
          </Button>
        </div>
      </div>

      {cargando ? (
        <p className="text-sm text-neutral-500">Cargando...</p>
      ) : categorias.length === 0 ? (
        <p className="text-sm text-neutral-500 bg-white rounded-2xl border border-neutral-200 p-6">
          No tienes categorías todavía.
        </p>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {categorias.map((cat) => (
            <div key={cat.id} className="bg-white rounded-2xl border border-neutral-200 p-4 relative">
              {cat.fijada && (
                <span className="absolute top-2.5 right-2.5 text-primary-600" title="Fijada">
                  <Star size={15} fill="currentColor" />
                </span>
              )}
              <div
                className="w-14 h-14 rounded-2xl flex items-center justify-center mb-3"
                style={{ backgroundColor: `${cat.color || '#A8E63D'}20` }}
              >
                <IconoCategoria nombre={cat.icono} size={26} className="shrink-0" style={{ color: cat.color || '#A8E63D' }} />
              </div>
              <p className="text-sm font-medium text-neutral-800 truncate mb-2">{cat.nombre}</p>
              <div className="flex gap-1.5">
                <button
                  onClick={() => abrirEditar(cat)}
                  className="flex-1 flex items-center justify-center gap-1 text-xs text-neutral-600 bg-neutral-50 hover:bg-neutral-100 rounded-lg py-1.5"
                >
                  <Pencil size={12} /> Editar
                </button>
                <button
                  onClick={() => eliminar(cat)}
                  className="w-8 flex items-center justify-center text-tertiary-500 bg-tertiary-50 hover:bg-tertiary-100 rounded-lg py-1.5"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* MODAL: NUEVA / EDITAR CATEGORÍA */}
      <Dialog open={modalAbierto} onOpenChange={setModalAbierto}>
        <DialogContent className="rounded-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editandoId ? 'Editar categoría' : 'Nueva categoría'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={guardar} className="grid gap-4 mt-2">
            <div className="flex justify-center">
              <div
                className="w-16 h-16 rounded-2xl flex items-center justify-center"
                style={{ backgroundColor: `${colorSeleccionado}20` }}
              >
                <IconoCategoria nombre={iconoSeleccionado} size={30} style={{ color: colorSeleccionado }} />
              </div>
            </div>

            <Input placeholder="Nombre *" value={nombre} onChange={(e) => setNombre(e.target.value)} required />

            <div>
              <label className="block text-xs font-medium text-neutral-500 mb-2">Color</label>
              <div className="flex flex-wrap gap-2">
                {COLORES_CATEGORIA.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColorSeleccionado(c)}
                    className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 ring-offset-2 transition-all"
                    style={{ backgroundColor: c, boxShadow: colorSeleccionado === c ? `0 0 0 2px white, 0 0 0 4px ${c}` : 'none' }}
                  >
                    {colorSeleccionado === c && <Check size={14} className="text-white" />}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-500 mb-2">Ícono</label>
              <div className="grid grid-cols-6 sm:grid-cols-8 gap-2 max-h-40 overflow-y-auto p-1">
                {Object.keys(ICONOS_CATEGORIA).map((nombreIcono) => (
                  <button
                    key={nombreIcono}
                    type="button"
                    onClick={() => setIconoSeleccionado(nombreIcono)}
                    className={`aspect-square rounded-xl flex items-center justify-center transition-colors ${
                      iconoSeleccionado === nombreIcono ? 'bg-neutral-900 text-white' : 'bg-neutral-50 text-neutral-500 hover:bg-neutral-100'
                    }`}
                  >
                    <IconoCategoria nombre={nombreIcono} size={18} />
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-sm text-neutral-600 bg-neutral-50 rounded-xl px-3.5 py-2.5 cursor-pointer">
              <input type="checkbox" checked={fijada} onChange={(e) => setFijada(e.target.checked)} />
              Fijar esta categoría (aparece siempre como acceso rápido en Ventas)
            </label>

            <DialogFooter className="mt-1">
              <Button type="submit" disabled={guardando} className="bg-neutral-900 hover:bg-neutral-800 w-full">
                {guardando ? 'Guardando...' : 'Guardar categoría'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ModalSugerenciasCategoriasIA
        open={modalIA}
        onOpenChange={setModalIA}
        categorias={categorias}
        onAplicado={cargarCategorias}
      />
    </div>
  )
}
