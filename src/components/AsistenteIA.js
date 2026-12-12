'use client'

import { useState, useRef, useEffect } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { X, Send, Sparkles, RotateCcw, Check, Ban, Camera, ShoppingCart, ShoppingBag, Package, Users, ChevronLeft } from 'lucide-react'

const MENU_RAPIDO = [
  {
    tema: 'Ventas',
    icon: ShoppingCart,
    opciones: [
      { label: 'Ventas de hoy', accion: 'enviar', texto: 'ventas de hoy' },
      { label: 'Reportar una venta', accion: 'prefill', texto: 'Vendí ' },
    ],
  },
  {
    tema: 'Compras / Gastos',
    icon: ShoppingBag,
    opciones: [
      { label: 'Reportar un gasto o compra', accion: 'prefill', texto: 'Compré ' },
    ],
  },
  {
    tema: 'Productos',
    icon: Package,
    opciones: [
      { label: 'Agregar producto nuevo', accion: 'prefill', texto: 'Agrega el producto ' },
      { label: 'Modificar precio', accion: 'prefill', texto: 'Cambia el precio de venta de ' },
      { label: 'Ver stock bajo', accion: 'enviar', texto: 'stock bajo' },
    ],
  },
  {
    tema: 'Clientes',
    icon: Users,
    opciones: [
      { label: 'Quién me debe', accion: 'enviar', texto: 'clientes que deben' },
    ],
  },
]

function esSaludo(texto) {
  const t = texto.toLowerCase().trim()
  return ['hola', 'holi', 'holis', 'hey', 'buenas', 'buenos días', 'buenos dias', 'buenas tardes', 'buenas noches'].includes(t)
}

const MENSAJE_INICIAL = {
  role: 'assistant',
  content: 'Hola, soy ShaddAI. Puedo ayudarte a revisar tus ventas, inventario, clientes que deben, o registrar movimientos de inventario. ¿Qué necesitas?',
}

const CLAVE_STORAGE = 'shaddai_chat_historial'
const MAXIMO_MENSAJES = 10

function cargarHistorial() {
  if (typeof window === 'undefined') return [MENSAJE_INICIAL]
  try {
    const guardado = localStorage.getItem(CLAVE_STORAGE)
    if (!guardado) return [MENSAJE_INICIAL]
    const parseado = JSON.parse(guardado)
    if (Array.isArray(parseado) && parseado.length > 0) return parseado
    return [MENSAJE_INICIAL]
  } catch {
    return [MENSAJE_INICIAL]
  }
}

function renderTexto(texto) {
  const partes = (texto || '').split(/(\*\*.*?\*\*)/g)
  return partes.map((parte, i) => {
    if (parte.startsWith('**') && parte.endsWith('**') && parte.length > 4) {
      return <strong key={i}>{parte.slice(2, -2)}</strong>
    }
    return <span key={i}>{parte}</span>
  })
}

