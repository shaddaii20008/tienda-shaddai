'use client'

/*
  MODAL ÚNICO PARA CREAR / EDITAR UN PRODUCTO
  Se usa igual en Inventario, Ventas (lápiz del catálogo) y donde haga falta.
  - producto: fila de productos para editar, o null para uno nuevo
  - inicial:  datos para precargar un producto nuevo ({ nombre, codigo_barras, imagen_url })
  - onCerrar: se llama al cerrar
  - onGuardado(producto): se llama después de guardar
  Renderizarlo solo cuando se necesite (con key) para que cada apertura empiece limpia.
*/
import { useState, useEffect, useRef } from 'react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { useDatos } from '@/lib/DatosContext'
import { useConfirmar } from '@/components/ConfirmDialog'
import { buscarSinCodigo } from '@/lib/parecidos'
import { buscarProductoOFF } from '@/lib/buscarProductoOFF'
import { Plus, ScanBarcode, Camera, Trash2, ChevronDown, Wand2, Check, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import FotoProductoModal from '@/components/FotoProductoModal'
import ModalImprimirEtiquetas from '@/components/ModalImprimirEtiquetas'

function Campo({ label, children, className = '' }) {
  return (
    <div className={`min-w-0 ${className}`}>
      <label className="block text-xs font-medium text-neutral-500 mb-1">{label}</label>
      {children}
    </div>
  )
}

function Seccion({ titulo, children }) {
  return (
    <section className="grid grid-cols-1 gap-3 min-w-0">
      <h3 className="text-base font-semibold text-neutral-900">{titulo}</h3>
      {children}
    </section>
  )
}

export default function ProductoModal({ producto = null, inicial = null, onCerrar, onGuardado }) {
  const abiertoEn = useRef(0)
  useEffect(() => { abiertoEn.current = Date.now() }, [])
  const { categorias, cargarCategorias, proveedores, cargarProveedores, cargarProductos, productos } = useDatos()
  const confirmarAccion = useConfirmar()

  const [editandoId, setEditandoId] = useState(producto?.id ?? null)
  const [form, setForm] = useState(() => producto
    ? {
        nombre: producto.nombre || '',
        codigo_barras: producto.codigo_barras || '',
        categoria_id: producto.categoria_id || '',
        precio_compra: producto.precio_compra ?? '',
        precio_venta: producto.precio_venta ?? '',
        stock: producto.stock ?? '',
        stock_minimo: producto.stock_minimo ?? 5,
      }
    : {
        nombre: inicial?.nombre || '',
        codigo_barras: inicial?.codigo_barras || '',
        categoria_id: inicial?.categoria_id || '',
        precio_compra: '', precio_venta: '', stock: '', stock_minimo: '5',
      })
  const [imagen, setImagen] = useState(producto?.imagen_url || inicial?.imagen_url || null)
  const [guardando, setGuardando] = useState(false)
  const [provSel, setProvSel] = useState(new Set())
  const [combos, setCombos] = useState([])
  const [verCombos, setVerCombos] = useState(false)
  const [nuevoCombo, setNuevoCombo] = useState({ nombre: '', cantidad: '', precio: '', codigo: '' })
  const [nuevaCat, setNuevaCat] = useState(null) // null = oculto, texto = escribiendo
  const [fotoAbierta, setFotoAbierta] = useState(false)
  const [etiqueta, setEtiqueta] = useState(null)

  useEffect(() => {
    cargarCategorias()
    cargarProveedores()
    if (!producto?.id) return
    Promise.all([
      supabase.from('producto_proveedores').select('proveedor_id').eq('producto_id', producto.id),
      supabase.from('combos_producto').select('*').eq('producto_id', producto.id).eq('activo', true).order('cantidad_base'),
    ]).then(([pv, cb]) => {
      setProvSel(new Set((pv.data || []).map((d) => d.proveedor_id)))
      setCombos(Array.isArray(cb.data) ? cb.data : [])
    })
  }, [])

  function cambiar(campo, valor) { setForm((f) => ({ ...f, [campo]: valor })) }

  function generarCodigo() { cambiar('codigo_barras', 'TS' + Date.now().toString().slice(-10)) }

  async function autocompletarDesdeCodigo() {
    const codigo = String(form.codigo_barras || '').trim()
    if (!codigo || editandoId) return
    const r = await buscarProductoOFF(codigo)
    if (r.encontrado) {
      setForm((f) => ({ ...f, nombre: f.nombre.trim() ? f.nombre : r.nombre }))
      if (r.imagen) setImagen(r.imagen)
      toast.success('Datos encontrados en Open Food Facts')
    }
  }

  function alternarProveedor(id) {
    setProvSel((a) => { const n = new Set(a); if (n.has(id)) n.delete(id); else n.add(id); return n })
  }

  async function crearCategoria() {
    const nombre = (nuevaCat || '').trim()
    if (!nombre) { toast.error('Escribe un nombre de categoría'); return }
    const { data, error } = await supabase.from('categorias').insert({ nombre }).select().single()
    if (error) { toast.error('Error al crear categoría', { description: error.message }); return }
    toast.success('Categoría creada', { description: data.nombre })
    await cargarCategorias(true)
    cambiar('categoria_id', data.id)
    setNuevaCat(null)
  }

  async function agregarCombo() {
    if (!editandoId) { toast.error('Guarda el producto primero antes de agregar combos'); return }
    const cantidad = parseInt(nuevoCombo.cantidad)
    const precio = parseFloat(nuevoCombo.precio)
    if (!nuevoCombo.nombre.trim() || !cantidad || cantidad <= 0 || !precio || precio < 0) {
      toast.error('Completa nombre, cantidad y precio del combo'); return
    }
    const { data, error } = await supabase.from('combos_producto').insert({
      producto_id: editandoId, nombre: nuevoCombo.nombre.trim(), cantidad_base: cantidad, precio,
      codigo_barras: nuevoCombo.codigo.trim() || null,
    }).select().single()
    if (error) {
      toast.error(error.code === '23505' ? 'Ese código de barras ya está en uso por otro combo' : 'Error al crear el combo', error.code === '23505' ? undefined : { description: error.message })
      return
    }
    setCombos((c) => [...c, data])
    setNuevoCombo({ nombre: '', cantidad: '', precio: '', codigo: '' })
    toast.success('Combo agregado', { description: data.nombre })
  }

  async function eliminarCombo(id) {
    const { error } = await supabase.from('combos_producto').update({ activo: false }).eq('id', id)
    if (error) { toast.error('Error al eliminar el combo', { description: error.message }); return }
    setCombos((c) => c.filter((x) => x.id !== id))
    toast.success('Combo eliminado')
  }

  async function guardar(e) {
    e.preventDefault()
    if (!form.nombre.trim()) { toast.error('Escribe el nombre del producto'); return }
    if ([form.precio_compra, form.precio_venta, form.stock, form.stock_minimo].some((v) => parseFloat(v) < 0)) {
      toast.error('No se permiten precios ni cantidades negativas')
      return
    }
    setGuardando(true)
    const eraNuevo = !editandoId
    const payload = {
      nombre: form.nombre.trim(),
      codigo_barras: String(form.codigo_barras || '').trim() || null,
      categoria_id: form.categoria_id || null,
      precio_compra: parseFloat(form.precio_compra) || 0,
      precio_venta: parseFloat(form.precio_venta) || 0,
      stock: parseInt(form.stock) || 0,
      stock_minimo: parseInt(form.stock_minimo) || 5,
      imagen_url: imagen || null,
    }
    // Producto NUEVO con código: ¿se parece a uno que ya agregaste sin código? Se unen en vez de crear otro repetido
    if (!editandoId && payload.codigo_barras) {
      const parecido = buscarSinCodigo(payload.nombre, (productos || []).filter((p) => p.activo !== false))
      if (parecido) {
        const ok = await confirmarAccion({
          titulo: '¿Es el mismo producto?',
          mensaje: `«${payload.nombre}» se parece a «${parecido.nombre}», que está en tu inventario sin código de barras.\n\nSi es el mismo, se unen: ese producto se queda con el código ${payload.codigo_barras} y no se crea uno repetido.`,
          textoConfirmar: 'Sí, unirlos',
          textoCancelar: 'No, es otro',
        })
        if (ok) {
          const relleno = { codigo_barras: payload.codigo_barras }
          if (!parecido.imagen_url && payload.imagen_url) relleno.imagen_url = payload.imagen_url
          if (!parecido.categoria_id && payload.categoria_id) relleno.categoria_id = payload.categoria_id
          if (!(Number(parecido.precio_compra) > 0) && payload.precio_compra > 0) relleno.precio_compra = payload.precio_compra
          if (!(Number(parecido.precio_venta) > 0) && payload.precio_venta > 0) relleno.precio_venta = payload.precio_venta
          if (!(Number(parecido.stock) > 0) && payload.stock > 0) relleno.stock = payload.stock
          const r = await supabase.from('productos').update(relleno).eq('id', parecido.id).is('codigo_barras', null).select('id')
          if (r.error || !r.data || r.data.length === 0) {
            toast.error('No se pudo unir', { description: r.error?.message || 'Revisa tu permiso de inventario.' })
            setGuardando(false)
            return
          }
          await cargarProductos(true)
          onGuardado?.({ ...parecido, ...relleno })
          toast.success('Unidos', { description: `«${parecido.nombre}» ahora tiene el código ${payload.codigo_barras}` })
          onCerrar()
          setGuardando(false)
          return
        }
      }
    }
    let id = editandoId
    let guardado = null
    let error
    if (editandoId) {
      const r = await supabase.from('productos').update(payload).eq('id', editandoId).select('id')
      error = r.error
      if (!error && (!r.data || r.data.length === 0)) error = { message: 'No se guardó (revisa tu permiso de inventario).' }
      guardado = { ...(producto || {}), id: editandoId, ...payload }
    } else {
      const r = await supabase.from('productos').insert(payload).select().single()
      error = r.error
      if (r.data) { id = r.data.id; guardado = r.data }
    }
    if (error) {
      toast.error('Error al guardar', { description: error.message })
      setGuardando(false)
      return
    }
    if (id) {
      await supabase.from('producto_proveedores').delete().eq('producto_id', id)
      if (provSel.size > 0) {
        await supabase.from('producto_proveedores').insert(Array.from(provSel).map((proveedor_id) => ({ producto_id: id, proveedor_id })))
      }
    }
    await cargarProductos(true)
    onGuardado?.(guardado)
    if (eraNuevo && id) {
      toast.success('Producto creado', { description: 'Si tiene combos o paquetes, agrégalos abajo.' })
      setEditandoId(id)
      setVerCombos(true)
    } else {
      toast.success('Producto actualizado', { description: form.nombre })
      onCerrar()
    }
    setGuardando(false)
  }

  const fotoProducto = editandoId ? { id: editandoId, nombre: form.nombre, imagen_url: imagen } : null

  return (
    <>
      <Dialog open onOpenChange={(abierto) => { if (!abierto && Date.now() - abiertoEn.current > 500) onCerrar() }}>
        <DialogContent
          size="lg"
          onInteractOutside={(e) => e.preventDefault()}
          onKeyDownCapture={(e) => {
            // El escáner manda Enter justo al abrirse el producto: se ignora en cualquier botón o campo durante el primer segundo
            if (e.key === 'Enter' && Date.now() - abiertoEn.current < 1000) { e.preventDefault(); e.stopPropagation() }
          }}
        >
          <DialogHeader>
            <DialogTitle>{editandoId ? 'Editar producto' : 'Nuevo producto'}</DialogTitle>
          </DialogHeader>

          <form
            onSubmit={guardar}
            onKeyDown={(e) => {
              // Los escáneres mandan Enter (a veces dos) al terminar de leer: eso NO debe guardar ni cerrar el producto.
              // Se guarda solo con el botón. Dentro de los combos, Enter agrega el combo.
              if (e.key !== 'Enter') return
              const el = e.target
              if (el.tagName === 'TEXTAREA' || el.tagName === 'BUTTON') return
              e.preventDefault()
              if (el.closest?.('[data-combos]')) agregarCombo()
            }}
            className="grid grid-cols-1 gap-5 min-w-0"
          >
            <Seccion titulo="Información general">
              <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto] gap-3 items-start">
                <div className="grid grid-cols-1 gap-3 min-w-0">
                  <Campo label="Nombre del producto *">
                    <Input value={form.nombre} onChange={(e) => cambiar('nombre', e.target.value)} autoFocus required />
                  </Campo>
                  <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] gap-3">
                    <Campo label="Código de barras">
                      <div className="flex gap-2">
                        <Input
                          data-codigo
                          value={form.codigo_barras}
                          onChange={(e) => cambiar('codigo_barras', e.target.value)}
                          onBlur={autocompletarDesdeCodigo}
                          className="flex-1 min-w-0"
                        />
                        <Button type="button" variant="outline" onClick={generarCodigo} title="Generar un código interno" aria-label="Generar código" className="shrink-0 !px-0 w-10">
                          <Wand2 size={15} />
                        </Button>
                      </div>
                    </Campo>
                    <Campo label="Categoría">
                      {nuevaCat === null ? (
                        <div className="flex gap-2">
                          <Select value={form.categoria_id} onChange={(e) => cambiar('categoria_id', e.target.value)} className="flex-1 min-w-0 border">
                            <option value="">Sin categoría</option>
                            {categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                          </Select>
                          <button type="button" onClick={() => setNuevaCat('')} className="icon-btn icon-btn-soft !w-10 !h-10" title="Nueva categoría">
                            <Plus size={15} />
                          </button>
                        </div>
                      ) : (
                        <div className="flex gap-2">
                          <Input
                            value={nuevaCat}
                            onChange={(e) => setNuevaCat(e.target.value)}
                            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); crearCategoria() } }}
                            placeholder="Nombre de la categoría"
                            autoFocus
                            className="flex-1 min-w-0"
                          />
                          <Button type="button" variant="confirm" size="icon" onClick={crearCategoria} title="Crear"><Check size={16} /></Button>
                          <Button type="button" variant="outline" size="icon" onClick={() => setNuevaCat(null)} title="Cancelar"><X size={16} /></Button>
                        </div>
                      )}
                    </Campo>
                  </div>
                </div>

                {/* Foto */}
                <div className="flex sm:flex-col items-center gap-2">
                  <div className="w-24 h-24 rounded-card overflow-hidden bg-neutral-100 border border-neutral-200 flex items-center justify-center text-neutral-300">
                    {imagen ? (
                      <img referrerPolicy="no-referrer" src={imagen} alt="Producto" className="w-full h-full object-cover" />
                    ) : (
                      <Camera size={26} />
                    )}
                  </div>
                  {fotoProducto && (
                    <Button type="button" variant="outline" size="sm" onClick={() => setFotoAbierta(true)}>
                      <Camera size={14} /> {imagen ? 'Cambiar foto' : 'Agregar foto'}
                    </Button>
                  )}
                </div>
              </div>
            </Seccion>

            <div className="border-t border-neutral-200" />

            <Seccion titulo="Precios e inventario">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <Campo label="Precio costo (Q)">
                  <Input type="number" step="0.01" inputMode="decimal" value={form.precio_compra} onChange={(e) => cambiar('precio_compra', e.target.value)} />
                </Campo>
                <Campo label="Precio venta (Q)">
                  <Input type="number" step="0.01" inputMode="decimal" value={form.precio_venta} onChange={(e) => cambiar('precio_venta', e.target.value)} />
                </Campo>
                <Campo label="Stock actual">
                  <Input type="number" inputMode="numeric" value={form.stock} onChange={(e) => cambiar('stock', e.target.value)} />
                </Campo>
                <Campo label="Alerta mínimo">
                  <Input type="number" inputMode="numeric" value={form.stock_minimo} onChange={(e) => cambiar('stock_minimo', e.target.value)} />
                </Campo>
              </div>
            </Seccion>

            <div className="border-t border-neutral-200" />

            <Seccion titulo="Proveedores">
              {proveedores.length === 0 ? (
                <p className="text-xs text-neutral-500">Todavía no tienes proveedores — créalos desde la pantalla de Proveedores.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {proveedores.map((prov) => {
                    const on = provSel.has(prov.id)
                    return (
                      <button
                        key={prov.id}
                        type="button"
                        onClick={() => alternarProveedor(prov.id)}
                        className={`chip !h-8 !px-3 ${on ? 'chip-on' : 'chip-off'}`}
                      >
                        {on && <Check size={13} />} {prov.nombre}
                      </button>
                    )
                  })}
                </div>
              )}
            </Seccion>

            {editandoId && (
              <>
                <div className="border-t border-neutral-200" />
                <section className="grid gap-3">
                  <button
                    type="button"
                    onClick={() => setVerCombos((v) => !v)}
                    className="flex items-center justify-between text-left"
                  >
                    <span className="text-base font-semibold text-neutral-900">
                      Combos y presentaciones {combos.length > 0 && <span className="text-sm font-medium text-neutral-500">({combos.length})</span>}
                    </span>
                    <ChevronDown size={18} className={`text-neutral-500 transition-transform ${verCombos ? 'rotate-180' : ''}`} />
                  </button>
                  {verCombos && (
                    <div className="grid gap-3">
                      <p className="text-xs text-neutral-500">
                        Otras formas de vender el mismo producto (ej. &quot;Cartón de 30&quot;). Descuentan del mismo stock.
                      </p>
                      {combos.length > 0 && (
                        <div className="grid gap-1.5">
                          {combos.map((c) => (
                            <div key={c.id} className="flex items-center justify-between bg-neutral-50 rounded-control px-3 py-2 text-sm">
                              <span className="text-neutral-700">
                                {c.nombre} — {c.cantidad_base} unid. — Q{Number(c.precio).toFixed(2)}
                                {c.codigo_barras && <span className="text-neutral-500 font-mono text-xs ml-2">· {c.codigo_barras}</span>}
                              </span>
                              <button type="button" onClick={() => eliminarCombo(c.id)} className="icon-btn icon-btn-danger"><Trash2 size={14} /></button>
                            </div>
                          ))}
                        </div>
                      )}
                      <div data-combos className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        <Input placeholder="Nombre" value={nuevoCombo.nombre} onChange={(e) => setNuevoCombo({ ...nuevoCombo, nombre: e.target.value })} className="col-span-2 sm:col-span-1" />
                        <Input type="number" placeholder="Cant. base" value={nuevoCombo.cantidad} onChange={(e) => setNuevoCombo({ ...nuevoCombo, cantidad: e.target.value })} />
                        <Input type="number" step="0.01" placeholder="Precio Q" value={nuevoCombo.precio} onChange={(e) => setNuevoCombo({ ...nuevoCombo, precio: e.target.value })} />
                        <Input placeholder="Código del paquete (opcional)" value={nuevoCombo.codigo} onChange={(e) => setNuevoCombo({ ...nuevoCombo, codigo: e.target.value })} />
                      </div>
                      <Button type="button" onClick={agregarCombo} variant="outline" size="sm" className="justify-self-start">
                        <Plus size={14} /> Agregar combo
                      </Button>
                    </div>
                  )}
                </section>
              </>
            )}

            <DialogFooter className="flex-row justify-between gap-2 sm:justify-between pt-1 border-t border-neutral-200 -mx-5 px-5 pt-4">
              <div>
                {editandoId && form.codigo_barras && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setEtiqueta([{ id: editandoId, nombre: form.nombre || 'Producto', codigo_barras: form.codigo_barras, precio_venta: form.precio_venta || 0 }])}
                    title="Imprimir etiqueta"
                  >
                    <ScanBarcode size={15} /> <span className="hidden sm:inline">Etiqueta</span>
                  </Button>
                )}
              </div>
              <div className="flex gap-2">
                <Button type="button" variant="outline" onClick={onCerrar}>Cancelar</Button>
                <Button type="submit" variant="confirm" disabled={guardando}>
                  <Check size={16} /> {guardando ? 'Guardando...' : editandoId ? 'Guardar cambios' : 'Crear producto'}
                </Button>
              </div>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {fotoAbierta && fotoProducto && (
        <FotoProductoModal
          key={fotoProducto.id}
          producto={fotoProducto}
          onCerrar={() => setFotoAbierta(false)}
          onGuardada={(url) => { setImagen(url || null); cargarProductos(true) }}
        />
      )}
      {etiqueta && (
        <ModalImprimirEtiquetas open onOpenChange={(o) => !o && setEtiqueta(null)} productos={etiqueta} />
      )}
    </>
  )
}
