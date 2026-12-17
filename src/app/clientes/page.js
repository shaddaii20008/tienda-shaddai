'use client'

import { useState, useEffect, useSyncExternalStore } from 'react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { coincide, palabras } from '@/lib/buscar'
import { useDatos } from '@/lib/DatosContext'
import { colorAvatar, inicialDe } from '@/lib/avatarColor'
import { Plus, Search, MessageCircle, Wallet, Receipt, X, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { useConfirmar } from '@/components/ConfirmDialog'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/dialog'


// ¿Pantalla ancha? (en ancha el detalle va en la columna derecha; en celular se abre como ventana)
function useEsAncha() {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia('(min-width: 1024px)')
      m.addEventListener('change', cb)
      return () => m.removeEventListener('change', cb)
    },
    () => window.matchMedia('(min-width: 1024px)').matches,
    () => true
  )
}

const fechaLarga = (f) => new Date(f).toLocaleDateString('es-GT', { day: 'numeric', month: 'long', year: 'numeric' })
const hora = (f) => new Date(f).toLocaleTimeString('es-GT', { hour: '2-digit', minute: '2-digit' })

// Detalle del cliente: saldo, compras a crédito y abonos
function DetalleCliente({ cliente, ventas, pagos, cargando, onCerrar, onAbono }) {
  const saldo = Number(cliente.saldo_pendiente)
  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="w-12 h-12 rounded-full flex items-center justify-center text-white font-display text-lg font-bold shrink-0"
            style={{ backgroundColor: colorAvatar(cliente.id) }}
          >
            {inicialDe(cliente.nombre)}
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-xl font-bold tracking-tight text-neutral-900 truncate">{cliente.nombre}</h2>
            <p className="text-sm text-neutral-600">Historial de compras a crédito</p>
          </div>
        </div>
        <button onClick={onCerrar} className="icon-btn" aria-label="Cerrar detalle" title="Cerrar">
          <X size={16} />
        </button>
      </div>

      <div className="mosaico p-4 flex items-center justify-between gap-3">
        <div>
          <p className="etiqueta-seccion">Saldo pendiente</p>
          <p className={`cifra text-3xl mt-0.5 ${saldo > 0 ? '!text-tertiary-500' : '!text-success-500'}`}>Q{saldo.toFixed(2)}</p>
        </div>
        {saldo > 0 && (
          <Button onClick={() => onAbono(cliente, cliente.saldo_pendiente)}>Pagar todo</Button>
        )}
      </div>

      {cargando ? (
        <p className="text-sm text-neutral-500">Cargando...</p>
      ) : (
        <>
          <div>
            <p className="etiqueta-seccion mb-2.5">Compras a crédito</p>
            {ventas.length === 0 ? (
              <p className="text-sm text-neutral-500">Sin compras a crédito todavía.</p>
            ) : (
              <div className="space-y-2.5">
                {ventas.map((v) => {
                  const items = (v.detalle_ventas || [])
                    .map((d) => `${d.productos?.nombre || d.nombre_libre || 'Producto'} x${d.cantidad}`)
                    .join(', ')
                  return (
                    <div key={v.id} className={`mosaico p-3.5 ${v.anulada ? 'opacity-40' : ''}`}>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <p className="text-xs text-neutral-500">
                          {fechaLarga(v.fecha)} · {hora(v.fecha)}{v.anulada && ' · ANULADA'}
                        </p>
                        <p className="cifra text-base">Q{Number(v.total).toFixed(2)}</p>
                      </div>
                      <p className="text-sm text-neutral-700 mb-2.5">{items || 'Sin detalle'}</p>
                      {!v.anulada && (
                        <button
                          onClick={() => onAbono(cliente, v.total)}
                          className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-full bg-warning-400 text-neutral-900 font-display text-xs font-semibold hover:brightness-95 transition"
                        >
                          <Receipt size={13} /> Pagar esta compra (Q{Number(v.total).toFixed(2)})
                        </button>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {pagos.length > 0 && (
            <div>
              <p className="etiqueta-seccion mb-2.5">Abonos ya realizados</p>
              <div className="space-y-2">
                {pagos.map((p) => (
                  <div key={p.id} className="flex items-center justify-between text-sm text-neutral-600">
                    <span>{fechaLarga(p.fecha)} · {hora(p.fecha)}</span>
                    <span className="pildora bg-success-50 text-success-600">Q{Number(p.monto).toFixed(2)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}

export default function Clientes() {
  const confirmarAccion = useConfirmar()
  const esAncha = useEsAncha()
  const { clientes, cargarClientes } = useDatos()
  const [cargando, setCargando] = useState(true)
  const [busqueda, setBusqueda] = useState('')

  const [modalNuevo, setModalNuevo] = useState(false)
  const [nombre, setNombre] = useState('')
  const [telefono, setTelefono] = useState('')
  const [guardando, setGuardando] = useState(false)

  const [clienteAbono, setClienteAbono] = useState(null)
  const [montoAbono, setMontoAbono] = useState('')
  const [guardandoAbono, setGuardandoAbono] = useState(false)

  const [clienteDetalle, setClienteDetalle] = useState(null)
  const [ventasCliente, setVentasCliente] = useState([])
  const [pagosCliente, setPagosCliente] = useState([])
  const [cargandoDetalle, setCargandoDetalle] = useState(false)

  useEffect(() => {
    async function cargar() {
      setCargando(true)
      await cargarClientes()
      setCargando(false)
    }
    cargar()
  }, [])

  async function agregarCliente(e) {
    e.preventDefault()
    setGuardando(true)
    // El teléfono es opcional. Si la base todavía lo exige (columna NOT NULL), se guarda vacío en vez de fallar.
    const tel = telefono.trim()
    let { error } = await supabase.from('clientes').insert({ nombre: nombre.trim(), telefono: tel || null })
    if (error && error.code === '23502') {
      ({ error } = await supabase.from('clientes').insert({ nombre: nombre.trim(), telefono: tel }))
    }
    if (error) {
      toast.error('Error al guardar', { description: error.message })
    } else {
      toast.success('Cliente creado', { description: nombre })
      setNombre(''); setTelefono(''); setModalNuevo(false)
      cargarClientes(true)
    }
    setGuardando(false)
  }

  function generarMensajeWhatsApp(cliente) {
    const saldo = Number(cliente.saldo_pendiente).toFixed(2)
    const texto = `Hola ${cliente.nombre}, tienes un saldo pendiente de Q${saldo} en Tienda Shaddai`
    const telefonoLimpio = (cliente.telefono || '').replace(/[^0-9]/g, '')
    if (!telefonoLimpio) { toast.error('Este cliente no tiene teléfono'); return }
    const numeroFinal = telefonoLimpio.startsWith('502') ? telefonoLimpio : '502' + telefonoLimpio
    window.open(`https://wa.me/${numeroFinal}?text=${encodeURIComponent(texto)}`, '_blank')
  }

  function abrirAbono(cliente, montoSugerido) {
    setClienteAbono(cliente)
    setMontoAbono(montoSugerido != null ? String(montoSugerido) : '')
  }

  async function guardarAbono() {
    const monto = parseFloat(montoAbono)
    if (!monto || monto <= 0) { toast.error('Ingresa un monto válido'); return }
    if (monto > Number(abonoActual.saldo_pendiente)) {
      const confirmar = await confirmarAccion({ titulo: '¿Registrar este abono?', mensaje: `El abono (Q${monto.toFixed(2)}) es mayor que la deuda.`, textoConfirmar: 'Registrar' })
      if (!confirmar) return
    }

    setGuardandoAbono(true)

    const { error: errorPago } = await supabase
      .from('pagos_credito')
      .insert({ cliente_id: clienteAbono.id, monto })

    if (errorPago) {
      toast.error('Error al guardar el abono', { description: errorPago.message })
      setGuardandoAbono(false)
      return
    }

    const { error: errorCaja } = await supabase.from('caja_movimientos').insert({
      tipo: 'ingreso', monto, descripcion: `Abono de crédito — ${clienteAbono.nombre}`,
    })
    if (errorCaja) {
      toast.error('Se guardó, pero NO se registró en caja', { description: errorCaja.message + ' — avisa para corregirlo.', duration: 15000 })
    }

    toast.success('Abono registrado', {
      description: `Q${monto.toFixed(2)} · ${clienteAbono.nombre}`,
    })

    const idAbonado = clienteAbono.id
    setClienteAbono(null)
    setMontoAbono('')
    // Se espera a que el saldo nuevo llegue de la base antes de soltar el botón, y se refresca el historial del cliente abierto
    await cargarClientes(true)
    if (clienteDetalle?.id === idAbonado) await cargarDetalleCliente(clienteDetalle, { silencioso: true })
    setGuardandoAbono(false)
  }

  async function cargarDetalleCliente(cliente, { silencioso = false } = {}) {
    if (!silencioso) setCargandoDetalle(true)
    setClienteDetalle(cliente)

    const { data: ventas, error: errorVentas } = await supabase
      .from('ventas')
      .select('id, fecha, total, anulada, detalle_ventas(cantidad, precio_unitario, productos(nombre), nombre_libre)')
      .eq('cliente_id', cliente.id)
      .eq('tipo_pago', 'credito')
      .order('fecha', { ascending: false })

    if (errorVentas) toast.error('Error al cargar historial', { description: errorVentas.message })
    setVentasCliente(Array.isArray(ventas) ? ventas : [])

    const { data: pagos } = await supabase
      .from('pagos_credito')
      .select('*')
      .eq('cliente_id', cliente.id)
      .order('fecha', { ascending: false })
    setPagosCliente(Array.isArray(pagos) ? pagos : [])

    setCargandoDetalle(false)
  }

  function cerrarDetalle() {
    setClienteDetalle(null)
    setVentasCliente([])
    setPagosCliente([])
  }

  // Siempre se muestra el saldo más nuevo (viene de la lista, que se actualiza al abonar), no una copia vieja
  const detalleActual = clienteDetalle ? (clientes.find((c) => c.id === clienteDetalle.id) || clienteDetalle) : null
  const abonoActual = clienteAbono ? (clientes.find((c) => c.id === clienteAbono.id) || clienteAbono) : null
  const clientesFiltrados = clientes.filter((c) => coincide(busqueda, c.nombre, c.telefono))

  const conDeuda = clientes.filter((c) => Number(c.saldo_pendiente) > 0).length

  return (
    <div className="w-full">
      <div className="flex items-start justify-between mb-5 flex-wrap gap-3 cab-movil">
        <div>
          <h1 className="titulo-pagina">Clientes</h1>
          <p className="subtitulo-pagina">
            {clientes.length} cliente{clientes.length !== 1 ? 's' : ''} registrado{clientes.length !== 1 ? 's' : ''}
            {conDeuda > 0 && ` · ${conDeuda} con saldo pendiente`}
          </p>
        </div>
        <Button onClick={() => setModalNuevo(true)}>
          <Plus size={16} /> Nuevo cliente
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* COLUMNA IZQUIERDA: lista */}
        <div className="lg:col-span-5 tarjeta p-4">
          <div className="relative mb-3">
            <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-500" />
            <Input
              data-buscar placeholder="Buscar cliente..."
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              className="pl-10 !rounded-full"
            />
          </div>

          {cargando ? (
            <p className="p-3 text-sm text-neutral-500">Cargando...</p>
          ) : clientesFiltrados.length === 0 ? (
            <p className="p-3 text-sm text-neutral-500">No se encontraron clientes.</p>
          ) : (
            <div className="space-y-1.5 lg:max-h-[calc(100vh-15rem)] lg:overflow-y-auto pr-0.5">
              {clientesFiltrados.map((c) => {
                const debe = Number(c.saldo_pendiente) > 0
                const sel = detalleActual?.id === c.id
                return (
                  <div
                    key={c.id}
                    onClick={() => cargarDetalleCliente(c)}
                    className={`flex items-center gap-3 rounded-[18px] px-3 py-2.5 cursor-pointer border transition-colors ${
                      sel ? 'bg-white border-white' : 'border-transparent hover:bg-white/60'
                    }`}
                  >
                    <div
                      className={`w-10 h-10 rounded-full flex items-center justify-center text-white font-display text-sm font-bold shrink-0 ${sel ? 'bg-neutral-900' : ''}`}
                      style={sel ? undefined : { backgroundColor: colorAvatar(c.id) }}
                    >
                      {inicialDe(c.nombre)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-display font-semibold text-neutral-900 truncate">{c.nombre}</p>
                      <p className="text-xs text-neutral-500 truncate">{c.telefono || 'Sin teléfono'}</p>
                    </div>
                    {sel && esAncha ? (
                      <span className="pildora bg-neutral-900 text-white">Seleccionado</span>
                    ) : (
                      <span className={`pildora ${debe ? 'bg-tertiary-100 text-tertiary-600' : 'bg-success-50 text-success-600'}`}>
                        Q{Number(c.saldo_pendiente).toFixed(2)}
                      </span>
                    )}
                    {debe && (
                      <div className="flex gap-1">
                        <button
                          onClick={(e) => { e.stopPropagation(); abrirAbono(c, null) }}
                          className="icon-btn"
                          title="Registrar abono"
                        >
                          <Wallet size={15} />
                        </button>
                        {c.telefono && <button
                          onClick={(e) => { e.stopPropagation(); generarMensajeWhatsApp(c) }}
                          className="icon-btn"
                          title="Cobrar por WhatsApp"
                        >
                          <MessageCircle size={15} />
                        </button>}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* COLUMNA DERECHA: detalle (solo en pantalla ancha; en celular se abre como ventana) */}
        {esAncha && (
          <div className="lg:col-span-7 tarjeta-fuerte p-6 lg:sticky lg:top-3 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto">
            {detalleActual ? (
              <DetalleCliente
                cliente={detalleActual}
                ventas={ventasCliente}
                pagos={pagosCliente}
                cargando={cargandoDetalle}
                onCerrar={cerrarDetalle}
                onAbono={abrirAbono}
              />
            ) : (
              <div className="py-16 flex flex-col items-center text-center gap-2 text-neutral-500">
                <div className="w-14 h-14 rounded-full aura flex items-center justify-center text-neutral-700">
                  <Users size={24} />
                </div>
                <p className="font-display font-semibold text-neutral-800">Elige un cliente</p>
                <p className="text-sm">Aquí verás su saldo y su historial de compras a crédito.</p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* MODAL: NUEVO CLIENTE */}
      <Dialog open={modalNuevo} onOpenChange={setModalNuevo}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nuevo cliente</DialogTitle>
          </DialogHeader>
          <form onSubmit={agregarCliente} className="grid gap-3 mt-2">
            <Input placeholder="Nombre *" value={nombre} onChange={(e) => setNombre(e.target.value)} required />
            <Input placeholder="Teléfono (opcional, ej. 55512345)" value={telefono} onChange={(e) => setTelefono(e.target.value)} />
            <DialogFooter className="mt-2">
              <Button type="submit" disabled={guardando} className="w-full">
                {guardando ? 'Guardando...' : 'Guardar cliente'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL: REGISTRAR ABONO */}
      <Dialog open={!!clienteAbono} onOpenChange={(open) => !open && setClienteAbono(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Registrar abono — {clienteAbono?.nombre}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3 mt-2">
            <p className="text-sm text-neutral-500">
              Saldo actual: <span className="font-semibold text-tertiary-500">
                Q{abonoActual ? Number(abonoActual.saldo_pendiente).toFixed(2) : '0.00'}
              </span>
            </p>
            <Input
              placeholder="Monto del abono"
              type="number"
              step="0.01"
              value={montoAbono}
              onChange={(e) => setMontoAbono(e.target.value)}
              autoFocus
            />
            <DialogFooter className="mt-2">
              <Button
                onClick={guardarAbono}
                disabled={guardandoAbono}
                className="w-full"
              >
                {guardandoAbono ? 'Guardando...' : 'Registrar abono'}
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>

      {/* DETALLE EN CELULAR: ventana */}
      {!esAncha && (
        <Dialog open={!!clienteDetalle} onOpenChange={(open) => !open && cerrarDetalle()}>
          <DialogContent size="md" showCloseButton={false}>
            <DialogHeader className="sr-only">
              <DialogTitle>{clienteDetalle?.nombre || 'Cliente'}</DialogTitle>
            </DialogHeader>
            {detalleActual && (
              <DetalleCliente
                cliente={detalleActual}
                ventas={ventasCliente}
                pagos={pagosCliente}
                cargando={cargandoDetalle}
                onCerrar={cerrarDetalle}
                onAbono={abrirAbono}
              />
            )}
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}