function TarjetaFacturaCompleta({ accionPendiente, onConfirmar, onCancelar, confirmando }) {
  const { vistaPrevia, input } = accionPendiente
  const [items, setItems] = useState(vistaPrevia.items.map((it) => ({ ...it, incluir: true })))
  const [caja, setCaja] = useState(input.caja || 'azul')
  const [montoVentas, setMontoVentas] = useState('')

  function actualizarPrecio(idx, valor) {
    setItems((actual) => actual.map((it, i) => (i === idx ? { ...it, precio_venta_nueva: valor === '' ? null : parseFloat(valor) } : it)))
  }

  function alternarIncluir(idx) {
    setItems((actual) => actual.map((it, i) => (i === idx ? { ...it, incluir: !it.incluir } : it)))
  }

  const itemsIncluidos = items.filter((it) => it.incluir)
  const totalFactura = itemsIncluidos.reduce((s, it) => s + it.cantidad * it.costo_unitario, 0)

  function confirmar() {
    const itemsParaEnviar = itemsIncluidos.map((it) => ({
      nombre: it.nombre,
      cantidad: it.cantidad,
      costo_unitario: it.costo_unitario,
      producto_id: it.producto_id,
      precio_venta_nueva: it.precio_venta_nueva,
    }))
    onConfirmar({
      ...accionPendiente,
      input: {
        ...accionPendiente.input,
        items: itemsParaEnviar,
        caja,
        monto_caja_ventas: caja === 'dividido' ? parseFloat(montoVentas) || 0 : undefined,
      },
    })
  }

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      className="mt-2 w-full max-w-[92%] bg-white/90 backdrop-blur-sm border border-white/60 rounded-3xl p-4 shadow-ios"
    >
      <p className="text-xs font-semibold text-neutral-700 mb-1">Factura — {vistaPrevia.proveedor}</p>

      <div className="mb-3">
        <label className="block text-[10px] font-medium text-neutral-500 mb-1">¿De qué caja sale el pago?</label>
        <select
          value={caja}
          onChange={(e) => setCaja(e.target.value)}
          className="w-full text-xs border border-neutral-200 rounded-lg px-2.5 py-1.5 text-neutral-700"
        >
          <option value="azul">Caja Azul</option>
          <option value="ventas">Caja Ventas</option>
          <option value="dividido">Dividir entre ambas</option>
        </select>
        {caja === 'dividido' && (
          <input
            type="number"
            step="0.01"
            placeholder={`¿Cuánto sale de Ventas? (máx Q${totalFactura.toFixed(2)})`}
            value={montoVentas}
            onChange={(e) => setMontoVentas(e.target.value)}
            className="w-full text-xs border border-neutral-200 rounded-lg px-2.5 py-1.5 mt-1.5"
          />
        )}
      </div>

      <div className="max-h-64 overflow-y-auto -mx-1 mb-3">
        {items.map((it, idx) => (
          <div key={idx} className={`flex items-center gap-2 px-1 py-2 border-b border-neutral-100 ${!it.incluir ? 'opacity-40' : ''}`}>
            <input type="checkbox" checked={it.incluir} onChange={() => alternarIncluir(idx)} className="shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-medium text-neutral-800 truncate">{it.nombre}</p>
              <p className="text-[10px] text-neutral-400">
                {it.existe
                  ? `Stock: ${it.stock_actual} → ${it.stock_actual + it.cantidad} · Compra Q${it.costo_unitario.toFixed(2)}`
                  : `Nuevo · Cant. ${it.cantidad} · Compra Q${it.costo_unitario.toFixed(2)}`}
              </p>
            </div>
            {!it.existe && (
              <div className="shrink-0 w-20">
                <input
                  type="number"
                  step="0.01"
                  placeholder="Venta Q"
                  value={it.precio_venta_nueva ?? ''}
                  onChange={(e) => actualizarPrecio(idx, e.target.value)}
                  disabled={!it.incluir}
                  className="w-full text-xs border border-neutral-200 rounded-lg px-2 py-1"
                />
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="flex justify-between text-xs font-semibold text-neutral-700 mb-3">
        <span>Total factura</span>
        <span>Q{totalFactura.toFixed(2)}</span>
      </div>

      <div className="flex gap-2">
        <motion.button
          whileTap={{ scale: 0.96 }}
          onClick={confirmar}
          disabled={confirmando || itemsIncluidos.length === 0 || (caja === 'dividido' && !montoVentas)}
          className="flex-1 flex items-center justify-center gap-1 text-xs font-semibold bg-neutral-900 text-white rounded-md py-2.5 shadow-ios disabled:opacity-50"
        >
          <Check size={13} /> {confirmando ? 'Aplicando...' : `Confirmar todo (${itemsIncluidos.length})`}
        </motion.button>
        <motion.button
          whileTap={{ scale: 0.96 }}
          onClick={onCancelar}
          disabled={confirmando}
          className="flex-1 flex items-center justify-center gap-1 text-xs font-semibold bg-neutral-100 text-neutral-600 rounded-md py-2.5 hover:bg-neutral-200 disabled:opacity-50"
        >
          <Ban size={13} /> Cancelar
        </motion.button>
      </div>
    </motion.div>
  )
}

function formatearVistaPrevia(accionPendiente) {
  if (!accionPendiente) return null
  const { herramienta, vistaPrevia } = accionPendiente

  if (herramienta === 'actualizar_inventario_inteligente' && vistaPrevia?.cambios) {
    const c = vistaPrevia.cambios
    const lineas = [
      `Proveedor: ${vistaPrevia.proveedor}`,
      `Caja: ${vistaPrevia.caja}`,
      `Stock: ${c.stock.antes} → ${c.stock.despues}`,
      `Precio de compra: Q${Number(c.precio_compra.antes).toFixed(2)} → Q${Number(c.precio_compra.despues).toFixed(2)}`,
    ]
    if (c.precio_venta) {
      lineas.push(`Precio de venta: Q${Number(c.precio_venta.antes).toFixed(2)} → Q${Number(c.precio_venta.despues).toFixed(2)}`)
    }
    lineas.push(`Se registrará un egreso de Q${Number(vistaPrevia.total_compra).toFixed(2)} en Caja`)
    return { titulo: vistaPrevia.producto, lineas }
  }

  if (herramienta === 'crear_producto_inventario' && vistaPrevia?.producto_nuevo) {
    const p = vistaPrevia.producto_nuevo
    return {
      titulo: `Crear "${p.nombre}"`,
      lineas: [
        `Proveedor: ${vistaPrevia.proveedor}`,
        `Caja: ${vistaPrevia.caja}`,
        `Stock inicial: ${p.stock}`,
        `Precio de compra: Q${Number(p.precio_compra).toFixed(2)}`,
        `Precio de venta: ${p.precio_venta ? 'Q' + Number(p.precio_venta).toFixed(2) : 'sin definir'}`,
        `Se registrará un egreso de Q${Number(vistaPrevia.total_compra).toFixed(2)} en Caja`,
      ],
    }
  }

  if (herramienta === 'anular_venta' && vistaPrevia?.venta_id) {
    const fecha = new Date(vistaPrevia.fecha)
    return {
      titulo: `Anular venta — Q${Number(vistaPrevia.total).toFixed(2)}`,
      lineas: [
        `${fecha.toLocaleDateString('es-GT', { day: 'numeric', month: 'long', year: 'numeric' })} · ${fecha.toLocaleTimeString('es-GT', { hour: '2-digit', minute: '2-digit' })}`,
        ...vistaPrevia.items,
        `Pago: ${vistaPrevia.tipo_pago === 'contado' ? 'Contado (se revierte en Caja)' : 'Crédito'}`,
        'Esta acción no se puede deshacer',
      ],
    }
  }

  return { titulo: 'Confirmar acción', lineas: [] }
}

function IndicadorPensando() {
  return (
    <div className="flex justify-start">
      <div className="bg-white/80 backdrop-blur-sm rounded-3xl rounded-bl-lg px-4 py-3 flex items-center gap-1.5 shadow-ios">
        {[0, 1, 2].map((i) => (
          <motion.span
            key={i}
            className="w-1.5 h-1.5 rounded-full bg-primary-400"
            animate={{ y: [0, -4, 0] }}
            transition={{ duration: 0.8, repeat: Infinity, delay: i * 0.15, ease: 'easeInOut' }}
          />
        ))}
      </div>
    </div>
  )
}

export default function AsistenteIA({ isOpen, onClose }) {
  const [mensajes, setMensajes] = useState([MENSAJE_INICIAL])
  const [input, setInput] = useState('')
  const [cargando, setCargando] = useState(false)
  const [confirmando, setConfirmando] = useState(false)
  const [imagenAdjunta, setImagenAdjunta] = useState(null) // { data, mimeType, previewUrl }
  const [mostrarMenuRapido, setMostrarMenuRapido] = useState(true)
  const [temaSeleccionado, setTemaSeleccionado] = useState(null)
  const finRef = useRef(null)
  const yaCargado = useRef(false)
  const inputTextoRef = useRef(null)
  const inputImagenRef = useRef(null)

  function abrirSelectorImagen() {
    inputImagenRef.current?.click()
  }

  function manejarSeleccionImagen(e) {
    const archivo = e.target.files?.[0]
    if (!archivo) return

    const lector = new FileReader()
    lector.onload = () => {
      const resultado = lector.result // "data:image/jpeg;base64,XXXXX"
      const [encabezado, base64] = resultado.split(',')
      const mimeType = encabezado.match(/data:(.*?);/)?.[1] || 'image/jpeg'
      setImagenAdjunta({ data: base64, mimeType, previewUrl: resultado })
    }
    lector.readAsDataURL(archivo)
    e.target.value = '' // permite volver a elegir el mismo archivo despues
  }

  function quitarImagenAdjunta() {
    setImagenAdjunta(null)
  }

  useEffect(() => {
    if (!yaCargado.current) {
      const historial = cargarHistorial()
      setMensajes(historial)
      if (historial.length > 1) setMostrarMenuRapido(false)
      yaCargado.current = true
    }
  }, [])

  useEffect(() => {
    if (!yaCargado.current) return
    const ultimos = mensajes.slice(-MAXIMO_MENSAJES).map((m) => {
      const { imagen, ...resto } = m
      return resto // se guarda sin la imagen, para no saturar el almacenamiento local
    })
    localStorage.setItem(CLAVE_STORAGE, JSON.stringify(ultimos))
  }, [mensajes])

  useEffect(() => {
    finRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [mensajes, cargando])

  function manejarOpcionRapida(opcion) {
    setTemaSeleccionado(null)
    setMostrarMenuRapido(false)
    if (opcion.accion === 'enviar') {
      enviarTextoDirecto(opcion.texto)
    } else {
      setInput(opcion.texto)
      setTimeout(() => inputTextoRef.current?.focus(), 50)
    }
  }

  async function enviarTextoDirecto(texto) {
    if (cargando) return
    const nuevoMensaje = { role: 'user', content: texto }
    const nuevosMensajes = [...mensajes, nuevoMensaje].slice(-MAXIMO_MENSAJES)
    setMensajes(nuevosMensajes)
    setCargando(true)
    try {
      const historialParaApi = nuevosMensajes.map((m) => ({ role: m.role, content: m.content }))
      const resp = await fetch('/api/asistente', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mensajes: historialParaApi }),
      })
      const data = await resp.json()
      if (!resp.ok) {
        setMensajes((prev) => [...prev, { role: 'assistant', content: 'Tuve un problema: ' + (data.error || 'intenta de nuevo.') }].slice(-MAXIMO_MENSAJES))
      } else {
        setMensajes((prev) => [...prev, { role: 'assistant', content: data.respuesta, accionPendiente: data.accionPendiente || null }].slice(-MAXIMO_MENSAJES))
      }
    } catch (err) {
      setMensajes((prev) => [...prev, { role: 'assistant', content: 'No pude conectarme. Revisa tu conexión e intenta de nuevo.' }].slice(-MAXIMO_MENSAJES))
    }
    setCargando(false)
  }

  async function enviar(e) {
    e.preventDefault()
    const texto = input.trim()
    if ((!texto && !imagenAdjunta) || cargando) return

    // Si escribe un saludo, vuelve a mostrar el menú rápido después de la respuesta
    const eraSaludo = esSaludo(texto)

    const nuevoMensaje = {
      role: 'user',
      content: texto || '(imagen adjunta)',
      ...(imagenAdjunta ? { imagen: { data: imagenAdjunta.data, mimeType: imagenAdjunta.mimeType }, previewUrl: imagenAdjunta.previewUrl } : {}),
    }

    const nuevosMensajes = [...mensajes, nuevoMensaje].slice(-MAXIMO_MENSAJES)
    setMensajes(nuevosMensajes)
    setInput('')
    setImagenAdjunta(null)
    setMostrarMenuRapido(false)
    setCargando(true)

    try {
      // Solo se manda la imagen del ULTIMO mensaje a la API (no se reenvían fotos viejas cada turno, para ahorrar cuota)
      const historialParaApi = nuevosMensajes.map((m, idx) => {
        const esUltimo = idx === nuevosMensajes.length - 1
        return {
          role: m.role,
          content: m.content,
          ...(esUltimo && m.imagen ? { imagen: m.imagen } : {}),
        }
      })

      const resp = await fetch('/api/asistente', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mensajes: historialParaApi }),
      })
      const data = await resp.json()

      if (!resp.ok) {
        setMensajes((prev) => [...prev, { role: 'assistant', content: 'Tuve un problema: ' + (data.error || 'intenta de nuevo.') }].slice(-MAXIMO_MENSAJES))
      } else {
        setMensajes((prev) => [...prev, {
          role: 'assistant',
          content: data.respuesta,
          accionPendiente: data.accionPendiente || null,
        }].slice(-MAXIMO_MENSAJES))
      }
      if (eraSaludo) setMostrarMenuRapido(true)
    } catch (err) {
      setMensajes((prev) => [...prev, { role: 'assistant', content: 'No pude conectarme. Revisa tu conexión e intenta de nuevo.' }].slice(-MAXIMO_MENSAJES))
    }
    setCargando(false)
  }

  async function confirmarAccion(accionPendiente) {
    setConfirmando(true)
    try {
      const resp = await fetch('/api/asistente', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accionDirecta: accionPendiente }),
      })
      const data = await resp.json()
      setMensajes((prev) => [...prev, { role: 'assistant', content: data.respuesta || 'Listo.' }].slice(-MAXIMO_MENSAJES))
    } catch (err) {
      setMensajes((prev) => [...prev, { role: 'assistant', content: 'No se pudo aplicar el cambio, intenta de nuevo.' }].slice(-MAXIMO_MENSAJES))
    }
    setConfirmando(false)
  }

  function cancelarAccion() {
    setMensajes((prev) => [...prev, { role: 'assistant', content: 'Cancelado. ¿En qué más te ayudo?' }].slice(-MAXIMO_MENSAJES))
  }

  function nuevaConversacion() {
    setMensajes([MENSAJE_INICIAL])
    localStorage.setItem(CLAVE_STORAGE, JSON.stringify([MENSAJE_INICIAL]))
    setMostrarMenuRapido(true)
    setTemaSeleccionado(null)
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-neutral-900/20 backdrop-blur-sm z-40"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.94, x: 40 }}
            animate={{ opacity: 1, scale: 1, x: 0 }}
            exit={{ opacity: 0, scale: 0.94, x: 40 }}
            transition={{ type: 'spring', bounce: 0.2, duration: 0.4 }}
            className="fixed right-0 top-0 sm:right-3 sm:top-3 h-dvh sm:h-[calc(100vh-24px)] w-full sm:w-[26rem] glass-strong sm:rounded-3xl shadow-ios-lg z-50 flex flex-col overflow-hidden"
          >
            {/* HEADER CON DEGRADADO */}
            <div className="bg-neutral-900 px-5 py-4 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-2xl bg-white/20 backdrop-blur-sm flex items-center justify-center">
                  <Sparkles size={16} className="text-white" />
                </div>
                <div>
                  <p className="text-sm font-bold text-white leading-none">ShaddAI</p>
                  <p className="text-[11px] text-white/70 mt-1">Asistente de tu tienda</p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <motion.button
                  whileTap={{ scale: 0.9 }}
                  onClick={nuevaConversacion}
                  className="w-8 h-8 rounded-md flex items-center justify-center text-white/80 hover:bg-white/15"
                  title="Nueva conversación"
                >
                  <RotateCcw size={15} />
                </motion.button>
                <motion.button
                  whileTap={{ scale: 0.9 }}
                  onClick={onClose}
                  className="w-8 h-8 rounded-md flex items-center justify-center text-white/90 hover:bg-white/15"
                >
                  <X size={18} />
                </motion.button>
              </div>
            </div>

            {/* MENSAJES */}
            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
              {mensajes.map((m, i) => {
                const vista = m.accionPendiente ? formatearVistaPrevia(m.accionPendiente) : null
                const esUltimo = i === mensajes.length - 1
                return (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.25 }}
                    className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
                  >
                    {m.previewUrl && (
                      <img
                        src={m.previewUrl}
                        alt="Adjunto"
                        className="max-w-[65%] rounded-2xl mb-1.5 shadow-ios"
                      />
                    )}
                    <div
                      className={`max-w-[85%] px-4 py-2.5 text-sm whitespace-pre-wrap shadow-ios ${
                        m.role === 'user'
                          ? 'bg-neutral-900 text-white rounded-3xl rounded-br-lg'
                          : 'bg-white/80 backdrop-blur-sm text-neutral-800 rounded-3xl rounded-bl-lg'
                      }`}
                    >
                      {renderTexto(m.content)}
                    </div>

                    {vista && esUltimo && m.accionPendiente.herramienta !== 'registrar_factura_completa' && (
                      <motion.div
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="mt-2 w-full max-w-[85%] bg-white/90 backdrop-blur-sm border border-white/60 rounded-3xl p-4 shadow-ios"
                      >
                        <p className="text-xs font-semibold text-neutral-700 mb-1.5">{vista.titulo}</p>
                        <ul className="text-xs text-neutral-500 space-y-0.5 mb-3">
                          {vista.lineas.map((l, j) => <li key={j}>{l}</li>)}
                        </ul>
                        <div className="flex gap-2">
                          <motion.button
                            whileTap={{ scale: 0.96 }}
                            onClick={() => confirmarAccion(m.accionPendiente)}
                            disabled={confirmando}
                            className="flex-1 flex items-center justify-center gap-1 text-xs font-semibold bg-neutral-900 text-white rounded-md py-2.5 shadow-ios disabled:opacity-50"
                          >
                            <Check size={13} /> {confirmando ? 'Aplicando...' : 'Confirmar'}
                          </motion.button>
                          <motion.button
                            whileTap={{ scale: 0.96 }}
                            onClick={cancelarAccion}
                            disabled={confirmando}
                            className="flex-1 flex items-center justify-center gap-1 text-xs font-semibold bg-neutral-100 text-neutral-600 rounded-md py-2.5 hover:bg-neutral-200 disabled:opacity-50"
                          >
                            <Ban size={13} /> Cancelar
                          </motion.button>
                        </div>
                      </motion.div>
                    )}

                    {esUltimo && m.accionPendiente?.herramienta === 'registrar_factura_completa' && (
                      <TarjetaFacturaCompleta
                        accionPendiente={m.accionPendiente}
                        onConfirmar={confirmarAccion}
                        onCancelar={cancelarAccion}
                        confirmando={confirmando}
                      />
                    )}
                  </motion.div>
                )
              })}
              {cargando && <IndicadorPensando />}

              {mostrarMenuRapido && !cargando && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="bg-white/80 backdrop-blur-sm border border-white/60 rounded-3xl p-3.5 shadow-ios"
                >
                  {!temaSeleccionado ? (
                    <>
                      <p className="text-[11px] font-semibold text-neutral-400 uppercase mb-2 px-1">¿Sobre qué necesitas ayuda?</p>
                      <div className="grid grid-cols-2 gap-2">
                        {MENU_RAPIDO.map((t) => {
                          const Icon = t.icon
                          return (
                            <button
                              key={t.tema}
                              onClick={() => setTemaSeleccionado(t)}
                              className="flex flex-col items-start gap-1.5 bg-neutral-50 hover:bg-neutral-100 rounded-2xl px-3 py-2.5 text-left transition-colors"
                            >
                              <Icon size={16} className="text-primary-600" />
                              <span className="text-xs font-medium text-neutral-700">{t.tema}</span>
                            </button>
                          )
                        })}
                      </div>
                    </>
                  ) : (
                    <>
                      <button
                        onClick={() => setTemaSeleccionado(null)}
                        className="flex items-center gap-1 text-[11px] font-semibold text-neutral-400 mb-2 px-1"
                      >
                        <ChevronLeft size={13} /> {temaSeleccionado.tema}
                      </button>
                      <div className="flex flex-col gap-1.5">
                        {temaSeleccionado.opciones.map((op) => (
                          <button
                            key={op.label}
                            onClick={() => manejarOpcionRapida(op)}
                            className="text-left text-xs font-medium text-neutral-700 bg-neutral-50 hover:bg-neutral-100 rounded-xl px-3.5 py-2.5 transition-colors"
                          >
                            {op.label}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </motion.div>
              )}

              <div ref={finRef} />
            </div>

            {/* INPUT */}
            {imagenAdjunta && (
              <div className="px-4 pb-2 shrink-0">
                <div className="relative inline-block">
                  <img src={imagenAdjunta.previewUrl} alt="Vista previa" className="h-16 rounded-xl shadow-ios" />
                  <button
                    type="button"
                    onClick={quitarImagenAdjunta}
                    className="absolute -top-2 -right-2 w-5 h-5 rounded-md bg-neutral-900 text-white flex items-center justify-center"
                  >
                    <X size={11} />
                  </button>
                </div>
              </div>
            )}

            <form onSubmit={enviar} className="flex items-center gap-2 px-4 pt-3.5 border-t border-white/40 shrink-0" style={{ paddingBottom: 'max(0.875rem, env(safe-area-inset-bottom))' }}>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                ref={inputImagenRef}
                onChange={manejarSeleccionImagen}
                className="hidden"
              />
              <motion.button
                whileTap={{ scale: 0.9 }}
                type="button"
                onClick={abrirSelectorImagen}
                className="w-10 h-10 shrink-0 rounded-md bg-white/70 backdrop-blur-sm border border-white/60 text-neutral-500 flex items-center justify-center"
                title="Adjuntar foto de factura"
              >
                <Camera size={16} />
              </motion.button>
              <input
                ref={inputTextoRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={imagenAdjunta ? 'Agrega un comentario (opcional)...' : 'Pregúntale a ShaddAI...'}
                className="flex-1 bg-white/70 backdrop-blur-sm border border-white/60 rounded-md px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-primary-500/30"
              />
              <motion.button
                whileTap={{ scale: 0.9 }}
                type="submit"
                disabled={cargando || (!input.trim() && !imagenAdjunta)}
                className="w-10 h-10 shrink-0 rounded-md bg-neutral-900 text-white flex items-center justify-center shadow-ios disabled:opacity-40"
              >
                <Send size={16} />
              </motion.button>
            </form>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )
}
