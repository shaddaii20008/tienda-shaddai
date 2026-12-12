'use client'

import { useState, useEffect } from 'react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { Package, Tag, ClipboardList, Ban, RotateCcw, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { IconoCategoria } from '@/lib/categoriaIconos'

const PESTANAS = [
  { id: 'productos', label: 'Productos', icon: Package },
  { id: 'categorias', label: 'Categorías', icon: Tag },
  { id: 'conteos', label: 'Conteos', icon: ClipboardList },
  { id: 'ventas', label: 'Ventas anuladas', icon: Ban },
]

export default function Papelera() {
  const [pestana, setPestana] = useState('productos')
  const [cargando, setCargando] = useState(true)
  const [productos, setProductos] = useState([])
  const [categorias, setCategorias] = useState([])
  const [conteos, setConteos] = useState([])
  const [ventas, setVentas] = useState([])

  async function cargarTodo() {
    setCargando(true)

    const { data: prods } = await supabase
      .from('productos').select('id, nombre, precio_venta, stock').eq('activo', false).order('nombre')
    setProductos(prods || [])

    const { data: cats } = await supabase
      .from('categorias').select('*').not('eliminado_en', 'is', null).order('eliminado_en', { ascending: false })
    setCategorias(cats || [])

    const { data: cnts } = await supabase
      .from('conteos_inventario').select('*').not('eliminado_en', 'is', null).order('eliminado_en', { ascending: false })
    setConteos(cnts || [])

    const { data: vts } = await supabase
      .from('reporte_ventas').select('*').eq('anulada', true).order('fecha', { ascending: false }).limit(50)
    setVentas(vts || [])

    setCargando(false)
  }

  useEffect(() => { cargarTodo() }, [])

  async function restaurarProducto(id) {
    const { data, error } = await supabase.from('productos').update({ activo: true }).eq('id', id).select('id')
    if (error || !data || data.length === 0) {
      toast.error('No se pudo restaurar', { description: error?.message || 'Sin permiso para editar productos.' })
      return
    }
    toast.success('Producto restaurado')
    cargarTodo()
  }

  async function eliminarProductoDefinitivo(id, nombre) {
    const confirmar = window.confirm(`¿Eliminar "${nombre}" para siempre? Esto no se puede deshacer.`)
    if (!confirmar) return
    const { error } = await supabase.from('productos').delete().eq('id', id)
    if (error) {
      toast.error('No se pudo eliminar', { description: error.message })
      return
    }
    toast.success('Producto eliminado para siempre')
    cargarTodo()
  }

  async function restaurarCategoria(id) {
    const { data: dataCat, error: errorCat } = await supabase.from('categorias').update({ eliminado_en: null }).eq('id', id).select('id')
    if (errorCat || !dataCat || dataCat.length === 0) {
      toast.error('No se pudo restaurar la categoría', { description: errorCat?.message || 'Sin permiso.' })
      return
    }
    toast.success('Categoría restaurada')
    cargarTodo()
  }

  async function eliminarCategoriaDefinitivo(id, nombre) {
    const confirmar = window.confirm(`¿Eliminar "${nombre}" para siempre? Esto no se puede deshacer.`)
    if (!confirmar) return
    const { error } = await supabase.from('categorias').delete().eq('id', id)
    if (error) {
      toast.error('No se pudo eliminar', { description: error.message })
      return
    }
    toast.success('Categoría eliminada para siempre')
    cargarTodo()
  }

  async function restaurarConteo(id) {
    const { data, error } = await supabase.from('conteos_inventario').update({ eliminado_en: null }).eq('id', id).select('id')
    if (error || !data || data.length === 0) {
      toast.error('No se pudo restaurar el conteo', { description: error?.message || 'Sin permiso.' })
      return
    }
    toast.success('Conteo restaurado')
    cargarTodo()
  }

  async function eliminarConteoDefinitivo(id, nombre) {
    const confirmar = window.confirm(`¿Eliminar el conteo "${nombre}" para siempre? Esto no se puede deshacer.`)
    if (!confirmar) return
    await supabase.from('conteo_inventario_items').delete().eq('conteo_id', id)
    const { error } = await supabase.from('conteos_inventario').delete().eq('id', id)
    if (error) {
      toast.error('No se pudo eliminar', { description: error.message })
      return
    }
    toast.success('Conteo eliminado para siempre')
    cargarTodo()
  }

  async function vaciarProductos() {
    if (productos.length === 0) return
    const confirmar = window.confirm(`¿Eliminar los ${productos.length} producto(s) de la papelera PARA SIEMPRE? Esto no se puede deshacer.`)
    if (!confirmar) return
    const { error } = await supabase.from('productos').delete().eq('activo', false)
    if (error) {
      toast.error('No se pudo vaciar', { description: error.message })
      return
    }
    toast.success('Papelera de productos vaciada')
    cargarTodo()
  }

  async function vaciarCategorias() {
    if (categorias.length === 0) return
    const confirmar = window.confirm(`¿Eliminar las ${categorias.length} categoría(s) de la papelera PARA SIEMPRE? Esto no se puede deshacer.`)
    if (!confirmar) return
    const { error } = await supabase.from('categorias').delete().not('eliminado_en', 'is', null)
    if (error) {
      toast.error('No se pudo vaciar', { description: error.message })
      return
    }
    toast.success('Papelera de categorías vaciada')
    cargarTodo()
  }

  async function vaciarConteos() {
    if (conteos.length === 0) return
    const confirmar = window.confirm(`¿Eliminar los ${conteos.length} conteo(s) de la papelera PARA SIEMPRE? Esto no se puede deshacer.`)
    if (!confirmar) return
    const idsAEliminar = conteos.map((c) => c.id)
    await supabase.from('conteo_inventario_items').delete().in('conteo_id', idsAEliminar)
    const { error } = await supabase.from('conteos_inventario').delete().not('eliminado_en', 'is', null)
    if (error) {
      toast.error('No se pudo vaciar', { description: error.message })
      return
    }
    toast.success('Papelera de conteos vaciada')
    cargarTodo()
  }

  const conteoActual = PESTANAS.find((p) => p.id === pestana)
  const cantidadPestanaActual = { productos: productos.length, categorias: categorias.length, conteos: conteos.length, ventas: ventas.length }[pestana]
  const funcionVaciarActual = { productos: vaciarProductos, categorias: vaciarCategorias, conteos: vaciarConteos, ventas: null }[pestana]

  return (
    <div className="w-full">
      <div className="flex items-center justify-between mb-1">
        <h1 className="text-2xl font-bold text-neutral-900">Papelera</h1>
        {funcionVaciarActual && cantidadPestanaActual > 0 && (
          <Button
            onClick={funcionVaciarActual}
            variant="outline"
            size="sm"
            className="border-tertiary-200 text-tertiary-600 hover:bg-tertiary-50"
          >
            <Trash2 size={14} className="mr-1.5" /> Vaciar {conteoActual?.label.toLowerCase()}
          </Button>
        )}
      </div>
      <p className="text-sm text-neutral-500 mb-5">Cosas eliminadas o anuladas — restaura o borra para siempre</p>

      <div className="flex gap-2 mb-5 flex-wrap">
        {PESTANAS.map((p) => {
          const Icon = p.icon
          const cantidad = { productos: productos.length, categorias: categorias.length, conteos: conteos.length, ventas: ventas.length }[p.id]
          return (
            <button
              key={p.id}
              onClick={() => setPestana(p.id)}
              className={`flex items-center gap-1.5 px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                pestana === p.id ? 'bg-neutral-900 text-white' : 'bg-white text-neutral-500 border border-neutral-200'
              }`}
            >
              <Icon size={14} /> {p.label}
              {cantidad > 0 && (
                <span className={`text-[10px] rounded-full px-1.5 ${pestana === p.id ? 'bg-white/20' : 'bg-neutral-100'}`}>{cantidad}</span>
              )}
            </button>
          )
        })}
      </div>

      {cargando ? (
        <p className="text-sm text-neutral-500">Cargando...</p>
      ) : (
        <div className="bg-white rounded-2xl border border-neutral-200 overflow-hidden">
          {pestana === 'productos' && (
            productos.length === 0 ? (
              <p className="text-sm text-neutral-400 text-center py-10">La papelera de productos está vacía.</p>
            ) : (
              <div className="divide-y divide-neutral-100">
                {productos.map((p) => (
                  <div key={p.id} className="flex items-center justify-between px-5 py-3.5">
                    <div>
                      <p className="text-sm font-medium text-neutral-800">{p.nombre}</p>
                      <p className="text-xs text-neutral-400">Q{Number(p.precio_venta).toFixed(2)} · Stock: {p.stock}</p>
                    </div>
                    <div className="flex gap-1.5">
                      <Button onClick={() => restaurarProducto(p.id)} variant="outline" size="sm">
                        <RotateCcw size={13} className="mr-1" /> Restaurar
                      </Button>
                      <button
                        onClick={() => eliminarProductoDefinitivo(p.id, p.nombre)}
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-tertiary-500 hover:bg-tertiary-50"
                        title="Eliminar para siempre"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )
          )}

          {pestana === 'categorias' && (
            categorias.length === 0 ? (
              <p className="text-sm text-neutral-400 text-center py-10">La papelera de categorías está vacía.</p>
            ) : (
              <div className="divide-y divide-neutral-100">
                {categorias.map((c) => (
                  <div key={c.id} className="flex items-center justify-between px-5 py-3.5">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ backgroundColor: `${c.color || '#A8E63D'}20` }}>
                        <IconoCategoria nombre={c.icono} size={15} style={{ color: c.color || '#A8E63D' }} />
                      </div>
                      <p className="text-sm font-medium text-neutral-800">{c.nombre}</p>
                    </div>
                    <div className="flex gap-1.5">
                      <Button onClick={() => restaurarCategoria(c.id)} variant="outline" size="sm">
                        <RotateCcw size={13} className="mr-1" /> Restaurar
                      </Button>
                      <button
                        onClick={() => eliminarCategoriaDefinitivo(c.id, c.nombre)}
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-tertiary-500 hover:bg-tertiary-50"
                        title="Eliminar para siempre"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )
          )}

          {pestana === 'conteos' && (
            conteos.length === 0 ? (
              <p className="text-sm text-neutral-400 text-center py-10">La papelera de conteos está vacía.</p>
            ) : (
              <div className="divide-y divide-neutral-100">
                {conteos.map((c) => (
                  <div key={c.id} className="flex items-center justify-between px-5 py-3.5">
                    <div>
                      <p className="text-sm font-medium text-neutral-800">{c.nombre}</p>
                      <p className="text-xs text-neutral-400">Eliminado: {new Date(c.eliminado_en).toLocaleDateString('es-GT')}</p>
                    </div>
                    <div className="flex gap-1.5">
                      <Button onClick={() => restaurarConteo(c.id)} variant="outline" size="sm">
                        <RotateCcw size={13} className="mr-1" /> Restaurar
                      </Button>
                      <button
                        onClick={() => eliminarConteoDefinitivo(c.id, c.nombre)}
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-tertiary-500 hover:bg-tertiary-50"
                        title="Eliminar para siempre"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )
          )}

          {pestana === 'ventas' && (
            ventas.length === 0 ? (
              <p className="text-sm text-neutral-400 text-center py-10">No hay ventas anuladas.</p>
            ) : (
              <div className="divide-y divide-neutral-100">
                {ventas.map((v) => (
                  <div key={v.detalle_id} className="flex items-center justify-between px-5 py-3.5">
                    <div>
                      <p className="text-sm font-medium text-neutral-800">{v.producto_nombre}</p>
                      <p className="text-xs text-neutral-400">
                        {new Date(v.fecha).toLocaleDateString('es-GT')} · Q{Number(v.subtotal).toFixed(2)}
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-tertiary-500 bg-tertiary-50 rounded-full px-2.5 py-1">Anulada</span>
                  </div>
                ))}
              </div>
            )
          )}
        </div>
      )}

      {pestana === 'ventas' && ventas.length > 0 && (
        <p className="text-xs text-neutral-400 mt-3">
          Las ventas anuladas no se pueden "restaurar" — esto es solo un historial de consulta. Se anulan desde Reportes.
        </p>
      )}
    </div>
  )
}
