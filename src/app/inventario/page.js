'use client'

import { useState, useEffect, useDeferredValue, useRef } from 'react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { coincide, palabras } from '@/lib/buscar'
import { Plus, Pencil, Trash2, Search, Truck, ScanBarcode, Loader2, Download, Upload, Camera, Tag, X, Sparkles, ImagePlus, ChevronDown, ChevronUp } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/dialog'
import { buscarProductoOFF } from '@/lib/buscarProductoOFF'
import ListaProductosSinCodigo from '@/components/ListaProductosSinCodigo'
import FotoProductoModal from '@/components/FotoProductoModal'
import { colorAvatar, inicialDe } from '@/lib/avatarColor'
import { useEsMovil } from '@/lib/useEsMovil'
import ModalImprimirEtiquetas from '@/components/ModalImprimirEtiquetas'
import ModalSugerenciasCategoriasIA from '@/components/ModalSugerenciasCategoriasIA'
import { useDatos } from '@/lib/DatosContext'
import dynamic from 'next/dynamic'
import { Select } from '@/components/ui/select'
import ProductoModal from '@/components/ProductoModal'
import { useConfirmar } from '@/components/ConfirmDialog'
const EscanerCamara = dynamic(() => import('@/components/EscanerCamara'), { ssr: false })

// Lee TODOS los vínculos producto ↔ proveedor (de 1000 en 1000) para saber a qué productos les falta proveedor
async function leerVinculosProveedor() {
  const mapa = {}
  for (let desde = 0; desde < 50000; desde += 1000) {
    const { data, error } = await supabase.from('producto_proveedores').select('producto_id, proveedor_id').range(desde, desde + 999)
    if (error) return null
    ;(data || []).forEach((v) => { (mapa[v.producto_id] ||= []).push(v.proveedor_id) })
    if (!data || data.length < 1000) break
  }
  return mapa
}

const LOTE_INVENTARIO = 40

function Campo({ label, children }) {
  return (
    <div>
      <label className="block text-xs font-medium text-neutral-500 mb-1">{label}</label>
      {children}
    </div>
  )
}

