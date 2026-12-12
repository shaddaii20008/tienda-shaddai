'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { COLORES_CATEGORIA } from '@/lib/categoriaIconos'

export default function ModalSugerenciasCategoriasIA({ open, onOpenChange, categorias, onAplicado }) {
  const [cargando, setCargando] = useState(open) // si se abre ya cargando, empieza a pedir
  const [sugerencias, setSugerencias] = useState([])
  const [aplicando, setAplicando] = useState(false)
  const [yaPidio, setYaPidio] = useState(false)

  // Pide las sugerencias la primera vez que se abre
  if (open && !yaPidio && !cargando && sugerencias.length === 0) {
    setYaPidio(true)
    setCargando(true)
    pedirSugerencias()
  }

  async function pedirSugerencias() {
    try {
      const resp = await fetch('/api/categorias/sugerir-ia', { method: 'POST' })
      const data = await resp.json()

      if (!resp.ok) {
        toast.error('Error al pedir sugerencias', { description: data.error })
        onOpenChange(false)
        setCargando(false)
        return
      }

      if (!data.sugerencias || data.sugerencias.length === 0) {
        toast.success(data.mensaje || 'No hay productos sin categoría')
        onOpenChange(false)
        setCargando(false)
        return
      }

      setSugerencias(data.sugerencias.map((s) => ({ ...s, incluir: true })))
    } catch (err) {
      toast.error('No se pudo conectar con la IA', { description: err.message })
      console.error(err)
      onOpenChange(false)
    }
    setCargando(false)
  }

  function alternarIncluir(idx) {
    setSugerencias((actual) => actual.map((s, i) => (i === idx ? { ...s, incluir: !s.incluir } : s)))
  }

  function cambiarCategoria(idx, categoriaId) {
    setSugerencias((actual) =>
      actual.map((s, i) => (i === idx ? { ...s, categoria_id_existente: categoriaId, categoria_nueva_sugerida: null } : s))
    )
  }

  function cambiarNombreNueva(idx, nombre) {
    setSugerencias((actual) =>
      actual.map((s, i) => (i === idx ? { ...s, categoria_nueva_sugerida: nombre, categoria_id_existente: null } : s))
    )
  }

  async function aplicar() {
    const incluidas = sugerencias.filter((s) => s.incluir)
    const vacia = incluidas.find((s) => s.categoria_nueva_sugerida !== null && s.categoria_nueva_sugerida !== undefined && !s.categoria_id_existente && !s.categoria_nueva_sugerida.trim())
    if (vacia) {
      toast.error(`Falta escribir el nombre de la categoría nueva para "${vacia.producto_nombre}"`)
      return
    }

    setAplicando(true)
    const cacheCategoriasNuevas = {}

    for (const s of incluidas) {
      let categoriaId = s.categoria_id_existente

      if (!categoriaId && s.categoria_nueva_sugerida) {
        const nombreNueva = s.categoria_nueva_sugerida.trim()
        if (cacheCategoriasNuevas[nombreNueva]) {
          categoriaId = cacheCategoriasNuevas[nombreNueva]
        } else {
          const { data: nuevaCat, error: errorCat } = await supabase
            .from('categorias')
            .insert({ nombre: nombreNueva, icono: 'ShoppingBag', color: COLORES_CATEGORIA[0] })
            .select()
            .single()
          if (errorCat) {
            toast.error(`No se pudo crear "${nombreNueva}"`, { description: errorCat.message })
            continue
          }
          categoriaId = nuevaCat.id
          cacheCategoriasNuevas[nombreNueva] = categoriaId
        }
      }

      if (categoriaId) {
        await supabase.from('productos').update({ categoria_id: categoriaId }).eq('id', s.producto_id)
      }
    }

    toast.success(`${incluidas.length} producto(s) categorizado(s)`)
    setSugerencias([])
    setYaPidio(false)
    setAplicando(false)
    onOpenChange(false)
    if (onAplicado) onAplicado()
  }

  function cerrar() {
    setSugerencias([])
    setYaPidio(false)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && cerrar()}>
      <DialogContent className="rounded-2xl max-w-lg max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Categorías sugeridas por IA</DialogTitle>
        </DialogHeader>

        {cargando ? (
          <div className="flex items-center justify-center gap-2 py-10 text-neutral-500">
            <Loader2 size={18} className="animate-spin" /> Analizando productos...
          </div>
        ) : (
          <div className="grid gap-3 mt-1">
            <p className="text-xs text-neutral-400">Revisa cada sugerencia — puedes cambiarla o destildarla antes de confirmar.</p>
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {sugerencias.map((s, idx) => {
                const modoNueva = !!s.categoria_nueva_sugerida
                return (
                <div
                  key={s.producto_id}
                  className={`border rounded-xl p-2.5 ${
                    !s.incluir ? 'opacity-40 border-neutral-100' : s.sin_sugerencia ? 'border-tertiary-200 bg-tertiary-50/30' : 'border-neutral-100'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <input type="checkbox" checked={s.incluir} onChange={() => alternarIncluir(idx)} className="shrink-0" />
                    <span className="text-sm text-neutral-800 flex-1 min-w-0 truncate">{s.producto_nombre}</span>
                    <select
                      value={modoNueva ? '__nueva__' : (s.categoria_id_existente || '__sin_sugerencia__')}
                      onChange={(e) => {
                        if (e.target.value === '__nueva__') cambiarNombreNueva(idx, s.categoria_nueva_sugerida || '')
                        else if (e.target.value !== '__sin_sugerencia__') cambiarCategoria(idx, e.target.value)
                      }}
                      disabled={!s.incluir}
                      className={`text-xs border rounded-lg px-2 py-1.5 shrink-0 max-w-[140px] ${s.sin_sugerencia ? 'border-tertiary-300 text-tertiary-600' : 'border-neutral-200'}`}
                    >
                      {(!s.categoria_id_existente && !s.categoria_nueva_sugerida) && (
                        <option value="__sin_sugerencia__">⚠ Sin sugerencia — elige una</option>
                      )}
                      {categorias.map((c) => (
                        <option key={c.id} value={c.id}>{c.nombre}</option>
                      ))}
                      <option value="__nueva__">+ Nueva categoría</option>
                    </select>
                  </div>
                  {modoNueva && (
                    <input
                      type="text"
                      autoFocus
                      value={s.categoria_nueva_sugerida}
                      onChange={(e) => cambiarNombreNueva(idx, e.target.value)}
                      placeholder="Escribe el nombre de la nueva categoría"
                      disabled={!s.incluir}
                      className="w-full mt-2 text-xs border border-primary-300 bg-primary-50/40 rounded-lg px-2.5 py-1.5"
                    />
                  )}
                </div>
              )})}
            </div>
            <Button
              onClick={aplicar}
              disabled={aplicando || sugerencias.filter((s) => s.incluir).length === 0}
              className="bg-neutral-900 hover:bg-neutral-800 w-full"
            >
              {aplicando ? 'Aplicando...' : `Confirmar (${sugerencias.filter((s) => s.incluir).length})`}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
