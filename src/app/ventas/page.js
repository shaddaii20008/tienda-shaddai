'use client'

import { useState, useEffect, useRef, useDeferredValue } from 'react'
import { toast } from 'sonner'
import { notificarVenta } from '@/lib/notificaciones'
import { supabase } from '@/lib/supabase'
import { buscarProductoOFF } from '@/lib/buscarProductoOFF'
import ListaProductosSinCodigo from '@/components/ListaProductosSinCodigo'
import { useEsMovil } from '@/lib/useEsMovil'
import { coincide, palabras, puntaje } from '@/lib/buscar'
import { IconoCategoria } from '@/lib/categoriaIconos'
import { colorAvatar, inicialDe } from '@/lib/avatarColor'
import { useDatos } from '@/lib/DatosContext'
import dynamic from 'next/dynamic'
const EscanerCamara = dynamic(() => import('@/components/EscanerCamara'), { ssr: false })
import { Search, Plus, Minus, X, ShoppingBag, Loader2, PackagePlus, Camera, Tag, XCircle, ListChecks, Check, Star, Pencil, Trash2, Banknote, Users, Smartphone } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { useConfirmar } from '@/components/ConfirmDialog'
import ProductoModal from '@/components/ProductoModal'
import RecargaModal from '@/components/RecargaModal'
import { enviarItemConteo, buscarEnConteoAbierto, normalizarNombre } from '@/lib/conteoAInventario'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/dialog'

function ticketVacio(id) {
  return { id, carrito: [], tipoPago: 'contado', clienteId: '' }
}

// Al cobrar NO se abre el recibo para imprimir (la impresión queda solo en el historial de ventas).
// Si algún día quieres volver a verlo al cobrar, cambia esto a true.
const RECIBO_AL_VENDER = false

const CLAVE_TICKETS = 'shaddai_tickets_ventas'
const CLAVE_SIGUIENTE_ID = 'shaddai_tickets_siguiente_id'

function cargarTicketsGuardados() {
  if (typeof window === 'undefined') return null
  try {
    const guardado = localStorage.getItem(CLAVE_TICKETS)
    if (!guardado) return null
    const parseado = JSON.parse(guardado)
    if (Array.isArray(parseado) && parseado.length > 0) return parseado
    return null
  } catch {
    return null
  }
}

function guardarTicketsEnStorage(tickets) {
  if (typeof window === 'undefined') return
  localStorage.setItem(CLAVE_TICKETS, JSON.stringify(tickets))
}

function formNuevoVacio() {
  return { nombre: '', precio_compra: '', precio_venta: '', stock: '1', stock_minimo: '5' }
}

function formComunVacio() {
  return { nombre: '', cantidad: '1', precio: '' }
}

// Columnas de la lista de productos (en pantallas muy anchas aparece también la columna de código)
const COLUMNAS_LISTA = 'fila-lista'

