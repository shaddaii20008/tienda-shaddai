'use client'

import { useState, useEffect, useMemo, useDeferredValue } from 'react'
import { toast } from 'sonner'
import { notificarCompra } from '@/lib/notificaciones'
import { supabase } from '@/lib/supabase'
import { coincide, palabras } from '@/lib/buscar'
import { useDatos } from '@/lib/DatosContext'
import { Search, Plus, X, Package, Upload, FileText, TriangleAlert, Eye, Sparkles, Loader2, Check, Camera, Trash2, ChevronDown } from 'lucide-react'
import { buscarProductoOFF } from '@/lib/buscarProductoOFF'
import ListaProductosSinCodigo from '@/components/ListaProductosSinCodigo'
import { useEsMovil } from '@/lib/useEsMovil'
import dynamic from 'next/dynamic'
const EscanerCamara = dynamic(() => import('@/components/EscanerCamara'), { ssr: false })
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Table, TableHeader, TableBody, TableRow, TableHead, TableCell,
} from '@/components/ui/table'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/dialog'

export default function Compras() {
  const { productos, cargarProductos, proveedores, cargarProveedores } = useDatos()
  const [historial, setHistorial] = useState([])
  const [proveedoresExpandidos, setProveedoresExpandidos] = useState(new Set())
  const [compraSeleccionada, setCompraSeleccionada] = useState(null)
  const [detalleCompra, setDetalleCompra] = useState([])
  const [cargandoDetalle, setCargandoDetalle] = useState(false)
  const [cargandoHistorial, setCargandoHistorial] = useState(true)

  const [busqueda, setBusqueda] = useState('')
  const [modalProductoNuevo, setModalProductoNuevo] = useState(false)
  const [modalCamara, setModalCamara] = useState(false)
  const esMovil = useEsMovil() // la cámara solo se muestra en celular/tablet
  const [modalSinCodigo, setModalSinCodigo] = useState(false)
  const [codigoEscaneadoCompra, setCodigoEscaneadoCompra] = useState('')
  const [buscandoApiCompra, setBuscandoApiCompra] = useState(false)
  const [imagenApiCompra, setImagenApiCompra] = useState(null)
  const [formProductoNuevo, setFormProductoNuevo] = useState({ nombre: '', cantidad: '1', costo_unitario: '', precio_venta: '' })
  const [guardandoProductoNuevo, setGuardandoProductoNuevo] = useState(false)
  const [nombreCompra, setNombreCompra] = useState('')
  const [proveedorId, setProveedorId] = useState('')
  const [productosDelProveedor, setProductosDelProveedor] = useState(null)
  const [items, setItems] = useState([])
  const [nota, setNota] = useState('')
  const [cajaOrigen, setCajaOrigen] = useState('azul')
  const [montoVentasDividido, setMontoVentasDividido] = useState('')
  const [guardando, setGuardando] = useState(false)

  const [archivoFactura, setArchivoFactura] = useState(null)
  const [subiendoFactura, setSubiendoFactura] = useState(false)

  const [modalIA, setModalIA] = useState(false)
  const [archivoIA, setArchivoIA] = useState(null)
  const [analizando, setAnalizando] = useState(false)
  const [itemsDetectados, setItemsDetectados] = useState(null)
  const [agregandoDetectados, setAgregandoDetectados] = useState(false)

  const [modalProveedor, setModalProveedor] = useState(false)
  const [nombreProveedor, setNombreProveedor] = useState('')
  const [telefonoProveedor, setTelefonoProveedor] = useState('')

  async function cargarDatos(forzar = false) {
    await Promise.all([cargarProductos(forzar), cargarProveedores(forzar)])
  }

  async function cargarHistorial() {
    setCargandoHistorial(true)
    const { data, error } = await supabase
      .from('historial_compras')
      .select('*')
      .order('fecha', { ascending: false })
      .limit(30)
    if (error) toast.error('Error al cargar historial', { description: error.message })
    setHistorial(Array.isArray(data) ? data : [])
    setCargandoHistorial(false)
  }

  const historialPorProveedor = useMemo(() => {
    const grupos = {}
    historial.forEach((h) => {
      const clave = h.proveedor_nombre || '__sin_proveedor__'
      if (!grupos[clave]) {
        grupos[clave] = { nombre: h.proveedor_nombre || 'Registrado sin proveedor', compras: [], total: 0 }
      }
      grupos[clave].compras.push(h)
      grupos[clave].total += Number(h.total)
    })
    // "Registrado sin proveedor" siempre al final, el resto ordenado por quién más le compraste
    return Object.values(grupos).sort((a, b) => {
      if (a.nombre === 'Registrado sin proveedor') return 1
      if (b.nombre === 'Registrado sin proveedor') return -1
      return b.total - a.total
    })
  }, [historial])

  function alternarProveedorExpandido(nombre) {
    setProveedoresExpandidos((actual) => {
      const nuevo = new Set(actual)
      if (nuevo.has(nombre)) nuevo.delete(nombre)
      else nuevo.add(nombre)
      return nuevo
    })
  }

  async function abrirDetalleCompra(compra) {
    setCompraSeleccionada(compra)
    setCargandoDetalle(true)
    const { data, error } = await supabase
      .from('detalle_compras')
      .select('id, producto_id, cantidad, costo_unitario, subtotal, productos(nombre)')
      .eq('compra_id', compra.compra_id)
      .order('id')
    if (error) toast.error('Error al cargar el detalle', { description: error.message })
    setDetalleCompra(Array.isArray(data) ? data : [])
    setCargandoDetalle(false)
  }

  function cerrarDetalleCompra() {
    setCompraSeleccionada(null)
    setDetalleCompra([])
  }

  function actualizarLineaLocal(id, campo, valor) {
    setDetalleCompra(detalleCompra.map((d) => (d.id === id ? { ...d, [campo]: valor } : d)))
  }

  async function recalcularTotalCompra(compraId) {
    const { data } = await supabase.from('detalle_compras').select('subtotal').eq('compra_id', compraId)
    const nuevoTotal = (data || []).reduce((s, d) => s + Number(d.subtotal), 0)
    await supabase.from('compras').update({ total: nuevoTotal }).eq('id', compraId)
    return nuevoTotal
  }

  async function guardarLineaDetalle(linea) {
    const { error } = await supabase
      .from('detalle_compras')
      .update({ cantidad: parseInt(linea.cantidad), costo_unitario: parseFloat(linea.costo_unitario) })
      .eq('id', linea.id)

    if (error) {
      toast.error('Error al guardar', { description: error.message })
      return
    }

    const nuevoTotal = await recalcularTotalCompra(compraSeleccionada.compra_id)
    toast.success('Línea actualizada — stock ajustado')
    setCompraSeleccionada({ ...compraSeleccionada, total: nuevoTotal })
    cargarDatos(true)
    cargarHistorial()
  }

  async function eliminarLineaDetalle(lineaId) {
    const confirmar = window.confirm('¿Eliminar esta línea? Se le restará al stock lo que había sumado.')
    if (!confirmar) return

    const { error } = await supabase.from('detalle_compras').delete().eq('id', lineaId)
    if (error) {
      toast.error('Error al eliminar', { description: error.message })
      return
    }

    setDetalleCompra(detalleCompra.filter((d) => d.id !== lineaId))
    const nuevoTotal = await recalcularTotalCompra(compraSeleccionada.compra_id)
    toast.success('Línea eliminada — stock ajustado')
    setCompraSeleccionada({ ...compraSeleccionada, total: nuevoTotal })
    cargarDatos(true)
    cargarHistorial()
  }

  useEffect(() => {
    cargarDatos()
    cargarHistorial()
  }, [])

  useEffect(() => {
    async function cargarProductosDelProveedor() {
      if (!proveedorId) {
        setProductosDelProveedor(null)
        return
      }
      const { data, error } = await supabase
        .from('producto_proveedores')
        .select('producto_id')
        .eq('proveedor_id', proveedorId)

      if (error) {
        toast.error('Error al filtrar por proveedor', { description: error.message })
        setProductosDelProveedor(null)
        return
      }
      setProductosDelProveedor(new Set((data || []).map((d) => d.producto_id)))
    }
    cargarProductosDelProveedor()
  }, [proveedorId])

  function agregarItem(producto) {
    const existe = items.find((i) => i.producto_id === producto.id)
    if (existe) {
      setItems(items.map((i) =>
        i.producto_id === producto.id ? { ...i, cantidad: i.cantidad + 1 } : i
      ))
    } else {
      setItems([...items, {
        producto_id: producto.id,
        nombre: producto.nombre,
        cantidad: 1,
        costo_unitario: Number(producto.precio_compra) || 0,
        costo_anterior: Number(producto.precio_compra) || 0,
        precio_venta_actual: Number(producto.precio_venta) || 0,
        precio_venta_nueva: '',
        esNuevo: false,
      }])
    }
  }

  async function buscarCodigoCompra(codigoParam) {
    if (buscandoApiCompra) return
    const codigo = (codigoParam ?? codigoEscaneadoCompra).trim()
    if (!codigo) return

    const existente = productos.find((p) => p.codigo_barras === codigo)
    if (existente) {
      agregarItem(existente)
      toast.success('Agregado a la compra', { description: existente.nombre })
      setBusqueda('')
      return
    }

    setCodigoEscaneadoCompra(codigo)
    setBuscandoApiCompra(true)
    setImagenApiCompra(null)
    setModalProductoNuevo(true)

    const resultado = await buscarProductoOFF(codigo)

    if (resultado.encontrado) {
      setFormProductoNuevo({ nombre: resultado.nombre, cantidad: '1', costo_unitario: '', precio_venta: '' })
      setImagenApiCompra(resultado.imagen)
      toast.success('Producto encontrado en la base de datos')
    } else {
      setFormProductoNuevo({ nombre: '', cantidad: '1', costo_unitario: '', precio_venta: '' })
      setImagenApiCompra(null)
      toast.info(
        resultado.error ? 'No se pudo consultar la base de datos' : 'No se encontró en la base de datos',
        { description: 'Completa los datos manualmente' }
      )
    }
    setBuscandoApiCompra(false)
  }

  // Se dispara al presionar Enter en el buscador principal de productos
  function agregarVariosItems(seleccion) {
    let itemsActualizados = [...items]
    seleccion.forEach(({ producto, cantidad }) => {
      const existe = itemsActualizados.find((i) => i.producto_id === producto.id)
      if (existe) {
        itemsActualizados = itemsActualizados.map((i) =>
          i.producto_id === producto.id ? { ...i, cantidad: i.cantidad + cantidad } : i
        )
      } else {
        itemsActualizados.push({
          producto_id: producto.id,
          nombre: producto.nombre,
          cantidad,
          costo_unitario: Number(producto.precio_compra) || 0,
          costo_anterior: Number(producto.precio_compra) || 0,
          precio_venta_actual: Number(producto.precio_venta) || 0,
          precio_venta_nueva: '',
          esNuevo: false,
        })
      }
    })
    setItems(itemsActualizados)
    toast.success(`${seleccion.length} producto(s) agregado(s) a la compra`)
  }

  async function manejarEnterBusquedaCompra() {
    const texto = busqueda.trim()
    if (!texto) return

    if (texto.toLowerCase() === 'nocodigo2026') {
      setModalSinCodigo(true)
      setBusqueda('')
      return
    }

    const existente = productos.find((p) => p.codigo_barras === texto)
    if (existente) {
      agregarItem(existente)
      toast.success('Agregado a la compra', { description: existente.nombre })
      setBusqueda('')
      return
    }

    const hayCoincidenciaPorNombre = productos.some((p) => coincide(texto, p.nombre))
    if (hayCoincidenciaPorNombre) return

    await buscarCodigoCompra(texto)
  }

  async function crearProductoNuevoYAgregar(e) {
    e.preventDefault()
    if (!formProductoNuevo.nombre.trim()) {
      toast.error('El nombre es obligatorio')
      return
    }
    setGuardandoProductoNuevo(true)

    const { data: nuevoProd, error } = await supabase
      .from('productos')
      .insert({
        nombre: formProductoNuevo.nombre,
        codigo_barras: codigoEscaneadoCompra || null,
        precio_compra: parseFloat(formProductoNuevo.costo_unitario) || 0,
        precio_venta: parseFloat(formProductoNuevo.precio_venta) || 0,
        stock: 0,
        stock_minimo: 5,
      })
      .select()
      .single()

    if (error) {
      toast.error('Error al crear el producto', { description: error.message })
      setGuardandoProductoNuevo(false)
      return
    }

    cargarProductos(true)
    setItems([...items, {
      producto_id: nuevoProd.id,
      nombre: nuevoProd.nombre,
      cantidad: parseInt(formProductoNuevo.cantidad) || 1,
      costo_unitario: parseFloat(formProductoNuevo.costo_unitario) || 0,
      costo_anterior: 0,
      precio_venta_actual: parseFloat(formProductoNuevo.precio_venta) || 0,
      precio_venta_nueva: '',
      esNuevo: true,
    }])

    toast.success('Producto creado y agregado a la compra', { description: nuevoProd.nombre })
    setModalProductoNuevo(false)
    setGuardandoProductoNuevo(false)
  }

  function actualizarItem(productoId, campo, valor) {
    setItems(items.map((i) =>
      i.producto_id === productoId ? { ...i, [campo]: valor } : i
    ))
  }

  function quitarItem(productoId) {
    setItems(items.filter((i) => i.producto_id !== productoId))
  }

  const total = items.reduce((s, i) => s + (Number(i.cantidad) || 0) * (Number(i.costo_unitario) || 0), 0)

  async function subirFacturaSiHay(compraId) {
    if (!archivoFactura) return null
    setSubiendoFactura(true)

    const extension = archivoFactura.name.split('.').pop()
    const ruta = `${compraId}.${extension}`

    const { error: errorSubida } = await supabase.storage
      .from('facturas')
      .upload(ruta, archivoFactura, { upsert: true })

    if (errorSubida) {
      toast.error('La compra se guardó, pero la factura no se pudo subir', { description: errorSubida.message })
      setSubiendoFactura(false)
      return null
    }

    const { data } = supabase.storage.from('facturas').getPublicUrl(ruta)
    setSubiendoFactura(false)
    return data?.publicUrl || null
  }

  async function registrarCompra() {
    if (items.length === 0) {
      toast.error('Agrega al menos un producto')
      return
    }
    const itemsInvalidos = items.some((i) => !i.cantidad || i.cantidad <= 0 || i.costo_unitario < 0)
    if (itemsInvalidos) {
      toast.error('Revisa las cantidades y costos ingresados')
      return
    }

    if (cajaOrigen === 'dividido') {
      const mv = parseFloat(montoVentasDividido) || 0
      if (mv <= 0 || total - mv <= 0) {
        toast.error('El monto de Caja Ventas debe ser mayor a 0 y menor al total')
        return
      }
    }

    setGuardando(true)

    const { data: compra, error: errorCompra } = await supabase
      .from('compras')
      .insert({
        proveedor_id: proveedorId || null,
        total,
        nombre: nombreCompra.trim() || null,
        nota: nota || null,
      })
      .select()
      .single()

    if (errorCompra) {
      toast.error('Error al crear la compra', { description: errorCompra.message })
      setGuardando(false)
      return
    }

    const detalles = items.map((i) => ({
      compra_id: compra.id,
      producto_id: i.producto_id,
      cantidad: parseInt(i.cantidad),
      costo_unitario: parseFloat(i.costo_unitario),
    }))

    const { error: errorDetalle } = await supabase.from('detalle_compras').insert(detalles)
    if (errorDetalle) {
      toast.error('Error al guardar el detalle', { description: errorDetalle.message })
      setGuardando(false)
      return
    }

    // Actualizar precio de venta para las líneas donde se especificó uno nuevo
    // (el disparador de la base de datos solo actualiza stock y precio de compra)
    const itemsConVentaNueva = items.filter((i) => i.precio_venta_nueva && parseFloat(i.precio_venta_nueva) > 0)
    for (const i of itemsConVentaNueva) {
      const { data: filasPrecio, error: errorPrecio } = await supabase
        .from('productos').update({ precio_venta: parseFloat(i.precio_venta_nueva) }).eq('id', i.producto_id).select('id')
      if (errorPrecio || !filasPrecio || filasPrecio.length === 0) {
        toast.error('La compra se guardó, pero no se pudo cambiar un precio de venta', {
          description: errorPrecio?.message || 'Sin permiso para editar productos (inventario).', duration: 12000,
        })
      }
    }

    if (cajaOrigen === 'dividido') {
      const montoVentas = parseFloat(montoVentasDividido) || 0
      const montoAzul = total - montoVentas
      if (montoVentas <= 0 || montoAzul <= 0) {
        toast.error('El monto de Caja Ventas debe ser mayor a 0 y menor al total')
        setGuardando(false)
        return
      }
      const { error: errorCajaD } = await supabase.from('caja_movimientos').insert([
        { tipo: 'egreso', monto: montoVentas, descripcion: 'Compra a proveedor (parte)', caja: 'ventas' },
        { tipo: 'egreso', monto: montoAzul, descripcion: 'Compra a proveedor (parte)', caja: 'azul' },
      ])
      if (errorCajaD) {
        toast.error('Se guardó, pero NO se registró en caja', { description: errorCajaD.message + ' — avisa para corregirlo.', duration: 15000 })
      }
    } else {
      const { error: errorCaja } = await supabase.from('caja_movimientos').insert({
        tipo: 'egreso',
        monto: total,
        descripcion: 'Compra a proveedor',
        caja: cajaOrigen,
      })
      if (errorCaja) {
        toast.error('Se guardó, pero NO se registró en caja', { description: errorCaja.message + ' — avisa para corregirlo.', duration: 15000 })
      }
    }

    const facturaUrl = await subirFacturaSiHay(compra.id)
    if (facturaUrl) {
      await supabase.from('compras').update({ factura_url: facturaUrl }).eq('id', compra.id)
    }

    const huboAumentos = items.some((i) => Number(i.costo_unitario) > Number(i.costo_anterior))

    notificarCompra('Compra registrada', {
      description: huboAumentos
        ? `Q${total.toFixed(2)} · algunos costos subieron, revisa tus precios de venta`
        : `Q${total.toFixed(2)} · ${items.length} producto(s)`,
    })

    setItems([])
    setNombreCompra('')
    setProveedorId('')
    setNota('')
    setArchivoFactura(null)
    setCajaOrigen('azul')
    setMontoVentasDividido('')
    cargarDatos(true)
    cargarHistorial()
    setGuardando(false)
  }

  function normalizar(texto) {
    return (texto || '').toLowerCase().trim()
  }

  function buscarCoincidencia(nombreDetectado) {
    const n = normalizar(nombreDetectado)
    return productos.find((p) => normalizar(p.nombre) === n || normalizar(p.nombre).includes(n) || n.includes(normalizar(p.nombre)))
  }

  function parsearTextoFactura(texto) {
    const lineas = texto.split('\n').map((l) => l.trim()).filter(Boolean)
    const items = []

    lineas.forEach((linea) => {
      const lineaLower = linea.toLowerCase()
      // Ignorar lineas que claramente no son productos (encabezados, totales, datos del negocio)
      if (/(total|subtotal|iva|fecha|factura|nit|direcci[oó]n|tel[eé]fono|gracias|firma|serie|documento)/.test(lineaLower)) return

      const numeros = linea.match(/\d+(?:[.,]\d{1,2})?/g)
      if (!numeros || numeros.length === 0) return

      let nombre = linea
      numeros.forEach((n) => { nombre = nombre.replace(n, ' ') })
      nombre = nombre.replace(/[Qq.,:$\-]+/g, ' ').replace(/\s+/g, ' ').trim()

      if (nombre.length < 2) return

      const nums = numeros.map((n) => parseFloat(n.replace(',', '.')))
      let cantidad = 1
      let costo = nums[nums.length - 1]

      if (nums.length >= 2) {
        const posibleCantidad = nums[0]
        if (Number.isInteger(posibleCantidad) && posibleCantidad > 0 && posibleCantidad < 1000) {
          cantidad = posibleCantidad
        }
      }

      items.push({ nombre, codigo: null, cantidad, costo_unitario: costo || 0 })
    })

    return items
  }

  async function analizarFactura() {
    if (!archivoIA) {
      toast.error('Selecciona una foto de la factura primero')
      return
    }
    setAnalizando(true)
    setItemsDetectados(null)

    try {
      const { createWorker } = await import('tesseract.js')
      const worker = await createWorker('spa')
      const { data } = await worker.recognize(archivoIA)
      await worker.terminate()

      const items = parsearTextoFactura(data.text)

      if (items.length === 0) {
        toast.info('No se detectó ningún producto', { description: 'Intenta con una foto más clara, bien iluminada y derecha' })
        setAnalizando(false)
        return
      }

      const conCoincidencias = items.map((item, i) => {
        const match = buscarCoincidencia(item.nombre)
        return {
          idTemp: i,
          nombre: item.nombre,
          codigo: '',
          cantidad: item.cantidad,
          costo_unitario: item.costo_unitario,
          producto_id: match ? match.id : null,
          precio_venta_nuevo: match ? match.precio_venta : (item.costo_unitario * 1.3).toFixed(2),
        }
      })

      setItemsDetectados(conCoincidencias)
      toast.success('Se detectaron ' + conCoincidencias.length + ' línea(s)', {
        description: 'El OCR gratuito comete más errores que una IA — revisa cada línea con cuidado',
      })
    } catch (err) {
      toast.error('Error al leer la factura', { description: err.message })
    }
    setAnalizando(false)
  }

  function actualizarItemDetectado(idTemp, campo, valor) {
    setItemsDetectados(itemsDetectados.map((it) => (it.idTemp === idTemp ? { ...it, [campo]: valor } : it)))
  }

  function quitarItemDetectado(idTemp) {
    setItemsDetectados(itemsDetectados.filter((it) => it.idTemp !== idTemp))
  }

  async function confirmarItemsDetectados() {
    setAgregandoDetectados(true)
    const nuevosItems = [...items]

    for (const det of itemsDetectados) {
      let productoId = det.producto_id
      let nombre = det.nombre

      if (!productoId) {
        // Crear producto nuevo
        const { data: nuevoProd, error } = await supabase
          .from('productos')
          .insert({
            nombre: det.nombre,
            codigo_barras: det.codigo || null,
            precio_compra: parseFloat(det.costo_unitario) || 0,
            precio_venta: parseFloat(det.precio_venta_nuevo) || 0,
            stock: 0,
            stock_minimo: 5,
          })
          .select()
          .single()

        if (error) {
          toast.error('Error al crear ' + det.nombre, { description: error.message })
          continue
        }
        productoId = nuevoProd.id
        nombre = nuevoProd.nombre
      }

      const existente = nuevosItems.find((i) => i.producto_id === productoId)
      if (existente) {
        existente.cantidad += Number(det.cantidad) || 1
        existente.costo_unitario = Number(det.costo_unitario) || existente.costo_unitario
      } else {
        nuevosItems.push({
          producto_id: productoId,
          nombre,
          cantidad: Number(det.cantidad) || 1,
          costo_unitario: Number(det.costo_unitario) || 0,
          costo_anterior: (productos.find((p) => p.id === productoId)?.precio_compra) || 0,
          precio_venta_actual: (productos.find((p) => p.id === productoId)?.precio_venta) || 0,
        })
      }
    }

    setItems(nuevosItems)
    toast.success('Productos agregados a la compra', { description: 'Revisa la lista antes de registrar' })

    setModalIA(false)
    setItemsDetectados(null)
    setArchivoIA(null)
    cargarDatos(true)
    setAgregandoDetectados(false)
  }

  async function crearProveedorRapido(e) {
    e.preventDefault()
    if (!nombreProveedor.trim()) {
      toast.error('El nombre es obligatorio')
      return
    }
    const { data, error } = await supabase
      .from('proveedores')
      .insert({ nombre: nombreProveedor, telefono: telefonoProveedor || null })
      .select()
      .single()

    if (error) {
      toast.error('Error al crear proveedor', { description: error.message })
      return
    }

    toast.success('Proveedor creado', { description: data.nombre })
    cargarProveedores(true)
    setProveedorId(data.id)
    setNombreProveedor('')
    setTelefonoProveedor('')
    setModalProveedor(false)
  }

  const busquedaDiferida = useDeferredValue(busqueda)
  const palabrasBusqueda = palabras(busquedaDiferida)

  const productosFiltrados = productos
    .filter((p) => coincide(palabrasBusqueda, p.nombre, p.codigo_barras, p.categorias?.nombre))
    .sort((a, b) => {
      // No excluye nada: solo adelanta los productos ya asociados al
      // proveedor elegido, para encontrarlos más rápido sin perder acceso
      // al resto (por si comprás algo nuevo o de otra marca).
      if (!productosDelProveedor) return 0
      const aEsDelProveedor = productosDelProveedor.has(a.id)
      const bEsDelProveedor = productosDelProveedor.has(b.id)
      if (aEsDelProveedor === bEsDelProveedor) return 0
      return aEsDelProveedor ? -1 : 1
    })

  return (
    <div className="w-full">
      <h1 className="text-2xl font-bold text-neutral-900 mb-1">Compras</h1>
      <p className="text-sm text-neutral-500 mb-5">Registra compras a proveedores y actualiza tu inventario</p>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 mb-8">
        {/* PRODUCTOS */}
        <div className="lg:col-span-2">
          <div className="flex gap-2 mb-2">
            <div className="relative max-w-sm flex-1">
              <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400" />
              <Input
                placeholder="Buscar o escanear código..."
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && manejarEnterBusquedaCompra()}
                className="pl-9 rounded-md bg-white"
              />
            </div>
            {esMovil && (
              <Button onClick={() => setModalCamara(true)} variant="outline" className="border-neutral-200 shrink-0" title="Escanear con cámara">
                <Camera size={16} />
              </Button>
            )}
          </div>
          {productosDelProveedor && (
            <p className="text-xs text-neutral-400 mb-3">
              {productosDelProveedor.size > 0
                ? `${productosDelProveedor.size} producto${productosDelProveedor.size !== 1 ? 's' : ''} de este proveedor aparece${productosDelProveedor.size !== 1 ? 'n' : ''} primero`
                : 'Este proveedor aún no tiene productos asociados — podés asignárselos desde Inventario o Proveedores'}
            </p>
          )}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-96 overflow-y-auto pr-1">
            {productosFiltrados.map((p) => {
              const esDelProveedor = productosDelProveedor?.has(p.id)
              return (
                <button
                  key={p.id}
                  onClick={() => agregarItem(p)}
                  className={`relative bg-white border rounded-xl p-2.5 text-left transition-colors ${
                    esDelProveedor
                      ? 'border-primary-300 ring-1 ring-primary-200 bg-primary-50/40'
                      : 'border-neutral-200 hover:border-primary-300'
                  }`}
                >
                  {esDelProveedor && (
                    <span className="absolute top-1.5 right-1.5 bg-primary-400 text-neutral-900 text-[9px] font-semibold px-1.5 py-0.5 rounded-full">
                      Proveedor
                    </span>
                  )}
                  <div className="w-full aspect-square rounded-lg bg-neutral-100 flex items-center justify-center mb-1.5 overflow-hidden">
                    {p.imagen_url ? (
                      <img referrerPolicy="no-referrer" src={p.imagen_url} alt={p.nombre} className="w-full h-full object-cover" />
                    ) : (
                      <Package size={18} className="text-neutral-400" />
                    )}
                  </div>
                  <p className="text-xs font-medium text-neutral-800 line-clamp-1">{p.nombre}</p>
                  <p className="text-[11px] text-neutral-400">Costo actual: Q{Number(p.precio_compra).toFixed(2)}</p>
                </button>
              )
            })}
          </div>
        </div>

        {/* FORMULARIO DE COMPRA */}
        <div className="bg-white rounded-2xl border border-neutral-200 p-5 h-fit">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold text-neutral-800">Nueva compra</h2>
            <button
              onClick={() => setModalIA(true)}
              className="flex items-center gap-1.5 text-xs font-medium bg-secondary-100 text-neutral-700 px-3 py-1.5 rounded-md hover:bg-secondary-200"
            >
              <Sparkles size={13} /> Leer factura (OCR)
            </button>
          </div>

          <Input
            placeholder="Nombre del pedido (opcional, ej. 'Pedido de snacks octubre')"
            value={nombreCompra}
            onChange={(e) => setNombreCompra(e.target.value)}
            className="mb-3"
          />

          <div className="flex gap-2 mb-3">
            <select
              value={proveedorId}
              onChange={(e) => setProveedorId(e.target.value)}
              className="flex-1 border border-neutral-200 rounded-lg px-3 py-2 text-sm text-neutral-700"
            >
              <option value="">-- Proveedor (opcional) --</option>
              {proveedores.map((p) => (
                <option key={p.id} value={p.id}>{p.nombre}</option>
              ))}
            </select>
            <button
              onClick={() => setModalProveedor(true)}
              className="w-9 h-9 shrink-0 rounded-lg bg-neutral-100 flex items-center justify-center text-neutral-500 hover:bg-neutral-200"
              title="Nuevo proveedor"
            >
              <Plus size={16} />
            </button>
          </div>

          {items.length === 0 ? (
            <p className="text-sm text-neutral-400 py-6 text-center">Agrega productos de la lista</p>
          ) : (
            <div className="space-y-2.5 mb-3 max-h-64 overflow-y-auto">
              {items.map((i) => {
                const subio = !i.esNuevo && Number(i.costo_unitario) > Number(i.costo_anterior)
                const porcentaje = i.costo_anterior > 0
                  ? (((Number(i.costo_unitario) - i.costo_anterior) / i.costo_anterior) * 100).toFixed(0)
                  : 0
                return (
                  <div key={i.producto_id} className="border border-neutral-100 rounded-xl p-2.5">
                    <div className="flex items-center justify-between mb-2">
                      <p className="text-xs font-semibold text-neutral-700 truncate">{i.nombre}</p>
                      <button onClick={() => quitarItem(i.producto_id)} className="text-neutral-300 hover:text-tertiary-500 shrink-0 ml-2">
                        <X size={13} />
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5">
                      <div>
                        <label className="block text-[10px] text-neutral-400 mb-0.5">Cantidad</label>
                        <input
                          type="number"
                          value={i.cantidad}
                          onChange={(e) => actualizarItem(i.producto_id, 'cantidad', e.target.value)}
                          className="w-full text-xs border border-neutral-200 rounded px-1.5 py-1"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-neutral-400 mb-0.5">Costo</label>
                        <input
                          type="number"
                          step="0.01"
                          value={i.costo_unitario}
                          onChange={(e) => actualizarItem(i.producto_id, 'costo_unitario', e.target.value)}
                          className="w-full text-xs border border-neutral-200 rounded px-1.5 py-1"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-neutral-400 mb-0.5">Venta (opcional)</label>
                        <input
                          type="number"
                          step="0.01"
                          placeholder={i.precio_venta_actual ? `Q${i.precio_venta_actual.toFixed(2)}` : '—'}
                          value={i.precio_venta_nueva}
                          onChange={(e) => actualizarItem(i.producto_id, 'precio_venta_nueva', e.target.value)}
                          className="w-full text-xs border border-neutral-200 rounded px-1.5 py-1"
                        />
                      </div>
                    </div>

                    {subio && (
                      <p className="flex items-center gap-1 text-[11px] text-tertiary-500 mt-1.5">
                        <TriangleAlert size={11} />
                        Costo subió de Q{i.costo_anterior.toFixed(2)} a Q{Number(i.costo_unitario).toFixed(2)} (+{porcentaje}%) — venta actual Q{i.precio_venta_actual.toFixed(2)}
                      </p>
                    )}
                  </div>
                )
              })}
            </div>
          )}

          <Input
            placeholder="Nota (opcional)"
            value={nota}
            onChange={(e) => setNota(e.target.value)}
            className="mb-3"
          />

          {/* CAJA DE ORIGEN */}
          <label className="block text-xs font-medium text-neutral-500 mb-1">¿De qué caja sale el pago?</label>
          <select
            value={cajaOrigen}
            onChange={(e) => setCajaOrigen(e.target.value)}
            className="w-full border border-neutral-200 rounded-lg px-3 py-2 text-sm text-neutral-700 mb-3"
          >
            <option value="azul">Caja Azul (por defecto)</option>
            <option value="ventas">Caja Ventas</option>
            <option value="dividido">Dividir entre ambas</option>
          </select>

          {cajaOrigen === 'dividido' && (
            <div className="mb-3">
              <label className="block text-xs font-medium text-neutral-500 mb-1">
                ¿Cuánto sale de Caja Ventas? (el resto sale de Azul)
              </label>
              <Input
                type="number"
                step="0.01"
                placeholder={`Máximo Q${total.toFixed(2)}`}
                value={montoVentasDividido}
                onChange={(e) => setMontoVentasDividido(e.target.value)}
              />
              {montoVentasDividido && (
                <p className="text-[11px] text-neutral-400 mt-1">
                  Ventas: Q{(parseFloat(montoVentasDividido) || 0).toFixed(2)} · Azul: Q{Math.max(total - (parseFloat(montoVentasDividido) || 0), 0).toFixed(2)}
                </p>
              )}
            </div>
          )}

          {/* ADJUNTAR FACTURA */}
          <label className="flex items-center gap-2 text-xs text-neutral-500 border border-dashed border-neutral-300 rounded-lg px-3 py-2.5 mb-3 cursor-pointer hover:border-primary-300">
            <Upload size={14} />
            {archivoFactura ? archivoFactura.name : 'Adjuntar factura (foto o PDF)'}
            <input
              type="file"
              accept="image/*,application/pdf"
              className="hidden"
              onChange={(e) => setArchivoFactura(e.target.files?.[0] || null)}
            />
          </label>

          <div className="flex justify-between text-base font-bold text-neutral-900 mb-3 pt-2 border-t border-dashed border-neutral-200">
            <span>Total</span>
            <span>Q{total.toFixed(2)}</span>
          </div>

          <Button
            onClick={registrarCompra}
            disabled={guardando || subiendoFactura}
            className="w-full bg-neutral-900 hover:bg-neutral-800"
          >
            {guardando || subiendoFactura ? 'Guardando...' : 'Registrar compra'}
          </Button>
        </div>
      </div>

      {/* HISTORIAL */}
      <h2 className="text-lg font-semibold text-neutral-800 mb-3">Historial de compras</h2>
      <div className="space-y-3">
        {cargandoHistorial ? (
          <p className="p-5 text-sm text-neutral-500 bg-white rounded-2xl border border-neutral-200">Cargando...</p>
        ) : historial.length === 0 ? (
          <p className="p-5 text-sm text-neutral-500 bg-white rounded-2xl border border-neutral-200">Todavía no hay compras registradas.</p>
        ) : (
          historialPorProveedor.map((grupo) => {
            const expandido = proveedoresExpandidos.has(grupo.nombre)
            return (
              <div key={grupo.nombre} className="bg-white rounded-2xl border border-neutral-200 overflow-hidden">
                <button
                  onClick={() => alternarProveedorExpandido(grupo.nombre)}
                  className="w-full flex items-center justify-between px-5 py-3.5 hover:bg-neutral-50 transition-colors"
                >
                  <div className="flex items-center gap-2.5 text-left">
                    <ChevronDown size={15} className={`text-neutral-400 transition-transform shrink-0 ${expandido ? 'rotate-180' : ''}`} />
                    <span className={`font-medium ${grupo.nombre === 'Registrado sin proveedor' ? 'text-neutral-400 italic' : 'text-neutral-800'}`}>
                      {grupo.nombre}
                    </span>
                    <span className="text-xs bg-neutral-100 text-neutral-500 rounded-full px-2 py-0.5">
                      {grupo.compras.length} compra{grupo.compras.length !== 1 ? 's' : ''}
                    </span>
                  </div>
                  <span className="font-semibold text-neutral-800">Q{grupo.total.toFixed(2)}</span>
                </button>

                {expandido && (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Fecha</TableHead>
                        <TableHead>Nombre</TableHead>
                        <TableHead>Productos</TableHead>
                        <TableHead>Factura</TableHead>
                        <TableHead className="text-right">Total</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {grupo.compras.map((h) => (
                        <TableRow
                          key={h.compra_id}
                          onClick={() => abrirDetalleCompra(h)}
                          className="cursor-pointer hover:bg-neutral-50"
                        >
                          <TableCell className="text-neutral-500 whitespace-nowrap">
                            {new Date(h.fecha).toLocaleDateString('es-GT', { day: '2-digit', month: '2-digit', year: '2-digit' })}
                          </TableCell>
                          <TableCell className="text-neutral-700 font-medium">
                            {h.nombre || <span className="text-neutral-300 font-normal">—</span>}
                          </TableCell>
                          <TableCell className="text-neutral-500">{h.cantidad_items} producto(s)</TableCell>
                          <TableCell>
                            {h.factura_url ? (
                              <a
                                href={h.factura_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="inline-flex items-center gap-1 text-xs text-primary-600 hover:underline"
                              >
                                <Eye size={13} /> Ver
                              </a>
                            ) : (
                              <span className="text-neutral-300 text-xs">—</span>
                            )}
                          </TableCell>
                          <TableCell className="text-right font-medium text-neutral-800">Q{Number(h.total).toFixed(2)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </div>
            )
          })
        )}
      </div>

      {/* MODAL: LEER FACTURA CON IA */}
      <Dialog open={modalIA} onOpenChange={(open) => { setModalIA(open); if (!open) { setItemsDetectados(null); setArchivoIA(null) } }}>
        <DialogContent className="rounded-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Sparkles size={16} className="text-primary-600" /> Leer factura (OCR gratuito)
            </DialogTitle>
          </DialogHeader>

          {!itemsDetectados ? (
            <div className="grid gap-3 mt-2">
              <label className="flex flex-col items-center justify-center gap-2 border-2 border-dashed border-neutral-300 rounded-xl px-4 py-8 cursor-pointer hover:border-primary-300 text-center">
                <Upload size={24} className="text-neutral-400" />
                <span className="text-sm text-neutral-500">
                  {archivoIA ? archivoIA.name : 'Toma o sube una foto de la factura'}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => setArchivoIA(e.target.files?.[0] || null)}
                />
              </label>
              <Button
                onClick={analizarFactura}
                disabled={analizando || !archivoIA}
                className="bg-neutral-900 hover:bg-neutral-800"
              >
                {analizando ? (
                  <span className="flex items-center gap-2">
                    <Loader2 size={15} className="animate-spin" /> Leyendo factura...
                  </span>
                ) : (
                  'Analizar factura'
                )}
              </Button>
              <p className="text-xs text-neutral-400 text-center">
                Foto clara, derecha y bien iluminada = mejores resultados. Nada se guarda hasta que confirmes.
              </p>
            </div>
          ) : (
            <div className="grid gap-3 mt-2">
              <p className="text-xs text-neutral-500">
                Revisa y corrige lo que haga falta antes de agregar — nada se ha guardado todavía
              </p>

              {itemsDetectados.map((it) => (
                <div key={it.idTemp} className="border border-neutral-200 rounded-xl p-3">
                  <div className="flex items-start gap-2 mb-2">
                    <Input
                      value={it.nombre}
                      onChange={(e) => actualizarItemDetectado(it.idTemp, 'nombre', e.target.value)}
                      className="flex-1"
                    />
                    <button
                      onClick={() => quitarItemDetectado(it.idTemp)}
                      className="w-9 h-9 shrink-0 rounded-lg flex items-center justify-center text-neutral-300 hover:text-tertiary-500 hover:bg-tertiary-50"
                    >
                      <X size={15} />
                    </button>
                  </div>

                  <span className={`inline-block text-[11px] font-medium px-2 py-0.5 rounded-full mb-2 ${
                    it.producto_id ? 'bg-primary-50 text-primary-600' : 'bg-secondary-100 text-neutral-700'
                  }`}>
                    {it.producto_id ? 'Producto existente' : 'Producto nuevo'}
                  </span>

                  <div className={`grid gap-2 ${it.producto_id ? 'grid-cols-2' : 'grid-cols-3'}`}>
                    <div>
                      <label className="block text-[11px] text-neutral-400 mb-0.5">Cantidad</label>
                      <input
                        type="number"
                        value={it.cantidad}
                        onChange={(e) => actualizarItemDetectado(it.idTemp, 'cantidad', e.target.value)}
                        className="w-full text-sm border border-neutral-200 rounded-lg px-2 py-1.5"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-neutral-400 mb-0.5">Costo unitario</label>
                      <input
                        type="number"
                        step="0.01"
                        value={it.costo_unitario}
                        onChange={(e) => actualizarItemDetectado(it.idTemp, 'costo_unitario', e.target.value)}
                        className="w-full text-sm border border-neutral-200 rounded-lg px-2 py-1.5"
                      />
                    </div>
                    {!it.producto_id && (
                      <div>
                        <label className="block text-[11px] text-neutral-400 mb-0.5">Precio de venta</label>
                        <input
                          type="number"
                          step="0.01"
                          value={it.precio_venta_nuevo}
                          onChange={(e) => actualizarItemDetectado(it.idTemp, 'precio_venta_nuevo', e.target.value)}
                          className="w-full text-sm border border-neutral-200 rounded-lg px-2 py-1.5"
                        />
                      </div>
                    )}
                  </div>
                </div>
              ))}

              <DialogFooter className="mt-1">
                <Button
                  onClick={confirmarItemsDetectados}
                  disabled={agregandoDetectados || itemsDetectados.length === 0}
                  className="bg-neutral-900 hover:bg-neutral-800 w-full"
                >
                  {agregandoDetectados ? (
                    'Agregando...'
                  ) : (
                    <span className="flex items-center gap-1.5">
                      <Check size={15} /> Confirmar y agregar a la compra
                    </span>
                  )}
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* MODAL: DETALLE / EDICIÓN DE COMPRA */}
      <Dialog open={!!compraSeleccionada} onOpenChange={(open) => !open && cerrarDetalleCompra()}>
        <DialogContent className="rounded-2xl max-w-xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {compraSeleccionada?.nombre || `Compra — ${compraSeleccionada?.proveedor_nombre || 'Sin proveedor'}`}
            </DialogTitle>
          </DialogHeader>

          {cargandoDetalle ? (
            <p className="text-sm text-neutral-500">Cargando...</p>
          ) : (
            <div className="grid gap-3 mt-1">
              {compraSeleccionada?.nombre && (
                <p className="text-xs text-neutral-400">
                  Proveedor: {compraSeleccionada?.proveedor_nombre || 'Sin proveedor'}
                </p>
              )}
              <p className="text-xs text-neutral-400">
                {compraSeleccionada && new Date(compraSeleccionada.fecha).toLocaleString('es-GT')}
              </p>

              <div className="border border-neutral-200 rounded-xl overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="bg-neutral-50 text-xs text-neutral-400">
                    <tr className="text-left">
                      <th className="p-2">Producto</th>
                      <th className="p-2 w-20">Cant.</th>
                      <th className="p-2 w-24">Costo</th>
                      <th className="p-2 w-20 text-right">Subtotal</th>
                      <th className="p-2 w-8"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {detalleCompra.map((d) => (
                      <tr key={d.id} className="border-t border-neutral-100">
                        <td className="p-2 text-neutral-700">{d.productos?.nombre || 'Producto eliminado'}</td>
                        <td className="p-1.5">
                          <input
                            type="number"
                            value={d.cantidad}
                            onChange={(e) => actualizarLineaLocal(d.id, 'cantidad', e.target.value)}
                            onBlur={() => guardarLineaDetalle(d)}
                            className="w-full text-xs border border-neutral-200 rounded px-1.5 py-1"
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            type="number"
                            step="0.01"
                            value={d.costo_unitario}
                            onChange={(e) => actualizarLineaLocal(d.id, 'costo_unitario', e.target.value)}
                            onBlur={() => guardarLineaDetalle(d)}
                            className="w-full text-xs border border-neutral-200 rounded px-1.5 py-1"
                          />
                        </td>
                        <td className="p-2 text-right text-neutral-600">Q{Number(d.subtotal).toFixed(2)}</td>
                        <td className="p-1.5 text-center">
                          <button onClick={() => eliminarLineaDetalle(d.id)} className="text-neutral-300 hover:text-tertiary-500">
                            <Trash2 size={13} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-between text-base font-bold text-neutral-900 pt-1">
                <span>Total</span>
                <span>Q{Number(compraSeleccionada?.total || 0).toFixed(2)}</span>
              </div>

              <p className="text-[11px] text-neutral-400">
                Los cambios se guardan solos al salir del campo, y ajustan el stock automáticamente.
              </p>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* MODAL PRODUCTOS SIN CÓDIGO — escribe "nocodigo2026" en el buscador para abrir */}
      <ListaProductosSinCodigo
        open={modalSinCodigo}
        onOpenChange={setModalSinCodigo}
        productos={productos}
        onConfirmar={agregarVariosItems}
        textoConfirmar="Agregar a la compra"
      />

      {/* MODAL CÁMARA */}
      <Dialog open={modalCamara} onOpenChange={setModalCamara}>
        <DialogContent className="rounded-2xl">
          <DialogHeader><DialogTitle>Escanear con cámara</DialogTitle></DialogHeader>
          <EscanerCamara
            activo={modalCamara}
            onDetectado={(codigo) => { setModalCamara(false); buscarCodigoCompra(codigo) }}
          />
        </DialogContent>
      </Dialog>

      {/* MODAL: PRODUCTO NUEVO DESDE ESCANEO */}
      <Dialog open={modalProductoNuevo} onOpenChange={setModalProductoNuevo}>
        <DialogContent className="rounded-2xl">
          <DialogHeader><DialogTitle>Producto nuevo</DialogTitle></DialogHeader>

          {buscandoApiCompra ? (
            <p className="text-sm text-neutral-500 flex items-center gap-2 py-4">
              <Loader2 size={15} className="animate-spin" /> Buscando en la base de datos...
            </p>
          ) : (
            <form onSubmit={crearProductoNuevoYAgregar} className="grid gap-3 mt-2">
              {imagenApiCompra && (
                <div className="w-20 h-20 rounded-xl overflow-hidden bg-neutral-100 mx-auto">
                  <img referrerPolicy="no-referrer" src={imagenApiCompra} alt="Producto" className="w-full h-full object-cover" />
                </div>
              )}
              <p className="text-xs text-neutral-400 text-center">Código: {codigoEscaneadoCompra}</p>
              <Input
                placeholder="Nombre del producto *"
                value={formProductoNuevo.nombre}
                onChange={(e) => setFormProductoNuevo({ ...formProductoNuevo, nombre: e.target.value })}
                required
              />
              <div className="grid grid-cols-2 gap-3">
                <Input
                  placeholder="Cantidad"
                  type="number"
                  value={formProductoNuevo.cantidad}
                  onChange={(e) => setFormProductoNuevo({ ...formProductoNuevo, cantidad: e.target.value })}
                />
                <Input
                  placeholder="Costo unitario"
                  type="number"
                  step="0.01"
                  value={formProductoNuevo.costo_unitario}
                  onChange={(e) => setFormProductoNuevo({ ...formProductoNuevo, costo_unitario: e.target.value })}
                />
              </div>
              <Input
                placeholder="Precio de venta"
                type="number"
                step="0.01"
                value={formProductoNuevo.precio_venta}
                onChange={(e) => setFormProductoNuevo({ ...formProductoNuevo, precio_venta: e.target.value })}
              />
              <DialogFooter>
                <Button type="submit" disabled={guardandoProductoNuevo} className="bg-neutral-900 hover:bg-neutral-800 w-full">
                  {guardandoProductoNuevo ? 'Guardando...' : 'Crear y agregar a la compra'}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={modalProveedor} onOpenChange={setModalProveedor}>
        <DialogContent className="rounded-2xl">
          <DialogHeader>
            <DialogTitle>Nuevo proveedor</DialogTitle>
          </DialogHeader>
          <form onSubmit={crearProveedorRapido} className="grid gap-3 mt-2">
            <Input placeholder="Nombre *" value={nombreProveedor} onChange={(e) => setNombreProveedor(e.target.value)} required />
            <Input placeholder="Teléfono (opcional)" value={telefonoProveedor} onChange={(e) => setTelefonoProveedor(e.target.value)} />
            <DialogFooter className="mt-2">
              <Button type="submit" className="bg-neutral-900 hover:bg-neutral-800 w-full">
                Guardar proveedor
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
