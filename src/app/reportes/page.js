'use client'

import { useState, useEffect, useMemo } from 'react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { RotateCcw, DollarSign, TrendingUp, Package, Ban, Printer, ChevronDown, ChevronUp, Search, Receipt } from 'lucide-react'
import { coincide } from '@/lib/buscar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Table, TableHeader, TableBody, TableRow, TableHead, TableCell,
} from '@/components/ui/table'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/dialog'
import StatCard from '@/components/StatCard'

function fechaDesde(rango) {
  const hoy = new Date()
  if (rango === 'hoy') {
    hoy.setHours(0, 0, 0, 0)
    return hoy.toISOString()
  }
  if (rango === 'semana') {
    hoy.setDate(hoy.getDate() - 7)
    return hoy.toISOString()
  }
  if (rango === 'mes') {
    hoy.setDate(hoy.getDate() - 30)
    return hoy.toISOString()
  }
  return null
}

export default function Reportes() {
  const [vista, setVista] = useState('tickets')
  const [busquedaTicket, setBusquedaTicket] = useState('')
  const [ticketAbierto, setTicketAbierto] = useState(null)

  const [ventas, setVentas] = useState([])
  const [cargandoVentas, setCargandoVentas] = useState(true)
  const [rango, setRango] = useState('semana')

  const [filaDevolucion, setFilaDevolucion] = useState(null)
  const [cantidadDevolver, setCantidadDevolver] = useState('')
  const [motivoDevolucion, setMotivoDevolucion] = useState('')
  const [guardandoDevolucion, setGuardandoDevolucion] = useState(false)

  const [inventario, setInventario] = useState([])
  const [cargandoInventario, setCargandoInventario] = useState(true)

  async function cargarVentas() {
    setCargandoVentas(true)
    // Supabase entrega máximo 1000 filas por consulta: se leen por páginas (hasta 10 000 líneas de venta)
    const desde = fechaDesde(rango)
    const TAM = 1000
    let todas = []
    for (let pagina = 0; pagina < 10; pagina++) {
      let query = supabase
        .from('reporte_ventas')
        .select('*')
        .order('fecha', { ascending: false })
        .order('detalle_id', { ascending: true })
        .range(pagina * TAM, pagina * TAM + TAM - 1)
      if (desde) query = query.gte('fecha', desde)
      const { data, error } = await query
      if (error) {
        toast.error('Error al cargar el reporte', { description: error.message })
        break
      }
      const filas = Array.isArray(data) ? data.filter(Boolean) : []
      todas = todas.concat(filas)
      if (filas.length < TAM) break
    }
    setVentas(todas)
    setCargandoVentas(false)
  }

  async function cargarInventario() {
    setCargandoInventario(true)
    const { data, error } = await supabase.from('reporte_inventario').select('*').order('nombre')
    if (error) toast.error('Error al cargar el inventario', { description: error.message })
    setInventario(Array.isArray(data) ? data.filter(Boolean) : [])
    setCargandoInventario(false)
  }

  useEffect(() => {
    if (vista === 'ventas' || vista === 'tickets') cargarVentas()
    else cargarInventario()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vista, rango])

  function abrirDevolucion(fila) {
    if (!fila) return
    setFilaDevolucion(fila)
    setCantidadDevolver('')
    setMotivoDevolucion('')
  }

  function cerrarModalDevolucion(abierto) {
    if (!abierto) {
      setFilaDevolucion(null)
      setCantidadDevolver('')
      setMotivoDevolucion('')
    }
  }

  const [ventaAAnular, setVentaAAnular] = useState(null)
  const [anulando, setAnulando] = useState(false)

  function abrirConfirmarAnular(ventaId, productoNombre) {
    setVentaAAnular({ id: ventaId, nombre: productoNombre })
  }

  async function confirmarAnularVenta() {
    if (!ventaAAnular) return
    setAnulando(true)

    const { error } = await supabase.rpc('anular_venta_completa', { p_venta_id: ventaAAnular.id })
    if (error) {
      toast.error('Error al anular la venta', { description: error.message })
      setAnulando(false)
      return
    }

    toast.success('Venta anulada', { description: 'Stock y caja ya se ajustaron' })
    setVentaAAnular(null)
    setAnulando(false)
    await cargarVentas()
  }

  async function registrarDevolucion() {
    if (!filaDevolucion) return

    const cantidad = parseInt(cantidadDevolver)
    const vendidos = Number(filaDevolucion.cantidad || 0)
    const yaDevuelto = Number(filaDevolucion.cantidad_devuelta || 0)
    const maxDevolvible = vendidos - yaDevuelto

    if (!cantidad || cantidad <= 0) {
      toast.error('Ingresa una cantidad válida')
      return
    }
    if (cantidad > maxDevolvible) {
      toast.error(`Máximo a devolver: ${maxDevolvible}`)
      return
    }

    setGuardandoDevolucion(true)

    const { error } = await supabase.from('devoluciones').insert({
      detalle_venta_id: filaDevolucion.detalle_id,
      cantidad,
      motivo: motivoDevolucion || null,
    })

    if (error) {
      toast.error('Error al registrar la devolución', { description: error.message })
      setGuardandoDevolucion(false)
      return
    }

    toast.success('Devolución registrada', {
      description: `${filaDevolucion.producto_nombre || 'Producto'} · ${cantidad} unidad${cantidad !== 1 ? 'es' : ''}`,
    })

    setFilaDevolucion(null)
    setCantidadDevolver('')
    setMotivoDevolucion('')
    await cargarVentas()
    setGuardandoDevolucion(false)
  }

  // ===== TICKETS: las líneas de venta se agrupan por venta =====
  const tickets = useMemo(() => {
    const mapa = new Map()
    ventas.forEach((v) => {
      if (!v?.venta_id) return
      if (!mapa.has(v.venta_id)) {
        mapa.set(v.venta_id, {
          id: v.venta_id,
          codigo: String(v.venta_id).replace(/-/g, '').slice(-6).toUpperCase(),
          fecha: v.fecha,
          cliente: v.cliente_nombre || '',
          tipoPago: v.tipo_pago,
          anulada: !!v.anulada,
          lineas: [],
          total: 0,
        })
      }
      const t = mapa.get(v.venta_id)
      t.lineas.push(v)
      t.total += Number(v.subtotal || 0)
    })
    return [...mapa.values()]
  }, [ventas])

  const ticketsFiltrados = tickets.filter((t) =>
    coincide(busquedaTicket, t.codigo, t.cliente, ...t.lineas.map((l) => l.producto_nombre))
  )
  const ticketsValidos = ticketsFiltrados.filter((t) => !t.anulada)
  const totalValidos = ticketsValidos.reduce((s, t) => s + t.total, 0)

  function imprimirComprobante(t) {
    const ventana = window.open('', '_blank', 'width=380,height=650')
    if (!ventana) {
      toast.error('El navegador bloqueó la ventana de impresión', { description: 'Permite ventanas emergentes para este sitio' })
      return
    }
    const esc = (x) => String(x ?? '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]))
    const filas = t.lineas.map((l) => {
      const cant = Number(l.cantidad || 0)
      const sub = Number(l.subtotal || 0)
      return `<tr><td style="padding:2px 0;">${esc(l.producto_nombre || '—')} x${cant}</td><td style="padding:2px 0; text-align:right;">Q${sub.toFixed(2)}</td></tr>`
    }).join('')
    const fecha = t.fecha ? new Date(t.fecha) : null
    ventana.document.write(`
      <html><head><title>Comprobante</title>
      <style>
        body { font-family: 'Courier New', monospace; font-size: 12px; width: 280px; margin: 0 auto; padding: 16px 8px; color: #111; }
        h2 { text-align: center; margin: 0 0 2px; font-size: 15px; }
        p { margin: 2px 0; } .center { text-align: center; }
        table { width: 100%; border-collapse: collapse; margin-top: 10px; }
        hr { border: none; border-top: 1px dashed #999; margin: 8px 0; }
        .total { font-weight: bold; font-size: 14px; border-top: 1px dashed #111; margin-top: 8px; padding-top: 6px; display: flex; justify-content: space-between; }
      </style></head><body>
        <h2>TIENDA SHADDAI</h2>
        <p class="center">Comprobante de venta</p>
        <hr />
        <p>Ticket: #${esc(t.codigo)}</p>
        <p>${fecha ? fecha.toLocaleDateString('es-GT') + ' ' + fecha.toLocaleTimeString('es-GT', { hour: '2-digit', minute: '2-digit' }) : ''}</p>
        <p>Cliente: ${esc(t.cliente || 'Mostrador')}</p>
        <p>Pago: ${t.tipoPago === 'contado' ? 'Contado' : 'Crédito'}</p>
        ${t.anulada ? '<p><b>*** VENTA ANULADA ***</b></p>' : ''}
        <table>${filas}</table>
        <div class="total"><span>TOTAL</span><span>Q${t.total.toFixed(2)}</span></div>
        <p class="center" style="margin-top:14px;">¡Gracias por su compra!</p>
        <script>window.onload = function () { window.print(); }<\/script>
      </body></html>`)
    ventana.document.close()
  }

  const totalCosto = inventario.reduce((s, p) => s + Number(p?.valor_inventario_costo || 0), 0)
  const totalVenta = inventario.reduce((s, p) => s + Number(p?.valor_inventario_venta || 0), 0)
  const gananciaPotencial = inventario.reduce((s, p) => s + Number(p?.ganancia_potencial_stock || 0), 0)

  return (
    <div className="w-full">
      <h1 className="titulo-pagina mb-1">Reportes</h1>
      <p className="text-sm text-neutral-500 mb-5">Ventas, devoluciones e inventario con ganancias</p>

      {/* PESTAÑAS */}
      <div className="flex gap-2 mb-5 grid-movil">
        <button
          onClick={() => setVista('tickets')}
          className={`chip ${
            vista === 'tickets' ? 'chip-on' : 'chip-off'
          }`}
        >
          Tickets
        </button>
        <button
          onClick={() => setVista('ventas')}
          className={`chip ${
            vista === 'ventas' ? 'chip-on' : 'chip-off'
          }`}
        >
          Por producto
        </button>
        <button
          onClick={() => setVista('inventario')}
          className={`chip ${
            vista === 'inventario' ? 'chip-on' : 'chip-off'
          }`}
        >
          Inventario (ganancias)
        </button>
      </div>

      {/* ===== VISTA: TICKETS ===== */}
      {vista === 'tickets' && (
        <>
          <div className="flex flex-wrap items-center gap-2 mb-4 grid-movil">
            <div className="flex gap-1.5 grid-movil ancho-total">
              {[
                { id: 'hoy', label: 'Hoy' },
                { id: 'semana', label: '7 días' },
                { id: 'mes', label: '30 días' },
                { id: 'todo', label: 'Todo' },
              ].map((r) => (
                <button
                  key={r.id}
                  onClick={() => setRango(r.id)}
                  className={`chip ${
                    rango === r.id ? 'chip-on' : 'chip-off'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
            <div className="relative flex-1 min-w-[220px] ancho-total">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
              <Input
                value={busquedaTicket}
                onChange={(e) => setBusquedaTicket(e.target.value)}
                data-buscar placeholder="Buscar por producto, cliente o número de ticket..."
                className="pl-9"
              />
            </div>
          </div>

          {!cargandoVentas && (
            <p className="text-sm text-neutral-500 mb-3">
              <span className="font-semibold text-neutral-800">{ticketsValidos.length}</span> ticket{ticketsValidos.length !== 1 ? 's' : ''} · vendido{' '}
              <span className="font-semibold text-neutral-800">Q{totalValidos.toFixed(2)}</span>
              {ticketsFiltrados.length > ticketsValidos.length && ` · ${ticketsFiltrados.length - ticketsValidos.length} anulado(s)`}
            </p>
          )}

          <div className="flex flex-col gap-2">
            {cargandoVentas ? (
              <p className="p-6 text-sm text-neutral-500 tarjeta">Cargando...</p>
            ) : ticketsFiltrados.length === 0 ? (
              <p className="p-6 text-sm text-neutral-500 tarjeta">No hay tickets en este rango.</p>
            ) : (
              ticketsFiltrados.map((t) => {
                const abierto = ticketAbierto === t.id
                const articulos = t.lineas.reduce((s, l) => s + Number(l.cantidad || 0), 0)
                const fecha = t.fecha ? new Date(t.fecha) : null
                return (
                  <div key={t.id} className={`tarjeta overflow-hidden ${t.anulada ? 'opacity-60' : ''}`}>
                    <button
                      type="button"
                      onClick={() => setTicketAbierto(abierto ? null : t.id)}
                      className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-neutral-50"
                    >
                      <Receipt size={18} className="text-neutral-500 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-neutral-900 flex flex-wrap items-center gap-x-2">
                          <span>Ticket #{t.codigo}</span>
                          {t.anulada && <span className="text-[10px] font-semibold text-tertiary-500">ANULADO</span>}
                          <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                            t.tipoPago === 'contado' ? 'bg-primary-50 text-primary-700' : 'bg-secondary-100 text-neutral-700'
                          }`}>
                            {t.tipoPago === 'contado' ? 'Contado' : 'Crédito'}
                          </span>
                        </p>
                        <p className="text-xs text-neutral-500 truncate">
                          {fecha ? `${fecha.toLocaleDateString('es-GT', { day: '2-digit', month: '2-digit', year: '2-digit' })} · ${fecha.toLocaleTimeString('es-GT', { hour: '2-digit', minute: '2-digit' })}` : '—'}
                          {' · '}{articulos} artículo{articulos !== 1 ? 's' : ''}
                          {' · '}{t.cliente || 'Mostrador'}
                        </p>
                      </div>
                      <span className={`text-base font-extrabold shrink-0 ${t.anulada ? 'line-through text-neutral-500' : 'text-neutral-900'}`}>Q{t.total.toFixed(2)}</span>
                      {abierto ? <ChevronUp size={18} className="text-neutral-500 shrink-0" /> : <ChevronDown size={18} className="text-neutral-500 shrink-0" />}
                    </button>

                    {abierto && (
                      <div className="border-t border-neutral-100 px-4 py-3 bg-neutral-50/60">
                        <div className="grid gap-1.5">
                          {t.lineas.map((l) => {
                            const cant = Number(l.cantidad || 0)
                            const dev = Number(l.cantidad_devuelta || 0)
                            const disponible = cant - dev
                            return (
                              <div key={l.detalle_id} className="flex items-center gap-2 text-sm">
                                <span className="font-medium text-neutral-800 flex-1 min-w-0 truncate">{l.producto_nombre || '—'}</span>
                                <span className="text-neutral-500 shrink-0">×{cant}</span>
                                {dev > 0 && <span className="text-[11px] font-semibold text-tertiary-500 shrink-0">devuelto {dev}</span>}
                                <span className="w-20 text-right font-medium text-neutral-800 shrink-0">Q{Number(l.subtotal || 0).toFixed(2)}</span>
                                {!t.anulada && disponible > 0 ? (
                                  <button
                                    onClick={() => abrirDevolucion(l)}
                                    className="h-8 px-2 rounded-control inline-flex items-center gap-1 text-xs font-semibold text-tertiary-500 hover:bg-tertiary-50 shrink-0"
                                    title="Devolver este producto"
                                  >
                                    <RotateCcw size={13} /> Devolver
                                  </button>
                                ) : <span className="w-[78px] shrink-0" />}
                              </div>
                            )
                          })}
                        </div>
                        <div className="flex flex-wrap gap-2 mt-3 pt-3 border-t border-neutral-200">
                          <Button size="sm" type="button" variant="outline" onClick={() => imprimirComprobante(t)}>
                            <Printer size={15} className="mr-1.5" /> Imprimir comprobante
                          </Button>
                          {!t.anulada && (
                            <Button size="sm"
                              type="button"
                              variant="danger"
                              onClick={() => abrirConfirmarAnular(t.id, `el ticket #${t.codigo} (Q${t.total.toFixed(2)})`)}
                            >
                              <Ban size={15} className="mr-1.5" /> Anular ticket completo
                            </Button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )
              })
            )}
          </div>
        </>
      )}

      {/* ===== VISTA: VENTAS (línea por línea) ===== */}
      {vista === 'ventas' && (
        <>
          <div className="flex gap-1.5 mb-4">
            {[
              { id: 'hoy', label: 'Hoy' },
              { id: 'semana', label: '7 días' },
              { id: 'mes', label: '30 días' },
              { id: 'todo', label: 'Todo' },
            ].map((r) => (
              <button
                key={r.id}
                onClick={() => setRango(r.id)}
                className={`chip ${
                  rango === r.id ? 'chip-on' : 'chip-off'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>

          <div className="tarjeta overflow-hidden">
            {cargandoVentas ? (
              <p className="p-6 text-sm text-neutral-500">Cargando...</p>
            ) : ventas.length === 0 ? (
              <p className="p-6 text-sm text-neutral-500">No hay ventas en este rango.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Fecha</TableHead>
                    <TableHead>Producto</TableHead>
                    <TableHead>Cliente</TableHead>
                    <TableHead>Pago</TableHead>
                    <TableHead>Cant.</TableHead>
                    <TableHead>Subtotal</TableHead>
                    <TableHead>Devuelto</TableHead>
                    <TableHead className="text-right">Acción</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {ventas.filter(Boolean).map((v) => {
                    const cantidad = Number(v?.cantidad || 0)
                    const devuelto = Number(v?.cantidad_devuelta || 0)
                    const disponible = cantidad - devuelto
                    const subtotal = Number(v?.subtotal || 0)

                    return (
                      <TableRow key={v?.detalle_id ?? Math.random()} className={v?.anulada ? 'opacity-40' : ''}>
                        <TableCell className="text-neutral-500 whitespace-nowrap">
                          {v?.fecha
                            ? new Date(v.fecha).toLocaleDateString('es-GT', { day: '2-digit', month: '2-digit', year: '2-digit' })
                            : '—'}
                        </TableCell>
                        <TableCell className={`font-medium text-neutral-800 ${v?.anulada ? 'line-through' : ''}`}>
                          {v?.producto_nombre || '—'}
                          {v?.anulada && <span className="ml-1.5 text-[10px] font-semibold text-tertiary-500 no-underline">ANULADA</span>}
                        </TableCell>
                        <TableCell className="text-neutral-500">{v?.cliente_nombre || 'Mostrador'}</TableCell>
                        <TableCell>
                          <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                            v?.tipo_pago === 'contado' ? 'bg-primary-50 text-primary-600' : 'bg-secondary-100 text-neutral-700'
                          }`}>
                            {v?.tipo_pago === 'contado' ? 'Contado' : 'Crédito'}
                          </span>
                        </TableCell>
                        <TableCell className="text-neutral-700">{cantidad}</TableCell>
                        <TableCell className="font-medium text-neutral-800">Q{subtotal.toFixed(2)}</TableCell>
                        <TableCell className="text-neutral-500">{devuelto > 0 ? devuelto : '—'}</TableCell>
                        <TableCell className="text-right">
                          {!v?.anulada && (
                            <div className="flex items-center justify-end gap-1">
                              {disponible > 0 && (
                                <button
                                  onClick={() => abrirDevolucion(v)}
                                  className="icon-btn icon-btn-danger"
                                  title="Registrar devolución"
                                >
                                  <RotateCcw size={15} />
                                </button>
                              )}
                              <button
                                onClick={() => abrirConfirmarAnular(v.venta_id, `la venta de ${v.producto_nombre || 'este producto'}`)}
                                className="icon-btn"
                                title="Anular venta completa"
                              >
                                <Ban size={15} />
                              </button>
                            </div>
                          )}
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            )}
          </div>
        </>
      )}

      {/* ===== VISTA: INVENTARIO ===== */}
      {vista === 'inventario' && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-5">
            <StatCard icon={DollarSign} color="blue" label="Valor inventario (costo)" value={`Q${totalCosto.toFixed(2)}`} />
            <StatCard icon={TrendingUp} color="green" label="Precio de inventario (venta)" value={`Q${totalVenta.toFixed(2)}`} />
            <StatCard icon={Package} color="purple" label="Ganancia potencial" value={`Q${gananciaPotencial.toFixed(2)}`} />
          </div>

          <div className="tarjeta overflow-hidden">
            {cargandoInventario ? (
              <p className="p-6 text-sm text-neutral-500">Cargando...</p>
            ) : inventario.length === 0 ? (
              <p className="p-6 text-sm text-neutral-500">No hay productos registrados.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Producto</TableHead>
                    <TableHead>Compra</TableHead>
                    <TableHead>Venta</TableHead>
                    <TableHead>Ganancia/u</TableHead>
                    <TableHead>Margen</TableHead>
                    <TableHead>Stock</TableHead>
                    <TableHead className="text-right">Ganancia stock</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {inventario.filter(Boolean).map((p) => (
                    <TableRow key={p?.id ?? Math.random()}>
                      <TableCell className="font-medium text-neutral-800">{p?.nombre || '—'}</TableCell>
                      <TableCell className="text-neutral-500">Q{Number(p?.precio_compra || 0).toFixed(2)}</TableCell>
                      <TableCell className="text-neutral-700">Q{Number(p?.precio_venta || 0).toFixed(2)}</TableCell>
                      <TableCell className="text-primary-600 font-medium">Q{Number(p?.ganancia_unitaria || 0).toFixed(2)}</TableCell>
                      <TableCell className="text-neutral-500">
                        {p?.margen_porcentaje !== null && p?.margen_porcentaje !== undefined ? `${p.margen_porcentaje}%` : '—'}
                      </TableCell>
                      <TableCell className="text-neutral-700">{p?.stock ?? 0}</TableCell>
                      <TableCell className="text-right font-medium text-neutral-800">
                        Q{Number(p?.ganancia_potencial_stock || 0).toFixed(2)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </div>
        </>
      )}

      {/* MODAL CONFIRMAR ANULAR VENTA */}
      <Dialog open={!!ventaAAnular} onOpenChange={(open) => !open && setVentaAAnular(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Anular venta completa</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3 mt-1">
            <p className="text-sm text-neutral-600">
              Vas a anular <span className="font-semibold text-neutral-800">{ventaAAnular?.nombre}</span>.
            </p>
            <ul className="text-xs text-neutral-500 space-y-1 mosaico p-3">
              <li>• Se restaurará el stock de todos sus productos</li>
              <li>• Si fue al contado, se revierte el ingreso en Caja</li>
              <li>• Si fue a crédito, la deuda del cliente baja</li>
              <li className="text-tertiary-500 font-medium">• No se puede deshacer</li>
            </ul>
            <div className="flex gap-2 mt-1">
              <Button
                onClick={confirmarAnularVenta}
                disabled={anulando}
                className="flex-1 bg-tertiary-500 hover:bg-tertiary-600"
              >
                {anulando ? 'Anulando...' : 'Sí, anular venta'}
              </Button>
              <Button
                variant="outline"
                onClick={() => setVentaAAnular(null)}
                disabled={anulando}
                className="flex-1"
              >
                Cancelar
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* MODAL DEVOLUCIÓN */}
      <Dialog open={!!filaDevolucion} onOpenChange={cerrarModalDevolucion}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Registrar devolución</DialogTitle>
          </DialogHeader>
          {filaDevolucion && (
            <div className="grid gap-3 mt-2">
              <p className="text-sm text-neutral-500">
                {filaDevolucion.producto_nombre || 'Producto'} — vendidos {Number(filaDevolucion.cantidad || 0)}, ya devueltos {Number(filaDevolucion.cantidad_devuelta || 0)}
              </p>
              <Input
                placeholder={`Cantidad a devolver (máx ${Number(filaDevolucion.cantidad || 0) - Number(filaDevolucion.cantidad_devuelta || 0)})`}
                type="number"
                value={cantidadDevolver}
                onChange={(e) => setCantidadDevolver(e.target.value)}
                autoFocus
              />
              <Input
                placeholder="Motivo (opcional)"
                value={motivoDevolucion}
                onChange={(e) => setMotivoDevolucion(e.target.value)}
              />
              <DialogFooter className="mt-2">
                <Button
                  onClick={registrarDevolucion}
                  disabled={guardandoDevolucion}
                  className="bg-tertiary-500 hover:bg-tertiary-600 w-full"
                >
                  {guardandoDevolucion ? 'Guardando...' : 'Registrar devolución'}
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
