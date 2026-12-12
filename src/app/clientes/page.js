'use client'

import { useState, useEffect } from 'react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { coincide, palabras } from '@/lib/buscar'
import { useDatos } from '@/lib/DatosContext'
import { colorAvatar, inicialDe } from '@/lib/avatarColor'
import { Plus, Search, MessageCircle, Wallet, Receipt } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import {
  Table, TableHeader, TableBody, TableRow, TableHead, TableCell,
} from '@/components/ui/table'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/dialog'

export default function Clientes() {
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
    const { error } = await supabase.from('clientes').insert({ nombre, telefono })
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
    const telefonoLimpio = cliente.telefono.replace(/[^0-9]/g, '')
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
    if (monto > Number(clienteAbono.saldo_pendiente)) {
      const confirmar = window.confirm(`El abono (Q${monto.toFixed(2)}) es mayor que la deuda. ¿Continuar?`)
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

    setClienteAbono(null)
    setMontoAbono('')
    cargarClientes(true)
    setGuardandoAbono(false)

    // Si el detalle de este cliente está abierto, refrescarlo también
    if (clienteDetalle?.id === clienteAbono.id) {
      cargarDetalleCliente(clienteAbono)
    }
  }

  async function cargarDetalleCliente(cliente) {
    setCargandoDetalle(true)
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

  const clientesFiltrados = clientes.filter((c) => coincide(busqueda, c.nombre, c.telefono))

  return (
    <div className="w-full">
      <div className="flex items-center justify-between mb-5 flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-neutral-900">Clientes</h1>
          <p className="text-sm text-neutral-500 mt-1">
            {clientes.length} cliente{clientes.length !== 1 ? 's' : ''} registrado{clientes.length !== 1 ? 's' : ''}
          </p>
        </div>
        <Button onClick={() => setModalNuevo(true)} className="bg-neutral-900 hover:bg-neutral-800">
          <Plus size={16} className="mr-1" /> Nuevo cliente
        </Button>
      </div>

      <div className="relative max-w-sm mb-4">
        <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400" />
        <Input
          placeholder="Buscar cliente..."
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          className="pl-9 rounded-md bg-white"
        />
      </div>

      <div className="bg-white rounded-2xl border border-neutral-200 overflow-hidden">
        {cargando ? (
          <p className="p-6 text-sm text-neutral-500">Cargando...</p>
        ) : clientesFiltrados.length === 0 ? (
          <p className="p-6 text-sm text-neutral-500">No se encontraron clientes.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nombre</TableHead>
                <TableHead>Teléfono</TableHead>
                <TableHead>Saldo</TableHead>
                <TableHead className="text-right">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {clientesFiltrados.map((c) => {
                const debe = Number(c.saldo_pendiente) > 0
                return (
                  <TableRow
                    key={c.id}
                    onClick={() => cargarDetalleCliente(c)}
                    className="cursor-pointer hover:bg-neutral-50"
                  >
                    <TableCell className="font-medium text-neutral-800">
                      <div className="flex items-center gap-2.5">
                        <div
                          className="w-7 h-7 rounded-full flex items-center justify-center text-white text-[11px] font-bold shrink-0"
                          style={{ backgroundColor: colorAvatar(c.id) }}
                        >
                          {inicialDe(c.nombre)}
                        </div>
                        {c.nombre}
                      </div>
                    </TableCell>
                    <TableCell className="text-neutral-500">{c.telefono}</TableCell>
                    <TableCell>
                      {debe ? (
                        <Badge className="bg-tertiary-50 text-tertiary-500 hover:bg-tertiary-50">
                          Q{Number(c.saldo_pendiente).toFixed(2)}
                        </Badge>
                      ) : (
                        <Badge className="bg-primary-50 text-primary-600 hover:bg-primary-50">
                          Q0.00
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        {debe && (
                          <>
                            <button
                              onClick={(e) => { e.stopPropagation(); abrirAbono(c, null) }}
                              className="w-8 h-8 rounded-lg flex items-center justify-center text-neutral-500 hover:bg-neutral-100"
                              title="Registrar abono"
                            >
                              <Wallet size={15} />
                            </button>
                            <button
                              onClick={(e) => { e.stopPropagation(); generarMensajeWhatsApp(c) }}
                              className="w-8 h-8 rounded-lg flex items-center justify-center text-primary-600 hover:bg-primary-50"
                              title="Cobrar por WhatsApp"
                            >
                              <MessageCircle size={15} />
                            </button>
                          </>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        )}
      </div>

      {/* MODAL: NUEVO CLIENTE */}
      <Dialog open={modalNuevo} onOpenChange={setModalNuevo}>
        <DialogContent className="rounded-2xl">
          <DialogHeader>
            <DialogTitle>Nuevo cliente</DialogTitle>
          </DialogHeader>
          <form onSubmit={agregarCliente} className="grid gap-3 mt-2">
            <Input placeholder="Nombre *" value={nombre} onChange={(e) => setNombre(e.target.value)} required />
            <Input placeholder="Teléfono * (ej. 55512345)" value={telefono} onChange={(e) => setTelefono(e.target.value)} required />
            <DialogFooter className="mt-2">
              <Button type="submit" disabled={guardando} className="bg-neutral-900 hover:bg-neutral-800 w-full">
                {guardando ? 'Guardando...' : 'Guardar cliente'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL: REGISTRAR ABONO */}
      <Dialog open={!!clienteAbono} onOpenChange={(open) => !open && setClienteAbono(null)}>
        <DialogContent className="rounded-2xl">
          <DialogHeader>
            <DialogTitle>Registrar abono — {clienteAbono?.nombre}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3 mt-2">
            <p className="text-sm text-neutral-500">
              Saldo actual: <span className="font-semibold text-tertiary-500">
                Q{clienteAbono ? Number(clienteAbono.saldo_pendiente).toFixed(2) : '0.00'}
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
                className="bg-neutral-900 hover:bg-neutral-800 w-full"
              >
                {guardandoAbono ? 'Guardando...' : 'Registrar abono'}
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>

      {/* MODAL: DETALLE DEL CLIENTE */}
      <Dialog open={!!clienteDetalle} onOpenChange={(open) => !open && cerrarDetalle()}>
        <DialogContent className="rounded-2xl max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2.5">
              {clienteDetalle && (
                <div
                  className="w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-bold shrink-0"
                  style={{ backgroundColor: colorAvatar(clienteDetalle.id) }}
                >
                  {inicialDe(clienteDetalle.nombre)}
                </div>
              )}
              {clienteDetalle?.nombre}
            </DialogTitle>
          </DialogHeader>

          {cargandoDetalle ? (
            <p className="text-sm text-neutral-500 py-4">Cargando...</p>
          ) : (
            <div className="grid gap-4 mt-1">
              <div className="bg-neutral-50 rounded-2xl p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs text-neutral-500">Saldo pendiente</p>
                  <p className="text-xl font-bold text-tertiary-500">
                    Q{clienteDetalle ? Number(clienteDetalle.saldo_pendiente).toFixed(2) : '0.00'}
                  </p>
                </div>
                {Number(clienteDetalle?.saldo_pendiente) > 0 && (
                  <Button
                    onClick={() => abrirAbono(clienteDetalle, clienteDetalle.saldo_pendiente)}
                    className="bg-neutral-900 hover:bg-neutral-800"
                    size="sm"
                  >
                    Pagar todo
                  </Button>
                )}
              </div>

              <div>
                <p className="text-xs font-semibold text-neutral-400 uppercase mb-2">Compras a crédito</p>
                {ventasCliente.length === 0 ? (
                  <p className="text-sm text-neutral-400">Sin compras a crédito todavía.</p>
                ) : (
                  <div className="space-y-2">
                    {ventasCliente.map((v) => {
                      const items = (v.detalle_ventas || [])
                        .map((d) => `${d.productos?.nombre || d.nombre_libre || 'Producto'} x${d.cantidad}`)
                        .join(', ')
                      return (
                        <div
                          key={v.id}
                          className={`border border-neutral-100 rounded-xl p-3 ${v.anulada ? 'opacity-40' : ''}`}
                        >
                          <div className="flex items-center justify-between mb-1">
                            <p className="text-xs text-neutral-400">
                              {new Date(v.fecha).toLocaleDateString('es-GT', { day: 'numeric', month: 'long', year: 'numeric' })}
                              {' · '}
                              {new Date(v.fecha).toLocaleTimeString('es-GT', { hour: '2-digit', minute: '2-digit' })}
                              {v.anulada && ' · ANULADA'}
                            </p>
                            <p className="text-sm font-semibold text-neutral-800">Q{Number(v.total).toFixed(2)}</p>
                          </div>
                          <p className="text-xs text-neutral-600 mb-2">{items || 'Sin detalle'}</p>
                          {!v.anulada && (
                            <button
                              onClick={() => abrirAbono(clienteDetalle, v.total)}
                              className="text-xs font-medium text-primary-600 hover:underline flex items-center gap-1"
                            >
                              <Receipt size={12} /> Pagar esta compra (Q{Number(v.total).toFixed(2)})
                            </button>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>

              {pagosCliente.length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-neutral-400 uppercase mb-2">Abonos ya realizados</p>
                  <div className="space-y-1.5">
                    {pagosCliente.map((p) => (
                      <div key={p.id} className="flex items-center justify-between text-xs text-neutral-500">
                        <span>
                          {new Date(p.fecha).toLocaleDateString('es-GT', { day: 'numeric', month: 'long', year: 'numeric' })}
                          {' · '}
                          {new Date(p.fecha).toLocaleTimeString('es-GT', { hour: '2-digit', minute: '2-digit' })}
                        </span>
                        <span className="font-medium text-primary-600">Q{Number(p.monto).toFixed(2)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
