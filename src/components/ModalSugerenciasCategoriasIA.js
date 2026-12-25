'use client'

import { useState, useEffect, useRef } from 'react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { leerTodo } from '@/lib/leerTodo'
import { normalizar } from '@/lib/buscar'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { COLORES_CATEGORIA } from '@/lib/categoriaIconos'
import { Select } from '@/components/ui/select'

const TANDA = 40          // productos por llamada a la IA
const SIMULTANEAS = 3     // llamadas al mismo tiempo
const VISIBLES_INICIAL = 100

function trozos(lista, tam) {
  const r = []
  for (let i = 0; i < lista.length; i += tam) r.push(lista.slice(i, i + tam))
  return r
}

// Se monta de cero cada vez que se abre (así no hay que limpiar estados).
export default function ModalSugerenciasCategoriasIA({ open, onOpenChange, categorias, onAplicado }) {
  if (!open) return null
  return <Contenido onOpenChange={onOpenChange} categorias={categorias || []} onAplicado={onAplicado} />
}

function Contenido({ onOpenChange, categorias, onAplicado }) {
  const [cargando, setCargando] = useState(true)
  const [progreso, setProgreso] = useState({ hecho: 0, total: 0 })
  const [sugerencias, setSugerencias] = useState([])
  const [aplicando, setAplicando] = useState(false)
  const [visibles, setVisibles] = useState(VISIBLES_INICIAL)
  const cancelado = useRef(false)

  async function analizar() {
    const { data: sinCategoria, error } = await leerTodo(() =>
      supabase.from('productos').select('id, nombre, precio_venta').eq('activo', true).is('categoria_id', null).order('id', { ascending: true })
    )
    if (cancelado.current) return
    if (error) {
      toast.error('No se pudieron leer los productos', { description: error.message })
      onOpenChange(false)
      return
    }
    if (!sinCategoria || sinCategoria.length === 0) {
      toast.success('No hay productos sin categoría')
      onOpenChange(false)
      return
    }

    setProgreso({ hecho: 0, total: sinCategoria.length })
    const { data: sesion } = await supabase.auth.getSession()
    const token = sesion?.session?.access_token || ''
    const catsParaIA = categorias.map((c) => ({ id: c.id, nombre: c.nombre }))
    const idPorNombre = new Map(categorias.map((c) => [normalizar(c.nombre), c.id]))

    const nombresNuevos = []             // nombres de categorías nuevas ya propuestas (para que las tandas usen el mismo)
    const nuevaPorClave = new Map()      // clave normalizada -> nombre tal como se propuso la primera vez
    const resultadoPorProducto = new Map()
    const tandas = trozos(sinCategoria, TANDA)
    let siguiente = 0
    let hecho = 0
    let fallidos = 0
    let ultimoError = ''

    async function trabajador() {
      while (!cancelado.current) {
        const k = siguiente++
        if (k >= tandas.length) return
        const tanda = tandas[k]
        let resultados = null
        for (let intento = 0; intento < 2 && !resultados && !cancelado.current; intento++) {
          try {
            const resp = await fetch('/api/categorias/sugerir-ia', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
              body: JSON.stringify({
                productos: tanda.map((p) => ({ id: p.id, nombre: p.nombre, pv: p.precio_venta })),
                categorias: catsParaIA,
                nuevasYaPropuestas: nombresNuevos.slice(),
              }),
            })
            const data = await resp.json().catch(() => ({}))
            if (!resp.ok) throw new Error(data.error || `Error ${resp.status}`)
            resultados = data.resultados || []
          } catch (e) {
            ultimoError = e.message
          }
        }
        if (resultados) {
          for (const r of resultados) {
            let existente = r.categoria_id_existente
            let nueva = r.categoria_nueva_sugerida
            if (!existente && nueva) {
              const clave = normalizar(nueva)
              if (idPorNombre.has(clave)) {          // la "nueva" en realidad ya existe
                existente = idPorNombre.get(clave)
                nueva = null
              } else if (nuevaPorClave.has(clave)) {  // misma categoría nueva ya propuesta: mismo nombre
                nueva = nuevaPorClave.get(clave)
              } else {
                nuevaPorClave.set(clave, nueva)
                nombresNuevos.push(nueva)
              }
            }
            resultadoPorProducto.set(r.id, { existente, nueva })
          }
        }
        hecho += tanda.length
        if (!resultados) fallidos += tanda.length
        if (!cancelado.current) setProgreso({ hecho, total: sinCategoria.length })
      }
    }

    await Promise.all(Array.from({ length: SIMULTANEAS }, trabajador))
    if (cancelado.current) return

    if (fallidos === sinCategoria.length) {
      toast.error('La IA no pudo responder', { description: ultimoError })
      onOpenChange(false)
      return
    }

    setSugerencias(sinCategoria.map((p) => {
      const r = resultadoPorProducto.get(p.id)
      const tiene = !!(r && (r.existente || r.nueva))
      return {
        producto_id: p.id,
        producto_nombre: p.nombre,
        categoria_id_existente: r?.existente || null,
        categoria_nueva_sugerida: r?.nueva || null,
        sin_sugerencia: !tiene,
        incluir: tiene,
      }
    }))
    if (fallidos > 0) toast.warning(`${fallidos} producto(s) quedaron sin sugerencia`, { description: 'Puedes elegirles la categoría a mano.' })
    setCargando(false)
  }

  useEffect(() => {
    cancelado.current = false
    const temporizador = setTimeout(analizar, 0)
    return () => { clearTimeout(temporizador); cancelado.current = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function alternarIncluir(idx) {
    setSugerencias((actual) => actual.map((s, i) => (i === idx ? { ...s, incluir: !s.incluir } : s)))
  }

  function cambiarCategoria(idx, categoriaId) {
    setSugerencias((actual) =>
      actual.map((s, i) => (i === idx ? { ...s, categoria_id_existente: categoriaId, categoria_nueva_sugerida: null, sin_sugerencia: false, incluir: true } : s))
    )
  }

  function cambiarNombreNueva(idx, nombre) {
    setSugerencias((actual) =>
      actual.map((s, i) => (i === idx ? { ...s, categoria_nueva_sugerida: nombre, categoria_id_existente: null, sin_sugerencia: false } : s))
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
    const idsPorCategoria = new Map()

    for (const s of incluidas) {
      let categoriaId = s.categoria_id_existente

      if (!categoriaId && s.categoria_nueva_sugerida) {
        const nombreNueva = s.categoria_nueva_sugerida.trim()
        const clave = normalizar(nombreNueva)
        const yaExiste = categorias.find((c) => normalizar(c.nombre) === clave)
        if (yaExiste) {
          categoriaId = yaExiste.id
        } else if (cacheCategoriasNuevas[clave]) {
          categoriaId = cacheCategoriasNuevas[clave]
        } else {
          const { data: nuevaCat, error: errorCat } = await supabase
            .from('categorias')
            .insert({ nombre: nombreNueva, icono: 'ShoppingBag', color: COLORES_CATEGORIA[0] })
            .select()
            .single()
          if (errorCat || !nuevaCat?.id) {
            toast.error(`No se pudo crear "${nombreNueva}"`, { description: errorCat?.message })
            continue
          }
          categoriaId = nuevaCat.id
          cacheCategoriasNuevas[clave] = categoriaId
        }
      }

      if (categoriaId) {
        if (!idsPorCategoria.has(categoriaId)) idsPorCategoria.set(categoriaId, [])
        idsPorCategoria.get(categoriaId).push(s.producto_id)
      }
    }

    // Una sola actualización por categoría (de 200 en 200), no una por producto
    let actualizados = 0
    let fallos = 0
    for (const [categoriaId, ids] of idsPorCategoria) {
      for (const grupo of trozos(ids, 200)) {
        const { error } = await supabase.from('productos').update({ categoria_id: categoriaId }).in('id', grupo)
        if (error) fallos += grupo.length
        else actualizados += grupo.length
      }
    }

    if (actualizados > 0) toast.success(`${actualizados} producto(s) categorizado(s)`)
    if (fallos > 0) toast.error(`${fallos} producto(s) no se pudieron actualizar`, { description: 'Revisa tus permisos de Inventario.' })
    setAplicando(false)
    onOpenChange(false)
    if (onAplicado) onAplicado()
  }

  function cerrar() {
    cancelado.current = true
    onOpenChange(false)
  }

  const porcentaje = progreso.total > 0 ? Math.round((progreso.hecho / progreso.total) * 100) : 0
  const totalIncluidas = sugerencias.filter((s) => s.incluir).length

  return (
    <Dialog open onOpenChange={(o) => !o && cerrar()}>
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>Categorías sugeridas por IA</DialogTitle>
        </DialogHeader>

        {cargando ? (
          <div className="grid gap-3 py-8 text-neutral-500">
            <div className="flex items-center justify-center gap-2">
              <Loader2 size={18} className="animate-spin" />
              {progreso.total > 0 ? `Analizando ${progreso.hecho} de ${progreso.total} productos...` : 'Buscando productos sin categoría...'}
            </div>
            {progreso.total > 0 && (
              <div className="h-2 rounded-full bg-neutral-100 overflow-hidden">
                <div className="h-full bg-neutral-900 transition-all" style={{ width: `${porcentaje}%` }} />
              </div>
            )}
            <Button variant="outline" onClick={cerrar} className="mx-auto">Cancelar</Button>
          </div>
        ) : (
          <div className="grid gap-3 mt-1">
            <p className="text-xs text-neutral-500">
              Revisa las sugerencias — puedes cambiarlas o destildarlas antes de confirmar. Los que quedaron sin sugerencia aparecen sin marcar.
            </p>
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {sugerencias.slice(0, visibles).map((s, idx) => {
                const modoNueva = !!s.categoria_nueva_sugerida
                return (
                <div
                  key={s.producto_id}
                  className={`border rounded-card p-2.5 ${
                    !s.incluir ? 'opacity-40 border-neutral-100' : s.sin_sugerencia ? 'border-tertiary-200 bg-tertiary-50/30' : 'border-neutral-100'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <input type="checkbox" checked={s.incluir} onChange={() => alternarIncluir(idx)} className="shrink-0" />
                    <span className="text-sm text-neutral-800 flex-1 min-w-0 truncate">{s.producto_nombre}</span>
                    <Select
                      value={modoNueva ? '__nueva__' : (s.categoria_id_existente || '__sin_sugerencia__')}
                      onChange={(e) => {
                        if (e.target.value === '__nueva__') cambiarNombreNueva(idx, s.categoria_nueva_sugerida || '')
                        else if (e.target.value !== '__sin_sugerencia__') cambiarCategoria(idx, e.target.value)
                      }}
                      className={`text-xs border rounded-control px-2 py-1.5 shrink-0 max-w-[140px] ${s.sin_sugerencia ? 'border-tertiary-300 text-tertiary-600' : 'border-neutral-200'}`}
                    >
                      {(!s.categoria_id_existente && !s.categoria_nueva_sugerida) && (
                        <option value="__sin_sugerencia__">⚠ Sin sugerencia — elige una</option>
                      )}
                      {categorias.map((c) => (
                        <option key={c.id} value={c.id}>{c.nombre}</option>
                      ))}
                      <option value="__nueva__">+ Nueva categoría</option>
                    </Select>
                  </div>
                  {modoNueva && (
                    <input
                      type="text"
                      value={s.categoria_nueva_sugerida}
                      onChange={(e) => cambiarNombreNueva(idx, e.target.value)}
                      placeholder="Escribe el nombre de la nueva categoría"
                      disabled={!s.incluir}
                      className="w-full mt-2 text-xs border border-primary-300 bg-primary-50/40 rounded-control px-2.5 py-1.5"
                    />
                  )}
                </div>
              )})}
              {sugerencias.length > visibles && (
                <Button variant="outline" onClick={() => setVisibles((v) => v + 200)} className="w-full">
                  Mostrar más ({sugerencias.length - visibles} restantes — se aplican todos aunque no los veas)
                </Button>
              )}
            </div>
            <Button
              onClick={aplicar}
              disabled={aplicando || totalIncluidas === 0}
              className="w-full"
            >
              {aplicando ? 'Aplicando...' : `Confirmar (${totalIncluidas})`}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
