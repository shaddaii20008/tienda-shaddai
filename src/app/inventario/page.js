'use client'

import { useState, useEffect, useDeferredValue } from 'react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { coincide, palabras } from '@/lib/buscar'
import { Plus, Pencil, Trash2, Search, AlertTriangle, Truck, ScanBarcode, Loader2, Download, Upload, Camera, Star, Tag, X, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import {
  Table, TableHeader, TableBody, TableRow, TableHead, TableCell,
} from '@/components/ui/table'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/dialog'
import { buscarProductoOFF } from '@/lib/buscarProductoOFF'
import ListaProductosSinCodigo from '@/components/ListaProductosSinCodigo'
import { useEsMovil } from '@/lib/useEsMovil'
import ModalImprimirEtiquetas from '@/components/ModalImprimirEtiquetas'
import ModalSugerenciasCategoriasIA from '@/components/ModalSugerenciasCategoriasIA'
import { useDatos } from '@/lib/DatosContext'
import dynamic from 'next/dynamic'
const EscanerCamara = dynamic(() => import('@/components/EscanerCamara'), { ssr: false })

function formVacio() {
  return {
    nombre: '', codigo_barras: '', categoria_id: '', precio_compra: '', precio_venta: '',
    stock: '', stock_minimo: '5',
  }
}

function Campo({ label, children }) {
  return (
    <div>
      <label className="block text-xs font-medium text-neutral-500 mb-1">{label}</label>
      {children}
    </div>
  )
}

export default function Inventario() {
  const {
    productos, cargarProductos,
    categorias, cargarCategorias,
    proveedores: proveedoresDisponibles, cargarProveedores: cargarProveedoresDisponibles,
  } = useDatos()
  const [cargando, setCargando] = useState(true)
  const [busqueda, setBusqueda] = useState('')
  const [filtroCategoria, setFiltroCategoria] = useState('')

  const [modalAbierto, setModalAbierto] = useState(false)
  const [combos, setCombos] = useState([])
  const [nuevoComboNombre, setNuevoComboNombre] = useState('')
  const [nuevoComboCantidad, setNuevoComboCantidad] = useState('')
  const [nuevoComboPrecio, setNuevoComboPrecio] = useState('')
  const [nuevoComboCodigoBarras, setNuevoComboCodigoBarras] = useState('')
  const [editandoId, setEditandoId] = useState(null)
  const [form, setForm] = useState(formVacio())
  const [guardando, setGuardando] = useState(false)

  const [proveedoresProducto, setProveedoresProducto] = useState([])
  const [proveedoresSeleccionados, setProveedoresSeleccionados] = useState(new Set())

  const [modalCategoria, setModalCategoria] = useState(false)
  const [modalActualizarOFF, setModalActualizarOFF] = useState(false)
  const [modalCamara, setModalCamara] = useState(false)
  const esMovil = useEsMovil() // la cámara solo se muestra en celular/tablet
  const [modalSinCodigo, setModalSinCodigo] = useState(false)
  const [modalImportar, setModalImportar] = useState(false)
  const [seleccionadosEtiqueta, setSeleccionadosEtiqueta] = useState(new Set())
  const [modalEtiquetas, setModalEtiquetas] = useState(false)
  const [modalCategoriasIA, setModalCategoriasIA] = useState(false)
  const [productosParaImprimir, setProductosParaImprimir] = useState([])
  const [generandoCodigos, setGenerandoCodigos] = useState(false)
  const [filasImportadas, setFilasImportadas] = useState(null)
  const [importando, setImportando] = useState(false)
  const [resultadoImportar, setResultadoImportar] = useState(null)
  const [actualizarTambienNombres, setActualizarTambienNombres] = useState(false)
  const [actualizandoOFF, setActualizandoOFF] = useState(false)
  const [progresoOFF, setProgresoOFF] = useState({ hecho: 0, total: 0 })
  const [resultadoOFF, setResultadoOFF] = useState(null)
  const [nuevaCategoria, setNuevaCategoria] = useState('')

  const [modalEscaneo, setModalEscaneo] = useState(false)
  const [codigoEscaneado, setCodigoEscaneado] = useState('')
  const [buscandoApi, setBuscandoApi] = useState(false)
  const [imagenApi, setImagenApi] = useState(null)
  const [mostrarFormEscaneo, setMostrarFormEscaneo] = useState(false)

  useEffect(() => {
    async function cargarTodo() {
      setCargando(true)
      await Promise.all([cargarProductos(), cargarCategorias(), cargarProveedoresDisponibles()])
      setCargando(false)
    }
    cargarTodo()
  }, [])

  function alternarSeleccionEtiqueta(id) {
    setSeleccionadosEtiqueta((actual) => {
      const nuevo = new Set(actual)
      if (nuevo.has(id)) nuevo.delete(id)
      else nuevo.add(id)
      return nuevo
    })
  }

  function generarCodigoInterno() {
    return 'TS' + Date.now().toString().slice(-10)
  }

  async function abrirImprimirEtiquetas() {
    setGenerandoCodigos(true)
    const productosElegidos = productos.filter((p) => seleccionadosEtiqueta.has(p.id))
    const productosListos = []

    for (const p of productosElegidos) {
      if (p.codigo_barras && p.codigo_barras.trim()) {
        productosListos.push(p)
      } else {
        const nuevoCodigo = generarCodigoInterno()
        const { error } = await supabase.from('productos').update({ codigo_barras: nuevoCodigo }).eq('id', p.id)
        if (error) {
          toast.error(`No se pudo asignar código a ${p.nombre}`, { description: error.message })
        } else {
          productosListos.push({ ...p, codigo_barras: nuevoCodigo })
        }
      }
    }

    setProductosParaImprimir(productosListos)
    setGenerandoCodigos(false)
    setModalEtiquetas(true)
    cargarProductos(true)
  }

  function abrirNuevo() {
    setEditandoId(null)
    setForm(formVacio())
    setProveedoresProducto([])
    setProveedoresSeleccionados(new Set())
    setCombos([])
    setNuevoComboNombre('')
    setNuevoComboCantidad('')
    setNuevoComboPrecio('')
    setImagenApi(null)
    setModalAbierto(true)
  }

  async function abrirEditar(p) {
    setEditandoId(p.id)
    setForm({
      nombre: p.nombre,
      codigo_barras: p.codigo_barras || '',
      categoria_id: p.categoria_id || '',
      precio_compra: p.precio_compra,
      precio_venta: p.precio_venta,
      stock: p.stock,
      stock_minimo: p.stock_minimo,
    })
    setImagenApi(p.imagen_url || null)
    setModalAbierto(true)

    const { data } = await supabase
      .from('producto_proveedores')
      .select('proveedor_id, proveedores(nombre)')
      .eq('producto_id', p.id)
    setProveedoresProducto((data || []).map((d) => d.proveedores?.nombre).filter(Boolean))
    setProveedoresSeleccionados(new Set((data || []).map((d) => d.proveedor_id)))

    const { data: combosData } = await supabase
      .from('combos_producto')
      .select('*')
      .eq('producto_id', p.id)
      .eq('activo', true)
      .order('cantidad_base')
    setCombos(Array.isArray(combosData) ? combosData : [])
  }

  async function agregarCombo() {
    if (!editandoId) {
      toast.error('Guarda el producto primero antes de agregar combos')
      return
    }
    const cantidad = parseInt(nuevoComboCantidad)
    const precio = parseFloat(nuevoComboPrecio)
    if (!nuevoComboNombre.trim() || !cantidad || cantidad <= 0 || !precio || precio < 0) {
      toast.error('Completa nombre, cantidad y precio del combo')
      return
    }

    const codigoBarras = nuevoComboCodigoBarras.trim()

    const { data, error } = await supabase
      .from('combos_producto')
      .insert({
        producto_id: editandoId,
        nombre: nuevoComboNombre.trim(),
        cantidad_base: cantidad,
        precio,
        codigo_barras: codigoBarras || null,
      })
      .select()
      .single()

    if (error) {
      if (error.code === '23505') {
        toast.error('Ese código de barras ya está en uso por otro combo')
      } else {
        toast.error('Error al crear el combo', { description: error.message })
      }
      return
    }

    setCombos([...combos, data])
    setNuevoComboNombre('')
    setNuevoComboCantidad('')
    setNuevoComboPrecio('')
    setNuevoComboCodigoBarras('')
    toast.success('Combo agregado', { description: data.nombre })
  }

  async function eliminarCombo(comboId) {
    const { error } = await supabase.from('combos_producto').update({ activo: false }).eq('id', comboId)
    if (error) {
      toast.error('Error al eliminar el combo', { description: error.message })
      return
    }
    setCombos(combos.filter((c) => c.id !== comboId))
    toast.success('Combo eliminado')
  }

  function alternarProveedorSeleccionado(proveedorId) {
    setProveedoresSeleccionados((actual) => {
      const nuevo = new Set(actual)
      if (nuevo.has(proveedorId)) nuevo.delete(proveedorId)
      else nuevo.add(proveedorId)
      return nuevo
    })
  }

  async function guardarProducto(e) {
    e.preventDefault()
    setGuardando(true)

    const eraNuevo = !editandoId

    const payload = {
      nombre: form.nombre,
      codigo_barras: form.codigo_barras || null,
      categoria_id: form.categoria_id || null,
      precio_compra: parseFloat(form.precio_compra) || 0,
      precio_venta: parseFloat(form.precio_venta) || 0,
      stock: parseInt(form.stock) || 0,
      stock_minimo: parseInt(form.stock_minimo) || 5,
      imagen_url: imagenApi || null,
    }

    let productoId = editandoId
    let error

    if (editandoId) {
      const resultado = await supabase.from('productos').update(payload).eq('id', editandoId)
      error = resultado.error
    } else {
      const resultado = await supabase.from('productos').insert(payload).select().single()
      error = resultado.error
      if (resultado.data) productoId = resultado.data.id
    }

    if (error) {
      toast.error('Error al guardar', { description: error.message })
      setGuardando(false)
      return
    }

    // Sincronizar proveedores seleccionados (borra y vuelve a insertar, simple y confiable)
    if (productoId) {
      await supabase.from('producto_proveedores').delete().eq('producto_id', productoId)
      if (proveedoresSeleccionados.size > 0) {
        const filas = Array.from(proveedoresSeleccionados).map((proveedor_id) => ({ producto_id: productoId, proveedor_id }))
        await supabase.from('producto_proveedores').insert(filas)
      }
    }

    if (eraNuevo && productoId) {
      // Se queda abierto en modo edición (en vez de cerrarse) para poder
      // agregarle combos/paquetes de una vez, sin cerrar y volver a abrir.
      toast.success('Producto creado', { description: 'Ya podés agregarle combos o paquetes abajo, si tiene.' })
      setEditandoId(productoId)
      setCombos([])
    } else {
      toast.success('Producto actualizado', { description: form.nombre })
      setModalAbierto(false)
    }

    cargarProductos(true)
    setGuardando(false)
  }

  async function eliminarProducto(id, nombre) {
    const confirmar = window.confirm(`¿Eliminar "${nombre}"?`)
    if (!confirmar) return

    const { error } = await supabase.from('productos').update({ activo: false }).eq('id', id)
    if (error) {
      toast.error('Error al eliminar', { description: error.message })
    } else {
      toast.success('Producto eliminado', { description: nombre })
      cargarProductos(true)
    }
  }

  // Al salir del campo de código de barras en el formulario normal,
  // busca en Open Food Facts y rellena nombre (si está vacío) e imagen.
  async function autocompletarDesdeCodigo() {
    const codigo = form.codigo_barras.trim()
    if (!codigo) return

    const resultado = await buscarProductoOFF(codigo)
    if (resultado.encontrado) {
      setForm((f) => ({ ...f, nombre: f.nombre.trim() ? f.nombre : resultado.nombre }))
      if (resultado.imagen) setImagenApi(resultado.imagen)
      toast.success('Datos encontrados en Open Food Facts')
    }
  }

  function abrirModalEscaneo() {
    setEditandoId(null)
    setForm(formVacio())
    setCodigoEscaneado('')
    setImagenApi(null)
    setMostrarFormEscaneo(false)
    setModalEscaneo(true)
  }

  async function agregarStockRapido(seleccion) {
    let fallidos = 0
    for (const { producto, cantidad } of seleccion) {
      const { data, error } = await supabase
        .from('productos')
        .update({ stock: Number(producto.stock) + cantidad })
        .eq('id', producto.id)
        .select('id')
      if (error || !data || data.length === 0) fallidos++
    }
    if (fallidos > 0) {
      toast.error(`No se pudo actualizar el stock de ${fallidos} producto(s)`, { description: 'Revisa tu permiso de inventario.', duration: 12000 })
    }
    if (seleccion.length - fallidos > 0) toast.success(`Stock actualizado en ${seleccion.length - fallidos} producto(s)`)
    cargarProductos(true)
  }

  async function buscarCodigoEscaneado(codigoParam) {
    if (buscandoApi) return
    const codigo = (codigoParam ?? codigoEscaneado).trim()
    if (!codigo) return

    setEditandoId(null)
    setCodigoEscaneado(codigo)

    // 2. Buscar en Open Food Facts (con caché compartida)
    setBuscandoApi(true)
    setImagenApi(null)
    setModalEscaneo(true)
    const resultado = await buscarProductoOFF(codigo)

    if (resultado.encontrado) {
      setForm({ ...formVacio(), nombre: resultado.nombre, codigo_barras: codigo })
      setImagenApi(resultado.imagen)
      toast.success('Producto encontrado en la base de datos')
    } else {
      setForm({ ...formVacio(), codigo_barras: codigo })
      setImagenApi(null)
      toast.info(
        resultado.error ? 'No se pudo consultar la base de datos' : 'No se encontró en la base de datos',
        { description: 'Completa los datos manualmente' }
      )
    }

    setBuscandoApi(false)
    setMostrarFormEscaneo(true)
  }

  // Se dispara al presionar Enter en el buscador principal: si no hay
  // ningún producto que coincida (ni por nombre ni por código), asume
  // que es un código nuevo y dispara la búsqueda automática.
  async function manejarEnterBusqueda() {
    const texto = busqueda.trim()
    if (!texto) return

    if (texto.toLowerCase() === 'nocodigo2026') {
      setModalSinCodigo(true)
      setBusqueda('')
      return
    }

    const existente = productos.find((p) => p.codigo_barras === texto)
    if (existente) {
      abrirEditar(existente)
      return
    }

    // ¿Es el código de un combo/paquete (no del producto individual)?
    const { data: comboEncontrado } = await supabase
      .from('combos_producto')
      .select('producto_id, nombre')
      .eq('codigo_barras', texto)
      .eq('activo', true)
      .maybeSingle()

    if (comboEncontrado) {
      const productoBase = productos.find((p) => p.id === comboEncontrado.producto_id)
      if (productoBase) {
        abrirEditar(productoBase)
        toast.info(`Código del combo "${comboEncontrado.nombre}"`, { description: productoBase.nombre })
        setBusqueda('')
        return
      }
    }

    const hayCoincidenciaPorNombre = productos.some((p) => coincide(texto, p.nombre))
    if (hayCoincidenciaPorNombre) return // deja que la lista filtrada de abajo se encargue

    await buscarCodigoEscaneado(texto)
  }

  async function actualizarProductosDesdeOFF() {
    const candidatos = productos.filter((p) => p.codigo_barras && p.codigo_barras.trim())
    if (candidatos.length === 0) {
      toast.info('No tienes productos con código de barras registrado')
      return
    }

    setActualizandoOFF(true)
    setResultadoOFF(null)
    setProgresoOFF({ hecho: 0, total: candidatos.length })

    let actualizados = 0
    let sinCambios = 0
    let noEncontrados = 0

    for (let i = 0; i < candidatos.length; i++) {
      const p = candidatos[i]
      const resultado = await buscarProductoOFF(p.codigo_barras)

      if (resultado.encontrado) {
        const cambios = {}
        if (!p.imagen_url && resultado.imagen) cambios.imagen_url = resultado.imagen
        if (actualizarTambienNombres && resultado.nombre) cambios.nombre = resultado.nombre

        if (Object.keys(cambios).length > 0) {
          await supabase.from('productos').update(cambios).eq('id', p.id)
          actualizados++
        } else {
          sinCambios++
        }
      } else {
        noEncontrados++
      }

      setProgresoOFF({ hecho: i + 1, total: candidatos.length })
      // Pausa breve entre consultas para no saturar la API pública
      await new Promise((resolve) => setTimeout(resolve, 300))
    }

    setResultadoOFF({ actualizados, sinCambios, noEncontrados })
    setActualizandoOFF(false)
    cargarProductos(true)
  }

  async function exportarExcel() {
    const XLSX = await import('xlsx')
    const filas = productosFiltrados.map((p) => ({
      'Código de barras': p.codigo_barras || '',
      'Nombre': p.nombre,
      'Categoría': p.categorias?.nombre || '',
      'Precio de compra': p.precio_compra,
      'Precio de venta': p.precio_venta,
      'Stock': p.stock,
      'Stock mínimo': p.stock_minimo,
    }))
    const hoja = XLSX.utils.json_to_sheet(filas)
    const libro = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(libro, hoja, 'Inventario')
    XLSX.writeFile(libro, `inventario_${new Date().toISOString().slice(0, 10)}.xlsx`)
    toast.success('Excel descargado')
  }

  async function analizarArchivoImportado(e) {
    const archivo = e.target.files?.[0]
    if (!archivo) return

    const XLSX = await import('xlsx')
    const buffer = await archivo.arrayBuffer()
    const libro = XLSX.read(buffer, { type: 'array' })
    const hoja = libro.Sheets[libro.SheetNames[0]]
    const filasCrudas = XLSX.utils.sheet_to_json(hoja, { defval: '' })

    const codigosVistos = {}
    const analizadas = filasCrudas.map((fila, idx) => {
      const codigo = String(fila['Código de barras'] ?? fila['Codigo de barras'] ?? fila['codigo_barras'] ?? '').trim()
      const nombre = String(fila['Nombre'] ?? fila['nombre'] ?? '').trim()
      const precioCompra = parseFloat(fila['Precio de compra'] ?? fila['precio_compra']) || 0
      const precioVenta = parseFloat(fila['Precio de venta'] ?? fila['precio_venta']) || 0
      const stock = parseInt(fila['Stock'] ?? fila['stock']) || 0
      const stockMinimo = parseInt(fila['Stock mínimo'] ?? fila['stock_minimo']) || 5

      let duplicadoEnArchivo = false
      if (codigo) {
        if (codigosVistos[codigo]) duplicadoEnArchivo = true
        codigosVistos[codigo] = (codigosVistos[codigo] || 0) + 1
      }

      const existente = productos.find((p) => p.codigo_barras && codigo && p.codigo_barras === codigo)
      const faltaPrecio = precioCompra <= 0 || precioVenta <= 0

      return {
        idx, codigo, nombre, precioCompra, precioVenta, stock, stockMinimo,
        duplicadoEnArchivo, existeYa: !!existente, productoId: existente?.id || null, faltaPrecio,
        incluir: !duplicadoEnArchivo && !!nombre,
      }
    })

    setFilasImportadas(analizadas)
    setResultadoImportar(null)
  }

  function alternarIncluirFila(idx) {
    setFilasImportadas(filasImportadas.map((f) => (f.idx === idx ? { ...f, incluir: !f.incluir } : f)))
  }

  async function confirmarImportacion() {
    const filasAIncluir = filasImportadas.filter((f) => f.incluir)
    if (filasAIncluir.length === 0) {
      toast.error('No hay filas marcadas para importar')
      return
    }

    setImportando(true)
    let creados = 0
    let actualizados = 0
    let sinPrecio = 0
    const errores = []

    for (const f of filasAIncluir) {
      const payload = {
        nombre: f.nombre,
        codigo_barras: f.codigo || null,
        precio_compra: f.precioCompra,
        precio_venta: f.precioVenta,
        stock: f.stock,
        stock_minimo: f.stockMinimo,
      }

      if (f.existeYa) {
        const { data, error } = await supabase.from('productos').update(payload).eq('id', f.productoId).select('id')
        if (error || !data || data.length === 0) {
          errores.push(`${f.nombre}: ${error?.message || 'no se pudo actualizar (revisa tus permisos de Inventario)'}`)
          continue
        }
        actualizados++
      } else {
        const { error } = await supabase.from('productos').insert(payload)
        if (error) {
          errores.push(`${f.nombre}: ${error.message}`)
          continue
        }
        creados++
      }
      if (f.faltaPrecio) sinPrecio++
    }

    if (errores.length > 0) {
      toast.error(`${errores.length} fila(s) no se pudieron importar`, {
        description:
          errores.slice(0, 3).join(' · ') + (errores.length > 3 ? ` … y ${errores.length - 3} más` : ''),
        duration: 15000,
      })
    } else {
      toast.success('Importación completada', {
        description: `${creados} creado(s), ${actualizados} actualizado(s)` +
          (sinPrecio > 0 ? ` — ${sinPrecio} sin precio completo, revisa Automatizaciones` : ''),
      })
    }

    setResultadoImportar({ creados, actualizados, sinPrecio, fallidos: errores.length })
    setImportando(false)
    cargarProductos(true)
  }

  function cerrarModalImportar() {
    setModalImportar(false)
    setFilasImportadas(null)
    setResultadoImportar(null)
  }

  async function crearCategoria(e) {
    e.preventDefault()
    if (!nuevaCategoria.trim()) {
      toast.error('Escribe un nombre de categoría')
      return
    }
    const { data, error } = await supabase
      .from('categorias')
      .insert({ nombre: nuevaCategoria.trim() })
      .select()
      .single()

    if (error) {
      toast.error('Error al crear categoría', { description: error.message })
      return
    }

    toast.success('Categoría creada', { description: data.nombre })
    await cargarCategorias(true)
    setForm({ ...form, categoria_id: data.id })
    setNuevaCategoria('')
    setModalCategoria(false)
  }

  const busquedaDiferida = useDeferredValue(busqueda)
  const palabrasBusqueda = palabras(busquedaDiferida)

  const productosFiltrados = productos.filter((p) => {
    const coincideTexto = coincide(palabrasBusqueda, p.nombre, p.codigo_barras, p.categorias?.nombre)
    const coincideCategoria = !filtroCategoria || (filtroCategoria === '__sin_categoria__' ? !p.categoria_id : p.categoria_id === filtroCategoria)
    return coincideTexto && coincideCategoria
  })

  return (
    <div className="w-full">
      <div className="flex items-center justify-between mb-5 flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-neutral-900">Inventario</h1>
          <p className="text-sm text-neutral-500 mt-1">
            {productos.length} producto{productos.length !== 1 ? 's' : ''} registrado{productos.length !== 1 ? 's' : ''}
          </p>
        </div>
        <div className="flex gap-2">
          <Button onClick={abrirNuevo} className="bg-neutral-900 hover:bg-neutral-800">
            <Plus size={16} className="mr-1" /> Nuevo producto
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 mb-4">
        <div className="relative max-w-sm flex-1 min-w-[200px]">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400" />
          <Input
            placeholder="Buscar o escanear código..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && manejarEnterBusqueda()}
            className="pl-9 rounded-md bg-white"
          />
        </div>
        {esMovil && (
          <Button onClick={() => setModalCamara(true)} variant="outline" className="border-neutral-200 shrink-0" title="Escanear con cámara">
            <Camera size={16} />
          </Button>
        )}
        <select
          value={filtroCategoria}
          onChange={(e) => setFiltroCategoria(e.target.value)}
          className="border border-neutral-200 rounded-md pl-4 pr-8 py-2 text-sm text-neutral-600 bg-white"
        >
          <option value="">Todas las categorías</option>
          <option value="__sin_categoria__">Sin categoría</option>
          {categorias.map((c) => (
            <option key={c.id} value={c.id}>{c.nombre}</option>
          ))}
        </select>
        <Button
          onClick={() => { setModalActualizarOFF(true); setResultadoOFF(null) }}
          variant="outline"
          className="border-neutral-200"
        >
          Actualizar con Open Food Facts
        </Button>
        <Button onClick={exportarExcel} variant="outline" className="border-neutral-200">
          <Download size={16} className="mr-1.5" /> Exportar
        </Button>
        <Button onClick={() => setModalImportar(true)} variant="outline" className="border-neutral-200">
          <Upload size={16} className="mr-1.5" /> Importar
        </Button>
        <Button onClick={() => setModalCategoriasIA(true)} variant="outline" className="border-neutral-200">
          <Sparkles size={16} className="mr-1.5 text-primary-600" /> Categorías con IA
        </Button>
        {seleccionadosEtiqueta.size > 0 && (
          <Button onClick={abrirImprimirEtiquetas} disabled={generandoCodigos} className="bg-neutral-900 hover:bg-neutral-800">
            <ScanBarcode size={16} className="mr-1.5" /> {generandoCodigos ? 'Preparando...' : `Imprimir etiquetas (${seleccionadosEtiqueta.size})`}
          </Button>
        )}
      </div>

      <div className="bg-white rounded-2xl border border-neutral-200 overflow-hidden">
        {cargando ? (
          <p className="p-6 text-sm text-neutral-500">Cargando...</p>
        ) : productosFiltrados.length === 0 ? (
          <p className="p-6 text-sm text-neutral-500">No se encontraron productos.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-8">
                  <input
                    type="checkbox"
                    checked={productosFiltrados.length > 0 && productosFiltrados.every((p) => seleccionadosEtiqueta.has(p.id))}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setSeleccionadosEtiqueta(new Set(productosFiltrados.map((p) => p.id)))
                      } else {
                        setSeleccionadosEtiqueta(new Set())
                      }
                    }}
                    title="Seleccionar todos"
                  />
                </TableHead>
                <TableHead>Producto</TableHead>
                <TableHead>Categoría</TableHead>
                <TableHead>Código</TableHead>
                <TableHead>Compra</TableHead>
                <TableHead>Venta</TableHead>
                <TableHead>Stock</TableHead>
                <TableHead className="text-right">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {productosFiltrados.map((p) => (
                <TableRow key={p.id}>
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      checked={seleccionadosEtiqueta.has(p.id)}
                      onChange={() => alternarSeleccionEtiqueta(p.id)}
                    />
                  </TableCell>
                  <TableCell className="font-medium text-neutral-800">{p.nombre}</TableCell>
                  <TableCell>
                    {p.categorias?.nombre ? (
                      <span className="text-xs bg-neutral-100 text-neutral-600 px-2 py-0.5 rounded-full">
                        {p.categorias.nombre}
                      </span>
                    ) : (
                      <span className="text-neutral-300 text-xs">Sin categoría</span>
                    )}
                  </TableCell>
                  <TableCell className="text-neutral-500">{p.codigo_barras || '—'}</TableCell>
                  <TableCell className="text-neutral-600">Q{Number(p.precio_compra).toFixed(2)}</TableCell>
                  <TableCell className="text-neutral-800 font-medium">Q{Number(p.precio_venta).toFixed(2)}</TableCell>
                  <TableCell>
                    {p.stock <= p.stock_minimo ? (
                      <Badge className="bg-tertiary-50 text-tertiary-500 hover:bg-tertiary-50 gap-1">
                        <AlertTriangle size={12} /> {p.stock}
                      </Badge>
                    ) : (
                      <span className="text-neutral-700">{p.stock}</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      <button
                        onClick={() => abrirEditar(p)}
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-neutral-500 hover:bg-neutral-100"
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        onClick={() => eliminarProducto(p.id, p.nombre)}
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-tertiary-500 hover:bg-tertiary-50"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>

      {/* MODAL NUEVO / EDITAR PRODUCTO */}
      <Dialog open={modalAbierto} onOpenChange={setModalAbierto}>
        <DialogContent
          className="rounded-2xl max-h-[85vh] overflow-y-auto"
          onInteractOutside={(e) => e.preventDefault()}
        >
          <DialogHeader>
            <DialogTitle>{editandoId ? 'Editar producto' : 'Nuevo producto'}</DialogTitle>
          </DialogHeader>

          {imagenApi && (
            <div className="w-20 h-20 rounded-xl overflow-hidden bg-neutral-100 mx-auto">
              <img referrerPolicy="no-referrer" src={imagenApi} alt="Producto" className="w-full h-full object-cover" />
            </div>
          )}

          <form onSubmit={guardarProducto} className="grid gap-3 mt-1">
            <Campo label="Nombre del producto *">
              <Input
                value={form.nombre}
                onChange={(e) => setForm({ ...form, nombre: e.target.value })}
                autoFocus
                required
              />
            </Campo>

            <Campo label="Código de barras">
              <div className="flex gap-2">
                <Input
                  value={form.codigo_barras}
                  onChange={(e) => setForm({ ...form, codigo_barras: e.target.value })}
                  onBlur={autocompletarDesdeCodigo}
                  className="flex-1"
                />
                {editandoId && form.codigo_barras && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setProductosParaImprimir([{
                        id: editandoId,
                        nombre: form.nombre || 'Producto',
                        codigo_barras: form.codigo_barras,
                        precio_venta: form.precio_venta || 0,
                      }])
                      setModalEtiquetas(true)
                    }}
                    className="border-neutral-200 shrink-0"
                    title="Imprimir etiqueta de este producto"
                  >
                    <ScanBarcode size={15} />
                  </Button>
                )}
              </div>
            </Campo>

            <Campo label="Categoría">
              <div className="flex gap-1.5">
                <select
                  value={form.categoria_id}
                  onChange={(e) => setForm({ ...form, categoria_id: e.target.value })}
                  className="flex-1 border border-neutral-200 rounded-lg px-3 py-2 text-sm text-neutral-700 h-9"
                >
                  <option value="">Sin categoría</option>
                  {categorias.map((c) => (
                    <option key={c.id} value={c.id}>{c.nombre}</option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setModalCategoria(true)}
                  className="w-9 h-9 shrink-0 rounded-lg bg-neutral-100 flex items-center justify-center text-neutral-500 hover:bg-neutral-200"
                  title="Nueva categoría"
                >
                  <Plus size={15} />
                </button>
              </div>
            </Campo>

            <div className="grid grid-cols-2 gap-3">
              <Campo label="Precio de compra">
                <Input
                  type="number"
                  step="0.01"
                  value={form.precio_compra}
                  onChange={(e) => setForm({ ...form, precio_compra: e.target.value })}
                />
              </Campo>
              <Campo label="Precio de venta">
                <Input
                  type="number"
                  step="0.01"
                  value={form.precio_venta}
                  onChange={(e) => setForm({ ...form, precio_venta: e.target.value })}
                />
              </Campo>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Campo label="Stock actual">
                <Input
                  type="number"
                  value={form.stock}
                  onChange={(e) => setForm({ ...form, stock: e.target.value })}
                />
              </Campo>
              <Campo label="Stock mínimo (alerta)">
                <Input
                  type="number"
                  value={form.stock_minimo}
                  onChange={(e) => setForm({ ...form, stock_minimo: e.target.value })}
                />
              </Campo>
            </div>

            <Campo label="Proveedores (opcional)">
              {proveedoresDisponibles.length === 0 ? (
                <p className="text-xs text-neutral-400">
                  Todavía no tienes proveedores registrados — puedes crearlos desde la pantalla de Proveedores.
                </p>
              ) : (
                <div className="max-h-32 overflow-y-auto border border-neutral-200 rounded-lg divide-y divide-neutral-100">
                  {proveedoresDisponibles.map((prov) => (
                    <label
                      key={prov.id}
                      className="flex items-center gap-2 px-3 py-1.5 text-sm text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={proveedoresSeleccionados.has(prov.id)}
                        onChange={() => alternarProveedorSeleccionado(prov.id)}
                      />
                      {prov.nombre}
                    </label>
                  ))}
                </div>
              )}
            </Campo>

            {editandoId && (
              <Campo label="Combos / presentaciones (opcional)">
                <p className="text-xs text-neutral-400 mb-2">
                  Otras formas de vender este mismo producto (ej. "Cartón de 30") — descuentan del mismo stock.
                </p>
                {combos.length > 0 && (
                  <div className="space-y-1.5 mb-2">
                    {combos.map((c) => (
                      <div key={c.id} className="flex items-center justify-between bg-neutral-50 rounded-lg px-3 py-2 text-sm">
                        <span className="text-neutral-700">
                          {c.nombre} — {c.cantidad_base} unid. — Q{Number(c.precio).toFixed(2)}
                          {c.codigo_barras && (
                            <span className="text-neutral-400 font-mono text-xs ml-2">· {c.codigo_barras}</span>
                          )}
                        </span>
                        <button type="button" onClick={() => eliminarCombo(c.id)} className="text-tertiary-500 hover:text-tertiary-600">
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <div className="grid grid-cols-3 gap-2">
                  <Input
                    placeholder="Nombre (ej. Cartón de 30)"
                    value={nuevoComboNombre}
                    onChange={(e) => setNuevoComboNombre(e.target.value)}
                    className="col-span-3 sm:col-span-1"
                  />
                  <Input
                    type="number"
                    placeholder="Cant. base"
                    value={nuevoComboCantidad}
                    onChange={(e) => setNuevoComboCantidad(e.target.value)}
                  />
                  <Input
                    type="number"
                    step="0.01"
                    placeholder="Precio Q"
                    value={nuevoComboPrecio}
                    onChange={(e) => setNuevoComboPrecio(e.target.value)}
                  />
                  <Input
                    placeholder="Código de barras del paquete (opcional)"
                    value={nuevoComboCodigoBarras}
                    onChange={(e) => setNuevoComboCodigoBarras(e.target.value)}
                    className="col-span-3"
                  />
                </div>
                <p className="text-[11px] text-neutral-400 mt-1">
                  Si el paquete trae su propio código de barras (distinto al del producto individual), ponlo aquí: al escanearlo en Ventas se va a agregar este combo directamente.
                </p>
                <Button type="button" onClick={agregarCombo} variant="outline" size="sm" className="w-full mt-2">
                  <Plus size={14} className="mr-1" /> Agregar combo
                </Button>
              </Campo>
            )}

            <DialogFooter className="mt-2 flex-col sm:flex-col gap-2">
              <Button type="submit" disabled={guardando} className="bg-neutral-900 hover:bg-neutral-800 w-full">
                {guardando ? 'Guardando...' : editandoId ? 'Guardar cambios' : 'Crear producto'}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setModalAbierto(false)}
                className="w-full"
              >
                Cancelar
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL CATEGORÍAS CON IA */}
      <ModalSugerenciasCategoriasIA
        open={modalCategoriasIA}
        onOpenChange={setModalCategoriasIA}
        categorias={categorias}
        onAplicado={() => cargarProductos(true)}
      />

      {/* MODAL IMPRIMIR ETIQUETAS */}
      <ModalImprimirEtiquetas
        open={modalEtiquetas}
        onOpenChange={setModalEtiquetas}
        productos={productosParaImprimir}
      />

      {/* MODAL PRODUCTOS SIN CÓDIGO — escribe "nocodigo2026" en el buscador para abrir */}
      <ListaProductosSinCodigo
        open={modalSinCodigo}
        onOpenChange={setModalSinCodigo}
        productos={productos}
        onConfirmar={agregarStockRapido}
        textoConfirmar="Sumar al stock"
      />

      {/* MODAL CÁMARA */}
      <Dialog open={modalCamara} onOpenChange={setModalCamara}>
        <DialogContent className="rounded-2xl">
          <DialogHeader><DialogTitle>Escanear con cámara</DialogTitle></DialogHeader>
          <EscanerCamara
            activo={modalCamara}
            onDetectado={(codigo) => { setModalCamara(false); buscarCodigoEscaneado(codigo) }}
          />
        </DialogContent>
      </Dialog>

      {/* MODAL ESCANEAR PRODUCTO */}
      <Dialog open={modalEscaneo} onOpenChange={(open) => { setModalEscaneo(open); if (!open) setMostrarFormEscaneo(false) }}>
        <DialogContent className="rounded-2xl">
          <DialogHeader><DialogTitle>Escanear producto</DialogTitle></DialogHeader>

          {!mostrarFormEscaneo ? (
            <div className="grid gap-3 mt-2">
              <Input
                placeholder="Código de barras"
                value={codigoEscaneado}
                onChange={(e) => setCodigoEscaneado(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && buscarCodigoEscaneado()}
                autoFocus
              />
              <Button onClick={buscarCodigoEscaneado} disabled={buscandoApi} className="bg-neutral-900 hover:bg-neutral-800">
                {buscandoApi ? (
                  <span className="flex items-center gap-2"><Loader2 size={15} className="animate-spin" /> Buscando...</span>
                ) : 'Buscar'}
              </Button>
            </div>
          ) : (
            <form onSubmit={(e) => { guardarProducto(e); setModalEscaneo(false) }} className="grid gap-3 mt-2">
              {imagenApi && (
                <div className="w-20 h-20 rounded-xl overflow-hidden bg-neutral-100 mx-auto">
                  <img referrerPolicy="no-referrer" src={imagenApi} alt="Producto" className="w-full h-full object-cover" />
                </div>
              )}
              <Campo label="Nombre del producto *">
                <Input value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} required />
              </Campo>
              <Campo label="Código de barras">
                <Input value={form.codigo_barras} onChange={(e) => setForm({ ...form, codigo_barras: e.target.value })} />
              </Campo>
              <div className="grid grid-cols-2 gap-3">
                <Campo label="Precio de compra">
                  <Input type="number" step="0.01" value={form.precio_compra} onChange={(e) => setForm({ ...form, precio_compra: e.target.value })} />
                </Campo>
                <Campo label="Precio de venta">
                  <Input type="number" step="0.01" value={form.precio_venta} onChange={(e) => setForm({ ...form, precio_venta: e.target.value })} />
                </Campo>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Campo label="Stock inicial">
                  <Input type="number" value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value })} />
                </Campo>
                <Campo label="Stock mínimo">
                  <Input type="number" value={form.stock_minimo} onChange={(e) => setForm({ ...form, stock_minimo: e.target.value })} />
                </Campo>
              </div>
              <DialogFooter>
                <Button type="submit" disabled={guardando} className="bg-neutral-900 hover:bg-neutral-800 w-full">
                  {guardando ? 'Guardando...' : 'Crear producto'}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* MODAL ACTUALIZAR CON OPEN FOOD FACTS */}
      <Dialog open={modalActualizarOFF} onOpenChange={(open) => !actualizandoOFF && setModalActualizarOFF(open)}>
        <DialogContent className="rounded-2xl">
          <DialogHeader><DialogTitle>Actualizar con Open Food Facts</DialogTitle></DialogHeader>

          {!actualizandoOFF && !resultadoOFF && (
            <div className="grid gap-3 mt-2">
              <p className="text-sm text-neutral-500">
                Revisa todos tus productos que ya tienen código de barras y les busca la imagen que les falte.
              </p>
              <label className="flex items-center gap-2 text-sm text-neutral-700 bg-neutral-50 rounded-xl px-3 py-2">
                <input
                  type="checkbox"
                  checked={actualizarTambienNombres}
                  onChange={(e) => setActualizarTambienNombres(e.target.checked)}
                />
                También actualizar nombres (no solo imágenes)
              </label>
              <Button onClick={actualizarProductosDesdeOFF} className="bg-neutral-900 hover:bg-neutral-800">
                Empezar
              </Button>
            </div>
          )}

          {actualizandoOFF && (
            <div className="grid gap-2 mt-2">
              <p className="text-sm text-neutral-500">
                Actualizando {progresoOFF.hecho} de {progresoOFF.total}...
              </p>
              <div className="h-2 bg-neutral-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-primary-500 rounded-full transition-all"
                  style={{ width: `${(progresoOFF.hecho / progresoOFF.total) * 100}%` }}
                />
              </div>
            </div>
          )}

          {resultadoOFF && (
            <div className="grid gap-2 mt-2">
              <p className="text-sm text-neutral-700">
                Listo — <span className="font-semibold text-primary-600">{resultadoOFF.actualizados}</span> actualizados,{' '}
                {resultadoOFF.sinCambios} sin cambios, {resultadoOFF.noEncontrados} no encontrados.
              </p>
              <Button onClick={() => setModalActualizarOFF(false)} className="bg-neutral-900 hover:bg-neutral-800">
                Cerrar
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* MODAL IMPORTAR EXCEL */}
      <Dialog open={modalImportar} onOpenChange={(open) => !open && cerrarModalImportar()}>
        <DialogContent className="rounded-2xl max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Importar productos desde Excel</DialogTitle></DialogHeader>

          {!filasImportadas && (
            <div className="grid gap-3 mt-2">
              <p className="text-sm text-neutral-500">
                Columnas esperadas: Código de barras, Nombre, Precio de compra, Precio de venta, Stock, Stock mínimo.
              </p>
              <label className="flex items-center justify-center gap-2 text-sm text-neutral-500 border-2 border-dashed border-neutral-300 rounded-xl px-4 py-8 cursor-pointer hover:border-primary-300">
                <Upload size={18} />
                Selecciona el archivo .xlsx
                <input type="file" accept=".xlsx,.xls" className="hidden" onChange={analizarArchivoImportado} />
              </label>
            </div>
          )}

          {filasImportadas && !resultadoImportar && (
            <div className="grid gap-3 mt-2">
              <div className="flex flex-wrap gap-2 text-xs">
                <span className="bg-primary-50 text-primary-600 rounded-full px-2.5 py-1">
                  {filasImportadas.filter((f) => f.incluir).length} de {filasImportadas.length} marcadas para importar
                </span>
                <span className="bg-tertiary-50 text-tertiary-500 rounded-full px-2.5 py-1">
                  {filasImportadas.filter((f) => f.duplicadoEnArchivo).length} duplicadas en el archivo
                </span>
                <span className="bg-secondary-100 text-neutral-700 rounded-full px-2.5 py-1">
                  {filasImportadas.filter((f) => f.faltaPrecio).length} sin precio completo
                </span>
              </div>

              <div className="max-h-72 overflow-y-auto border border-neutral-200 rounded-xl">
                <table className="w-full text-xs">
                  <thead className="sticky top-0 bg-neutral-50">
                    <tr className="text-left text-neutral-400">
                      <th className="p-2 w-8"></th>
                      <th className="p-2">Código</th>
                      <th className="p-2">Nombre</th>
                      <th className="p-2">Compra</th>
                      <th className="p-2">Venta</th>
                      <th className="p-2">Stock</th>
                      <th className="p-2">Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filasImportadas.map((f) => (
                      <tr key={f.idx} className={`border-t border-neutral-100 ${f.duplicadoEnArchivo ? 'bg-tertiary-50/60' : ''}`}>
                        <td className="p-2">
                          <input type="checkbox" checked={f.incluir} onChange={() => alternarIncluirFila(f.idx)} />
                        </td>
                        <td className="p-2">{f.codigo || '—'}</td>
                        <td className="p-2">{f.nombre || <span className="text-tertiary-500">sin nombre</span>}</td>
                        <td className="p-2">Q{f.precioCompra.toFixed(2)}</td>
                        <td className="p-2">Q{f.precioVenta.toFixed(2)}</td>
                        <td className="p-2">{f.stock}</td>
                        <td className="p-2">
                          <div className="flex flex-wrap gap-1">
                            {f.duplicadoEnArchivo && <span className="text-[10px] bg-tertiary-100 text-tertiary-600 rounded-full px-1.5 py-0.5">Duplicado</span>}
                            {f.existeYa && <span className="text-[10px] bg-secondary-100 text-neutral-600 rounded-full px-1.5 py-0.5">Actualiza</span>}
                            {!f.existeYa && !f.duplicadoEnArchivo && <span className="text-[10px] bg-primary-50 text-primary-600 rounded-full px-1.5 py-0.5">Nuevo</span>}
                            {f.faltaPrecio && <span className="text-[10px] bg-neutral-200 text-neutral-600 rounded-full px-1.5 py-0.5">Sin precio</span>}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <Button onClick={confirmarImportacion} disabled={importando} className="bg-neutral-900 hover:bg-neutral-800">
                {importando ? 'Importando...' : `Confirmar importación (${filasImportadas.filter((f) => f.incluir).length})`}
              </Button>
            </div>
          )}

          {resultadoImportar && (
            <div className="grid gap-3 mt-2">
              <p className="text-sm text-neutral-700">
                <span className="font-semibold text-primary-600">{resultadoImportar.creados}</span> creados,{' '}
                <span className="font-semibold text-primary-600">{resultadoImportar.actualizados}</span> actualizados
                {resultadoImportar.sinPrecio > 0 && (
                  <> — <span className="font-semibold text-tertiary-500">{resultadoImportar.sinPrecio}</span> sin precio completo, revisa Automatizaciones</>
                )}
                {resultadoImportar.fallidos > 0 && (
                  <> — <span className="font-semibold text-tertiary-500">{resultadoImportar.fallidos}</span> fila(s) con error (el detalle salió en el aviso rojo)</>
                )}
              </p>
              <Button onClick={cerrarModalImportar} className="bg-neutral-900 hover:bg-neutral-800">
                Cerrar
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* MODAL NUEVA CATEGORÍA */}
      <Dialog open={modalCategoria} onOpenChange={setModalCategoria}>
        <DialogContent className="rounded-2xl">
          <DialogHeader>
            <DialogTitle>Nueva categoría</DialogTitle>
          </DialogHeader>
          <form onSubmit={crearCategoria} className="grid gap-3 mt-2">
            <Campo label="Nombre de la categoría">
              <Input
                value={nuevaCategoria}
                onChange={(e) => setNuevaCategoria(e.target.value)}
                placeholder="Ej. Higiene personal"
                autoFocus
              />
            </Campo>
            <DialogFooter className="mt-1">
              <Button type="submit" className="bg-neutral-900 hover:bg-neutral-800 w-full">
                Crear categoría
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