export default function Inventario() {
  const confirmarAccion = useConfirmar()
  const {
    productos, cargarProductos,
    categorias, cargarCategorias,
    proveedores: proveedoresDisponibles, cargarProveedores: cargarProveedoresDisponibles,
  } = useDatos()
  const [cargando, setCargando] = useState(true)
  const [vinculos, setVinculos] = useState(null) // producto_id -> [proveedor_id]; null mientras carga
  const [soloSinFoto, setSoloSinFoto] = useState(false)
  const [filtroProveedor, setFiltroProveedor] = useState('') // '' = todos | '__sin__' = sin proveedor | id de proveedor
  const [filaAbierta, setFilaAbierta] = useState(null)
  const [productoFoto, setProductoFoto] = useState(null)
  const [limite, setLimite] = useState({ firma: '', n: LOTE_INVENTARIO })
  const [busqueda, setBusqueda] = useState('')
  const [filtroCategoria, setFiltroCategoria] = useState('')
  const [filtroStock, setFiltroStock] = useState('') // '' | 'bajo' | 'sin'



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

  const [modalProducto, setModalProducto] = useState(null) // { producto, inicial, k }
  const enterEnCursoRef = useRef(false)
  const ultimoEnterRef = useRef({ texto: '', t: 0 })
  const [modalEscaneo, setModalEscaneo] = useState(false)
  const [codigoEscaneado, setCodigoEscaneado] = useState('')
  const [buscandoApi, setBuscandoApi] = useState(false)

  useEffect(() => {
    async function cargarTodo() {
      setCargando(true)
      await Promise.all([cargarProductos(), cargarCategorias(), cargarProveedoresDisponibles()])
      setCargando(false)
    }
    cargarTodo()
    leerVinculosProveedor().then((m) => setVinculos(m || {}))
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
    setModalProducto({ producto: null, inicial: null, k: Date.now() })
  }

  function abrirEditar(p) {
    setModalProducto({ producto: p, inicial: null, k: Date.now() })
  }

  async function eliminarProducto(id, nombre) {
    const confirmar = await confirmarAccion(`¿Eliminar "${nombre}"?`)
    if (!confirmar) return

    const { error } = await supabase.from('productos').update({ activo: false }).eq('id', id)
    if (error) {
      toast.error('Error al eliminar', { description: error.message })
    } else {
      toast.success('Producto eliminado', { description: nombre })
      cargarProductos(true)
    }
  }

  function abrirModalEscaneo() {
    setCodigoEscaneado('')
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

    setBuscandoApi(true)
    setModalEscaneo(true)
    const resultado = await buscarProductoOFF(codigo)
    setBuscandoApi(false)

    if (resultado.encontrado) {
      toast.success('Producto encontrado en la base de datos')
    } else {
      toast.info(
        resultado.error ? 'No se pudo consultar la base de datos' : 'No se encontró en la base de datos',
        { description: 'Completa los datos manualmente' }
      )
    }
    setModalEscaneo(false)
    setModalProducto({
      producto: null,
      inicial: { nombre: resultado.encontrado ? resultado.nombre : '', codigo_barras: codigo, imagen_url: resultado.encontrado ? resultado.imagen : null },
      k: Date.now(),
    })
  }

  // Se dispara al presionar Enter en el buscador principal: si no hay
  // ningún producto que coincida (ni por nombre ni por código), asume
  // que es un código nuevo y dispara la búsqueda automática.
  // Los escáneres mandan Enter dos veces (o muy seguidos). Sin este candado el segundo Enter volvía a abrir el
  // producto mientras el primero aún consultaba la base: el modal se abría, se reiniciaba y parecía que se cerraba.
  async function manejarEnterBusqueda() {
    const texto = busqueda.trim()
    if (!texto) return
    const ahora = Date.now()
    if (enterEnCursoRef.current) return
    if (ultimoEnterRef.current.texto === texto && ahora - ultimoEnterRef.current.t < 1500) return
    ultimoEnterRef.current = { texto, t: ahora }
    enterEnCursoRef.current = true
    try {
      await procesarEnterBusqueda()
    } finally {
      enterEnCursoRef.current = false
    }
  }

  async function procesarEnterBusqueda() {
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

  const busquedaDiferida = useDeferredValue(busqueda)
  const palabrasBusqueda = palabras(busquedaDiferida)

  const productosFiltrados = productos.filter((p) => {
    const coincideTexto = coincide(palabrasBusqueda, p.nombre, p.codigo_barras, p.categorias?.nombre)
    const coincideCategoria = !filtroCategoria || (filtroCategoria === '__sin_categoria__' ? !p.categoria_id : p.categoria_id === filtroCategoria)
    return coincideTexto && coincideCategoria
  })

  // ===== LISTA CON FOTOS: filtros de lo que falta, y desplegable por producto =====
  const tieneProveedor = (p) => (vinculos?.[p.id]?.length || 0) > 0
  const sinFotoTotal = productos.filter((p) => !p.imagen_url).length
  const sinProveedorTotal = vinculos ? productos.filter((p) => !tieneProveedor(p)).length : null

  const sinStockTotal = productos.filter((p) => Number(p.stock) <= 0).length
  const stockBajoTotal = productos.filter((p) => Number(p.stock) > 0 && Number(p.stock) <= Number(p.stock_minimo)).length
  const valorTienda = productos.reduce((t, p) => t + Math.max(0, Number(p.stock) || 0) * (Number(p.precio_compra) || 0), 0)

  const listaMostrada = productosFiltrados.filter((p) =>
    (!soloSinFoto || !p.imagen_url) && (filtroProveedor === '' || (filtroProveedor === '__sin__' ? !tieneProveedor(p) : (vinculos?.[p.id] || []).includes(filtroProveedor))) &&
    (filtroStock === '' || (filtroStock === 'sin' ? Number(p.stock) <= 0 : Number(p.stock) > 0 && Number(p.stock) <= Number(p.stock_minimo)))
  )
  const firmaFiltros = `${busquedaDiferida}|${filtroCategoria}|${soloSinFoto}|${filtroProveedor}|${filtroStock}`
  const limiteActual = limite.firma === firmaFiltros ? limite.n : LOTE_INVENTARIO
  const listaVisible = listaMostrada.slice(0, limiteActual)

  function abrirFila(p) {
    setFilaAbierta((a) => (a === p.id ? null : p.id))
  }

  async function agregarProveedorFila(p, proveedorId) {
    if (!proveedorId) return
    const { error } = await supabase.from('producto_proveedores').insert({ producto_id: p.id, proveedor_id: proveedorId })
    if (error) {
      toast.error('No se pudo agregar el proveedor', { description: error.message })
      return
    }
    setVinculos((v) => ({ ...(v || {}), [p.id]: [...((v || {})[p.id] || []), proveedorId] }))
  }

  async function quitarProveedorFila(p, proveedorId) {
    const { error } = await supabase.from('producto_proveedores').delete().eq('producto_id', p.id).eq('proveedor_id', proveedorId)
    if (error) {
      toast.error('No se pudo quitar el proveedor', { description: error.message })
      return
    }
    setVinculos((v) => ({ ...(v || {}), [p.id]: ((v || {})[p.id] || []).filter((x) => x !== proveedorId) }))
  }

  return (
    <div className="w-full">
      <div className="flex items-start justify-between mb-5 flex-wrap gap-3 cab-movil">
        <div>
          <h1 className="titulo-pagina">Productos e Inventario</h1>
          <p className="subtitulo-pagina">
            Administra precios, existencias, fotos y proveedores de tus productos.
          </p>
        </div>
        <div className="flex gap-2 flex-wrap grid-movil">
          <Button onClick={() => setModalImportar(true)} variant="outline">
            <Upload size={16} /> Importar
          </Button>
          <Button onClick={exportarExcel} variant="outline">
            <Download size={16} /> Exportar
          </Button>
          <Button onClick={abrirNuevo} variant="confirm">
            <Plus size={16} /> Nuevo producto
          </Button>
        </div>
      </div>

      {/* TARJETAS DE RESUMEN (tocar "Stock bajo" o "Sin stock" filtra la lista) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
        <div className="tarjeta p-4">
          <div className="h-5 flex items-center"><p className="text-xs text-neutral-500">Total productos</p></div>
          <p className="font-display text-3xl font-bold text-neutral-900 mt-2">{productos.length}</p>
        </div>
        <button type="button" onClick={() => setFiltroStock((f) => (f === 'bajo' ? '' : 'bajo'))} className={`tarjeta p-4 text-left transition-colors hover:border-warning-500 ${filtroStock === 'bajo' ? '!border-warning-500' : ''}`}>
          <div className="h-5 flex items-center justify-between">
            <p className="text-xs text-neutral-500">Stock bajo</p>
            <Badge variant="warning">Revisar</Badge>
          </div>
          <p className="font-display text-3xl font-bold text-warning-500 mt-2">{stockBajoTotal}</p>
        </button>
        <button type="button" onClick={() => setFiltroStock((f) => (f === 'sin' ? '' : 'sin'))} className={`tarjeta p-4 text-left transition-colors hover:border-tertiary-500 ${filtroStock === 'sin' ? '!border-tertiary-500' : ''}`}>
          <div className="h-5 flex items-center justify-between">
            <p className="text-xs text-neutral-500">Sin stock</p>
            <Badge variant="danger">Urgente</Badge>
          </div>
          <p className="font-display text-3xl font-bold text-tertiary-500 mt-2">{sinStockTotal}</p>
        </button>
        <div className="tarjeta p-4">
          <div className="h-5 flex items-center"><p className="text-xs text-neutral-500">Valor en tienda <span className="text-neutral-500">(a costo)</span></p></div>
          <p className="font-display text-3xl font-bold text-neutral-900 mt-2">Q{valorTienda.toLocaleString('es-GT', { maximumFractionDigits: 0 })}</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 mb-3 grid-movil">
        <div className="relative flex-1 min-w-[220px] ancho-total">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-500" />
          <Input
            data-buscar placeholder="Buscar por nombre o código de barras..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && manejarEnterBusqueda()}
            className="pl-9"
          />
        </div>
        <Select
          value={filtroCategoria}
          onChange={(e) => setFiltroCategoria(e.target.value)}
          className="!w-auto min-w-[170px] max-w-[220px] !rounded-full"
          aria-label="Filtrar por categoría"
        >
          <option value="">Todas las categorías</option>
          {categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          <option value="__sin_categoria__">Sin categoría</option>
        </Select>
        <Select
          value={filtroProveedor}
          onChange={(e) => setFiltroProveedor(e.target.value)}
          className="!w-auto min-w-[170px] max-w-[220px] !rounded-full"
          aria-label="Filtrar por proveedor"
        >
          <option value="">Todos los proveedores</option>
          {proveedoresDisponibles.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
          <option value="__sin__">Sin proveedor{sinProveedorTotal !== null ? ` (${sinProveedorTotal})` : ''}</option>
        </Select>
        {esMovil && (
          <Button onClick={() => setModalCamara(true)} className="shrink-0 !px-3.5 ancho-total" aria-label="Escanear con la cámara" title="Escanear con cámara">
            <Camera size={20} />
          </Button>
        )}
        {seleccionadosEtiqueta.size > 0 && (
          <Button onClick={abrirImprimirEtiquetas} disabled={generandoCodigos}>
            <ScanBarcode size={16} /> {generandoCodigos ? 'Preparando...' : `Etiquetas (${seleccionadosEtiqueta.size})`}
          </Button>
        )}
      </div>

      {/* FILTROS: solo lo que falta */}
      <div className="flex gap-2 overflow-x-auto pb-2 mb-2 -mx-1 px-1 grid-movil">
        <button type="button" onClick={() => setFiltroStock((f) => (f === 'sin' ? '' : 'sin'))} className={`chip ${filtroStock === 'sin' ? 'chip-on' : 'chip-danger'}`}>
          Sin stock ({sinStockTotal})
        </button>
        <button type="button" onClick={() => setSoloSinFoto((v) => !v)} className={`chip ${soloSinFoto ? 'chip-on' : 'chip-off'}`}>
          Sin foto ({sinFotoTotal})
        </button>
      </div>
      <div className="flex gap-1 mb-4 grid-movil">
        <Button onClick={() => { setModalActualizarOFF(true); setResultadoOFF(null) }} variant="ghost" size="sm">
          Actualizar con Open Food Facts
        </Button>
        <Button onClick={() => setModalCategoriasIA(true)} variant="ghost" size="sm">
          <Sparkles size={14} className="text-primary-700" /> Categorías con IA
        </Button>
      </div>

      <div>
        {cargando ? (
          <p className="p-6 text-sm text-neutral-500 tarjeta">Cargando...</p>
        ) : listaMostrada.length === 0 ? (
          <p className="p-6 text-sm text-neutral-500 tarjeta">No se encontraron productos.</p>
        ) : (
          <>
            <div className="flex items-center justify-between gap-3 mb-2 px-1 text-xs text-neutral-500">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={listaMostrada.length > 0 && listaMostrada.every((p) => seleccionadosEtiqueta.has(p.id))}
                  onChange={(e) => {
                    if (e.target.checked) setSeleccionadosEtiqueta(new Set(listaMostrada.map((p) => p.id)))
                    else setSeleccionadosEtiqueta(new Set())
                  }}
                />
                Seleccionar todos para etiquetas
              </label>
              <span>Mostrando {listaVisible.length} de {listaMostrada.length}</span>
            </div>

            <div className="flex flex-col gap-2">
              {listaVisible.map((p) => {
                const abierta = filaAbierta === p.id
                const idsProv = vinculos?.[p.id] || []
                const colorStock = Number(p.stock) <= 0 ? 'text-tertiary-500' : Number(p.stock) <= Number(p.stock_minimo) ? 'text-warning-500' : 'text-success-500'
                return (
                  <div key={p.id} className="flex items-start gap-2.5">
                  <input
                    type="checkbox"
                    checked={seleccionadosEtiqueta.has(p.id)}
                    onChange={() => alternarSeleccionEtiqueta(p.id)}
                    className="shrink-0 mt-[1.65rem] w-4 h-4 accent-neutral-900"
                    aria-label="Seleccionar para etiqueta"
                  />
                  <div className={`tarjeta overflow-hidden flex-1 min-w-0 ${abierta ? '!border-neutral-400' : ''}`}>
                    <div className="flex items-center gap-3 p-2.5 sm:p-3">
                      <button
                        type="button"
                        onClick={() => setProductoFoto(p)}
                        title={p.imagen_url ? 'Cambiar la foto' : 'Agregar foto'}
                        className="relative w-12 h-12 sm:w-[52px] sm:h-[52px] rounded-[18px] overflow-hidden shrink-0 flex items-center justify-center text-base font-bold text-white"
                        style={p.imagen_url ? { backgroundColor: '#F5F5F5' } : { backgroundColor: colorAvatar(p.id) }}
                      >
                        {p.imagen_url ? (
                          <img referrerPolicy="no-referrer" src={p.imagen_url} alt={p.nombre} className="w-full h-full object-cover" />
                        ) : (
                          <>
                            <span className="opacity-40">{inicialDe(p.nombre)}</span>
                            <ImagePlus size={18} className="absolute" />
                          </>
                        )}
                      </button>

                      <div className="min-w-0 flex-1">
                        <p className="nombre text-neutral-900 break-words">{p.nombre}</p>
                        <p className="texto-aux text-neutral-500 mt-0.5 break-words">
                          {p.categorias?.nombre || 'Sin categoría'} · {p.codigo_barras || 'Sin código'}
                        </p>
                        <p className="md:hidden text-sm mt-0.5">
                          <span className="cifra-fluida text-neutral-900">Q{Number(p.precio_venta).toFixed(2)}</span>
                          <span className={`ml-2 cifra-fluida ${colorStock}`}>{p.stock}</span>
                        </p>
                        {(!p.imagen_url || (vinculos && idsProv.length === 0)) && (
                          <div className="flex flex-wrap gap-1 mt-1">
                            {!p.imagen_url && <span className="text-[10px] font-semibold bg-warning-50 text-warning-600 rounded px-1.5 py-0.5">Sin foto</span>}
                            {vinculos && idsProv.length === 0 && <span className="text-[10px] font-semibold bg-warning-50 text-warning-600 rounded px-1.5 py-0.5">Sin proveedor</span>}
                          </div>
                        )}
                      </div>

                      <div className="hidden md:grid grid-cols-[4.25rem_5.5rem_3.25rem] gap-x-3 items-end text-right shrink-0">
                        <p className="text-[10px] uppercase tracking-wide text-neutral-500 leading-none">Compra</p>
                        <p className="text-[10px] uppercase tracking-wide text-neutral-500 leading-none">Venta</p>
                        <p className="text-[10px] uppercase tracking-wide text-neutral-500 leading-none">Stock</p>
                        <p className="texto-aux text-neutral-600 leading-tight mt-1" title={p.costo_estimado ? 'Costo estimado (15 % de ganancia). Se corrige solo con la próxima factura.' : undefined}>{p.costo_estimado ? '~' : ''}Q{Number(p.precio_compra).toFixed(2)}</p>
                        <p className="cifra-fluida text-neutral-900 leading-tight mt-1">Q{Number(p.precio_venta).toFixed(2)}</p>
                        <p className={`cifra-fluida leading-tight mt-1 ${colorStock}`}>{p.stock}</p>
                      </div>
                      <button type="button" onClick={() => abrirEditar(p)} className="icon-btn icon-btn-soft" title="Editar producto" aria-label="Editar producto">
                        <Pencil size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() => abrirFila(p)}
                        className="shrink-0 h-9 px-2.5 rounded-control border border-neutral-200 text-xs font-semibold text-neutral-700 flex items-center gap-1 hover:bg-neutral-50"
                      >
                        {abierta ? <>Menos <ChevronUp size={14} /></> : <>Más <ChevronDown size={14} /></>}
                      </button>
                    </div>

                    {abierta && (
                      <div className="border-t border-neutral-100 bg-neutral-50/60 p-3 grid gap-3">
                        <Campo label="Proveedores">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {idsProv.map((id) => {
                              const prov = proveedoresDisponibles.find((x) => x.id === id)
                              return (
                                <span key={id} className="inline-flex items-center gap-1 bg-white border border-neutral-200 rounded-full pl-2.5 pr-1 py-0.5 text-xs text-neutral-700">
                                  {prov?.nombre || 'Proveedor'}
                                  <button type="button" onClick={() => quitarProveedorFila(p, id)} aria-label="Quitar proveedor" className="w-5 h-5 rounded-full flex items-center justify-center text-neutral-500 hover:bg-neutral-100 hover:text-neutral-700">
                                    <X size={12} />
                                  </button>
                                </span>
                              )
                            })}
                            <Select
                              value=""
                              onChange={(e) => agregarProveedorFila(p, e.target.value)}
                              className="h-8 border border-dashed px-2.5 text-xs text-neutral-600"
                            >
                              <option value="">+ Agregar proveedor</option>
                              {proveedoresDisponibles.filter((x) => !idsProv.includes(x.id)).map((x) => (
                                <option key={x.id} value={x.id}>{x.nombre}</option>
                              ))}
                            </Select>
                          </div>
                        </Campo>

                        <div className="flex flex-wrap gap-2">
                          <Button type="button" variant="confirm" onClick={() => abrirEditar(p)}>
                            <Pencil size={15} /> Editar producto
                          </Button>
                          <Button type="button" variant="outline" onClick={() => setProductoFoto(p)}>
                            <Camera size={15} /> Foto
                          </Button>
                          <Button type="button" variant="danger" onClick={() => eliminarProducto(p.id, p.nombre)}>
                            <Trash2 size={15} />
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                  </div>
                )
              })}
            </div>

            {listaVisible.length < listaMostrada.length && (
              <div className="flex justify-center mt-3">
                <button
                  type="button"
                  onClick={() => setLimite({ firma: firmaFiltros, n: limiteActual + LOTE_INVENTARIO })}
                  className="h-10 px-5 rounded-control border border-neutral-300 bg-white hover:bg-neutral-50 text-sm font-semibold text-neutral-800"
                >
                  Ver {Math.min(LOTE_INVENTARIO, listaMostrada.length - listaVisible.length)} más
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {productoFoto && (
        <FotoProductoModal
          key={productoFoto.id}
          producto={productoFoto}
          onCerrar={() => setProductoFoto(null)}
          onGuardada={() => cargarProductos(true)}
        />
      )}

      {/* MODAL ÚNICO NUEVO / EDITAR PRODUCTO */}
      {modalProducto && (
        <ProductoModal
          key={modalProducto.k}
          producto={modalProducto.producto}
          inicial={modalProducto.inicial}
          onCerrar={() => setModalProducto(null)}
          onGuardado={() => leerVinculosProveedor().then((m) => setVinculos(m || {}))}
        />
      )}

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
        <DialogContent>
          <DialogHeader><DialogTitle>Escanear con cámara</DialogTitle></DialogHeader>
          <EscanerCamara
            activo={modalCamara}
            onDetectado={(codigo) => { setModalCamara(false); buscarCodigoEscaneado(codigo) }}
          />
        </DialogContent>
      </Dialog>

      {/* MODAL ESCANEAR PRODUCTO (pide el código; luego abre el modal único con los datos) */}
      <Dialog open={modalEscaneo} onOpenChange={setModalEscaneo}>
        <DialogContent size="sm">
          <DialogHeader><DialogTitle>Escanear producto</DialogTitle></DialogHeader>
          <div className="grid gap-3 mt-2">
            <Input
              placeholder="Código de barras"
              value={codigoEscaneado}
              onChange={(e) => setCodigoEscaneado(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && buscarCodigoEscaneado()}
              autoFocus
            />
            <Button onClick={() => buscarCodigoEscaneado()} disabled={buscandoApi}>
              {buscandoApi ? (
                <span className="flex items-center gap-2"><Loader2 size={15} className="animate-spin" /> Buscando...</span>
              ) : 'Buscar'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* MODAL ACTUALIZAR CON OPEN FOOD FACTS */}
      <Dialog open={modalActualizarOFF} onOpenChange={(open) => !actualizandoOFF && setModalActualizarOFF(open)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Actualizar con Open Food Facts</DialogTitle></DialogHeader>

          {!actualizandoOFF && !resultadoOFF && (
            <div className="grid gap-3 mt-2">
              <p className="text-sm text-neutral-500">
                Revisa todos tus productos que ya tienen código de barras y les busca la imagen que les falte.
              </p>
              <label className="flex items-center gap-2 text-sm text-neutral-700 mosaico px-3 py-2">
                <input
                  type="checkbox"
                  checked={actualizarTambienNombres}
                  onChange={(e) => setActualizarTambienNombres(e.target.checked)}
                />
                También actualizar nombres (no solo imágenes)
              </label>
              <Button onClick={actualizarProductosDesdeOFF}>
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
              <Button onClick={() => setModalActualizarOFF(false)}>
                Cerrar
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* MODAL IMPORTAR EXCEL */}
      <Dialog open={modalImportar} onOpenChange={(open) => !open && cerrarModalImportar()}>
        <DialogContent size="lg">
          <DialogHeader><DialogTitle>Importar productos desde Excel</DialogTitle></DialogHeader>

          {!filasImportadas && (
            <div className="grid gap-3 mt-2">
              <p className="text-sm text-neutral-500">
                Columnas esperadas: Código de barras, Nombre, Precio de compra, Precio de venta, Stock, Stock mínimo.
              </p>
              <label className="flex items-center justify-center gap-2 text-sm text-neutral-500 border-2 border-dashed border-neutral-300 rounded-card px-4 py-8 cursor-pointer hover:border-primary-300">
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

              <div className="max-h-72 overflow-y-auto border border-neutral-200 rounded-card">
                <table className="w-full text-xs">
                  <thead className="sticky top-0 bg-neutral-50">
                    <tr className="text-left text-neutral-500">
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

              <Button onClick={confirmarImportacion} disabled={importando}>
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
              <Button onClick={cerrarModalImportar}>
                Cerrar
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