function idUnico() {
  return (typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID() : String(Date.now() + Math.random())
}

// Cuerpo del cobro: total grande, método de pago con iconos, efectivo recibido y vuelto.
// Vive aparte para que "efectivo recibido" empiece vacío cada vez que se abre el cobro.
function CobroCuerpo({ total, tipoPago, onTipoPago, children }) {
  const [recibido, setRecibido] = useState('')
  const recibidoNum = parseFloat(recibido)
  const vuelto = !isNaN(recibidoNum) ? recibidoNum - total : null
  const metodo = (valor, Icono, titulo) => (
    <button
      type="button"
      onClick={() => onTipoPago(valor)}
      className={`h-20 rounded-[20px] border flex flex-col items-center justify-center gap-1.5 text-sm font-display font-semibold transition-colors ${
        tipoPago === valor
          ? 'bg-neutral-900 border-neutral-900 text-white'
          : 'bg-white/70 border-white text-neutral-700 hover:bg-white'
      }`}
    >
      <Icono size={22} className={tipoPago === valor ? 'text-white' : 'text-neutral-500'} />
      {titulo}
    </button>
  )
  return (
    <div className="grid gap-4">
      <div className="mosaico p-4 flex items-end justify-between gap-3">
        <div>
          <p className="text-xs text-neutral-500">Total a cobrar</p>
          <p className="font-display text-4xl font-bold tracking-tight text-neutral-900 leading-tight">Q{total.toFixed(2)}</p>
        </div>
        {tipoPago === 'contado' && vuelto !== null && vuelto >= 0 && (
          <div className="text-right">
            <p className="text-xs text-neutral-500">Cambio / Vuelto</p>
            <p className="font-display text-2xl font-bold text-success-500">Q{vuelto.toFixed(2)}</p>
          </div>
        )}
      </div>

      <div>
        <p className="text-sm font-semibold text-neutral-800 mb-2">Método de pago</p>
        <div className="grid grid-cols-2 gap-2.5">
          {metodo('contado', Banknote, 'Efectivo')}
          {metodo('credito', Users, 'A crédito')}
        </div>
      </div>

      {tipoPago === 'contado' ? (
        <div>
          <label className="block text-xs font-medium text-neutral-500 mb-1">Efectivo recibido (opcional)</label>
          <div className="flex gap-2">
            <Input
              type="number"
              inputMode="decimal"
              step="0.01"
              value={recibido}
              onChange={(e) => setRecibido(e.target.value)}
              placeholder={`Q${total.toFixed(2)}`}
              className="flex-1 min-w-0 text-base"
            />
            <Button type="button" variant="outline" onClick={() => setRecibido(total.toFixed(2))}>Exacto</Button>
            <Button type="button" variant="outline" onClick={() => setRecibido('100')}>Q100</Button>
            <Button type="button" variant="outline" onClick={() => setRecibido('200')}>Q200</Button>
          </div>
          {vuelto !== null && vuelto < 0 && (
            <p className="text-xs font-medium text-tertiary-500 mt-1.5">Falta Q{Math.abs(vuelto).toFixed(2)} para completar el total.</p>
          )}
        </div>
      ) : (
        children
      )}
    </div>
  )
}

export default function Ventas() {
  const confirmarAccion = useConfirmar()
  const { productos, cargarProductos, clientes, cargarClientes, categorias, cargarCategorias } = useDatos()
  const [busqueda, setBusqueda] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [modalConfirmarVenta, setModalConfirmarVenta] = useState(false)
  const [productoEditando, setProductoEditando] = useState(null) // { producto, k }
  const [sugerenciasConteo, setSugerenciasConteo] = useState([]) // filas del conteo (borrador) que coinciden con la búsqueda
  const [pasandoConteoId, setPasandoConteoId] = useState(null)
  const [recargaAbierta, setRecargaAbierta] = useState(false)
  const [ventaCompletada, setVentaCompletada] = useState(null)
  const [telefonoRecibo, setTelefonoRecibo] = useState('')
  const [modalCamara, setModalCamara] = useState(false)
  const esMovil = useEsMovil() // la cámara solo se muestra en celular/tablet
  const [modalSinCodigo, setModalSinCodigo] = useState(false)
  const [combosPorProducto, setCombosPorProducto] = useState({})
  const [productoConCombos, setProductoConCombos] = useState(null)
  const [cantidadPendiente, setCantidadPendiente] = useState(1) // cuántas unidades llevar al elegir combo/individual
  const [cantidadesFila, setCantidadesFila] = useState({}) // cantidad a agregar por producto en la lista
  const [filasVisibles, setFilasVisibles] = useState(15) // cuántas filas se muestran (crece con «Ver más»)
  const [ventasPorProducto, setVentasPorProducto] = useState({}) // unidades vendidas HOY por producto: ordena la lista inicial
  const ultimoAgregadoRef = useRef(null) // idCarrito del último producto agregado (para el atajo «+»)
  const [itemPrecioEditar, setItemPrecioEditar] = useState(null)
  const [nuevoPrecioInput, setNuevoPrecioInput] = useState('')
  const [tambienActualizarProducto, setTambienActualizarProducto] = useState(false)

  // ===== BUSCADOR DE CLIENTES AL COBRAR =====
  const [busquedaCliente, setBusquedaCliente] = useState('')
  const [mostrarListaClientes, setMostrarListaClientes] = useState(false)
  const [indiceClienteResaltado, setIndiceClienteResaltado] = useState(0)
  const clienteBuscadorRef = useRef(null)

  const [tickets, setTickets] = useState(() => cargarTicketsGuardados() || [ticketVacio(1)])
  const [ticketActivoId, setTicketActivoId] = useState(() => {
    const guardados = cargarTicketsGuardados()
    return guardados ? guardados[0].id : 1
  })
  const [siguienteId, setSiguienteId] = useState(() => {
    const guardados = cargarTicketsGuardados()
    return guardados ? Math.max(...guardados.map((t) => t.id)) + 1 : 2
  })

  // ===== ESCANEAR / AGREGAR PRODUCTO NUEVO =====
  const [modalEscaneo, setModalEscaneo] = useState(false)
  const [codigoEscaneado, setCodigoEscaneado] = useState('')
  const [buscandoApi, setBuscandoApi] = useState(false)
  const [imagenApi, setImagenApi] = useState(null)
  const [mostrarFormNuevo, setMostrarFormNuevo] = useState(false)
  const [formNuevo, setFormNuevo] = useState(formNuevoVacio())
  const [guardandoNuevo, setGuardandoNuevo] = useState(false)

  // ===== PRODUCTO COMÚN (sin inventario) =====
  const [modalComun, setModalComun] = useState(false)
  const [formComun, setFormComun] = useState(formComunVacio())

  const inputBusquedaRef = useRef(null)
  const nombreComunRef = useRef(null)
  const nombreNuevoRef = useRef(null)

  // ===== DESTACADOS (tarjetas de acceso rápido, con estrella) =====
  const [favoritos, setFavoritos] = useState([])
  const [favoritosListos, setFavoritosListos] = useState(true) // false si falta correr el SQL
  const [guardarComoDestacado, setGuardarComoDestacado] = useState(false)

  const ticketActivo = tickets.find((t) => t.id === ticketActivoId)

  function cargarFavoritos() {
    supabase
      .from('ventas_favoritos')
      .select('*')
      .order('created_at', { ascending: true })
      .then(({ data, error }) => {
        if (error) {
          setFavoritosListos(false)
          return
        }
        setFavoritosListos(true)
        setFavoritos(data || [])
      })
  }

  useEffect(() => {
    cargarProductos()
    cargarClientes()
    cargarCategorias()
    cargarFavoritos()
    // El cursor queda listo para escanear desde que se abre la pantalla
    setTimeout(() => inputBusquedaRef.current?.focus(), 150)

    async function cargarCombos() {
      const { data } = await supabase.from('combos_producto').select('*').eq('activo', true)
      const mapa = {}
      ;(data || []).forEach((c) => {
        if (!mapa[c.producto_id]) mapa[c.producto_id] = []
        mapa[c.producto_id].push(c)
      })
      setCombosPorProducto(mapa)
    }
    cargarCombos()

  }, [])

  // Unidades vendidas HOY por producto (sin ventas anuladas): con esto se ordena el catálogo, lo más vendido del día arriba.
  // Se vuelve a leer cada vez que se completa una venta. Supabase entrega máximo 1000 filas, por eso se lee por páginas.
  useEffect(() => {
    const inicioHoy = new Date()
    inicioHoy.setHours(0, 0, 0, 0)
    let vigente = true
    async function cargarMasVendidos() {
      const mapa = {}
      const TAM = 1000
      for (let pagina = 0; pagina < 10; pagina++) {
        const { data, error } = await supabase
          .from('detalle_ventas')
          .select('producto_id, cantidad, ventas!inner(anulada, fecha)')
          .eq('ventas.anulada', false)
          .gte('ventas.fecha', inicioHoy.toISOString())
          .not('producto_id', 'is', null)
          .range(pagina * TAM, pagina * TAM + TAM - 1)
        if (error) return
        ;(data || []).forEach((d) => {
          mapa[d.producto_id] = (mapa[d.producto_id] || 0) + Number(d.cantidad || 0)
        })
        if (!data || data.length < TAM) break
      }
      if (vigente) setVentasPorProducto(mapa)
    }
    cargarMasVendidos()
    return () => { vigente = false }
  }, [ventaCompletada])

  // Cuando se abre el modal de cobro (o se cambia de caja), mostrar en el buscador
  // el nombre del cliente ya seleccionado para ese ticket, si tiene uno.
  useEffect(() => {
    if (modalConfirmarVenta) {
      const seleccionado = clientes.find((c) => c.id === ticketActivo.clienteId)
      setBusquedaCliente(seleccionado ? seleccionado.nombre : '')
    } else {
      setMostrarListaClientes(false)
    }
  }, [modalConfirmarVenta, ticketActivoId])

  // Cerrar la lista de sugerencias de clientes al hacer clic fuera del buscador
  useEffect(() => {
    function manejarClicFuera(e) {
      if (clienteBuscadorRef.current && !clienteBuscadorRef.current.contains(e.target)) {
        setMostrarListaClientes(false)
      }
    }
    document.addEventListener('mousedown', manejarClicFuera)
    return () => document.removeEventListener('mousedown', manejarClicFuera)
  }, [])

  function seleccionarCliente(cliente) {
    actualizarTicketActivo({ clienteId: cliente.id })
    setBusquedaCliente(cliente.nombre)
    setMostrarListaClientes(false)
  }

  function quitarClienteSeleccionado() {
    actualizarTicketActivo({ clienteId: '' })
    setBusquedaCliente('')
    setMostrarListaClientes(false)
  }

  // Atajos de teclado para vender sin soltar el teclado
  useEffect(() => {
    function manejarTeclado(e) {
      const enCampoTexto = ['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)

      // Ctrl+P: producto común (funciona aunque estés escribiendo)
      if (e.ctrlKey && (e.key === 'p' || e.key === 'P')) {
        e.preventDefault()
        abrirModalComun()
        return
      }

      // Ctrl+N: nueva caja
      if (e.ctrlKey && (e.key === 'n' || e.key === 'N')) {
        e.preventDefault()
        crearTicket()
        return
      }

      // Ctrl+1..9: saltar a esa caja
      if (e.ctrlKey && /^[1-9]$/.test(e.key)) {
        const indice = parseInt(e.key, 10) - 1
        if (tickets[indice]) {
          e.preventDefault()
          setTicketActivoId(tickets[indice].id)
        }
        return
      }

      // F12 (y también F9): abrir confirmación antes de cobrar. Se bloquea el F12 del navegador (herramientas de desarrollo).
      if (e.key === 'F12' || e.key === 'F9') {
        e.preventDefault()
        if (ticketActivo.carrito.length > 0) setModalConfirmarVenta(true)
        return
      }

      // «+» (también el + del teclado numérico): suma 1 al último producto que se agregó al ticket.
      // Funciona con el cursor en el buscador (si está vacío) o fuera de cualquier campo, y sin ventanas abiertas.
      if (e.key === '+' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const enBuscadorVacio = document.activeElement === inputBusquedaRef.current && !inputBusquedaRef.current?.value
        const ventanaAbierta = !!document.querySelector('[role="dialog"][data-state="open"]')
        if ((!enCampoTexto || enBuscadorVacio) && !ventanaAbierta) {
          const carrito = ticketActivo.carrito
          const objetivo = carrito.find((it) => it.idCarrito === ultimoAgregadoRef.current) || carrito[carrito.length - 1]
          if (objetivo) {
            e.preventDefault()
            actualizarTicketActivo({
              carrito: carrito.map((it) => it.idCarrito === objetivo.idCarrito ? { ...it, cantidad: it.cantidad + 1 } : it),
            })
            ultimoAgregadoRef.current = objetivo.idCarrito
          }
          return
        }
      }

      // «−» (también el − del teclado numérico): quita 1 al último producto que se agregó. Si era la última unidad, pide confirmar.
      if (e.key === '-' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const enBuscadorVacio = document.activeElement === inputBusquedaRef.current && !inputBusquedaRef.current?.value
        const ventanaAbierta = !!document.querySelector('[role="dialog"][data-state="open"]')
        if ((!enCampoTexto || enBuscadorVacio) && !ventanaAbierta) {
          const carrito = ticketActivo.carrito
          const objetivo = carrito.find((it) => it.idCarrito === ultimoAgregadoRef.current) || carrito[carrito.length - 1]
          if (objetivo) {
            e.preventDefault()
            cambiarCantidad(objetivo.idCarrito, -1)
          }
          return
        }
      }

      // "/" enfoca el buscador, solo si no estás ya escribiendo en otro campo
      if (e.key === '/' && !enCampoTexto) {
        e.preventDefault()
        inputBusquedaRef.current?.focus()
        return
      }

      // Lector de códigos SIEMPRE disponible: si no estás escribiendo en ningún campo
      // y no hay ninguna ventana abierta, cualquier letra o número que llegue
      // (el lector escribe muy rápido) se manda al buscador, sin tener que hacer clic.
      const hayVentanaAbierta = !!document.querySelector('[role="dialog"][data-state="open"]')
      const tipoActivo = document.activeElement?.tagName
      const enSelect = tipoActivo === 'SELECT' || document.activeElement?.isContentEditable
      if (
        !enCampoTexto && !enSelect && !hayVentanaAbierta &&
        !e.ctrlKey && !e.metaKey && !e.altKey &&
        e.key.length === 1 && e.key !== ' '
      ) {
        inputBusquedaRef.current?.focus() // la letra que se está pulsando cae ya dentro del buscador
      }
    }
    window.addEventListener('keydown', manejarTeclado)
    return () => window.removeEventListener('keydown', manejarTeclado)
  }, [tickets, ticketActivoId, siguienteId, ticketActivo])

  // Guarda el carrito automáticamente cada vez que cambia, para que no se
  // pierda al cambiar de pestaña o recargar la página.
  useEffect(() => {
    guardarTicketsEnStorage(tickets)
  }, [tickets])

  function actualizarTicketActivo(cambios) {
    setTickets(tickets.map((t) => (t.id === ticketActivoId ? { ...t, ...cambios } : t)))
  }

  function crearTicket() {
    const nuevo = ticketVacio(siguienteId)
    setTickets([...tickets, nuevo])
    setTicketActivoId(siguienteId)
    setSiguienteId(siguienteId + 1)
  }

  async function cerrarTicket(id) {
    const ticket = tickets.find((t) => t.id === id)
    if (ticket && ticket.carrito.length > 0) {
      const confirmar = await confirmarAccion({ titulo: '¿Cerrar esta caja?', mensaje: 'Tiene productos sin cobrar. Se perderán si la cierras.', peligro: true, textoConfirmar: 'Cerrar caja' })
      if (!confirmar) return
    }
    cerrarTicketSilencioso(id)
  }

  function cerrarTicketSilencioso(id) {
    setTickets((actuales) => {
      if (actuales.length === 1) return [ticketVacio(id)]
      const restantes = actuales.filter((t) => t.id !== id)
      if (ticketActivoId === id) setTicketActivoId(restantes[0].id)
      return restantes
    })
  }

  // Busca un combo/paquete por SU PROPIO código de barras (distinto al
  // del producto individual) en todos los combos ya cargados.
  function buscarComboPorCodigo(codigo) {
    for (const productoId in combosPorProducto) {
      const combo = (combosPorProducto[productoId] || []).find((c) => c.codigo_barras === codigo)
      if (combo) {
        const producto = productos.find((p) => p.id === productoId)
        if (producto) return { producto, combo }
      }
    }
    return null
  }

  // El Enter que manda el escáner al terminar de leer no debe elegir solo "Individual" en la ventana de presentación:
  // los clics (o Enter) en los primeros instantes después de abrirla se ignoran.
  const presentacionAbiertaEn = useRef(0)
  const presentacionRecienAbierta = () => Date.now() - presentacionAbiertaEn.current < 700

  function agregarAlCarrito(producto, cantidad = 1) {
    const combosDelProducto = combosPorProducto[producto.id]
    if (combosDelProducto && combosDelProducto.length > 0) {
      setCantidadPendiente(cantidad)
      presentacionAbiertaEn.current = Date.now()
      setProductoConCombos(producto)
      return
    }
    agregarUnidadIndividual(producto, cantidad)
  }

  function agregarUnidadIndividual(producto, cantidad = 1) {
    const existe = ticketActivo.carrito.find((item) => item.producto_id === producto.id && !item.comboId)
    const idNuevo = idUnico()
    ultimoAgregadoRef.current = existe ? existe.idCarrito : idNuevo
    const nuevoCarrito = existe
      ? [
          ...ticketActivo.carrito.filter((item) => item !== existe),
          { ...existe, cantidad: existe.cantidad + cantidad }, // el que acabas de tocar pasa a ser el mas reciente (sale arriba)
        ]
      : [...ticketActivo.carrito, {
          idCarrito: idNuevo,
          producto_id: producto.id,
          nombre: producto.nombre,
          precio_unitario: producto.precio_venta,
          cantidad,
        }]
    actualizarTicketActivo({ carrito: nuevoCarrito })
  }

  function agregarCombo(producto, combo, cantidad = 1) {
    const existe = ticketActivo.carrito.find((item) => item.comboId === combo.id)
    const idNuevo = idUnico()
    ultimoAgregadoRef.current = existe ? existe.idCarrito : idNuevo
    const nuevoCarrito = existe
      ? [
          ...ticketActivo.carrito.filter((item) => item !== existe),
          { ...existe, cantidad: existe.cantidad + cantidad },
        ]
      : [...ticketActivo.carrito, {
          idCarrito: idNuevo,
          producto_id: producto.id,
          nombre: `${producto.nombre} — ${combo.nombre}`,
          precio_unitario: Number(combo.precio),
          cantidad,
          comboId: combo.id,
          comboCantidadBase: combo.cantidad_base,
        }]
    actualizarTicketActivo({ carrito: nuevoCarrito })
    setProductoConCombos(null)
  }

  // --- Lista de productos de la pantalla de ventas ---
  function cantidadFila(id) {
    return cantidadesFila[id] || 1
  }

  function cambiarCantidadFila(id, valor) {
    const n = Math.max(1, Math.min(999, parseInt(valor, 10) || 1))
    setCantidadesFila((c) => ({ ...c, [id]: n }))
  }

  function agregarDesdeLista(producto) {
    const cantidad = cantidadFila(producto.id)
    agregarAlCarrito(producto, cantidad)
    setCantidadesFila((c) => ({ ...c, [producto.id]: 1 }))
    inputBusquedaRef.current?.focus()
  }

  function agregarProductoComun(nombre, cantidad, precio) {
    const idNuevo = idUnico()
    ultimoAgregadoRef.current = idNuevo
    const nuevoCarrito = [...ticketActivo.carrito, {
      idCarrito: idNuevo,
      producto_id: null,
      nombre,
      precio_unitario: precio,
      cantidad,
      esComun: true,
    }]
    actualizarTicketActivo({ carrito: nuevoCarrito })
  }

  function agregarVariosAlCarrito(seleccion) {
    let carritoActualizado = [...ticketActivo.carrito]
    seleccion.forEach(({ producto, cantidad }) => {
      const existe = carritoActualizado.find((item) => item.producto_id === producto.id)
      if (existe) {
        carritoActualizado = carritoActualizado.map((item) =>
          item.producto_id === producto.id ? { ...item, cantidad: item.cantidad + cantidad } : item
        )
      } else {
        carritoActualizado.push({
          idCarrito: idUnico(),
          producto_id: producto.id,
          nombre: producto.nombre,
          precio_unitario: producto.precio_venta,
          cantidad,
        })
      }
    })
    actualizarTicketActivo({ carrito: carritoActualizado })
    toast.success(`${seleccion.length} producto(s) agregado(s) al ticket`)
  }

  // Suma o resta unidades. Si al restar se quita el producto del ticket (era la ultima unidad), pide confirmacion.
  async function cambiarCantidad(idCarrito, delta) {
    const actual = ticketActivo.carrito.find((item) => item.idCarrito === idCarrito)
    if (!actual) return
    if (actual.cantidad + delta <= 0) {
      const ok = await confirmarAccion({
        titulo: '¿Quitar del ticket?',
        mensaje: `Es la última unidad de «${actual.nombre}». Se quita del ticket.`,
        peligro: true,
        textoConfirmar: 'Quitar',
      })
      if (!ok) return
    }
    const idTicket = ticketActivoId
    setTickets((previos) => previos.map((t) => t.id !== idTicket ? t : {
      ...t,
      carrito: t.carrito
        .map((item) => (item.idCarrito === idCarrito ? { ...item, cantidad: item.cantidad + delta } : item))
        .filter((item) => item.cantidad > 0),
    }))
  }

  // Escribir la cantidad directamente (por ejemplo 12). Un campo vacío mientras se escribe no cambia nada.
  function fijarCantidad(idCarrito, valor) {
    const n = parseInt(valor, 10)
    if (!Number.isFinite(n) || n < 1) return
    const cantidad = Math.min(n, 9999)
    actualizarTicketActivo({
      carrito: ticketActivo.carrito.map((item) => (item.idCarrito === idCarrito ? { ...item, cantidad } : item)),
    })
  }

  function quitarDelCarrito(idCarrito) {
    actualizarTicketActivo({ carrito: ticketActivo.carrito.filter((item) => item.idCarrito !== idCarrito) })
  }

  function abrirEditarPrecio(item) {
    setItemPrecioEditar(item)
    setNuevoPrecioInput(item.precio_unitario.toFixed(2))
    setTambienActualizarProducto(false)
  }

  async function confirmarNuevoPrecio() {
    const nuevoPrecio = parseFloat(nuevoPrecioInput)
    if (!nuevoPrecio || nuevoPrecio < 0) {
      toast.error('Ingresa un precio válido')
      return
    }

    actualizarTicketActivo({
      carrito: ticketActivo.carrito.map((item) =>
        item.idCarrito === itemPrecioEditar.idCarrito ? { ...item, precio_unitario: nuevoPrecio } : item
      ),
    })

    if (tambienActualizarProducto && itemPrecioEditar.producto_id) {
      const { error } = await supabase
        .from('productos')
        .update({ precio_venta: nuevoPrecio })
        .eq('id', itemPrecioEditar.producto_id)

      if (error) {
        toast.error('El precio de esta venta se cambió, pero no se pudo actualizar el producto', { description: error.message })
      } else {
        toast.success('Precio actualizado — en esta venta y en el producto')
        cargarProductos(true)
      }
    } else {
      toast.success('Precio actualizado para esta venta')
    }

    setItemPrecioEditar(null)
  }

  async function vaciarTicket() {
    if (ticketActivo.carrito.length === 0) return
    const confirmar = await confirmarAccion({ titulo: '¿Vaciar el ticket?', mensaje: 'Se quitan todos los productos de este ticket. No afecta al inventario.', peligro: true, textoConfirmar: 'Vaciar ticket' })
    if (!confirmar) return
    actualizarTicketActivo({ carrito: [] })
  }

  const subtotal = ticketActivo.carrito.reduce((sum, item) => sum + item.cantidad * item.precio_unitario, 0)

  const clientesFiltrados = (busquedaCliente.trim()
    ? clientes.filter((c) => coincide(busquedaCliente, c.nombre, c.telefono))
    : clientes
  ).slice(0, 8)

  function imprimirRecibo(venta) {
    const filasItems = venta.items.map((i) => `
      <tr>
        <td style="padding:2px 0;">${i.nombre} x${i.cantidad}</td>
        <td style="padding:2px 0; text-align:right;">Q${(i.cantidad * i.precio_unitario).toFixed(2)}</td>
      </tr>
    `).join('')

    const ventana = window.open('', '_blank', 'width=380,height=650')
    if (!ventana) {
      toast.error('El navegador bloqueó la ventana de impresión', { description: 'Permite ventanas emergentes para este sitio' })
      return
    }

    ventana.document.write(`
      <html>
        <head>
          <title>Recibo</title>
          <style>
            body { font-family: 'Courier New', monospace; font-size: 12px; width: 280px; margin: 0 auto; padding: 16px 8px; color: #111; }
            h2 { text-align: center; margin: 0 0 2px; font-size: 15px; letter-spacing: 0.5px; }
            p { margin: 2px 0; }
            .center { text-align: center; }
            table { width: 100%; border-collapse: collapse; margin-top: 10px; }
            hr { border: none; border-top: 1px dashed #999; margin: 8px 0; }
            .total { font-weight: bold; font-size: 14px; border-top: 1px dashed #111; margin-top: 8px; padding-top: 6px; display: flex; justify-content: space-between; }
            .footer { margin-top: 14px; }
          </style>
        </head>
        <body>
          <h2>TIENDA SHADDAI</h2>
          <p class="center">${venta.fecha.toLocaleDateString('es-GT', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
          <p class="center">${venta.fecha.toLocaleTimeString('es-GT', { hour: '2-digit', minute: '2-digit' })}</p>
          <hr/>
          <table>${filasItems}</table>
          <div class="total"><span>TOTAL</span><span>Q${venta.total.toFixed(2)}</span></div>
          <p class="center" style="margin-top:8px;">
            ${venta.tipoPago === 'contado' ? 'Pagado al contado' : `Crédito — ${venta.clienteNombre || ''}`}
          </p>
          <p class="center footer">¡Gracias por su compra!</p>
        </body>
      </html>
    `)
    ventana.document.close()
    ventana.focus()
    setTimeout(() => ventana.print(), 250)
  }

  function enviarReciboWhatsApp(venta, telefono) {
    const numeroLimpio = (telefono || '').replace(/[^0-9]/g, '')
    if (!numeroLimpio) {
      toast.error('Ingresa un número de teléfono')
      return
    }
    const numeroFinal = numeroLimpio.startsWith('502') ? numeroLimpio : '502' + numeroLimpio

    const lineasItems = venta.items
      .map((i) => `${i.nombre} x${i.cantidad} — Q${(i.cantidad * i.precio_unitario).toFixed(2)}`)
      .join('\n')

    const texto =
      `*Tienda Shaddai*\n` +
      `${venta.fecha.toLocaleDateString('es-GT', { day: 'numeric', month: 'long', year: 'numeric' })}, ` +
      `${venta.fecha.toLocaleTimeString('es-GT', { hour: '2-digit', minute: '2-digit' })}\n\n` +
      `${lineasItems}\n\n` +
      `*Total: Q${venta.total.toFixed(2)}*\n` +
      `${venta.tipoPago === 'contado' ? 'Pagado al contado' : 'Crédito'}\n\n` +
      `¡Gracias por su compra!`

    window.open(`https://wa.me/${numeroFinal}?text=${encodeURIComponent(texto)}`, '_blank')
  }

  function cerrarVentaCompletada() {
    setVentaCompletada(null)
    setTelefonoRecibo('')
    inputBusquedaRef.current?.focus()
  }

  async function confirmarVenta() {
    if (ticketActivo.carrito.length === 0) {
      toast.error('Agrega al menos un producto')
      return
    }
    if (ticketActivo.tipoPago === 'credito' && !ticketActivo.clienteId) {
      toast.error('Selecciona un cliente para venta a crédito')
      return
    }

    setGuardando(true)

    const { data: venta, error: errorVenta } = await supabase
      .from('ventas')
      .insert({
        cliente_id: ticketActivo.tipoPago === 'credito' ? ticketActivo.clienteId : null,
        tipo_pago: ticketActivo.tipoPago,
        total: subtotal,
      })
      .select()
      .single()

    if (errorVenta) {
      toast.error('Error al registrar la venta', { description: errorVenta.message })
      setGuardando(false)
      return
    }

    const detalles = ticketActivo.carrito.map((item) => {
      // Si es un combo, la cantidad real a descontar de inventario es
      // (cantidad de combos comprados) x (unidades base que representa el combo),
      // y el precio unitario se ajusta para que el total siga cuadrando con el
      // precio del combo — así el stock y los reportes quedan correctos.
      if (item.comboId) {
        const cantidadReal = item.cantidad * item.comboCantidadBase
        return {
          venta_id: venta.id,
          producto_id: item.producto_id,
          nombre_libre: null,
          cantidad: cantidadReal,
          precio_unitario: (item.precio_unitario * item.cantidad) / cantidadReal,
        }
      }
      return {
        venta_id: venta.id,
        producto_id: item.producto_id || null,
        nombre_libre: item.producto_id ? null : item.nombre,
        cantidad: item.cantidad,
        precio_unitario: item.precio_unitario,
      }
    })

    const { error: errorDetalle } = await supabase.from('detalle_ventas').insert(detalles)
    if (errorDetalle) {
      toast.error('Error al guardar el detalle', { description: errorDetalle.message })
      setGuardando(false)
      return
    }

    if (ticketActivo.tipoPago === 'contado') {
      const { error: errorCaja } = await supabase.from('caja_movimientos').insert({
        tipo: 'ingreso', monto: subtotal, descripcion: 'Venta al contado', venta_id: venta.id,
      })
      if (errorCaja) {
        toast.error('Se guardó, pero NO se registró en caja', { description: errorCaja.message + ' — avisa para corregirlo.', duration: 15000 })
      }
    }

    notificarVenta('Venta registrada', {
      description: `Q${subtotal.toFixed(2)} · ${ticketActivo.tipoPago === 'contado' ? 'Contado' : 'Crédito'}`,
    })

    const clienteVenta = ticketActivo.tipoPago === 'credito' ? clientes.find((c) => c.id === ticketActivo.clienteId) : null
    if (RECIBO_AL_VENDER) {
      setVentaCompletada({
        items: ticketActivo.carrito,
        total: subtotal,
        tipoPago: ticketActivo.tipoPago,
        clienteNombre: clienteVenta?.nombre || null,
        clienteTelefono: clienteVenta?.telefono || null,
        fecha: new Date(),
      })
    }

    cerrarTicketSilencioso(ticketActivo.id)
    cargarProductos(true)
    setGuardando(false)
    setModalConfirmarVenta(false)
    setTimeout(() => inputBusquedaRef.current?.focus(), 150) // listo para escanear el siguiente cliente
  }

  function imprimirRecibo() {
    window.print()
  }

  function enviarReciboWhatsApp() {
    if (!ventaCompletada?.clienteTelefono) return

    const lineas = ventaCompletada.items.map(
      (item) => `${item.cantidad}x ${item.nombre} — Q${(item.cantidad * item.precio_unitario).toFixed(2)}`
    )
    const texto =
      `*Tienda Shaddai*\n` +
      `${ventaCompletada.fecha.toLocaleDateString('es-GT', { day: 'numeric', month: 'long', year: 'numeric' })} · ${ventaCompletada.fecha.toLocaleTimeString('es-GT', { hour: '2-digit', minute: '2-digit' })}\n\n` +
      lineas.join('\n') +
      `\n\n*Total: Q${ventaCompletada.total.toFixed(2)}*\n` +
      `Pago: ${ventaCompletada.tipoPago === 'contado' ? 'Contado' : 'Crédito'}\n\n` +
      `¡Gracias por tu compra!`

    const telefonoLimpio = ventaCompletada.clienteTelefono.replace(/[^0-9]/g, '')
    const numeroFinal = telefonoLimpio.startsWith('502') ? telefonoLimpio : '502' + telefonoLimpio
    window.open(`https://wa.me/${numeroFinal}?text=${encodeURIComponent(texto)}`, '_blank')
  }

  // ===== ESCANEAR / CREAR PRODUCTO DE INVENTARIO =====
  function abrirModalEscaneo() {
    setCodigoEscaneado('')
    setImagenApi(null)
    setMostrarFormNuevo(false)
    setFormNuevo(formNuevoVacio())
    setModalEscaneo(true)
  }

  function cerrarModalEscaneo(abierto) {
    if (!abierto) {
      setModalEscaneo(false)
      setMostrarFormNuevo(false)
    }
  }

  async function buscarCodigo(codigoParam) {
    if (buscandoApi) return
    const codigo = (codigoParam ?? codigoEscaneado).trim()
    if (!codigo) {
      toast.error('Escribe o escanea un código de barras')
      return
    }

    const existente = productos.find((p) => p.codigo_barras === codigo)
    if (existente) {
      agregarAlCarrito(existente)
      toast.success('Ya lo tenías registrado — agregado al ticket', { description: existente.nombre })
      setModalEscaneo(false)
      setBusqueda('')
      return
    }

    const comboEncontrado = buscarComboPorCodigo(codigo)
    if (comboEncontrado) {
      agregarCombo(comboEncontrado.producto, comboEncontrado.combo)
      toast.success('Ya lo tenías registrado — agregado al ticket', {
        description: `${comboEncontrado.producto.nombre} — ${comboEncontrado.combo.nombre}`,
      })
      setModalEscaneo(false)
      setBusqueda('')
      return
    }

    // ¿Está en el conteo (borrador del Excel)? Si ya tiene nombre y precio de venta, se pasa a inventario de una vez
    const enConteo = await buscarEnConteoAbierto({ codigo })
    const listo = enConteo.find((i) => Number(i.precio_venta) > 0)
    if (listo) {
      setModalEscaneo(false)
      await pasarDelConteo(listo)
      return
    }
    if (enConteo.length > 0) {
      toast.info('Está en el conteo, pero sin precio de venta', { description: `${enConteo[0].nombre} — ponle el precio en el conteo o créalo aquí.`, duration: 8000 })
    }

    setCodigoEscaneado(codigo)
    setModalEscaneo(true)
    setBuscandoApi(true)
    setImagenApi(null)
    const resultado = await buscarProductoOFF(codigo)

    if (resultado.encontrado) {
      setFormNuevo({ ...formNuevoVacio(), nombre: resultado.nombre })
      setImagenApi(resultado.imagen)
      toast.success('Producto encontrado en la base de datos')
    } else {
      setFormNuevo(formNuevoVacio())
      setImagenApi(null)
      toast.info(
        resultado.error ? 'No se pudo consultar la base de datos' : 'No se encontró en la base de datos',
        { description: 'Completa los datos manualmente' }
      )
    }
    setBuscandoApi(false)
    setMostrarFormNuevo(true)
  }

  async function manejarEnterBusqueda() {
    const texto = busqueda.trim()
    if (!texto) return

    if (texto.toLowerCase() === 'nocodigo2026') {
      setModalSinCodigo(true)
      setBusqueda('')
      return
    }

    const existentePorCodigo = productos.find((p) => p.codigo_barras === texto)
    if (existentePorCodigo) {
      agregarAlCarrito(existentePorCodigo)
      toast.success('Agregado al ticket', { description: existentePorCodigo.nombre })
      setBusqueda('')
      return
    }

    const comboEncontrado = buscarComboPorCodigo(texto)
    if (comboEncontrado) {
      agregarCombo(comboEncontrado.producto, comboEncontrado.combo)
      toast.success('Agregado al ticket', {
        description: `${comboEncontrado.producto.nombre} — ${comboEncontrado.combo.nombre}`,
      })
      setBusqueda('')
      return
    }

    const coincidenciasPorNombre = productos.filter((p) => coincide(texto, p.nombre, p.categorias?.nombre))
    if (coincidenciasPorNombre.length === 1) {
      agregarAlCarrito(coincidenciasPorNombre[0])
      toast.success('Agregado al ticket', { description: coincidenciasPorNombre[0].nombre })
      setBusqueda('')
      return
    }
    // Productos comunes destacados (sin código): si es lo único que coincide, Enter lo agrega
    const comunesQueCoinciden = favoritos.filter((f) => !f.producto_id && f.nombre && coincide(texto, f.nombre))
    if (coincidenciasPorNombre.length === 0 && comunesQueCoinciden.length === 1) {
      const c = comunesQueCoinciden[0]
      agregarProductoComun(c.nombre, 1, Number(c.precio) || 0)
      toast.success('Agregado al ticket', { description: c.nombre })
      setBusqueda('')
      return
    }
    if (coincidenciasPorNombre.length > 1) return // varios resultados: los eliges con clic de la lista

    const delConteo = sugerenciasConteoVisibles
    if (delConteo.length === 1 && Number(delConteo[0].precio_venta) > 0) {
      await pasarDelConteo(delConteo[0])
      return
    }

    await buscarCodigo(texto)
  }

  async function guardarProductoNuevoYVender(e) {
    e.preventDefault()
    if (!formNuevo.nombre.trim()) {
      toast.error('El nombre es obligatorio')
      return
    }
    setGuardandoNuevo(true)

    const payload = {
      nombre: formNuevo.nombre,
      codigo_barras: codigoEscaneado.trim(),
      precio_compra: parseFloat(formNuevo.precio_compra) || 0,
      precio_venta: parseFloat(formNuevo.precio_venta) || 0,
      stock: parseInt(formNuevo.stock) || 0,
      stock_minimo: parseInt(formNuevo.stock_minimo) || 5,
      imagen_url: imagenApi || null,
    }

    const { data: nuevoProducto, error } = await supabase.from('productos').insert(payload).select().single()

    if (error) {
      toast.error('Error al crear el producto', { description: error.message })
      setGuardandoNuevo(false)
      return
    }

    toast.success('Producto creado y agregado al ticket', { description: nuevoProducto.nombre })
    await cargarProductos(true)
    agregarAlCarrito(nuevoProducto)
    setModalEscaneo(false)
    setMostrarFormNuevo(false)
    setGuardandoNuevo(false)
    setBusqueda('')
  }

  // ===== DESTACADOS =====
  const favoritoDeProducto = (productoId) => favoritos.find((f) => f.producto_id === productoId)

  async function alternarDestacado(producto) {
    if (!favoritosListos) {
      toast.error('Falta activar los destacados', { description: 'Corre el archivo 5-favoritos-ventas.sql en Supabase (SQL Editor).' })
      return
    }
    const existente = favoritoDeProducto(producto.id)
    if (existente) {
      const { error } = await supabase.from('ventas_favoritos').delete().eq('id', existente.id)
      if (error) return toast.error('No se pudo quitar', { description: error.message })
      setFavoritos((f) => f.filter((x) => x.id !== existente.id))
      toast.success('Quitado de destacados', { description: producto.nombre })
    } else {
      const { data, error } = await supabase.from('ventas_favoritos').insert({ producto_id: producto.id }).select().single()
      if (error) return toast.error('No se pudo destacar', { description: error.message })
      setFavoritos((f) => [...f, data])
      toast.success('Destacado', { description: producto.nombre })
    }
  }

  async function guardarComunComoDestacado(nombre, precio) {
    if (!favoritosListos) {
      toast.error('Falta activar los destacados', { description: 'Corre el archivo 5-favoritos-ventas.sql en Supabase (SQL Editor).' })
      return
    }
    const { data, error } = await supabase.from('ventas_favoritos').insert({ nombre, precio }).select().single()
    if (error) return toast.error('No se pudo destacar', { description: error.message })
    setFavoritos((f) => [...f, data])
  }

  async function quitarDestacado(fav) {
    const { error } = await supabase.from('ventas_favoritos').delete().eq('id', fav.id)
    if (error) return toast.error('No se pudo quitar', { description: error.message })
    setFavoritos((f) => f.filter((x) => x.id !== fav.id))
  }

  function agregarDestacado(item) {
    if (item.producto) agregarAlCarrito(item.producto, 1)
    else agregarProductoComun(item.nombre, 1, Number(item.precio) || 0)
    inputBusquedaRef.current?.focus()
  }

  // Recarga: agrega el paquete como producto común y muestra el código que se marca en el teléfono
  function agregarRecarga(p) {
    const compania = p.compania === 'tigo' ? 'Tigo' : 'Claro'
    const detalle = [p.nombre, p.vigencia].filter(Boolean).join(' · ')
    agregarProductoComun(`Recarga ${compania} · ${detalle}`, 1, Number(p.precio) || 0)
    setRecargaAbierta(false)
    toast.success('Recarga agregada al ticket', { description: `${compania} · ${detalle} — ${p.codigo || ''}`, duration: 8000 })
    inputBusquedaRef.current?.focus()
  }

  // ===== PRODUCTO COMÚN =====
  function abrirModalComun() {
    setFormComun(formComunVacio())
    setGuardarComoDestacado(false)
    setModalComun(true)
  }

  function ajustarCantidadComun(delta) {
    setFormComun((f) => ({ ...f, cantidad: String(Math.max(1, (parseInt(f.cantidad) || 1) + delta)) }))
  }

  function confirmarProductoComun(e) {
    e.preventDefault()
    if (!formComun.nombre.trim()) {
      toast.error('Escribe el nombre del producto')
      return
    }
    const cantidad = parseInt(formComun.cantidad) || 1
    const precio = parseFloat(formComun.precio) || 0
    if (precio <= 0) {
      toast.error('Ingresa un precio válido')
      return
    }

    agregarProductoComun(formComun.nombre, cantidad, precio)
    toast.success('Agregado al ticket', { description: formComun.nombre })
    if (guardarComoDestacado) guardarComunComoDestacado(formComun.nombre.trim(), precio)
    setModalComun(false)
    setTimeout(() => inputBusquedaRef.current?.focus(), 150)
  }

  useEffect(() => {
    setFilasVisibles(15)
  }, [busqueda])

  // La búsqueda usa una copia "diferida" del texto: así escribir nunca se traba aunque haya miles de productos.
  const busquedaDiferida = useDeferredValue(busqueda)

  // Si lo que escribes no está en el inventario, también se busca en el conteo (el borrador del Excel)
  useEffect(() => {
    const texto = busquedaDiferida.trim()
    if (texto.length < 2) return
    let vigente = true
    const espera = setTimeout(() => {
      buscarEnConteoAbierto({ texto }).then((filas) => { if (vigente) setSugerenciasConteo(filas) })
    }, 350)
    return () => { vigente = false; clearTimeout(espera) }
  }, [busquedaDiferida])

  // Pasa una fila del conteo al inventario (solo datos: el stock no se toca) y la agrega al ticket
  async function pasarDelConteo(item) {
    if (!(Number(item.precio_venta) > 0)) {
      toast.error('Le falta el precio de venta', { description: `Ponlo en el conteo (${item.nombre}) y vuelve a intentar.` })
      return false
    }
    setPasandoConteoId(item.id)
    const r = await enviarItemConteo(item, { soloDatos: true })
    if (r.estado === 'conflicto') {
      setPasandoConteoId(null)
      toast.warning('Mismo código, nombre distinto', { description: r.mensaje, duration: 15000 })
      return false
    }
    if (r.estado === 'error' || !r.productoId) {
      setPasandoConteoId(null)
      toast.error('No se pudo pasar al inventario', { description: r.mensaje || 'Revisa tus permisos de Inventario.' })
      return false
    }
    const { data: prod } = await supabase.from('productos').select('*, categorias(nombre, icono, color)').eq('id', r.productoId).single()
    await cargarProductos(true)
    setPasandoConteoId(null)
    setSugerenciasConteo((l) => l.filter((x) => x.id !== item.id))
    if (prod) agregarAlCarrito(prod)
    toast.success('Pasado del conteo al inventario y agregado al ticket', { description: item.nombre })
    if (r.aviso) toast.warning('Revisa esto', { description: r.aviso, duration: 15000 })
    setBusqueda('')
    return true
  }
  const palabrasBusqueda = palabras(busquedaDiferida)

  const productosFiltrados = productos.filter((p) => {
    const coincideTexto = coincide(palabrasBusqueda, p.nombre, p.codigo_barras, p.categorias?.nombre)
    return coincideTexto
  })

  // Lista de la computadora: contiene TODOS los productos, ordenados por lo más vendido HOY
  // (los que no se han vendido hoy quedan por orden alfabético). Al abrir se muestran los 15 primeros y «Ver más» agrega de 15 en 15.
  const hayFiltro = busqueda.trim() !== ''
  const LOTE_FILAS = 15
  const productosOrdenados = [...productosFiltrados].sort((a, b) => {
    if (palabrasBusqueda.length > 0) {
      const dp = puntaje(palabrasBusqueda, b.nombre, b.codigo_barras) - puntaje(palabrasBusqueda, a.nombre, a.codigo_barras)
      if (dp !== 0) return dp
    }
    const dv = (ventasPorProducto[b.id] || 0) - (ventasPorProducto[a.id] || 0)
    if (dv !== 0) return dv
    return a.nombre.localeCompare(b.nombre)
  })
  const productosLista = productosOrdenados.slice(0, filasVisibles)

  // Filas del conteo que coinciden con la búsqueda y todavía no existen en el inventario
  const sugerenciasConteoVisibles = busqueda.trim().length < 2 ? [] : sugerenciasConteo.filter((it) =>
    !productos.some((p) => (it.codigo_barras && p.codigo_barras === it.codigo_barras) || normalizarNombre(p.nombre) === normalizarNombre(it.nombre))
  )

  // Tarjetas destacadas: productos con código (se leen en vivo del inventario) y comunes (nombre + precio guardados)
  const destacados = favoritos
    .map((f) => ({ fav: f, producto: f.producto_id ? productos.find((p) => p.id === f.producto_id) : null }))
    .filter((d) => d.producto || (!d.fav.producto_id && d.fav.nombre))

  // Al buscar, las tarjetas destacadas (incluidos los productos comunes) también se filtran con lo que escribes
  const textoDestacados = busquedaDiferida.trim()
  const destacadosVisibles = textoDestacados
    ? destacados.filter(({ fav, producto }) => coincide(textoDestacados, producto ? producto.nombre : fav.nombre, producto?.categorias?.nombre))
    : destacados
  const mostrarRecarga = !textoDestacados || coincide(textoDestacados, 'recarga claro tigo paquetes')

  // Unidades de cada producto que ya están en el ticket de la caja activa
  const enTicketPorProducto = {}
  ticketActivo.carrito.forEach((item) => {
    if (!item.producto_id) return
    enTicketPorProducto[item.producto_id] =
      (enTicketPorProducto[item.producto_id] || 0) + item.cantidad * (item.comboCantidadBase || 1)
  })

  return (
    <div className="w-full grid grid-cols-1 lg:grid-cols-3 gap-3 lg:gap-5">
      {/* PRODUCTOS */}
      <div className="lg:col-span-2">
        <div className="flex items-center justify-between gap-3 mb-2.5 md:mb-4 flex-wrap">
          <h1 className="titulo-pagina max-md:hidden">Ventas</h1>
          <div className="grid grid-cols-2 gap-2 w-full md:w-auto md:flex">
            <Button onClick={() => setModalSinCodigo(true)} variant="outline" title="Ver la lista de productos sin código de barras">
              <ListChecks size={16} /> Sin código
            </Button>
            <Button onClick={abrirModalComun} title="Ctrl+P">
              <PackagePlus size={16} /> Producto común
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 mb-2.5 md:mb-3">
          <div className="relative flex-1 min-w-[260px]">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-500" />
            <Input
              ref={inputBusquedaRef}
              data-buscar placeholder="Buscar o escanear código... ( / )"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && manejarEnterBusqueda()}
              className="pl-9"
            />
          </div>
          {esMovil && (
            <Button onClick={() => setModalCamara(true)} className="shrink-0 !px-3.5" aria-label="Escanear con la cámara" title="Escanear con cámara">
              <Camera size={20} />
            </Button>
          )}
        </div>

        {/* DESTACADOS — tarjetas de acceso rápido (se marcan con la estrella de la lista) */}
        {(mostrarRecarga || destacadosVisibles.length > 0) && (
          <div className="mb-1 md:mb-4">
            <div className="grid grid-cols-2 gap-2  md:flex md:gap-3 md:overflow-x-auto pb-1.5 pt-2 md:snap-x [&>*:last-child:nth-child(odd)]:col-span-2">
              {/* Tarjeta fija: siempre primera, no se puede quitar */}
              {mostrarRecarga && (
              <button
                type="button"
                onClick={() => setRecargaAbierta(true)}
                className="md:shrink-0 w-full md:w-auto md:min-w-[9rem] md:snap-start text-left tarjeta !border-white p-2.5 md:px-3 md:py-2 flex items-center gap-2.5 transition hover:brightness-[1.03]"
                style={{ background: 'radial-gradient(120% 150% at 0% 0%, rgba(167,139,250,0.16), transparent 55%), radial-gradient(110% 130% at 100% 0%, rgba(253,186,116,0.15), transparent 55%), radial-gradient(130% 140% at 60% 120%, rgba(110,231,183,0.22), transparent 60%), rgba(255,255,255,0.66)' }}
              >
                <div className="w-9 h-9 md:w-8 md:h-8 rounded-full shrink-0 flex items-center justify-center bg-neutral-900 text-white">
                  <Smartphone size={18} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-neutral-900 leading-tight">Recarga</p>
                  <p className="text-xs text-neutral-600 mt-0.5 hidden">Claro · Tigo · paquetes</p>
                </div>
              </button>
              )}
              {destacadosVisibles.map(({ fav, producto }) => {
                const nombre = producto ? producto.nombre : fav.nombre
                const precio = producto ? Number(producto.precio_venta) : Number(fav.precio)
                const enTicket = producto ? (enTicketPorProducto[producto.id] || 0) : 0
                const sinStock = producto && producto.stock <= 0
                const detalle = producto?.categorias?.nombre || (producto ? '' : 'Producto común')
                return (
                  <div key={fav.id} className="relative md:shrink-0 w-full md:w-auto md:min-w-[10rem] md:max-w-[15rem] md:snap-start">
                    <button
                      type="button"
                      onClick={() => agregarDestacado({ producto, nombre: fav.nombre, precio: fav.precio })}
                      className={`w-full h-full text-left tarjeta p-2.5 md:px-3 md:py-2 flex items-center gap-2.5 transition-colors hover:bg-white/90 ${
                        enTicket > 0 ? '!border-neutral-900 !bg-white' : ''
                      }`}
                    >
                      <div
                        className="w-9 h-9 md:hidden rounded-full shrink-0 overflow-hidden flex items-center justify-center font-display text-lg font-bold text-neutral-900 bg-white/80"
                        style={producto?.imagen_url ? { backgroundColor: '#F5F5F5' } : undefined}
                      >
                        {producto?.imagen_url ? (
                          <img referrerPolicy="no-referrer" src={producto.imagen_url} alt={nombre} className="w-full h-full object-cover" />
                        ) : (
                          inicialDe(nombre)
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="nombre-sm text-neutral-900 line-clamp-2 md:line-clamp-1">{nombre}</p>
                        <p className="md:hidden cifra-fluida text-neutral-900 mt-0.5">Q{precio.toFixed(2)}</p>
                        <p className={`text-xs mt-0.5 ${enTicket > 0 || sinStock ? '' : 'hidden'}`}>
                          {sinStock ? (
                            <span className="font-display font-bold text-tertiary-500">{producto.stock}</span>
                          ) : enTicket > 0 ? (
                            <span className="font-semibold text-primary-700">×{enTicket} en el ticket</span>
                          ) : (
                            <span className="text-neutral-500">{detalle || (producto ? producto.stock : '')}</span>
                          )}
                        </p>
                      </div>
                      <span className="hidden md:block text-base font-bold text-neutral-900 shrink-0">Q{precio.toFixed(2)}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => (producto ? alternarDestacado(producto) : quitarDestacado(fav))}
                      title="Quitar de destacados"
                      aria-label="Quitar de destacados"
                      className="absolute -top-1.5 -right-1.5 w-6 h-6 rounded-full bg-white border border-neutral-200 shadow-card flex items-center justify-center hover:bg-neutral-100"
                    >
                      <Star size={13} className="fill-neutral-900 text-neutral-900" />
                    </button>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* DEL CONTEO (borrador del Excel): productos que aún no están en el inventario */}
        {sugerenciasConteoVisibles.length > 0 && (
          <div className="mb-4 rounded-card border border-warning-100 bg-warning-50 p-3">
            <p className="text-sm font-semibold text-neutral-900 mb-0.5">Está en el conteo, todavía no en el inventario</p>
            <p className="text-xs text-neutral-600 mb-2">Si tiene nombre y precio de venta, puedes pasarlo al inventario y agregarlo al ticket de una vez.</p>
            <div className="grid gap-1.5">
              {sugerenciasConteoVisibles.map((it) => {
                const conPrecio = Number(it.precio_venta) > 0
                return (
                  <div key={it.id} className="flex items-center gap-3 bg-white border border-neutral-200 rounded-control px-3 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="nombre-sm text-neutral-900 truncate">{it.nombre}</p>
                      <p className="text-xs text-neutral-500 truncate">{it.codigo_barras || 'Sin código'}</p>
                    </div>
                    {conPrecio ? (
                      <span className="text-base font-bold text-neutral-900 shrink-0">Q{Number(it.precio_venta).toFixed(2)}</span>
                    ) : (
                      <Badge variant="warning">Sin precio</Badge>
                    )}
                    <Button
                      size="sm"
                      variant={conPrecio ? 'confirm' : 'outline'}
                      disabled={!conPrecio || pasandoConteoId === it.id}
                      onClick={() => pasarDelConteo(it)}
                    >
                      {pasandoConteoId === it.id ? 'Pasando...' : 'Pasar y agregar'}
                    </Button>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* LISTA DE PRODUCTOS — computadora: la fila entera es el botón de agregar (un clic = 1 unidad; la cantidad se ajusta en el ticket) */}
        <div className="hidden md:block">
          <div className="tarjeta !rounded-[22px] overflow-hidden divide-y divide-neutral-200/60">
            {productosLista.length === 0 && (
              <p className="text-sm text-neutral-500 text-center py-10">No se encontraron productos</p>
            )}
            {productosLista.map((p) => {
              const sinStock = p.stock <= 0
              const stockBajo = !sinStock && p.stock <= (p.stock_minimo ?? 0)
              const tieneCombo = combosPorProducto[p.id]?.length > 0
              const enTicket = enTicketPorProducto[p.id] || 0
              const esFavorito = !!favoritoDeProducto(p.id)
              return (
                <div
                  key={p.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => agregarDesdeLista(p)}
                  onKeyDown={(e) => {
                    if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault()
                      agregarDesdeLista(p)
                    }
                  }}
                  className={`group flex items-center gap-3 px-3 py-2.5 cursor-pointer transition-colors hover:bg-white/80 active:bg-white focus-visible:bg-white outline-none ${enTicket > 0 ? 'bg-white/70' : ''}`}
                >
                  <div
                    className="w-11 h-11 rounded-[16px] shrink-0 overflow-hidden flex items-center justify-center text-sm font-bold text-white"
                    style={p.imagen_url ? { backgroundColor: '#F5F5F5' } : { backgroundColor: colorAvatar(p.id) }}
                  >
                    {p.imagen_url ? (
                      <img referrerPolicy="no-referrer" src={p.imagen_url} alt={p.nombre} className="w-full h-full object-cover" />
                    ) : (
                      inicialDe(p.nombre)
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <p className="nombre text-neutral-900 line-clamp-2">{p.nombre}</p>
                      {tieneCombo && (
                        <span className="text-[10px] font-bold bg-primary-100 text-primary-700 rounded px-1.5 py-0.5 shrink-0">Combo</span>
                      )}
                    </div>
                    <p className="texto-aux text-neutral-500 truncate">
                      {[p.categorias?.nombre, p.codigo_barras].filter(Boolean).join(' · ')}
                    </p>
                  </div>

                  {enTicket > 0 && (
                    <span className="shrink-0 text-xs font-bold text-white bg-neutral-900 rounded-full px-2 py-0.5">×{enTicket}</span>
                  )}

                  <p className="cifra-fluida text-neutral-900 text-right w-[5.5rem] shrink-0">Q{Number(p.precio_venta).toFixed(2)}</p>

                  <p
                    title="Existencias"
                    className={`w-10 shrink-0 text-right texto-aux tabular-nums ${
                      sinStock ? 'text-tertiary-500' : stockBajo ? 'text-warning-500' : 'text-neutral-400'
                    }`}
                  >
                    {p.stock}
                  </p>

                  {/* Acciones poco frecuentes: discretas, se ven completas al pasar el mouse */}
                  <div className="flex items-center shrink-0 transition-opacity [@media(hover:hover)]:opacity-40 group-hover:opacity-100 focus-within:opacity-100">
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); alternarDestacado(p) }}
                      title={esFavorito ? 'Quitar de destacados' : 'Destacar para acceso rápido'}
                      aria-label="Destacar"
                      className="w-8 h-8 rounded-full flex items-center justify-center text-neutral-500 hover:bg-neutral-900/5 hover:text-neutral-900"
                    >
                      <Star size={16} className={esFavorito ? 'fill-neutral-900 text-neutral-900' : ''} />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); setProductoEditando({ producto: p, k: Date.now() }) }}
                      className="w-8 h-8 rounded-full flex items-center justify-center text-neutral-500 hover:bg-neutral-900/5 hover:text-neutral-900"
                      title="Editar producto"
                      aria-label={`Editar ${p.nombre}`}
                    >
                      <Pencil size={15} />
                    </button>
                  </div>

                  <span className="w-9 h-9 rounded-full bg-neutral-900 text-white flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform" aria-hidden="true">
                    <Plus size={18} strokeWidth={2.25} />
                  </span>
                </div>
              )
            })}
          </div>

          <div className="flex flex-col items-center gap-2 mt-3">
            <p className="text-xs text-neutral-500 text-center">
              Mostrando {productosLista.length} de {productosOrdenados.length}
              {hayFiltro ? ' resultado(s)' : ' productos, lo más vendido hoy primero'}.
            </p>
            {productosLista.length < productosOrdenados.length && (
              <button
                type="button"
                onClick={() => setFilasVisibles((n) => n + LOTE_FILAS)}
                className="h-9 px-4 rounded-control border border-neutral-300 bg-white hover:bg-neutral-50 text-sm font-semibold text-neutral-800"
              >
                Ver {Math.min(LOTE_FILAS, productosOrdenados.length - productosLista.length)} más
              </button>
            )}
          </div>
        </div>

        {/* VISTA DE LISTA — solo en celular, más rápida para agregar sin tanto scroll */}
        <div className={`md:hidden divide-y divide-neutral-100 tarjeta overflow-y-auto max-h-[42dvh] mb-2 ${hayFiltro ? '' : 'hidden'}`}>
          {productosFiltrados.length === 0 ? (
            <p className="text-sm text-neutral-500 text-center py-8">No se encontraron productos</p>
          ) : (
            productosFiltrados.map((p) => {
              const tieneCombo = combosPorProducto[p.id]?.length > 0
              const sinStock = p.stock <= 0
              return (
                <div key={p.id} className="flex items-center active:bg-neutral-50">
                <button
                  onClick={() => agregarAlCarrito(p)}
                  className="flex-1 min-w-0 flex items-center gap-3 pl-3.5 py-3 text-left"
                >
                  <div
                    className="w-12 h-12 rounded-[18px] shrink-0 overflow-hidden flex items-center justify-center text-sm font-bold text-white"
                    style={p.imagen_url ? undefined : { backgroundColor: colorAvatar(p.id) }}
                  >
                    {p.imagen_url ? (
                      <img referrerPolicy="no-referrer" src={p.imagen_url} alt={p.nombre} className="w-full h-full object-cover" />
                    ) : (
                      inicialDe(p.nombre)
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="nombre-sm text-neutral-900 truncate">{p.nombre}</p>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <span className={`cifra-fluida ${sinStock ? 'text-tertiary-500' : p.stock <= (p.stock_minimo ?? 0) ? 'text-warning-500' : 'text-success-500'}`}>
                        {p.stock}
                      </span>
                      {tieneCombo && (
                        <span className="text-[10px] font-bold bg-primary-100 text-primary-700 rounded-full px-1.5 py-0.5">
                          Combo
                        </span>
                      )}
                    </div>
                  </div>

                  <p className="cifra-fluida text-neutral-900 shrink-0">Q{Number(p.precio_venta).toFixed(2)}</p>
                </button>
                <button
                  type="button"
                  onClick={() => alternarDestacado(p)}
                  className="icon-btn ml-1"
                  aria-label="Destacar"
                >
                  <Star size={15} className={favoritoDeProducto(p.id) ? 'fill-neutral-900 text-neutral-900' : ''} />
                </button>
                <button
                  type="button"
                  onClick={() => setProductoEditando({ producto: p, k: Date.now() })}
                  className="icon-btn mx-2"
                  aria-label={`Editar ${p.nombre}`}
                >
                  <Pencil size={15} />
                </button>
                </div>
              )
            })
          )}
        </div>
      </div>

      {/* COLUMNA DERECHA: TICKET */}
      <div id="ticket-venta" className="lg:sticky lg:top-20 lg:h-[calc(100vh-104px)] flex flex-col gap-2.5 scroll-mt-20">
      <div className="tarjeta p-4 md:p-5 flex-1 min-h-[58dvh] md:min-h-0 flex flex-col overflow-hidden">
        <div className="flex items-center gap-1.5 mb-4 overflow-x-auto pb-1 shrink-0">
          {tickets.map((t, i) => {
            const activa = t.id === ticketActivoId
            const cantidad = t.carrito.reduce((s, item) => s + item.cantidad, 0)
            return (
              <button
                key={t.id}
                onClick={() => setTicketActivoId(t.id)}
                className={`chip shrink-0 !h-8 !pl-3 !pr-2 ${activa ? 'chip-dark' : 'chip-off'}`}
              >
                Caja {i + 1}
                {cantidad > 0 && (
                  <span className={`text-[10px] font-bold rounded-full px-1.5 ${activa ? 'bg-neutral-900 text-white' : 'bg-neutral-200 text-neutral-600'}`}>
                    {cantidad}
                  </span>
                )}
                {tickets.length > 1 && (
                  <span onClick={(e) => { e.stopPropagation(); cerrarTicket(t.id) }} className="hover:opacity-70">
                    <X size={12} />
                  </span>
                )}
              </button>
            )
          })}
          <button
            onClick={crearTicket}
            className="shrink-0 w-7 h-7 rounded-control bg-neutral-100 text-neutral-500 hover:bg-neutral-200 flex items-center justify-center"
            title="Nueva caja (Ctrl+N)"
          >
            <Plus size={14} />
          </button>
        </div>

        <div className="flex items-center justify-between mb-4 shrink-0">
          <h2 className="font-semibold text-neutral-800">Ticket de venta</h2>
          <div className="flex items-center gap-2">
            <span className="text-xs bg-neutral-100 text-neutral-500 rounded-full px-2.5 py-1">
              {ticketActivo.carrito.length} artículo{ticketActivo.carrito.length !== 1 ? 's' : ''}
            </span>
            {ticketActivo.carrito.length > 0 && (
              <button onClick={vaciarTicket} className="text-xs font-medium text-tertiary-500 hover:underline">
                Vaciar
              </button>
            )}
          </div>
        </div>

        {ticketActivo.carrito.length === 0 ? (
          <p className="text-sm text-neutral-500 py-8 text-center flex-1 flex items-center justify-center">Agrega productos para empezar</p>
        ) : (
          <div className="space-y-4 mb-5 flex-1 overflow-y-auto min-h-0">
            {[...ticketActivo.carrito].reverse().map((item) => {
              const productoActual = item.producto_id ? productos.find((p) => p.id === item.producto_id) : null
              const sinStock = productoActual && productoActual.stock <= 0
              return (
                <div key={item.idCarrito} className="flex items-center gap-2.5 pb-3 border-b border-neutral-200/60 last:border-0 last:pb-0">
                  {/* Eliminar: a la izquierda, lejos de los botones de cantidad, para no tocarlo por accidente */}
                  <button onClick={() => quitarDelCarrito(item.idCarrito)} className="icon-btn icon-btn-danger shrink-0" aria-label="Quitar del ticket" title="Quitar del ticket">
                    <Trash2 size={16} />
                  </button>
                  <div className="flex-1 min-w-0">
                    <p className="text-neutral-900 flex items-center gap-1.5">
                      <span className="nombre-lg line-clamp-2">{item.nombre}</span>
                      {item.esComun && (
                        <span className="text-[10px] font-semibold bg-secondary-100 text-neutral-600 rounded-full px-1.5 py-0.5 shrink-0">
                          Común
                        </span>
                      )}
                      {sinStock && (
                        <span className="text-[10px] font-bold bg-tertiary-50 text-tertiary-500 rounded-full px-1.5 py-0.5 shrink-0">
                          {productoActual.stock}
                        </span>
                      )}
                    </p>
                    <p className="texto-aux text-neutral-500 mt-0.5">Q{item.precio_unitario.toFixed(2)} c/u</p>
                  </div>
                  <div className="shrink-0 flex flex-col items-end gap-1">
                    <span
                      onDoubleClick={() => abrirEditarPrecio(item)}
                      title="Doble clic para editar el precio"
                      className="cifra-fluida-lg text-neutral-900 text-right cursor-pointer select-none leading-none"
                    >
                      Q{(item.cantidad * item.precio_unitario).toFixed(2)}
                    </span>
                    <div className="flex items-center gap-0.5 bg-white/70 border border-white rounded-full p-0.5">
                      <button onClick={() => cambiarCantidad(item.idCarrito, -1)} aria-label="Quitar una unidad" title="Quitar una unidad" className="w-10 h-10 md:w-8 md:h-8 rounded-full flex items-center justify-center text-neutral-900 hover:bg-neutral-900 hover:text-white active:bg-neutral-900 active:text-white transition-colors">
                        <Minus size={18} strokeWidth={2.25} />
                      </button>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={1}
                        value={item.cantidad}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => fijarCantidad(item.idCarrito, e.target.value)}
                        aria-label={`Cantidad de ${item.nombre}`}
                        title="Toca el número para escribir otra cantidad"
                        className="font-display text-lg md:text-base font-bold w-9 text-center tabular-nums bg-transparent outline-none rounded-md focus:bg-white [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                      />
                      <button onClick={() => cambiarCantidad(item.idCarrito, 1)} aria-label="Agregar una unidad" title="Agregar una unidad" className="w-10 h-10 md:w-8 md:h-8 rounded-full flex items-center justify-center text-neutral-900 hover:bg-neutral-900 hover:text-white active:bg-neutral-900 active:text-white transition-colors">
                        <Plus size={18} strokeWidth={2.25} />
                      </button>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}

        <div className="border-t border-neutral-200 pt-4 mb-4 shrink-0 flex items-end justify-between max-md:hidden">
          <span className="text-sm font-medium text-neutral-500 pb-1">Total</span>
          <span className="font-display text-4xl xl:text-5xl font-extrabold text-neutral-900 leading-none">Q{subtotal.toFixed(2)}</span>
        </div>

        {ticketActivo.carrito.length > 0 && (
          <p className="text-[11px] text-neutral-500 text-center shrink-0 mb-1.5 max-md:hidden">
            Teclas <kbd className="font-mono font-bold">+</kbd> / <kbd className="font-mono font-bold">−</kbd> suman o quitan 1 al último producto · <kbd className="font-mono font-bold">F12</kbd> cobra
          </p>
        )}
        <Button
          variant="confirm"
          size="lg"
          onClick={() => setModalConfirmarVenta(true)}
          disabled={ticketActivo.carrito.length === 0}
          className="w-full shrink-0 max-md:hidden"
        >
          <span className="flex items-center gap-2">
            Cobrar Q{subtotal.toFixed(2)}
            <span className="text-[10px] font-normal bg-white/20 rounded px-1.5 py-0.5">F12</span>
          </span>
        </Button>
      </div>
      </div>

      {/* Celular: barra flotante del ticket (encima de la barra de iconos) */}
      {ticketActivo.carrito.length > 0 && (
        <>
          <div className="md:hidden h-20" aria-hidden="true" />
          <div className="md:hidden fixed inset-x-3 bottom-[5.25rem] z-30 tarjeta-fuerte backdrop-blur-md !rounded-[22px] pl-4 pr-2.5 py-2.5 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => document.getElementById('ticket-venta')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
              className="min-w-0 text-left"
              aria-label="Ver ticket"
            >
              <p className="text-[11px] text-neutral-600 leading-tight">
                {ticketActivo.carrito.reduce((sum, i) => sum + i.cantidad, 0)} artículos · Caja {Math.max(1, tickets.findIndex((t) => t.id === ticketActivoId) + 1)}
              </p>
              <p className="font-display text-2xl font-bold tracking-tight text-neutral-900 leading-tight">Q{subtotal.toFixed(2)}</p>
            </button>
            <Button size="lg" onClick={() => setModalConfirmarVenta(true)} className="shrink-0">
              Cobrar Q{subtotal.toFixed(2)}
            </Button>
          </div>
        </>
      )}

      {recargaAbierta && <RecargaModal onCerrar={() => setRecargaAbierta(false)} onAgregar={agregarRecarga} />}

      {/* MODAL ÚNICO EDITAR PRODUCTO (lápiz del catálogo) */}
      {productoEditando && (
        <ProductoModal
          key={productoEditando.k}
          producto={productoEditando.producto}
          onCerrar={() => setProductoEditando(null)}
        />
      )}

      {/* MODAL CONFIRMAR VENTA */}
      <Dialog open={modalConfirmarVenta} onOpenChange={setModalConfirmarVenta}>
        <DialogContent
          onKeyDown={(e) => {
            // F12 para abrir y Enter para cerrar la venta. En el buscador de clientes, Enter elige al cliente.
            if (e.key === 'Enter' && !e.shiftKey && !e.target.closest?.('[data-no-enter-cobrar]') && !guardando) {
              e.preventDefault()
              confirmarVenta()
            }
          }}
        >
          <DialogHeader>
            <DialogTitle>Confirmar cobro de venta</DialogTitle>
            <p className="text-xs text-neutral-500">
              Caja {Math.max(1, tickets.findIndex((t) => t.id === ticketActivoId) + 1)} · {ticketActivo.carrito.length} artículo{ticketActivo.carrito.length !== 1 ? 's' : ''}
            </p>
          </DialogHeader>

          <CobroCuerpo
            total={subtotal}
            tipoPago={ticketActivo.tipoPago}
            onTipoPago={(tipoPago) => actualizarTicketActivo({ tipoPago })}
          >
  <div ref={clienteBuscadorRef} className="relative">
    <label className="block text-xs font-medium text-neutral-500 mb-1">Cliente</label>
    <div className="relative">
      <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
      <input
        value={busquedaCliente}
        onChange={(e) => {
          setBusquedaCliente(e.target.value)
          setMostrarListaClientes(true)
          setIndiceClienteResaltado(0)
          if (ticketActivo.clienteId) actualizarTicketActivo({ clienteId: '' })
        }}
        onFocus={() => setMostrarListaClientes(true)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
e.preventDefault()
setMostrarListaClientes(true)
setIndiceClienteResaltado((i) => Math.min(i + 1, clientesFiltrados.length - 1))
          } else if (e.key === 'ArrowUp') {
e.preventDefault()
setIndiceClienteResaltado((i) => Math.max(i - 1, 0))
          } else if (e.key === 'Enter') {
e.preventDefault()
if (clientesFiltrados[indiceClienteResaltado]) {
  seleccionarCliente(clientesFiltrados[indiceClienteResaltado])
}
          } else if (e.key === 'Escape') {
setMostrarListaClientes(false)
          }
        }}
        placeholder="Escribe el nombre o teléfono del cliente..."
        data-no-enter-cobrar
        className="w-full h-10 bg-white border border-neutral-300 rounded-control pl-8 pr-8 text-sm text-neutral-900 outline-none focus:border-primary-700 focus:ring-[3px] focus:ring-primary-700/20"
      />
      {(busquedaCliente || ticketActivo.clienteId) && (
        <button
          type="button"
          onClick={quitarClienteSeleccionado}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-neutral-600"
        >
          <XCircle size={15} />
        </button>
      )}
    </div>

    {ticketActivo.clienteId && !mostrarListaClientes && (
      <p className="text-[11px] text-primary-600 font-medium mt-1">✓ Cliente seleccionado</p>
    )}

    {mostrarListaClientes && (
      <div className="absolute z-20 mt-1 w-full bg-white border border-neutral-200 rounded-control shadow-lg max-h-56 overflow-y-auto">
        {clientesFiltrados.length === 0 ? (
          <p className="text-sm text-neutral-500 px-3 py-3 text-center">
Sin resultados{busquedaCliente.trim() ? ` para "${busquedaCliente.trim()}"` : ''}
          </p>
        ) : (
          clientesFiltrados.map((c, i) => (
<button
  type="button"
  key={c.id}
  onClick={() => seleccionarCliente(c)}
  className={`w-full text-left px-3 py-2 text-sm flex items-center justify-between gap-2 ${
    i === indiceClienteResaltado ? 'bg-primary-50 text-primary-700' : 'text-neutral-700 hover:bg-neutral-50'
  }`}
>
  <span className="font-medium truncate">{c.nombre}</span>
  {c.telefono && <span className="text-xs text-neutral-500 shrink-0">{c.telefono}</span>}
</button>
          ))
        )}
      </div>
    )}
  </div>


          </CobroCuerpo>

          <DialogFooter className="flex-row gap-2 sm:justify-end">
            <Button
              variant="outline"
              onClick={() => setModalConfirmarVenta(false)}
              disabled={guardando}
            >
              Cancelar
            </Button>
            <Button variant="confirm" onClick={confirmarVenta} disabled={guardando} className="flex-1 sm:flex-none sm:min-w-52">
              {guardando ? 'Guardando...' : (
                <span className="flex items-center gap-2">
                  <Check size={16} /> Confirmar venta
                  <span className="text-[10px] font-normal bg-white/20 rounded px-1.5 py-0.5">Enter</span>
                </span>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* MODAL ESCANEAR / PRODUCTO NUEVO DE INVENTARIO */}
      <Dialog open={modalEscaneo} onOpenChange={cerrarModalEscaneo}>
        <DialogContent>
          <DialogHeader><DialogTitle>Escanear producto nuevo</DialogTitle></DialogHeader>

          {!mostrarFormNuevo ? (
            <div className="grid gap-3 mt-2">
              <Input
                placeholder="Código de barras"
                value={codigoEscaneado}
                onChange={(e) => setCodigoEscaneado(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && buscarCodigo()}
                autoFocus
              />
              <Button onClick={() => buscarCodigo()} disabled={buscandoApi}>
                {buscandoApi ? (
                  <span className="flex items-center gap-2"><Loader2 size={15} className="animate-spin" /> Buscando...</span>
                ) : 'Buscar'}
              </Button>
            </div>
          ) : (
            <form onSubmit={guardarProductoNuevoYVender} className="grid gap-3 mt-2">
              {imagenApi && (
                <div className="w-20 h-20 rounded-card overflow-hidden bg-neutral-100 mx-auto">
                  <img referrerPolicy="no-referrer" src={imagenApi} alt="Producto" className="w-full h-full object-cover" />
                </div>
              )}
              <p className="text-xs text-neutral-500 text-center">Código: {codigoEscaneado}</p>
              <Input
                ref={(el) => {
                  nombreNuevoRef.current = el
                  if (el && !el.dataset.enfocado) { el.dataset.enfocado = '1'; setTimeout(() => { el.focus(); el.select() }, 80) }
                }}
                placeholder="Nombre del producto *"
                value={formNuevo.nombre}
                onChange={(e) => setFormNuevo({ ...formNuevo, nombre: e.target.value })}
                required
              />
              <div className="grid grid-cols-2 gap-3">
                <Input placeholder="Precio compra" type="number" step="0.01" value={formNuevo.precio_compra} onChange={(e) => setFormNuevo({ ...formNuevo, precio_compra: e.target.value })} />
                <Input placeholder="Precio venta" type="number" step="0.01" value={formNuevo.precio_venta} onChange={(e) => setFormNuevo({ ...formNuevo, precio_venta: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Input placeholder="Stock inicial" type="number" value={formNuevo.stock} onChange={(e) => setFormNuevo({ ...formNuevo, stock: e.target.value })} />
                <Input placeholder="Stock mínimo" type="number" value={formNuevo.stock_minimo} onChange={(e) => setFormNuevo({ ...formNuevo, stock_minimo: e.target.value })} />
              </div>
              <DialogFooter>
                <Button type="submit" disabled={guardandoNuevo} className="w-full">
                  {guardandoNuevo ? 'Guardando...' : 'Crear y agregar al ticket'}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* MODAL ELEGIR PRESENTACIÓN — cuando el producto tiene combos */}
      <Dialog open={!!productoConCombos} onOpenChange={(open) => !open && setProductoConCombos(null)}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>{productoConCombos?.nombre}{cantidadPendiente > 1 ? ` × ${cantidadPendiente}` : ''}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-2 mt-1">
            <button
              onClick={() => { if (presentacionRecienAbierta()) return; agregarUnidadIndividual(productoConCombos, cantidadPendiente); setProductoConCombos(null) }}
              className="flex items-center justify-between bg-neutral-50 hover:bg-neutral-100 rounded-card px-4 py-3 text-left transition-colors"
            >
              <span className="text-sm font-medium text-neutral-800">Individual</span>
              <span className="text-sm font-semibold text-neutral-900">Q{productoConCombos?.precio_venta.toFixed(2)}</span>
            </button>
            {(combosPorProducto[productoConCombos?.id] || []).map((combo) => (
              <button
                key={combo.id}
                onClick={() => { if (presentacionRecienAbierta()) return; agregarCombo(productoConCombos, combo, cantidadPendiente) }}
                className="flex items-center justify-between bg-neutral-50 hover:bg-neutral-100 rounded-card px-4 py-3 text-left transition-colors"
              >
                <span className="text-sm font-medium text-neutral-800">{combo.nombre} <span className="text-neutral-500 font-normal">({combo.cantidad_base} unid.)</span></span>
                <span className="text-sm font-semibold text-neutral-900">Q{Number(combo.precio).toFixed(2)}</span>
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      {/* MODAL EDITAR PRECIO — doble clic en el precio de una línea del ticket */}
      <Dialog open={!!itemPrecioEditar} onOpenChange={(open) => !open && setItemPrecioEditar(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Editar precio — {itemPrecioEditar?.nombre}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3 mt-1">
            <div>
              <label className="block text-xs font-medium text-neutral-500 mb-1">Nuevo precio por unidad</label>
              <Input
                type="number"
                step="0.01"
                value={nuevoPrecioInput}
                onChange={(e) => setNuevoPrecioInput(e.target.value)}
                autoFocus
              />
            </div>

            {itemPrecioEditar?.producto_id && (
              <label className="flex items-start gap-2.5 text-sm text-neutral-600 mosaico px-3.5 py-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={tambienActualizarProducto}
                  onChange={(e) => setTambienActualizarProducto(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  También actualizar el precio de venta guardado de este producto
                  <span className="block text-xs text-neutral-500 mt-0.5">
                    Marca esto solo si el precio realmente cambió — si no, este cambio aplica nada más a esta venta.
                  </span>
                </span>
              </label>
            )}

            <Button onClick={confirmarNuevoPrecio} className="w-full mt-1">
              Guardar precio
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* MODAL RECIBO — aparece después de completar una venta */}
      <Dialog open={!!ventaCompletada} onOpenChange={(open) => !open && setVentaCompletada(null)}>
        <DialogContent size="sm">
          <div id="recibo-imprimir" className="font-mono text-sm">
            <div className="text-center mb-4">
              <p className="font-bold text-base">TIENDA SHADDAI</p>
              <p className="text-xs text-neutral-500">
                {ventaCompletada?.fecha.toLocaleDateString('es-GT', { day: 'numeric', month: 'long', year: 'numeric' })}
              </p>
              <p className="text-xs text-neutral-500">
                {ventaCompletada?.fecha.toLocaleTimeString('es-GT', { hour: '2-digit', minute: '2-digit' })}
              </p>
              {ventaCompletada?.clienteNombre && (
                <p className="text-xs text-neutral-500 mt-1">Cliente: {ventaCompletada.clienteNombre}</p>
              )}
            </div>

            <div className="border-t border-dashed border-neutral-300 pt-2 space-y-1.5">
              {ventaCompletada?.items.map((item, i) => (
                <div key={i} className="flex justify-between text-xs">
                  <span>{item.cantidad}x {item.nombre}</span>
                  <span>Q{(item.cantidad * item.precio_unitario).toFixed(2)}</span>
                </div>
              ))}
            </div>

            <div className="border-t border-dashed border-neutral-300 mt-2 pt-2 flex justify-between font-bold">
              <span>TOTAL</span>
              <span>Q{ventaCompletada?.total.toFixed(2)}</span>
            </div>
            <p className="text-xs text-neutral-500 text-center mt-1">
              {ventaCompletada?.tipoPago === 'contado' ? 'Pago de contado' : 'Pago a crédito'}
            </p>
            <p className="text-center text-xs text-neutral-500 mt-3">¡Gracias por tu compra!</p>
          </div>

          <div className="flex gap-2 mt-4">
            <Button onClick={imprimirRecibo} variant="outline" className="flex-1">
              Imprimir
            </Button>
            {ventaCompletada?.clienteTelefono && (
              <Button variant="accent" onClick={enviarReciboWhatsApp} className="flex-1">
                Enviar por WhatsApp
              </Button>
            )}
          </div>
          <Button onClick={() => setVentaCompletada(null)} variant="ghost" className="w-full">
            Cerrar
          </Button>
        </DialogContent>
      </Dialog>

      {/* MODAL PRODUCTOS SIN CÓDIGO — escribe "nocodigo2026" en el buscador para abrir */}
      <ListaProductosSinCodigo
        open={modalSinCodigo}
        onOpenChange={setModalSinCodigo}
        productos={productos}
        onConfirmar={agregarVariosAlCarrito}
        textoConfirmar="Agregar al ticket"
      />

      {/* MODAL CÁMARA */}
      <Dialog open={modalCamara} onOpenChange={setModalCamara}>
        <DialogContent>
          <DialogHeader><DialogTitle>Escanear con cámara</DialogTitle></DialogHeader>
          <EscanerCamara
            activo={modalCamara}
            onDetectado={(codigo) => { setModalCamara(false); buscarCodigo(codigo) }}
          />
        </DialogContent>
      </Dialog>

      {/* MODAL PRODUCTO COMÚN */}
      <Dialog open={modalComun} onOpenChange={setModalComun}>
        <DialogContent
          onOpenAutoFocus={(e) => { e.preventDefault(); nombreComunRef.current?.focus() }}
          onCloseAutoFocus={(e) => { e.preventDefault(); inputBusquedaRef.current?.focus() }}
        >
          <DialogHeader><DialogTitle>Producto común</DialogTitle></DialogHeader>
          <p className="text-xs text-neutral-500 -mt-2">
            Para algo que no está en tu inventario ni tiene código — solo queda registrado en el historial de ventas.
          </p>
          <form onSubmit={confirmarProductoComun} className="grid gap-3 mt-1">
            <Input
              placeholder="Nombre del producto *"
              ref={nombreComunRef}
              value={formComun.nombre}
              onChange={(e) => setFormComun({ ...formComun, nombre: e.target.value })}
              required
            />
            <div>
              <label className="block text-xs font-medium text-neutral-500 mb-1">Cantidad</label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => ajustarCantidadComun(-1)}
                  className="icon-btn icon-btn-soft"
                >
                  <Minus size={14} />
                </button>
                <input
                  type="number"
                  min="1"
                  value={formComun.cantidad}
                  onChange={(e) => setFormComun({ ...formComun, cantidad: e.target.value })}
                  className="flex-1 text-center border border-neutral-200 rounded-control py-2 text-sm"
                />
                <button
                  type="button"
                  onClick={() => ajustarCantidadComun(1)}
                  className="icon-btn icon-btn-soft"
                >
                  <Plus size={14} />
                </button>
              </div>
            </div>
            <Input
              placeholder="Precio unitario *"
              type="number"
              step="0.01"
              value={formComun.precio}
              onChange={(e) => setFormComun({ ...formComun, precio: e.target.value })}
              required
            />
            <label className="flex items-center gap-2 text-sm text-neutral-600 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={guardarComoDestacado}
                onChange={(e) => setGuardarComoDestacado(e.target.checked)}
                className="w-4 h-4"
              />
              <Star size={14} className="text-neutral-900" /> Guardar como destacado (acceso rápido)
            </label>
            <DialogFooter>
              <Button type="submit" className="w-full">
                Agregar al ticket
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
