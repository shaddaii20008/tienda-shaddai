'use client'

import { useState, useEffect, useMemo, useRef, useDeferredValue } from 'react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { buscarProductoOFF } from '@/lib/buscarProductoOFF'
import { useEsMovil } from '@/lib/useEsMovil'
import { usePantallaChica } from '@/lib/usePantallaChica'
import { coincide, palabras, normalizar as normalizarBusqueda } from '@/lib/buscar'
import { buscarSinCodigo } from '@/lib/parecidos'
import { leerTodo } from '@/lib/leerTodo'
import { useDatos } from '@/lib/DatosContext'
import dynamic from 'next/dynamic'
const EscanerCamara = dynamic(() => import('@/components/EscanerCamara'), { ssr: false })
import {
  Check, ChevronDown, ChevronUp, Globe, Search, Plus, Minus, Camera, Keyboard, Trash2, Download, Send, ClipboardList, AlertTriangle, Loader2, X, FileCode2, ImagePlus, PackageCheck,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { useConfirmar } from '@/components/ConfirmDialog'
import ImportarFacturaConteo from '@/components/ImportarFacturaConteo'
import { enviarItemConteo, enviarFilasConteo, cargarCatalogoProductos } from '@/lib/conteoAInventario'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'

// Columnas que se pueden filtrar para ver las filas que las tienen vacías
const sinValor = (v) => v === null || v === undefined || String(v).trim() === '' || Number(v) === 0
const COLUMNAS_VACIAS = {
  codigo: { etiqueta: 'Sin código', vacio: (i) => !String(i.codigo_barras || '').trim() },
  nombre: { etiqueta: 'Sin nombre', vacio: (i) => !String(i.nombre || '').trim() },
  proveedor: { etiqueta: 'Sin proveedor', vacio: (i) => !i.proveedor_id },
  compra: { etiqueta: 'Sin compra', vacio: (i) => sinValor(i.precio_compra) },
  venta: { etiqueta: 'Sin venta', vacio: (i) => sinValor(i.precio_venta) },
  cantidad: { etiqueta: 'Cantidad 0', vacio: (i) => sinValor(i.cantidad) },
}

function normalizar(texto) {
  // Para detectar nombres repetidos: sin [corchetes] ni arrobas, sin tildes ni mayúsculas
  return normalizarBusqueda(texto)
}

export default function ConteoInventario() {
  const confirmarAccion = useConfirmar()
  const { cargarProductos } = useDatos()
  const [conteos, setConteos] = useState([])
  const [conteoActivo, setConteoActivo] = useState(null)
  const [items, setItems] = useState([])
  const [proveedores, setProveedores] = useState([])
  const [modalFacturaXml, setModalFacturaXml] = useState(false)
  const [categorias, setCategorias] = useState([])
  // Ventana para crear una categoría / proveedor nuevo desde la tabla: { tipo: 'categoria'|'proveedor', destino: id de fila | 'masivo' }
  const [modalNuevo, setModalNuevo] = useState(null)
  const [nombreNuevo, setNombreNuevo] = useState('')
  const [anchoNombre, setAnchoNombre] = useState(220) // ancho de la columna Nombre en la tabla (se arrastra)

  // Arrastre fluido: mientras se arrastra se cambia el ancho directamente en la columna (sin volver a dibujar toda la
  // tabla); el ancho se guarda en el estado solo al soltar.
  const thNombreRef = useRef(null)
  function iniciarArrastreNombre(e) {
    e.preventDefault()
    const manejador = e.currentTarget
    manejador.setPointerCapture?.(e.pointerId)
    const x0 = e.clientX
    const w0 = thNombreRef.current?.getBoundingClientRect().width || anchoNombre
    let ancho = w0
    let marco = 0
    document.body.style.userSelect = 'none'
    document.body.style.cursor = 'col-resize'
    const mover = (ev) => {
      ancho = Math.max(140, Math.min(1000, w0 + ev.clientX - x0))
      if (marco) return
      marco = requestAnimationFrame(() => {
        marco = 0
        const th = thNombreRef.current
        if (th) { th.style.width = `${ancho}px`; th.style.minWidth = `${ancho}px` }
      })
    }
    const soltar = () => {
      manejador.removeEventListener('pointermove', mover)
      manejador.removeEventListener('pointerup', soltar)
      manejador.removeEventListener('pointercancel', soltar)
      cancelAnimationFrame(marco)
      document.body.style.userSelect = ''
      document.body.style.cursor = ''
      setAnchoNombre(Math.round(ancho))
    }
    manejador.addEventListener('pointermove', mover)
    manejador.addEventListener('pointerup', soltar)
    manejador.addEventListener('pointercancel', soltar)
  }
  const [guardandoNuevo, setGuardandoNuevo] = useState(false)
  // Asignar categoría / proveedor a todas las filas que se ven (según búsqueda o filtros)
  const [masivoCategoria, setMasivoCategoria] = useState('')
  const [masivoProveedor, setMasivoProveedor] = useState('')
  const [aplicandoMasivo, setAplicandoMasivo] = useState(false)
  const [soloSinCategoria, setSoloSinCategoria] = useState(false)
  const pantallaChica = usePantallaChica() // celular: filas como tarjetas plegables en vez de tabla
  const [filaAbierta, setFilaAbierta] = useState(null) // tarjeta desplegada en el celular
  const [limiteMovil, setLimiteMovil] = useState({ firma: '', n: 50 }) // cuántas tarjetas se dibujan; vuelve a 50 si cambia la búsqueda o el filtro
  const [enviandoFilaId, setEnviandoFilaId] = useState(null) // fila que se está mandando al inventario
  const [enviadosIds, setEnviadosIds] = useState(() => new Set()) // filas ya enviadas desde su botón (en esta sesión)
  const [cargando, setCargando] = useState(true)

  const [modalEscaneo, setModalEscaneo] = useState(false)
  const [pestanaEscaneo, setPestanaEscaneo] = useState('camara') // 'camara' | 'teclado'
  const esMovil = useEsMovil()
  // En PC no hay cámara que usar: siempre teclado / lector
  const pestanaActual = esMovil ? pestanaEscaneo : 'teclado'
  const [codigoManual, setCodigoManual] = useState('')
  const [procesandoCodigo, setProcesandoCodigo] = useState(false)
  const [mostrarFormulario, setMostrarFormulario] = useState(false)
  // Cuando el código escaneado YA está en la tabla del conteo: en vez de duplicar la fila o sumar sola,
  // se pregunta cuántas unidades más se encontraron.
  const itemsRef = useRef([])
  const [busquedaFilas, setBusquedaFilas] = useState('') // buscador de la tabla del conteo
  const [soloRepetidos, setSoloRepetidos] = useState(false)
  const [soloSinFoto, setSoloSinFoto] = useState(false)
  const [vacios, setVacios] = useState([]) // columnas que se quieren ver VACÍAS (se combinan: la fila debe estar vacía en todas)

  // ===== BUSCAR FOTOS / DATOS EN OPEN FOOD FACTS (todo el conteo, sin tocar el inventario) =====
  const [modalOFF, setModalOFF] = useState(false)
  const [offSoloSinFoto, setOffSoloSinFoto] = useState(true)
  const [offActualizarNombre, setOffActualizarNombre] = useState(false)
  const [offCorriendo, setOffCorriendo] = useState(false)
  const [offProgreso, setOffProgreso] = useState({ hechos: 0, total: 0, conFoto: 0, sinDato: 0, invalidos: 0, sinRespuesta: 0 })
  const offDetenerRef = useRef(false)
  const [filaEditando, setFilaEditando] = useState(null) // la fila donde se está escribiendo no desaparece del filtro
  const procesandoRef = useRef(false)
  useEffect(() => {
    itemsRef.current = items
  }, [items])
  const [sumaPendiente, setSumaPendiente] = useState(null) // { itemId, cantidad, cantidadInicial, modo: 'sumar'|'restar'|'total', nota, edit: null | {campos a editar} }
  const [guardandoSuma, setGuardandoSuma] = useState(false)
  const [creandoProveedor, setCreandoProveedor] = useState(false)
  const [nombreNuevoProveedor, setNombreNuevoProveedor] = useState('')
  const [guardandoProveedor, setGuardandoProveedor] = useState(false)
  const [formActual, setFormActual] = useState(null)
  const [subiendoFoto, setSubiendoFoto] = useState(false)
  const inputFotoConteoRef = useRef(null)
  const [guardandoFormulario, setGuardandoFormulario] = useState(false)
  const inputManualRef = useRef(null)

  const [enviando, setEnviando] = useState(false)
  const [enviandoDatos, setEnviandoDatos] = useState(false)
  const [progresoEnvio, setProgresoEnvio] = useState(null) // { hechas, total } mientras se envía

  async function cargarConteos() {
    setCargando(true)
    const { data } = await supabase.from('conteos_inventario').select('*').is('eliminado_en', null).order('creado_en', { ascending: false })
    setConteos(data || [])
    setCargando(false)
  }

  async function cargarCategorias() {
    const { data } = await supabase.from('categorias').select('id, nombre').is('eliminado_en', null).order('nombre')
    setCategorias(data || [])
  }

  async function cargarProveedores() {
    const { data } = await supabase.from('proveedores').select('id, nombre').order('nombre')
    setProveedores(data || [])
  }

  useEffect(() => {
    cargarConteos()
    cargarProveedores()
    cargarCategorias()
  }, [])

  async function cargarItems(conteoId) {
    // Se lee por páginas: Supabase entrega máximo 1000 filas por consulta y, con más de 1000 productos en el conteo,
    // los últimos (los más nuevos) no aparecían ni se enviaban al inventario.
    const { data, error } = await leerTodo(() =>
      supabase.from('conteo_inventario_items').select('*').eq('conteo_id', conteoId).order('creado_en').order('id')
    )
    if (error) {
      toast.error('No se pudo leer el conteo completo', { description: error.message })
      return
    }
    setItems(data || [])
  }

  async function eliminarConteo(e, conteo) {
    e.stopPropagation()
    const confirmar = await confirmarAccion(`¿Enviar el conteo "${conteo.nombre}" a la papelera? Puedes restaurarlo después desde Papelera.`)
    if (!confirmar) return

    const { error } = await supabase.from('conteos_inventario').update({ eliminado_en: new Date().toISOString() }).eq('id', conteo.id)
    if (error) {
      toast.error('Error al eliminar', { description: error.message })
      return
    }
    toast.success('Conteo enviado a la papelera')
    cargarConteos()
  }

  async function crearConteo() {
    const { data, error } = await supabase
      .from('conteos_inventario')
      .insert({ nombre: `Conteo ${new Date().toLocaleDateString('es-GT')}` })
      .select()
      .single()
    if (error) {
      toast.error('Error al crear el conteo', { description: error.message })
      return
    }
    setConteoActivo(data)
    setItems([])
    cargarConteos()
  }

  function abrirConteo(conteo) {
    setConteoActivo(conteo)
    cargarItems(conteo.id)
  }

  function volverALista() {
    setConteoActivo(null)
    setItems([])
    cargarConteos()
  }

  // ===== ESCANEO / AGREGAR FILA =====
  function abrirModalEscaneo() {
    setCodigoManual('')
    setPestanaEscaneo('camara')
    setBusquedaFilas('')
    setSoloRepetidos(false)
    setSoloSinFoto(false)
    setSoloSinCategoria(false)
    setMostrarFormulario(false)
    setSumaPendiente(null)
    setFormActual(null)
    setModalEscaneo(true)
  }

  function liberarProcesando() {
    procesandoRef.current = false
    setProcesandoCodigo(false)
  }

  async function procesarCodigo(codigo) {
    let limpio = (codigo || '').trim()
    // El lector de cámara puede mandar el mismo código varias veces seguidas: solo se atiende uno a la vez.
    if (!limpio || procesandoRef.current) return
    procesandoRef.current = true
    setProcesandoCodigo(true)
    const itemsActuales = itemsRef.current // siempre la lista más reciente (la cámara guarda copias viejas)

    // ¿Es el código de barras de un COMBO/paquete (ej. cartón de 30)? Entonces cuenta el producto base
    // y suma la cantidad del combo, en vez de crear un producto nuevo.
    let cantidadPorEscaneo = 1
    if (!itemsActuales.find((i) => i.codigo_barras === limpio)) {
      const { data: comboHit } = await supabase
        .from('combos_producto')
        .select('cantidad_base, nombre, productos(codigo_barras, nombre)')
        .eq('codigo_barras', limpio)
        .eq('activo', true)
        .maybeSingle()
      if (comboHit) {
        const codigoBase = comboHit.productos?.codigo_barras
        if (!codigoBase) {
          toast.error('Ese código es de un combo, pero su producto base no tiene código de barras', {
            description: 'Ponle código de barras al producto base en Inventario y vuelve a escanear.',
          })
          liberarProcesando()
          setCodigoManual('')
          return
        }
        toast.info(`Combo "${comboHit.nombre}" = ${comboHit.cantidad_base} unid. de ${comboHit.productos?.nombre || 'producto'}`)
        limpio = codigoBase
        cantidadPorEscaneo = Number(comboHit.cantidad_base) || 1
      }
    }

    // ¿Ya existe una fila con este código en el conteo actual? Entonces NO se crea otra fila:
    // se muestra lo que ya hay contado y se pregunta cuántas unidades más sumar.
    const existente = itemsActuales.find((i) => i.codigo_barras === limpio)
    if (existente) {
      setSumaPendiente({
        itemId: existente.id,
        cantidad: cantidadPorEscaneo,
        cantidadInicial: cantidadPorEscaneo,
        modo: 'sumar',
        edit: null,
        nota: cantidadPorEscaneo > 1 ? `Combo escaneado: trae ${cantidadPorEscaneo} unidades` : '',
      })
      liberarProcesando()
      setCodigoManual('')
      return
    }

    // Producto nuevo en esta lista: buscar datos y abrir el formulario de confirmación
    // (esto también detiene la cámara, porque deja de estar "activa" mientras se ve el formulario)
    const { data: productoLocal } = await supabase
      .from('productos')
      .select('id, nombre, precio_compra, precio_venta, imagen_url, categoria_id')
      .eq('codigo_barras', limpio)
      .maybeSingle()

    let nombre = '', imagen_url = null, precio_compra = '', precio_venta = '', producto_id = null, proveedor_id = '', categoria_id = ''

    if (productoLocal) {
      nombre = productoLocal.nombre
      imagen_url = productoLocal.imagen_url
      precio_compra = productoLocal.precio_compra ?? ''
      precio_venta = productoLocal.precio_venta ?? ''
      producto_id = productoLocal.id
      categoria_id = productoLocal.categoria_id || ''

      const { data: pp } = await supabase
        .from('producto_proveedores').select('proveedor_id').eq('producto_id', productoLocal.id).limit(1).maybeSingle()
      if (pp) proveedor_id = pp.proveedor_id
    } else {
      const resultado = await buscarProductoOFF(limpio)
      if (resultado.encontrado) {
        nombre = resultado.nombre
        imagen_url = resultado.imagen
      }
    }

    setFormActual({
      codigo_barras: limpio, nombre, imagen_url, precio_compra, precio_venta, producto_id, proveedor_id, categoria_id, cantidad: cantidadPorEscaneo,
    })
    setMostrarFormulario(true)
    liberarProcesando()
    setCodigoManual('')
  }

  function cambiarCantidadSuma(valor) {
    setSumaPendiente((sp) => {
      if (!sp) return sp
      const minimo = sp.modo === 'total' ? 0 : 1
      const n = Math.max(minimo, Math.min(99999, parseInt(valor, 10) || minimo))
      return { ...sp, cantidad: n }
    })
  }

  // Cambia entre sumar, restar o corregir el total (fijar la cantidad exacta)
  function cambiarModoSuma(modo) {
    setSumaPendiente((sp) => {
      if (!sp) return sp
      const fila = items.find((i) => i.id === sp.itemId)
      return { ...sp, modo, cantidad: modo === 'total' ? Number(fila?.cantidad || 0) : sp.cantidadInicial }
    })
  }

  function abrirEdicionSuma() {
    setSumaPendiente((sp) => {
      if (!sp) return sp
      const fila = items.find((i) => i.id === sp.itemId)
      if (!fila) return sp
      return {
        ...sp,
        edit: {
          nombre: fila.nombre || '',
          categoria_id: fila.categoria_id || '',
          proveedor_id: fila.proveedor_id || '',
          precio_compra: fila.precio_compra ?? '',
          precio_venta: fila.precio_venta ?? '',
        },
      }
    })
  }

  function cambiarCampoEdicionSuma(campo, valor) {
    setSumaPendiente((sp) => (sp && sp.edit ? { ...sp, edit: { ...sp.edit, [campo]: valor } } : sp))
  }

  // Resultado de la cuenta según el modo elegido
  function resultadoSuma(hay, sp) {
    const c = Number(sp.cantidad || 0)
    if (sp.modo === 'restar') return Math.max(0, hay - c)
    if (sp.modo === 'total') return c
    return hay + c
  }

  async function confirmarSuma() {
    if (!sumaPendiente || guardandoSuma) return
    const fila = items.find((i) => i.id === sumaPendiente.itemId)
    if (!fila) {
      setSumaPendiente(null)
      return
    }
    const hay = Number(fila.cantidad || 0)
    const nuevaCantidad = resultadoSuma(hay, sumaPendiente)
    const cambios = { cantidad: nuevaCantidad }

    // Si se abrió «Editar datos», se guardan también los campos que cambiaron
    const e = sumaPendiente.edit
    if (e) {
      const nombre = e.nombre.trim()
      if (!nombre) {
        toast.error('El nombre no puede quedar vacío')
        return
      }
      if (nombre !== (fila.nombre || '')) cambios.nombre = nombre
      if ((e.categoria_id || null) !== (fila.categoria_id || null)) cambios.categoria_id = e.categoria_id || null
      if ((e.proveedor_id || null) !== (fila.proveedor_id || null)) cambios.proveedor_id = e.proveedor_id || null
      const pc = e.precio_compra === '' ? null : parseFloat(e.precio_compra)
      const pv = e.precio_venta === '' ? null : parseFloat(e.precio_venta)
      if (pc !== (fila.precio_compra ?? null)) cambios.precio_compra = pc
      if (pv !== (fila.precio_venta ?? null)) cambios.precio_venta = pv
    }

    setGuardandoSuma(true)
    const { error } = await supabase.from('conteo_inventario_items').update(cambios).eq('id', fila.id)
    setGuardandoSuma(false)
    if (error) {
      toast.error('No se pudo guardar', { description: error.message })
      return
    }
    setItems((prev) => prev.map((i) => (i.id === fila.id ? { ...i, ...cambios } : i)))
    const signo = sumaPendiente.modo === 'restar' ? '−' : '+'
    const cuenta = sumaPendiente.modo === 'total'
      ? `${hay} → ${nuevaCantidad}`
      : `${hay} ${signo} ${sumaPendiente.cantidad} = ${nuevaCantidad}`
    const huboEdicion = Object.keys(cambios).length > 1
    toast.success(huboEdicion ? 'Cantidad y datos guardados' : 'Cantidad actualizada', {
      description: `${cambios.nombre || fila.nombre || fila.codigo_barras}: ${cuenta}`,
    })
    setSumaPendiente(null)
    setTimeout(() => inputManualRef.current?.focus(), 50) // listo para escanear el siguiente
  }

  async function subirFotoConteo(e) {
    const archivo = e.target.files?.[0]
    if (!archivo) return

    setSubiendoFoto(true)
    const nombreArchivo = `${Date.now()}-${archivo.name}`
    const { error } = await supabase.storage.from('conteo-fotos').upload(nombreArchivo, archivo)

    if (error) {
      toast.error('Error al subir la foto', { description: error.message })
      setSubiendoFoto(false)
      return
    }

    const { data } = supabase.storage.from('conteo-fotos').getPublicUrl(nombreArchivo)
    actualizarCampoForm('imagen_url', data.publicUrl)
    setSubiendoFoto(false)
    e.target.value = ''
  }

  // Si el producto que estás escaneando se parece a uno sin código (en este conteo o en el inventario), pregunta si
  // es el mismo. Si dices que sí, se le pone el código al que ya existía y no se crea otro. Devuelve true si se unió.
  async function unirConSinCodigo() {
    const f = formActual
    const codigo = f.codigo_barras
    const filaSin = buscarSinCodigo(f.nombre, items)
    let prodSin = null
    if (!filaSin) {
      const catalogo = (await cargarCatalogoProductos()).filter((p) => p.activo !== false)
      const hallado = buscarSinCodigo(f.nombre, catalogo)
      if (hallado) {
        const { data } = await supabase.from('productos').select('id, nombre, codigo_barras, imagen_url, precio_compra, precio_venta, categoria_id').eq('id', hallado.id).maybeSingle()
        prodSin = data && !data.codigo_barras ? data : null
      }
    }
    const objetivo = filaSin || prodSin
    if (!objetivo) return false

    const dondeEsta = filaSin ? 'en este conteo' : 'en tu inventario'
    const ok = await confirmarAccion({
      titulo: '¿Es el mismo producto?',
      mensaje: `«${f.nombre}» (código ${codigo}) se parece a «${objetivo.nombre}», que está ${dondeEsta} sin código de barras.\n\nSi es el mismo, se unen: ese producto se queda con este código y no se crea uno repetido.`,
      textoConfirmar: 'Sí, unirlos',
      textoCancelar: 'No, es otro',
    })
    if (!ok) return false

    // Producto del inventario: se le guarda el código (solo si seguía sin código)
    const guardarCodigoEnProducto = async (idProducto) => {
      const { error } = await supabase.from('productos').update({ codigo_barras: codigo }).eq('id', idProducto).is('codigo_barras', null)
      if (error) toast.error('No se pudo guardar el código en el inventario', { description: error.message })
      else cargarProductos?.(true)
    }

    // ¿Ese producto del inventario ya tiene fila en este conteo? Entonces se une a esa fila
    const filaDelProducto = prodSin ? items.find((i) => i.producto_id === prodSin.id) : null
    const fila = filaSin || filaDelProducto
    if (fila) {
      const cambios = { codigo_barras: codigo }
      const suma = Math.max(1, Number(f.cantidad) || 1)
      cambios.cantidad = (Number(fila.cantidad) || 0) + suma
      if (!fila.imagen_url && f.imagen_url) cambios.imagen_url = f.imagen_url
      if ((fila.precio_compra === null || fila.precio_compra === '') && f.precio_compra !== '') cambios.precio_compra = parseFloat(f.precio_compra)
      if ((fila.precio_venta === null || fila.precio_venta === '') && f.precio_venta !== '') cambios.precio_venta = parseFloat(f.precio_venta)
      if (!fila.proveedor_id && f.proveedor_id) cambios.proveedor_id = f.proveedor_id
      if (!fila.categoria_id && f.categoria_id) cambios.categoria_id = f.categoria_id
      const { error } = await supabase.from('conteo_inventario_items').update(cambios).eq('id', fila.id)
      if (error) {
        toast.error('No se pudo unir', { description: error.message })
        return true
      }
      setItems((prev) => prev.map((i) => (i.id === fila.id ? { ...i, ...cambios } : i)))
      if (fila.producto_id) await guardarCodigoEnProducto(fila.producto_id)
      toast.success('Unidos', { description: `«${fila.nombre}» ahora tiene el código ${codigo} (+${suma})` })
    } else {
      // Producto del inventario que todavía no está en el conteo: se crea la fila ya ligada a él
      await guardarCodigoEnProducto(prodSin.id)
      const { data: nuevaFila, error } = await supabase
        .from('conteo_inventario_items')
        .insert({
          conteo_id: conteoActivo.id,
          codigo_barras: codigo,
          nombre: prodSin.nombre,
          imagen_url: prodSin.imagen_url || f.imagen_url || null,
          precio_compra: f.precio_compra === '' ? (prodSin.precio_compra ?? null) : parseFloat(f.precio_compra),
          precio_venta: f.precio_venta === '' ? (prodSin.precio_venta ?? null) : parseFloat(f.precio_venta),
          producto_id: prodSin.id,
          proveedor_id: f.proveedor_id || null,
          categoria_id: f.categoria_id || prodSin.categoria_id || null,
          cantidad: f.cantidad,
        })
        .select()
        .single()
      if (error) {
        toast.error('No se pudo agregar la fila', { description: error.message })
        return true
      }
      setItems((prev) => [...prev, nuevaFila])
      toast.success('Unidos', { description: `«${prodSin.nombre}» ahora tiene el código ${codigo}` })
    }
    setMostrarFormulario(false)
    setFormActual(null)
    setCreandoProveedor(false)
    setNombreNuevoProveedor('')
    return true
  }

  function actualizarCampoForm(campo, valor) {
    setFormActual((f) => ({ ...f, [campo]: valor }))
  }

  function ajustarCantidadForm(delta) {
    setFormActual((f) => ({ ...f, cantidad: Math.max(1, Number(f.cantidad || 1) + delta) }))
  }

  async function confirmarFormulario(e) {
    e.preventDefault()
    if (!formActual.nombre.trim()) {
      toast.error('Escribe un nombre para el producto')
      return
    }
    // Seguridad extra: si mientras tanto ese código ya quedó en la tabla, no se duplica; se pasa a "sumar".
    const yaEsta = formActual.codigo_barras && items.find((i) => i.codigo_barras === formActual.codigo_barras)
    if (yaEsta) {
      {
        const c = Math.max(1, Number(formActual.cantidad) || 1)
        setSumaPendiente({ itemId: yaEsta.id, cantidad: c, cantidadInicial: c, modo: 'sumar', edit: null, nota: '' })
      }
      setMostrarFormulario(false)
      setFormActual(null)
      return
    }
    setGuardandoFormulario(true)

    // Producto nuevo con código: ¿se parece a uno que agregaste antes SIN código? Entonces se unen (no se duplica)
    if (formActual.codigo_barras && !formActual.producto_id) {
      const unido = await unirConSinCodigo()
      if (unido) {
        setGuardandoFormulario(false)
        return
      }
    }

    const { data: nuevaFila, error } = await supabase
      .from('conteo_inventario_items')
      .insert({
        conteo_id: conteoActivo.id,
        codigo_barras: formActual.codigo_barras || null,
        nombre: formActual.nombre,
        imagen_url: formActual.imagen_url || null,
        precio_compra: formActual.precio_compra === '' ? null : parseFloat(formActual.precio_compra),
        precio_venta: formActual.precio_venta === '' ? null : parseFloat(formActual.precio_venta),
        producto_id: formActual.producto_id,
        proveedor_id: formActual.proveedor_id || null,
        categoria_id: formActual.categoria_id || null,
        cantidad: formActual.cantidad,
      })
      .select()
      .single()

    if (error) {
      toast.error('Error al agregar la fila', { description: error.message })
    } else {
      setItems((prev) => [...prev, nuevaFila])
      toast.success('Agregado a la lista', { description: formActual.nombre })
      setMostrarFormulario(false)
      setFormActual(null)
      setCreandoProveedor(false)
      setNombreNuevoProveedor('')
      // regresa listo para escanear el siguiente producto
    }
    setGuardandoFormulario(false)
  }

  // Crea (o reutiliza, si ya existe con ese nombre) una categoría o proveedor y lo asigna al destino:
  // una fila de la tabla, el formulario de escaneo o la asignación masiva.
  async function crearNuevoDesdeTabla() {
    if (!modalNuevo) return
    const nombre = nombreNuevo.trim()
    if (!nombre) {
      toast.error('Escribe un nombre')
      return
    }
    setGuardandoNuevo(true)
    const esCategoria = modalNuevo.tipo === 'categoria'
    const lista = esCategoria ? categorias : proveedores
    let registro = lista.find((x) => normalizar(x.nombre) === normalizar(nombre)) // no duplicar si ya existe

    if (!registro) {
      const { data, error } = await supabase
        .from(esCategoria ? 'categorias' : 'proveedores')
        .insert({ nombre })
        .select('id, nombre')
        .single()
      if (error) {
        toast.error(`No se pudo crear ${esCategoria ? 'la categoría' : 'el proveedor'}`, { description: error.message })
        setGuardandoNuevo(false)
        return
      }
      registro = data
      const ordenar = (arr) => [...arr, data].sort((a, b) => a.nombre.localeCompare(b.nombre))
      if (esCategoria) setCategorias(ordenar)
      else setProveedores(ordenar)
      toast.success(esCategoria ? 'Categoría creada' : 'Proveedor creado', { description: data.nombre })
    }

    const campo = esCategoria ? 'categoria_id' : 'proveedor_id'
    const destino = modalNuevo.destino
    if (destino === 'suma') {
      cambiarCampoEdicionSuma(campo, registro.id)
    } else if (destino === 'form') {
      actualizarCampoForm(campo, registro.id)
    } else if (destino === 'masivo') {
      if (esCategoria) setMasivoCategoria(registro.id)
      else setMasivoProveedor(registro.id)
    } else {
      actualizarCampoLocal(destino, campo, registro.id)
      await guardarCampo(destino, campo, registro.id)
    }
    setModalNuevo(null)
    setNombreNuevo('')
    setGuardandoNuevo(false)
  }

  // Crea un proveedor con el nombre que escribas (si ya existe uno igual, usa ese) y devuelve su id
  async function crearProveedorConNombre(nombre) {
    const limpio = String(nombre || '').trim()
    if (!limpio) return null
    const ya = proveedores.find((x) => normalizar(x.nombre) === normalizar(limpio))
    if (ya) {
      toast.info('Ya existía ese proveedor', { description: ya.nombre })
      return ya.id
    }
    const { data, error } = await supabase.from('proveedores').insert({ nombre: limpio }).select('id, nombre').single()
    if (error) {
      toast.error('No se pudo crear el proveedor', { description: error.message })
      return null
    }
    setProveedores((arr) => [...arr, data].sort((a, b) => a.nombre.localeCompare(b.nombre)))
    toast.success('Proveedor creado', { description: data.nombre })
    return data.id
  }

  // Pone la categoría y/o el proveedor elegidos a TODAS las filas que se ven ahora mismo.
  async function aplicarMasivo() {
    const cambios = {}
    if (masivoCategoria) cambios.categoria_id = masivoCategoria
    if (masivoProveedor) cambios.proveedor_id = masivoProveedor
    if (Object.keys(cambios).length === 0 || itemsVisibles.length === 0) return
    const ids = itemsVisibles.map((i) => i.id)
    setAplicandoMasivo(true)
    let fallos = 0
    for (let n = 0; n < ids.length; n += 200) {
      const lote = ids.slice(n, n + 200)
      const { data, error } = await supabase.from('conteo_inventario_items').update(cambios).in('id', lote).select('id')
      if (error || !data || data.length !== lote.length) fallos += lote.length - (data?.length || 0)
    }
    setAplicandoMasivo(false)
    if (fallos > 0) {
      toast.error(`${fallos} fila(s) no se pudieron actualizar`, { description: 'Revisa tus permisos o que hayas corrido el SQL de categorías.' })
      return
    }
    const idSet = new Set(ids)
    setItems((prev) => prev.map((i) => (idSet.has(i.id) ? { ...i, ...cambios } : i)))
    toast.success(`Listo: se actualizaron ${ids.length} fila(s)`)
    setMasivoCategoria('')
    setMasivoProveedor('')
  }

  async function crearProveedorRapido() {
    if (!nombreNuevoProveedor.trim()) {
      toast.error('Escribe el nombre del proveedor')
      return
    }
    setGuardandoProveedor(true)

    const { data: nuevoProveedor, error } = await supabase
      .from('proveedores')
      .insert({ nombre: nombreNuevoProveedor.trim() })
      .select()
      .single()

    if (error) {
      toast.error('Error al crear el proveedor', { description: error.message })
      setGuardandoProveedor(false)
      return
    }

    setProveedores((prev) => [...prev, nuevoProveedor].sort((a, b) => a.nombre.localeCompare(b.nombre)))
    actualizarCampoForm('proveedor_id', nuevoProveedor.id)
    toast.success('Proveedor creado', { description: nuevoProveedor.nombre })
    setCreandoProveedor(false)
    setNombreNuevoProveedor('')
    setGuardandoProveedor(false)
  }

  function cancelarFormulario() {
    setMostrarFormulario(false)
    setFormActual(null)
    setCreandoProveedor(false)
    setNombreNuevoProveedor('')
  }


  function agregarFilaVacia() {
    setBusquedaFilas('')
    setSoloRepetidos(false)
    setSoloSinFoto(false)
    setSoloSinCategoria(false)
    procesarFilaManualVacia()
  }

  async function procesarFilaManualVacia() {
    const { data: nuevaFila, error } = await supabase
      .from('conteo_inventario_items')
      .insert({ conteo_id: conteoActivo.id, cantidad: 1 })
      .select()
      .single()
    if (error) {
      toast.error('Error al agregar fila', { description: error.message })
      return
    }
    setItems((prev) => [...prev, nuevaFila])
  }

  // ===== EDICIÓN DE CELDAS =====
  const [subiendoFotoFila, setSubiendoFotoFila] = useState(null) // id de la fila subiendo, o null
  const inputFotoFilaRef = useRef(null)
  const [filaFotoActual, setFilaFotoActual] = useState(null)

  function abrirSubidaFotoFila(id) {
    setFilaFotoActual(id)
    inputFotoFilaRef.current?.click()
  }

  async function subirFotoFila(e) {
    const archivo = e.target.files?.[0]
    if (!archivo || !filaFotoActual) return

    setSubiendoFotoFila(filaFotoActual)
    const nombreArchivo = `${Date.now()}-${archivo.name}`
    const { error } = await supabase.storage.from('conteo-fotos').upload(nombreArchivo, archivo)

    if (error) {
      toast.error('Error al subir la foto', { description: error.message })
      setSubiendoFotoFila(null)
      e.target.value = ''
      return
    }

    const { data } = supabase.storage.from('conteo-fotos').getPublicUrl(nombreArchivo)
    actualizarCampoLocal(filaFotoActual, 'imagen_url', data.publicUrl)
    await guardarCampo(filaFotoActual, 'imagen_url', data.publicUrl)
    setSubiendoFotoFila(null)
    e.target.value = ''
    toast.success('Foto actualizada')
  }

  function actualizarCampoLocal(id, campo, valor) {
    setItems(items.map((i) => (i.id === id ? { ...i, [campo]: valor } : i)))
  }

  async function guardarCampo(id, campo, valor) {
    // Cantidades y precios nunca pueden ser negativos
    if (['cantidad', 'precio_compra', 'precio_venta'].includes(campo) && Number(valor) < 0) {
      toast.error('No se permiten valores negativos')
      return
    }
    const { error } = await supabase.from('conteo_inventario_items').update({ [campo]: valor }).eq('id', id)
    if (error) toast.error('No se pudo guardar el cambio', { description: error.message })
  }

  // Siempre pide confirmación antes de quitar una fila (celular y escritorio)
  async function eliminarFila(id) {
    const fila = items.find((i) => i.id === id)
    const detalle = fila ? ` (${fila.cantidad || 0} contado${Number(fila.cantidad) === 1 ? '' : 's'})` : ''
    if (!await confirmarAccion(`¿Quitar «${fila?.nombre || fila?.codigo_barras || 'esta fila'}»${detalle} del conteo? Esto no se puede deshacer.`)) return
    const { error } = await supabase.from('conteo_inventario_items').delete().eq('id', id)
    if (error) {
      toast.error('No se pudo eliminar la fila', { description: error.message })
      return
    }
    setItems(items.filter((i) => i.id !== id))
  }

  // ===== DUPLICADOS =====
  const { codigosDuplicados, nombresDuplicados } = useMemo(() => {
    const porCodigo = {}
    const porNombre = {}
    items.forEach((i) => {
      if (i.codigo_barras) porCodigo[i.codigo_barras] = (porCodigo[i.codigo_barras] || 0) + 1
      const n = normalizar(i.nombre)
      if (n) porNombre[n] = (porNombre[n] || 0) + 1
    })
    return {
      codigosDuplicados: new Set(Object.keys(porCodigo).filter((k) => porCodigo[k] > 1)),
      nombresDuplicados: new Set(Object.keys(porNombre).filter((k) => porNombre[k] > 1)),
    }
  }, [items])

  const hayDuplicados = codigosDuplicados.size > 0 || nombresDuplicados.size > 0

  // ===== BUSCADOR / FILTRO DE LA TABLA =====
  // Busca por palabras sueltas (nombre, código, categoría, proveedor), sin importar tildes ni el orden.
  const busquedaDiferida = useDeferredValue(busquedaFilas)
  const palabrasFilas = palabras(busquedaDiferida)
  const nombreCategoria = useMemo(() => {
    const m = {}
    categorias.forEach((c) => { m[c.id] = c.nombre })
    return m
  }, [categorias])
  const nombreProveedor = useMemo(() => {
    const m = {}
    proveedores.forEach((p) => { m[p.id] = p.nombre })
    return m
  }, [proveedores])
  const conteoVacios = useMemo(() => {
    const r = {}
    Object.keys(COLUMNAS_VACIAS).forEach((k) => { r[k] = items.filter((i) => COLUMNAS_VACIAS[k].vacio(i)).length })
    return r
  }, [items])
  const firmaFiltros = `${busquedaDiferida}|${soloRepetidos}|${soloSinFoto}|${soloSinCategoria}|${vacios.join(',')}`
  const filasMovilVisibles = limiteMovil.firma === firmaFiltros ? limiteMovil.n : 50
  const hayFiltroFilas = palabrasFilas.length > 0 || soloRepetidos || soloSinFoto || soloSinCategoria || vacios.length > 0
  const itemsVisibles = hayFiltroFilas
    ? items.filter((i) => {
        if (i.id === filaEditando) return true
        if (soloSinFoto && i.imagen_url) return false
        if (soloSinCategoria && i.categoria_id) return false
        if (vacios.some((k) => !COLUMNAS_VACIAS[k].vacio(i))) return false
        if (soloRepetidos) {
          const rep = (i.codigo_barras && codigosDuplicados.has(i.codigo_barras)) || (i.nombre && nombresDuplicados.has(normalizar(i.nombre)))
          if (!rep) return false
        }
        return coincide(palabrasFilas, i.nombre, i.codigo_barras, nombreCategoria[i.categoria_id], nombreProveedor[i.proveedor_id])
      })
    : items

  // ===== BUSCAR EN OPEN FOOD FACTS =====
  // Recorre las filas del conteo (una por una, con pausa para no saturar a Open Food Facts), busca cada código
  // y guarda la foto (y el nombre, si se pidió) en la fila. NO envía nada al inventario.
  function codigoValidoOFF(c) {
    return /^\d{6,14}$/.test((c || '').trim())
  }

  async function consultarOFFConAlternativas(codigo) {
    const c = codigo.trim()
    const intentos = [c]
    if (c.length === 12) intentos.push('0' + c)
    if (c.length === 13 && c.startsWith('0')) intentos.push(c.slice(1))
    let huboError = false
    for (const intento of intentos) {
      let r = await buscarProductoOFF(intento)
      if (r.error) {
        await new Promise((res) => setTimeout(res, 1500))
        r = await buscarProductoOFF(intento) // un reintento si falló la red
      }
      if (r.error) huboError = true
      else if (r.encontrado) return { r, huboError: false }
    }
    return { r: null, huboError }
  }

  async function correrBusquedaOFF() {
    if (offCorriendo) return
    const candidatas = items.filter((i) => !offSoloSinFoto || !i.imagen_url)
    const validas = candidatas.filter((i) => codigoValidoOFF(i.codigo_barras))
    const invalidos = candidatas.length - validas.length
    if (validas.length === 0) {
      toast.info('No hay filas por buscar', { description: invalidos ? `${invalidos} fila(s) no tienen un código de barras válido.` : 'Todas ya tienen foto.' })
      return
    }
    offDetenerRef.current = false
    setOffCorriendo(true)
    let conFoto = 0, sinDato = 0, sinRespuesta = 0
    setOffProgreso({ hechos: 0, total: validas.length, conFoto: 0, sinDato: 0, invalidos, sinRespuesta: 0 })

    for (let n = 0; n < validas.length; n++) {
      if (offDetenerRef.current) break
      const fila = validas[n]
      const { r, huboError } = await consultarOFFConAlternativas(fila.codigo_barras)
      if (r) {
        const cambios = {}
        if (r.imagen) cambios.imagen_url = r.imagen
        if (offActualizarNombre && r.nombre) cambios.nombre = r.nombre
        if (Object.keys(cambios).length > 0) {
          const { error } = await supabase.from('conteo_inventario_items').update(cambios).eq('id', fila.id)
          if (error) {
            toast.error('No se pudo guardar una fila', { description: error.message })
            sinRespuesta++
          } else {
            setItems((prev) => prev.map((i) => (i.id === fila.id ? { ...i, ...cambios } : i)))
            if (cambios.imagen_url) conFoto++
            else sinDato++
          }
        } else {
          sinDato++
        }
      } else if (huboError) {
        sinRespuesta++
      } else {
        sinDato++
      }
      setOffProgreso({ hechos: n + 1, total: validas.length, conFoto, sinDato, invalidos, sinRespuesta })
      await new Promise((res) => setTimeout(res, 450)) // ~2 consultas por segundo
    }

    setOffCorriendo(false)
    toast.success(offDetenerRef.current ? 'Búsqueda detenida' : 'Búsqueda terminada', {
      description: `${conFoto} foto(s) encontradas · ${sinDato} sin datos en Open Food Facts`,
    })
  }

  function cerrarModalOFF(abierto) {
    if (!abierto) offDetenerRef.current = true // cerrar la ventana detiene la búsqueda
    setModalOFF(abierto)
  }

  // ===== ENVIAR A INVENTARIO =====
  // Envía UNA fila del conteo al inventario real (la usan «Enviar a inventario» y el botón de cada fila).
  // La lógica vive en lib/conteoAInventario.js (también la usa Ventas).
  function enviarUnItem(item, opciones) {
    return enviarItemConteo(item, opciones)
  }

  // Envía a inventario SOLO las filas que ya tienen nombre y precio de venta, sin tocar el stock
  // y sin cerrar el conteo. Sirve para que esos productos ya se puedan vender.
  async function enviarSoloDatos() {
    const listas = items.filter((i) => i.nombre && Number(i.precio_venta) > 0)
    const sinPrecio = items.filter((i) => i.nombre && !(Number(i.precio_venta) > 0)).length
    if (listas.length === 0) {
      toast.info('Ninguna fila tiene nombre y precio de venta todavía')
      return
    }
    const confirmar = await confirmarAccion({
      titulo: '¿Enviar precios y datos al inventario?',
      mensaje: `Se enviarán ${listas.length} producto(s) con nombre y precio de venta. El stock NO se toca (los nuevos quedan en 0) y el conteo sigue abierto.${sinPrecio > 0 ? ` ${sinPrecio} fila(s) sin precio de venta se quedan en el conteo.` : ''}`,
      textoConfirmar: 'Enviar datos',
    })
    if (!confirmar) return

    setEnviandoDatos(true)
    setProgresoEnvio({ hechas: 0, total: listas.length })
    let actualizados = 0, creados = 0
    const errores = [], avisos = [], conflictos = []
    const vinculos = {}
    try {
      const resultados = await enviarFilasConteo(listas, {
        soloDatos: true,
        onProgreso: (hechas, total) => setProgresoEnvio({ hechas, total }),
      })
      for (const { item, r } of resultados) {
        if (r.estado === 'actualizado') actualizados++
        else if (r.estado === 'creado') creados++
        else if (r.estado === 'conflicto') conflictos.push(r.mensaje)
        else if (r.estado === 'error') errores.push(r.mensaje)
        if (r.productoId && !item.producto_id) vinculos[item.id] = r.productoId
        if (r.aviso) avisos.push(r.aviso)
      }
    } catch (e) {
      errores.push(e?.message || 'Error de conexión')
    }
    setProgresoEnvio(null)
    if (Object.keys(vinculos).length > 0) {
      setItems((prev) => prev.map((i) => (vinculos[i.id] ? { ...i, producto_id: vinculos[i.id] } : i)))
    }
    setEnviandoDatos(false)
    if (errores.length > 0) {
      toast.error(`${errores.length} fila(s) con problema`, {
        description: `${actualizados} actualizado(s), ${creados} nuevo(s). ` + errores.slice(0, 3).join(' · '),
        duration: 15000,
      })
    } else {
      toast.success('Datos enviados al inventario', { description: `${actualizados} actualizado(s), ${creados} nuevo(s). El stock no se tocó y el conteo sigue abierto.` })
    }
    if (avisos.length > 0) {
      toast.warning(`${avisos.length} aviso(s) para revisar`, { description: avisos.slice(0, 3).join(' · '), duration: 20000 })
    }
    if (conflictos.length > 0) {
      toast.warning(`${conflictos.length} fila(s) en conflicto: no se enviaron`, {
        description: conflictos.slice(0, 5).join(' · ') + ' — Corrige el código o iguala el nombre y vuelve a enviar.',
        duration: 60000,
      })
    }
  }

  function sumarCantidadFila(item, delta) {
    const nueva = Math.max(0, (parseFloat(item.cantidad) || 0) + delta)
    actualizarCampoLocal(item.id, 'cantidad', nueva)
    guardarCampo(item.id, 'cantidad', nueva)
  }

  // Botón al final de cada fila: manda SOLO ese producto al inventario (el conteo sigue abierto).
  async function enviarFila(id) {
    const item = items.find((i) => i.id === id)
    if (!item || enviandoFilaId) return
    const nombre = item.nombre || item.codigo_barras || 'esta fila'
    if (!item.nombre && !item.producto_id && !item.codigo_barras) {
      toast.error('A esta fila le falta el nombre')
      return
    }
    if (Number(item.cantidad || 0) === 0 &&
        !await confirmarAccion({ titulo: '¿Enviar con cantidad 0?', mensaje: `«${nombre}» tiene cantidad 0. Si ya existe en el inventario, su stock quedará en 0.`, peligro: true, textoConfirmar: 'Enviar' })) {
      return
    }
    setEnviandoFilaId(id)
    const r = await enviarUnItem(item)
    setEnviandoFilaId(null)
    if (r.estado === 'error') {
      toast.error('No se pudo enviar', { description: r.mensaje, duration: 10000 })
      return
    }
    if (r.estado === 'omitido') {
      toast.error('A esta fila le falta el nombre')
      return
    }
    setEnviadosIds((prev) => new Set(prev).add(id))
    if (r.productoId && !item.producto_id) setItems((prev) => prev.map((i) => (i.id === id ? { ...i, producto_id: r.productoId } : i)))
    if (r.aviso) toast.warning('Revisa esto', { description: r.aviso, duration: 15000 })
    toast.success(r.estado === 'creado' ? 'Producto nuevo creado en el inventario' : 'Inventario actualizado', {
      description: `${nombre} · stock ${item.cantidad}${r.reactivado ? ' · lo saqué de la papelera' : ''}`,
    })
  }

  async function enviarAInventario() {
    if (items.length === 0) {
      toast.error('No hay productos en este conteo')
      return
    }
    const confirmar = await confirmarAccion({
      titulo: '¿Enviar todo al inventario?',
      mensaje: `Esto va a actualizar el stock de ${items.length} producto(s) en tu inventario real.`,
      textoConfirmar: 'Enviar todo',
    })
    if (!confirmar) return

    setEnviando(true)
    setProgresoEnvio({ hechas: 0, total: items.length })
    let actualizados = 0
    let creados = 0
    let reactivados = 0
    let omitidos = 0
    const errores = []
    const vinculos = {} // id de fila del conteo -> id del producto enlazado
    const avisos = []

    try {
      const resultados = await enviarFilasConteo(items, {
        onProgreso: (hechas, total) => setProgresoEnvio({ hechas, total }),
      })
      for (const { item, r } of resultados) {
        if (r.aviso) avisos.push(r.aviso)
        if (r.productoId && !item.producto_id) vinculos[item.id] = r.productoId
        if (r.estado === 'actualizado') { actualizados++; if (r.reactivado) reactivados++ }
        else if (r.estado === 'creado') { creados++ }
        else if (r.estado === 'omitido') omitidos++
        else if (r.estado === 'conflicto') errores.push(r.mensaje)
        else errores.push(r.mensaje)
      }
    } catch (e) {
      errores.push(e?.message || 'Error de conexión')
    }
    setProgresoEnvio(null)

    if (Object.keys(vinculos).length > 0) {
      setItems((prev) => prev.map((i) => (vinculos[i.id] ? { ...i, producto_id: vinculos[i.id] } : i)))
    }

    // Si algo falló, el conteo NO se cierra: se puede corregir y volver a enviar sin duplicar nada.
    if (errores.length > 0) {
      toast.error(`${errores.length} fila(s) con problema — el conteo sigue abierto`, {
        description:
          `${actualizados} actualizado(s), ${creados} nuevo(s). ` +
          errores.slice(0, 3).join(' · ') +
          (errores.length > 3 ? ` … y ${errores.length - 3} más` : ''),
        duration: 15000,
      })
      setEnviando(false)
      return
    }

    const { error: errorCierre } = await supabase.from('conteos_inventario').update({
      estado: 'finalizado', finalizado_en: new Date().toISOString(),
    }).eq('id', conteoActivo.id)

    if (errorCierre) {
      toast.error('El stock se actualizó, pero no se pudo cerrar el conteo', { description: errorCierre.message })
      setEnviando(false)
      return
    }

    toast.success('Inventario actualizado', {
      description:
        `${actualizados} actualizado(s), ${creados} nuevo(s)` +
        (reactivados > 0 ? `, ${reactivados} sacado(s) de la papelera` : '') +
        (omitidos > 0 ? `, ${omitidos} fila(s) vacía(s) omitida(s)` : ''),
    })
    if (avisos.length > 0) toast.warning(`${avisos.length} aviso(s) para revisar`, { description: avisos.slice(0, 3).join(' · '), duration: 20000 })
    setEnviando(false)
    volverALista()
  }

  // ===== DESCARGAR EXCEL =====
  async function descargarExcel() {
    const XLSX = await import('xlsx')
    const filas = items.map((i) => ({
      'Código de barras': i.codigo_barras || '',
      'Nombre': i.nombre || '',
      'Categoría': categorias.find((c) => c.id === i.categoria_id)?.nombre || '',
      'Proveedor': proveedores.find((p) => p.id === i.proveedor_id)?.nombre || '',
      'Precio de compra': i.precio_compra || '',
      'Precio de venta': i.precio_venta || '',
      'Cantidad': i.cantidad || '',
    }))
    const hoja = XLSX.utils.json_to_sheet(filas)
    const libro = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(libro, hoja, 'Conteo')
    XLSX.writeFile(libro, `${conteoActivo.nombre.replace(/\s+/g, '_')}.xlsx`)
    toast.success('Excel descargado')
  }

  // ============ VISTA: LISTA DE CONTEOS ============
  if (!conteoActivo) {
    return (
      <div className="w-full">
        <div className="flex items-center justify-between mb-5 flex-wrap gap-3 cab-movil">
          <div>
            <h1 className="titulo-pagina">Conteo de inventario</h1>
            <p className="subtitulo-pagina">Para los días que haces inventario general</p>
          </div>
          <Button onClick={crearConteo}>
            <Plus size={16} className="mr-1" /> Nuevo conteo
          </Button>
        </div>

        {cargando ? (
          <p className="text-sm text-neutral-500">Cargando...</p>
        ) : conteos.length === 0 ? (
          <div className="tarjeta p-8 text-center">
            <ClipboardList size={26} className="text-neutral-300 mx-auto mb-2" />
            <p className="text-sm text-neutral-500">Todavía no has hecho ningún conteo.</p>
          </div>
        ) : (
          <div className="space-y-2">
            {conteos.map((c) => (
              <div
                key={c.id}
                onClick={() => abrirConteo(c)}
                className="w-full tarjeta p-4 flex items-center justify-between hover:border-primary-300 text-left cursor-pointer"
              >
                <div>
                  <p className="nombre text-neutral-900">{c.nombre}</p>
                  <p className="text-xs text-neutral-500">{new Date(c.creado_en).toLocaleString('es-GT')}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
                    c.estado === 'finalizado' ? 'bg-primary-50 text-primary-600' : 'bg-secondary-100 text-neutral-700'
                  }`}>
                    {c.estado === 'finalizado' ? 'Finalizado' : 'En progreso'}
                  </span>
                  <button
                    onClick={(e) => eliminarConteo(e, c)}
                    className="hidden md:flex icon-btn icon-btn-danger"
                    title="Enviar a la papelera"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    )
  }

  // ============ VISTA: CONTEO ACTIVO (tabla tipo Excel) ============
  return (
    <div className="w-full">
      <div className="flex items-center justify-between mb-4 flex-wrap gap-3 cab-movil">
        <div>
          <button onClick={volverALista} className="text-xs text-neutral-500 hover:text-neutral-600 mb-1">← Volver</button>
          <h1 className="font-display text-xl font-bold tracking-tight text-neutral-900">{conteoActivo.nombre}</h1>
        </div>
        <div className="flex gap-2 flex-wrap grid-movil">
          <Button onClick={abrirModalEscaneo}>
            <Plus size={16} className="mr-1" /> Escanear producto
          </Button>
          <Button onClick={() => setModalOFF(true)} variant="outline" title="Buscar fotos y nombres de todo el conteo en Open Food Facts">
            <Globe size={16} className="mr-1.5" /> Open Food Facts
          </Button>
          <Button onClick={() => setModalFacturaXml(true)} variant="outline" title="Actualiza el precio de compra de este conteo con facturas XML de la SAT (no agrega ni borra filas)">
            <FileCode2 size={16} className="mr-1.5" /> Costos desde factura XML
          </Button>
          <Button onClick={descargarExcel} variant="outline">
            <Download size={16} className="mr-1.5" /> Descargar Excel
          </Button>
          <Button onClick={enviarSoloDatos} disabled={enviando || enviandoDatos} variant="outline" title="Manda a inventario solo las filas con nombre y precio de venta, sin tocar el stock ni cerrar el conteo">
            <Send size={16} className="mr-1.5" /> {enviandoDatos ? `Enviando ${progresoEnvio ? `${progresoEnvio.hechas}/${progresoEnvio.total}` : '...'}` : 'Enviar precios (sin stock)'}
          </Button>
          <Button onClick={enviarAInventario} disabled={enviando || enviandoDatos} variant="confirm">
            <PackageCheck size={16} className="mr-1.5" /> {enviando ? `Enviando ${progresoEnvio ? `${progresoEnvio.hechas}/${progresoEnvio.total}` : '...'}` : 'Enviar todo y cerrar'}
          </Button>
        </div>
      </div>

      <ImportarFacturaConteo
        open={modalFacturaXml}
        onOpenChange={setModalFacturaXml}
        items={items}
        proveedores={proveedores}
        onTerminado={() => cargarItems(conteoActivo.id)}
        onCrearProveedor={crearProveedorConNombre}
        conteoId={conteoActivo.id}
      />

      {hayDuplicados && (
        <div className="flex items-center gap-2 bg-tertiary-50 text-tertiary-600 text-sm rounded-card px-4 py-2.5 mb-4">
          <AlertTriangle size={15} />
          Hay filas con código o nombre repetido — están resaltadas en la tabla.
        </div>
      )}

      <input
        type="file"
        accept="image/*"
        capture="environment"
        ref={inputFotoFilaRef}
        onChange={subirFotoFila}
        className="hidden"
      />

      {/* BUSCADOR DE LA TABLA */}
      <div className="flex flex-wrap items-center gap-2 mb-3 grid-movil">
        <div className="relative flex-1 min-w-[220px] ancho-total">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-500" />
          <Input
            data-buscar placeholder="Buscar en este conteo por nombre, código, categoría o proveedor..."
            value={busquedaFilas}
            onChange={(e) => setBusquedaFilas(e.target.value)}
            className="pl-9 pr-9"
          />
          {busquedaFilas && (
            <button
              type="button"
              onClick={() => setBusquedaFilas('')}
              aria-label="Borrar búsqueda"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-neutral-700"
            >
              <X size={16} />
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => setSoloSinCategoria((v) => !v)}
          className={`chip ${
            soloSinCategoria ? 'chip-on' : 'chip-off'
          }`}
        >
          Sin categoría
        </button>
        <button
          type="button"
          onClick={() => setSoloSinFoto((v) => !v)}
          className={`chip ${
            soloSinFoto ? 'chip-on' : 'chip-off'
          }`}
        >
          Sin foto
        </button>
        {Object.entries(COLUMNAS_VACIAS).map(([k, c]) => (
          <button
            key={k}
            type="button"
            onClick={() => setVacios((v) => (v.includes(k) ? v.filter((x) => x !== k) : [...v, k]))}
            className={`chip ${vacios.includes(k) ? 'chip-on' : 'chip-off'}`}
            title={`Ver solo las filas con la columna vacía (${conteoVacios[k]} en total). Puedes marcar varias.`}
          >
            {c.etiqueta} ({conteoVacios[k]})
          </button>
        ))}
        {hayDuplicados && (
          <button
            type="button"
            onClick={() => setSoloRepetidos((v) => !v)}
            className={`ancho-total chip ${
              soloRepetidos ? 'chip-on' : 'chip-off'
            }`}
          >
            Solo repetidos
          </button>
        )}
        <span className="text-xs text-neutral-500 ancho-total text-center">
          {hayFiltroFilas ? `Mostrando ${itemsVisibles.length} de ${items.length}` : `${items.length} producto(s)`}
        </span>
      </div>

      {hayFiltroFilas && itemsVisibles.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 mb-3 rounded-control border border-primary-400 bg-primary-50 px-3 py-2">
          <span className="text-sm font-semibold text-neutral-800">A las {itemsVisibles.length} filas que ves, poner:</span>
          <Select
            value={masivoCategoria}
            onChange={(e) => {
              if (e.target.value === '__nuevo__') { setNombreNuevo(''); setModalNuevo({ tipo: 'categoria', destino: 'masivo' }) }
              else setMasivoCategoria(e.target.value)
            }}
            className="h-9 border px-2"
          >
            <option value="">Categoría…</option>
            {categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
            <option value="__nuevo__">+ Crear nueva categoría</option>
          </Select>
          <Select
            value={masivoProveedor}
            onChange={(e) => {
              if (e.target.value === '__nuevo__') { setNombreNuevo(''); setModalNuevo({ tipo: 'proveedor', destino: 'masivo' }) }
              else setMasivoProveedor(e.target.value)
            }}
            className="h-9 border px-2"
          >
            <option value="">Proveedor…</option>
            {proveedores.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
            <option value="__nuevo__">+ Crear nuevo proveedor</option>
          </Select>
          <Button size="sm"
            type="button"
            onClick={aplicarMasivo}
            disabled={aplicandoMasivo || (!masivoCategoria && !masivoProveedor)}
          >
            {aplicandoMasivo ? 'Aplicando...' : `Aplicar a ${itemsVisibles.length}`}
          </Button>
        </div>
      )}

      {pantallaChica ? (
        <div className="tarjeta overflow-hidden">
          {hayFiltroFilas && itemsVisibles.length === 0 && (
            <p className="text-sm text-neutral-500 text-center py-8">No hay productos que coincidan con la búsqueda.</p>
          )}
          {itemsVisibles.slice(0, filasMovilVisibles).map((i) => {
            const codigoDup = i.codigo_barras && codigosDuplicados.has(i.codigo_barras)
            const nombreDup = i.nombre && nombresDuplicados.has(normalizar(i.nombre))
            const filaConAlerta = codigoDup || nombreDup
            const abierta = filaAbierta === i.id
            const campo = 'w-full text-sm border border-neutral-200 rounded-md px-2.5 py-2 bg-white'
            return (
              <div
                key={i.id}
                onFocusCapture={() => setFilaEditando(i.id)}
                onBlurCapture={() => setFilaEditando((f) => (f === i.id ? null : f))}
                className={`border-b border-neutral-100 last:border-b-0 ${filaConAlerta ? 'bg-tertiary-50/50' : ''} ${abierta ? 'bg-neutral-50' : ''}`}
              >
                {/* Fila plegada: solo foto, nombre completo y botón "Más" */}
                <div className="flex items-start gap-3 p-3">
                  <button
                    type="button"
                    onClick={() => abrirSubidaFotoFila(i.id)}
                    className="w-14 h-14 rounded-control bg-neutral-100 overflow-hidden flex items-center justify-center shrink-0"
                    aria-label="Tomar o cambiar foto"
                  >
                    {subiendoFotoFila === i.id ? (
                      <Loader2 size={18} className="animate-spin text-neutral-500" />
                    ) : i.imagen_url ? (
                      <img referrerPolicy="no-referrer" src={i.imagen_url} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <ImagePlus size={18} className="text-neutral-300" />
                    )}
                  </button>

                  <button type="button" onClick={() => setFilaAbierta(abierta ? null : i.id)} className="flex-1 min-w-0 text-left">
                    <p className="text-[15px] font-semibold text-neutral-900 leading-snug break-words">
                      {i.nombre || <span className="text-neutral-500 font-normal">Sin nombre</span>}
                    </p>
                    <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-neutral-500">
                      <span className="font-bold text-neutral-700">× {i.cantidad ?? 0}</span>
                      {filaConAlerta && <span className="text-tertiary-500 font-semibold">Repetido</span>}
                      {enviadosIds.has(i.id) && <span className="text-primary-700 font-semibold">✓ Enviado</span>}
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setFilaAbierta(abierta ? null : i.id)}
                    aria-expanded={abierta}
                    className="shrink-0 h-9 pl-2.5 pr-2 rounded-control border border-neutral-300 bg-white text-xs font-semibold text-neutral-700 flex items-center gap-0.5"
                  >
                    {abierta ? 'Menos' : 'Más'}
                    {abierta ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                  </button>
                </div>

                {/* Fila desplegada: todo lo demás */}
                {abierta && (
                  <div className="px-3 pb-3 grid grid-cols-2 gap-2.5">
                    <div className="col-span-2">
                      <label className="block text-[11px] font-medium text-neutral-500 mb-0.5">Nombre</label>
                      <input
                        value={i.nombre || ''}
                        onChange={(e) => actualizarCampoLocal(i.id, 'nombre', e.target.value)}
                        onBlur={(e) => guardarCampo(i.id, 'nombre', e.target.value)}
                        className={`${campo} ${nombreDup ? 'border-tertiary-400' : ''}`}
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-[11px] font-medium text-neutral-500 mb-0.5">Código de barras</label>
                      <input
                        data-codigo
                        inputMode="numeric"
                        value={i.codigo_barras || ''}
                        onChange={(e) => actualizarCampoLocal(i.id, 'codigo_barras', e.target.value)}
                        onBlur={(e) => guardarCampo(i.id, 'codigo_barras', e.target.value)}
                        className={`${campo} font-mono ${codigoDup ? 'border-tertiary-400' : ''}`}
                      />
                    </div>

                    <div className="col-span-2">
                      <label className="block text-[11px] font-medium text-neutral-500 mb-0.5">Cantidad</label>
                      <div className="flex items-center h-12 border border-neutral-300 rounded-control bg-white overflow-hidden">
                        <button type="button" onClick={() => sumarCantidadFila(i, -1)} className="w-14 h-full bg-neutral-100 active:bg-neutral-200 flex items-center justify-center">
                          <Minus size={18} />
                        </button>
                        <input
                          type="number"
                          inputMode="decimal"
                          value={i.cantidad ?? ''}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) => actualizarCampoLocal(i.id, 'cantidad', e.target.value)}
                          onBlur={(e) => guardarCampo(i.id, 'cantidad', parseFloat(e.target.value) || 0)}
                          className="flex-1 min-w-0 w-full text-center text-xl font-bold outline-none bg-transparent [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
                        />
                        <button type="button" onClick={() => sumarCantidadFila(i, 1)} className="w-14 h-full bg-neutral-100 active:bg-neutral-200 flex items-center justify-center">
                          <Plus size={18} />
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-neutral-500 mb-0.5">Categoría</label>
                      <Select
                        value={i.categoria_id || ''}
                        onChange={(e) => {
                          if (e.target.value === '__nuevo__') { setNombreNuevo(''); setModalNuevo({ tipo: 'categoria', destino: i.id }); return }
                          actualizarCampoLocal(i.id, 'categoria_id', e.target.value || null)
                          guardarCampo(i.id, 'categoria_id', e.target.value || null)
                        }}
                        className={campo}
                      >
                        <option value="">— Sin categoría —</option>
                        {categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                        <option value="__nuevo__">+ Crear nueva…</option>
                      </Select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-neutral-500 mb-0.5">Proveedor</label>
                      <Select
                        value={i.proveedor_id || ''}
                        onChange={(e) => {
                          if (e.target.value === '__nuevo__') { setNombreNuevo(''); setModalNuevo({ tipo: 'proveedor', destino: i.id }); return }
                          actualizarCampoLocal(i.id, 'proveedor_id', e.target.value || null)
                          guardarCampo(i.id, 'proveedor_id', e.target.value || null)
                        }}
                        className={campo}
                      >
                        <option value="">—</option>
                        {proveedores.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
                        <option value="__nuevo__">+ Crear nuevo…</option>
                      </Select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-neutral-500 mb-0.5">Precio compra</label>
                      <input
                        type="number" step="0.01" inputMode="decimal"
                        value={i.precio_compra ?? ''}
                        onChange={(e) => actualizarCampoLocal(i.id, 'precio_compra', e.target.value)}
                        onBlur={(e) => guardarCampo(i.id, 'precio_compra', parseFloat(e.target.value) || null)}
                        className={campo}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-neutral-500 mb-0.5">Precio venta</label>
                      <input
                        type="number" step="0.01" inputMode="decimal"
                        value={i.precio_venta ?? ''}
                        onChange={(e) => actualizarCampoLocal(i.id, 'precio_venta', e.target.value)}
                        onBlur={(e) => guardarCampo(i.id, 'precio_venta', parseFloat(e.target.value) || null)}
                        className={campo}
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => enviarFila(i.id)}
                      disabled={enviandoFilaId === i.id}
                      className={`h-11 rounded-control border text-sm font-semibold flex items-center justify-center gap-1.5 ${
                        enviadosIds.has(i.id) ? 'bg-primary-100 border-primary-400 text-primary-800' : 'bg-neutral-900 border-neutral-900 text-white'
                      }`}
                    >
                      {enviandoFilaId === i.id ? <Loader2 size={15} className="animate-spin" /> : enviadosIds.has(i.id) ? <Check size={15} strokeWidth={3} /> : <Send size={15} />}
                      {enviadosIds.has(i.id) ? 'Enviado' : 'Enviar'}
                    </button>
                    <button
                      type="button"
                      onClick={() => { eliminarFila(i.id); setFilaAbierta(null) }}
                      className="h-11 rounded-control border border-neutral-200 bg-white text-sm font-semibold text-tertiary-500 flex items-center justify-center gap-1.5"
                    >
                      <Trash2 size={15} /> Quitar fila
                    </button>
                  </div>
                )}
              </div>
            )
          })}

          {itemsVisibles.length > filasMovilVisibles && (
            <button
              type="button"
              onClick={() => setLimiteMovil({ firma: firmaFiltros, n: filasMovilVisibles + 50 })}
              className="w-full text-sm font-semibold text-neutral-700 py-3 border-t border-neutral-100 bg-neutral-50"
            >
              Ver {Math.min(50, itemsVisibles.length - filasMovilVisibles)} más ({filasMovilVisibles} de {itemsVisibles.length})
            </button>
          )}
          <button
            onClick={agregarFilaVacia}
            className="w-full text-xs text-neutral-500 hover:text-neutral-600 py-2.5 border-t border-neutral-100"
          >
            + Agregar fila en blanco
          </button>
        </div>
      ) : (
      <div className="tarjeta overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-200 text-left text-xs text-neutral-500 uppercase">
              <th className="p-2 w-12">Img</th>
              <th className="p-2 min-w-[130px]">Código</th>
              <th ref={thNombreRef} className="p-2 relative" style={{ width: anchoNombre, minWidth: anchoNombre }}>
                Nombre
                {/* Arrastra el borde para ensanchar la columna (doble clic: tamaño normal) */}
                <span
                  onPointerDown={iniciarArrastreNombre}
                  onDoubleClick={() => setAnchoNombre(220)}
                  title="Arrastra para ensanchar la columna Nombre"
                  className="absolute top-1 bottom-1 -right-2 w-4 cursor-col-resize flex items-center justify-center group z-10 touch-none"
                >
                  <span className="w-[3px] h-full rounded-full bg-neutral-300 group-hover:bg-neutral-900" />
                </span>
              </th>
              <th className="p-2 min-w-[150px]">Categoría</th>
              <th className="p-2 min-w-[140px]">Proveedor</th>
              <th className="p-2 min-w-[100px]">Compra</th>
              <th className="p-2 min-w-[100px]">Venta</th>
              <th className="p-2 min-w-[90px]">Cantidad</th>
              <th className="p-2 min-w-[120px]"></th>
            </tr>
          </thead>
          <tbody>
            {itemsVisibles.map((i) => {
              const codigoDup = i.codigo_barras && codigosDuplicados.has(i.codigo_barras)
              const nombreDup = i.nombre && nombresDuplicados.has(normalizar(i.nombre))
              const filaConAlerta = codigoDup || nombreDup
              return (
                <tr
                  key={i.id}
                  onFocusCapture={() => setFilaEditando(i.id)}
                  onBlurCapture={() => setFilaEditando((f) => (f === i.id ? null : f))}
                  className={`border-b border-neutral-100 ${filaConAlerta ? 'bg-tertiary-50/50' : ''}`}
                >
                  <td className="p-1.5">
                    <button
                      type="button"
                      onClick={() => abrirSubidaFotoFila(i.id)}
                      className="w-9 h-9 rounded-control bg-neutral-100 overflow-hidden flex items-center justify-center relative hover:opacity-80"
                      title="Tomar o cambiar foto"
                    >
                      {subiendoFotoFila === i.id ? (
                        <Loader2 size={14} className="animate-spin text-neutral-500" />
                      ) : i.imagen_url ? (
                        <img referrerPolicy="no-referrer" src={i.imagen_url} className="w-full h-full object-cover" />
                      ) : (
                        <ImagePlus size={14} className="text-neutral-300" />
                      )}
                    </button>
                  </td>
                  <td className="p-1.5">
                    <input
                      data-codigo
                      value={i.codigo_barras || ''}
                      onChange={(e) => actualizarCampoLocal(i.id, 'codigo_barras', e.target.value)}
                      onBlur={(e) => guardarCampo(i.id, 'codigo_barras', e.target.value)}
                      className={`w-full text-xs border rounded px-2 py-1.5 ${codigoDup ? 'border-tertiary-400' : 'border-neutral-200'}`}
                    />
                  </td>
                  <td className="p-1.5">
                    <input
                      value={i.nombre || ''}
                      title={i.nombre || ''}
                      onChange={(e) => actualizarCampoLocal(i.id, 'nombre', e.target.value)}
                      onBlur={(e) => guardarCampo(i.id, 'nombre', e.target.value)}
                      className={`w-full text-xs border rounded px-2 py-1.5 ${nombreDup ? 'border-tertiary-400' : 'border-neutral-200'}`}
                    />
                  </td>
                  <td className="p-1.5">
                    <Select
                      value={i.categoria_id || ''}
                      onChange={(e) => {
                        if (e.target.value === '__nuevo__') { setNombreNuevo(''); setModalNuevo({ tipo: 'categoria', destino: i.id }); return }
                        actualizarCampoLocal(i.id, 'categoria_id', e.target.value || null)
                        guardarCampo(i.id, 'categoria_id', e.target.value || null)
                      }}
                      className={`w-full text-xs border rounded px-1.5 py-1.5 ${i.categoria_id ? 'border-neutral-200' : 'border-dashed border-neutral-300 text-neutral-500'}`}
                    >
                      <option value="">— Sin categoría —</option>
                      {categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                      <option value="__nuevo__">+ Crear nueva…</option>
                    </Select>
                  </td>
                  <td className="p-1.5">
                    <Select
                      value={i.proveedor_id || ''}
                      onChange={(e) => {
                        if (e.target.value === '__nuevo__') { setNombreNuevo(''); setModalNuevo({ tipo: 'proveedor', destino: i.id }); return }
                        actualizarCampoLocal(i.id, 'proveedor_id', e.target.value || null)
                        guardarCampo(i.id, 'proveedor_id', e.target.value || null)
                      }}
                      className="w-full text-xs border px-1.5 py-1.5"
                    >
                      <option value="">—</option>
                      {proveedores.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
                      <option value="__nuevo__">+ Crear nuevo…</option>
                    </Select>
                  </td>
                  <td className="p-1.5">
                    <input
                      type="number" step="0.01"
                      value={i.precio_compra ?? ''}
                      onChange={(e) => actualizarCampoLocal(i.id, 'precio_compra', e.target.value)}
                      onBlur={(e) => guardarCampo(i.id, 'precio_compra', parseFloat(e.target.value) || null)}
                      className="w-full text-xs border border-neutral-200 rounded px-2 py-1.5"
                    />
                  </td>
                  <td className="p-1.5">
                    <input
                      type="number" step="0.01"
                      value={i.precio_venta ?? ''}
                      onChange={(e) => actualizarCampoLocal(i.id, 'precio_venta', e.target.value)}
                      onBlur={(e) => guardarCampo(i.id, 'precio_venta', parseFloat(e.target.value) || null)}
                      className="w-full text-xs border border-neutral-200 rounded px-2 py-1.5"
                    />
                  </td>
                  <td className="p-1.5">
                    <input
                      type="number"
                      value={i.cantidad ?? ''}
                      onChange={(e) => actualizarCampoLocal(i.id, 'cantidad', e.target.value)}
                      onBlur={(e) => guardarCampo(i.id, 'cantidad', parseFloat(e.target.value) || 0)}
                      className="w-full text-xs border border-neutral-200 rounded px-2 py-1.5 font-semibold"
                    />
                  </td>
                  <td className="p-1.5 text-center whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => enviarFila(i.id)}
                      disabled={enviandoFilaId === i.id}
                      title={enviadosIds.has(i.id) ? 'Ya enviado. Presiona para volver a enviar' : 'Enviar solo este producto al inventario'}
                      className={`inline-flex items-center gap-1 h-7 px-2 rounded-control border text-xs font-semibold transition-colors ${
                        enviadosIds.has(i.id)
                          ? 'bg-primary-100 border-primary-400 text-primary-800'
                          : 'bg-white border-neutral-300 text-neutral-700 hover:bg-neutral-50'
                      }`}
                    >
                      {enviandoFilaId === i.id ? <Loader2 size={12} className="animate-spin" /> : enviadosIds.has(i.id) ? <Check size={12} strokeWidth={3} /> : <Send size={12} />}
                      {enviadosIds.has(i.id) ? 'Enviado' : 'Enviar'}
                    </button>
                    <button onClick={() => eliminarFila(i.id)} className="ml-2 align-middle text-neutral-300 hover:text-tertiary-500">
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>

        {hayFiltroFilas && itemsVisibles.length === 0 && (
          <p className="text-sm text-neutral-500 text-center py-8">No hay productos que coincidan con la búsqueda.</p>
        )}

        <button
          onClick={agregarFilaVacia}
          className="w-full text-xs text-neutral-500 hover:text-neutral-600 py-2.5 border-t border-neutral-100"
        >
          + Agregar fila en blanco
        </button>
      </div>
      )}

      {/* CREAR CATEGORÍA / PROVEEDOR NUEVO */}
      <Dialog open={!!modalNuevo} onOpenChange={(a) => { if (!a) { setModalNuevo(null); setNombreNuevo('') } }}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>{modalNuevo?.tipo === 'categoria' ? 'Nueva categoría' : 'Nuevo proveedor'}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3">
            <Input
              autoFocus
              placeholder={modalNuevo?.tipo === 'categoria' ? 'Nombre de la categoría' : 'Nombre del proveedor'}
              value={nombreNuevo}
              onChange={(e) => setNombreNuevo(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), crearNuevoDesdeTabla())}
            />
            <p className="text-xs text-neutral-500">Si ya existe una con ese nombre, se usa esa y no se duplica.</p>
            <div className="grid grid-cols-2 gap-2">
              <Button type="button" variant="outline" onClick={() => { setModalNuevo(null); setNombreNuevo('') }}>
                Cancelar
              </Button>
              <Button type="button" onClick={crearNuevoDesdeTabla} disabled={guardandoNuevo}>
                {guardandoNuevo ? 'Guardando...' : 'Crear'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* MODAL OPEN FOOD FACTS (todo el conteo) */}
      <Dialog open={modalOFF} onOpenChange={cerrarModalOFF}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Buscar en Open Food Facts</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3 text-sm">
            <p className="text-neutral-600">
              Busca cada código de barras de este conteo en Open Food Facts y guarda la foto en la fila.
              <span className="font-semibold"> No toca tu inventario</span>: todo queda aquí para que lo revises antes de enviarlo.
              Va una fila por vez (unas 2 por segundo), y tienes que dejar esta ventana abierta mientras trabaja.
            </p>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={offSoloSinFoto} onChange={(e) => setOffSoloSinFoto(e.target.checked)} disabled={offCorriendo} />
              Solo las filas que todavía no tienen foto
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={offActualizarNombre} onChange={(e) => setOffActualizarNombre(e.target.checked)} disabled={offCorriendo} />
              También reemplazar el nombre por el de Open Food Facts
            </label>

            {offProgreso.total > 0 && (
              <div className="rounded-control bg-neutral-50 border border-neutral-200 p-3">
                <div className="flex justify-between text-xs text-neutral-500 mb-1.5">
                  <span>{offProgreso.hechos} de {offProgreso.total}</span>
                  <span>{Math.round((offProgreso.hechos / offProgreso.total) * 100)}%</span>
                </div>
                <div className="h-2 rounded bg-neutral-200 overflow-hidden">
                  <div className="h-full bg-primary-400 transition-all" style={{ width: `${(offProgreso.hechos / offProgreso.total) * 100}%` }} />
                </div>
                <ul className="mt-2.5 text-xs text-neutral-600 grid gap-0.5">
                  <li>📷 {offProgreso.conFoto} con foto encontrada</li>
                  <li>🔎 {offProgreso.sinDato} sin datos en Open Food Facts</li>
                  {offProgreso.sinRespuesta > 0 && <li>⚠️ {offProgreso.sinRespuesta} sin respuesta (internet o servidor): vuelve a correrlo</li>}
                  {offProgreso.invalidos > 0 && <li>🚫 {offProgreso.invalidos} sin código de barras válido (se saltaron)</li>}
                </ul>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              {offCorriendo ? (
                <Button type="button" variant="outline" onClick={() => { offDetenerRef.current = true }} className="col-span-2">
                  Detener
                </Button>
              ) : (
                <>
                  <Button type="button" variant="outline" onClick={() => cerrarModalOFF(false)}>
                    Cerrar
                  </Button>
                  <Button type="button" onClick={correrBusquedaOFF}>
                    {offProgreso.hechos > 0 ? 'Volver a buscar' : 'Empezar'}
                  </Button>
                </>
              )}
            </div>
            <p className="text-xs text-neutral-500">
              Al terminar, usa el botón «Sin foto» de arriba de la tabla para ver los que Open Food Facts no tiene.
            </p>
          </div>
        </DialogContent>
      </Dialog>

      {/* MODAL ESCANEO */}
      <Dialog open={modalEscaneo} onOpenChange={setModalEscaneo}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{sumaPendiente ? 'Ya está en el conteo' : mostrarFormulario ? 'Confirmar producto' : 'Escanear producto'}</DialogTitle>
          </DialogHeader>

          {sumaPendiente ? (
            (() => {
              const fila = items.find((i) => i.id === sumaPendiente.itemId)
              if (!fila) return null
              const hay = Number(fila.cantidad || 0)
              const resultado = resultadoSuma(hay, sumaPendiente)
              const modo = sumaPendiente.modo
              const campoE = 'w-full text-sm border border-neutral-200 rounded-md px-2.5 py-2 bg-white'
              return (
                <div className="grid gap-4 mt-1 max-h-[75vh] overflow-y-auto pr-0.5">
                  <div className="flex items-center gap-3">
                    <div className="w-14 h-14 rounded-control overflow-hidden bg-neutral-100 flex items-center justify-center shrink-0">
                      {fila.imagen_url ? (
                        <img referrerPolicy="no-referrer" src={fila.imagen_url} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <ImagePlus size={20} className="text-neutral-300" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-neutral-900 leading-tight break-words">{fila.nombre || 'Sin nombre'}</p>
                      <p className="text-xs font-mono text-neutral-500">{fila.codigo_barras}</p>
                    </div>
                  </div>

                  <div className="rounded-control bg-neutral-50 border border-neutral-200 px-3 py-2.5 text-sm text-neutral-700">
                    Ya hay <span className="font-bold text-neutral-900">{hay}</span> contado(s) de este producto en esta lista.
                    {sumaPendiente.nota && <p className="text-xs text-neutral-500 mt-0.5">{sumaPendiente.nota}</p>}
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    {[['sumar', 'Sumar'], ['restar', 'Restar'], ['total', 'Corregir total']].map(([m, etiqueta]) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => cambiarModoSuma(m)}
                        className={`chip ${
                          modo === m ? 'chip-on' : 'chip-off'
                        }`}
                      >
                        {etiqueta}
                      </button>
                    ))}
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-neutral-500 mb-1">
                      {modo === 'sumar' ? '¿Cuántos más agregar?' : modo === 'restar' ? '¿Cuántos quitar?' : 'Cantidad total correcta'}
                    </label>
                    <div className="flex items-center h-12 border border-neutral-300 rounded-control bg-white overflow-hidden">
                      <button
                        type="button"
                        onClick={() => cambiarCantidadSuma(sumaPendiente.cantidad - 1)}
                        className="w-12 h-full bg-neutral-100 hover:bg-neutral-200 flex items-center justify-center"
                      >
                        <Minus size={16} />
                      </button>
                      <input
                        type="number"
                        min={modo === 'total' ? 0 : 1}
                        autoFocus
                        onFocus={(e) => e.target.select()}
                        value={sumaPendiente.cantidad}
                        onChange={(e) => cambiarCantidadSuma(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && confirmarSuma()}
                        className="flex-1 min-w-0 w-full text-center text-xl font-bold outline-none bg-transparent [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
                      />
                      <button
                        type="button"
                        onClick={() => cambiarCantidadSuma(sumaPendiente.cantidad + 1)}
                        className="w-12 h-full bg-neutral-100 hover:bg-neutral-200 flex items-center justify-center"
                      >
                        <Plus size={16} />
                      </button>
                    </div>
                    {modo !== 'total' && (
                      <div className="flex gap-1.5 mt-2">
                        {[1, 5, 10, 12, 24].map((n) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => cambiarCantidadSuma(n)}
                            className={`chip flex-1 ${
                              sumaPendiente.cantidad === n ? 'chip-on' : 'chip-off'
                            }`}
                          >
                            {n}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <p className="text-center text-base text-neutral-700">
                    {modo === 'total' ? (
                      <>{hay} → </>
                    ) : (
                      <>{hay} {modo === 'restar' ? '−' : '+'} <span className="font-bold">{sumaPendiente.cantidad}</span> = </>
                    )}
                    <span className="text-2xl font-extrabold text-neutral-900">{resultado}</span>
                  </p>
                  {modo === 'restar' && sumaPendiente.cantidad > hay && (
                    <p className="text-center text-xs text-tertiary-500 -mt-2">Quitas más de lo que hay: la cantidad se queda en 0.</p>
                  )}

                  {/* Editar los datos del producto sin salir del escaneo */}
                  {!sumaPendiente.edit ? (
                    <button type="button" onClick={abrirEdicionSuma} className="text-sm font-semibold text-neutral-700 underline underline-offset-2">
                      Editar datos del producto
                    </button>
                  ) : (
                    <div className="grid grid-cols-2 gap-2.5 rounded-control border border-neutral-200 p-3 bg-neutral-50">
                      <div className="col-span-2">
                        <label className="block text-[11px] font-medium text-neutral-500 mb-0.5">Nombre</label>
                        <input value={sumaPendiente.edit.nombre} onChange={(e) => cambiarCampoEdicionSuma('nombre', e.target.value)} className={campoE} />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-neutral-500 mb-0.5">Categoría</label>
                        <Select
                          value={sumaPendiente.edit.categoria_id}
                          onChange={(e) => {
                            if (e.target.value === '__nuevo__') { setNombreNuevo(''); setModalNuevo({ tipo: 'categoria', destino: 'suma' }); return }
                            cambiarCampoEdicionSuma('categoria_id', e.target.value)
                          }}
                          className={campoE}
                        >
                          <option value="">— Sin categoría —</option>
                          {categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                          <option value="__nuevo__">+ Crear nueva…</option>
                        </Select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-neutral-500 mb-0.5">Proveedor</label>
                        <Select
                          value={sumaPendiente.edit.proveedor_id}
                          onChange={(e) => {
                            if (e.target.value === '__nuevo__') { setNombreNuevo(''); setModalNuevo({ tipo: 'proveedor', destino: 'suma' }); return }
                            cambiarCampoEdicionSuma('proveedor_id', e.target.value)
                          }}
                          className={campoE}
                        >
                          <option value="">—</option>
                          {proveedores.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
                          <option value="__nuevo__">+ Crear nuevo…</option>
                        </Select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-neutral-500 mb-0.5">Precio compra</label>
                        <input type="number" step="0.01" inputMode="decimal" value={sumaPendiente.edit.precio_compra} onChange={(e) => cambiarCampoEdicionSuma('precio_compra', e.target.value)} className={campoE} />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-neutral-500 mb-0.5">Precio venta</label>
                        <input type="number" step="0.01" inputMode="decimal" value={sumaPendiente.edit.precio_venta} onChange={(e) => cambiarCampoEdicionSuma('precio_venta', e.target.value)} className={campoE} />
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <Button type="button" variant="outline" onClick={() => setSumaPendiente(null)}>
                      Cancelar
                    </Button>
                    <Button type="button" onClick={confirmarSuma} disabled={guardandoSuma}>
                      {guardandoSuma ? 'Guardando...' : sumaPendiente.edit ? 'Guardar' : modo === 'sumar' ? 'Sumar' : modo === 'restar' ? 'Restar' : 'Corregir'}
                    </Button>
                  </div>
                </div>
              )
            })()
          ) : !mostrarFormulario ? (
            <>
              {esMovil && (
              <div className="flex gap-2 mb-2">
                <button
                  onClick={() => setPestanaEscaneo('camara')}
                  className={`chip flex-1 ${pestanaActual === 'camara' ? 'chip-on' : 'chip-off'}`}
                >
                  <Camera size={14} /> Cámara
                </button>
                <button
                  onClick={() => { setPestanaEscaneo('teclado'); setTimeout(() => inputManualRef.current?.focus(), 50) }}
                  className={`chip flex-1 ${pestanaActual === 'teclado' ? 'chip-on' : 'chip-off'}`}
                >
                  <Keyboard size={14} /> Teclado / Lector
                </button>
              </div>
              )}

              {pestanaActual === 'camara' ? (
                <EscanerCamara activo={pestanaActual === 'camara' && !mostrarFormulario && !sumaPendiente} onDetectado={procesarCodigo} />
              ) : (
                <div className="grid gap-2">
                  <Input
                    ref={inputManualRef}
                    autoFocus={!esMovil}
                    placeholder="Código de barras"
                    value={codigoManual}
                    onChange={(e) => setCodigoManual(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && procesarCodigo(codigoManual)}
                  />
                  <Button onClick={() => procesarCodigo(codigoManual)} disabled={procesandoCodigo}>
                    {procesandoCodigo ? <span className="flex items-center gap-2"><Loader2 size={14} className="animate-spin" /> Buscando...</span> : 'Agregar'}
                  </Button>
                </div>
              )}
            </>
          ) : (
            <form onSubmit={confirmarFormulario} className="grid gap-3 mt-1">
              <div className="flex flex-col items-center gap-2">
                <div className="w-20 h-20 rounded-card overflow-hidden bg-neutral-100 flex items-center justify-center">
                  {formActual.imagen_url ? (
                    <img referrerPolicy="no-referrer" src={formActual.imagen_url} alt="Producto" className="w-full h-full object-cover" />
                  ) : (
                    <ImagePlus size={22} className="text-neutral-300" />
                  )}
                </div>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  ref={inputFotoConteoRef}
                  onChange={subirFotoConteo}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => inputFotoConteoRef.current?.click()}
                  disabled={subiendoFoto}
                  className="text-xs font-medium text-primary-600 hover:underline"
                >
                  {subiendoFoto ? 'Subiendo...' : formActual.imagen_url ? 'Cambiar foto' : 'Tomar o subir foto'}
                </button>
              </div>
              <p className="text-xs text-neutral-500 text-center">Código: {formActual.codigo_barras}</p>

              <div>
                <label className="block text-xs font-medium text-neutral-500 mb-1">Nombre *</label>
                <Input
                  value={formActual.nombre}
                  onChange={(e) => actualizarCampoForm('nombre', e.target.value)}
                  autoFocus
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-500 mb-1">Categoría</label>
                <Select
                  value={formActual.categoria_id || ''}
                  onChange={(e) => {
                    if (e.target.value === '__nuevo__') { setNombreNuevo(''); setModalNuevo({ tipo: 'categoria', destino: 'form' }) }
                    else actualizarCampoForm('categoria_id', e.target.value)
                  }}
                  className="w-full border py-2 text-neutral-700"
                >
                  <option value="">— Sin categoría —</option>
                  {categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                  <option value="__nuevo__">+ Crear nueva categoría</option>
                </Select>
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-500 mb-1">Proveedor</label>
                {!creandoProveedor ? (
                  <Select
                    value={formActual.proveedor_id}
                    onChange={(e) => {
                      if (e.target.value === '__nuevo__') setCreandoProveedor(true)
                      else actualizarCampoForm('proveedor_id', e.target.value)
                    }}
                    className="w-full border py-2 text-neutral-700"
                  >
                    <option value="">— Sin proveedor —</option>
                    {proveedores.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
                    <option value="__nuevo__">+ Crear nuevo proveedor</option>
                  </Select>
                ) : (
                  <div className="flex gap-2">
                    <Input
                      placeholder="Nombre del proveedor"
                      value={nombreNuevoProveedor}
                      onChange={(e) => setNombreNuevoProveedor(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), crearProveedorRapido())}
                      autoFocus
                    />
                    <Button
                      type="button"
                      onClick={crearProveedorRapido}
                      disabled={guardandoProveedor}
                      className="shrink-0"
                    >
                      {guardandoProveedor ? '...' : 'Crear'}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => { setCreandoProveedor(false); setNombreNuevoProveedor('') }}
                      className="shrink-0"
                    >
                      <X size={15} />
                    </Button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-neutral-500 mb-1">Precio compra</label>
                  <Input
                    type="number" step="0.01"
                    value={formActual.precio_compra}
                    onChange={(e) => actualizarCampoForm('precio_compra', e.target.value)}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-500 mb-1">Precio venta</label>
                  <Input
                    type="number" step="0.01"
                    value={formActual.precio_venta}
                    onChange={(e) => actualizarCampoForm('precio_venta', e.target.value)}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-500 mb-1">Cantidad</label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => ajustarCantidadForm(-1)}
                    className="icon-btn icon-btn-soft"
                  >
                    <Minus size={16} />
                  </button>
                  <input
                    type="number"
                    min="1"
                    value={formActual.cantidad}
                    onChange={(e) => actualizarCampoForm('cantidad', parseInt(e.target.value) || 1)}
                    className="flex-1 text-center border border-neutral-200 rounded-control py-2 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => ajustarCantidadForm(1)}
                    className="icon-btn icon-btn-soft"
                  >
                    <Plus size={16} />
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-2 mt-1">
                <Button type="submit" disabled={guardandoFormulario} className="w-full">
                  {guardandoFormulario ? 'Agregando...' : 'Agregar a la lista'}
                </Button>
                <Button type="button" variant="outline" onClick={cancelarFormulario} className="w-full">
                  Cancelar
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
