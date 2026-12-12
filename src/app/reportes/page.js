'use client'

import { useState, useEffect } from 'react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { RotateCcw, DollarSign, TrendingUp, Package, Ban } from 'lucide-react'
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
  const [vista, setVista] = useState('ventas')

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
    let query = supabase.from('reporte_ventas').select('*').order('fecha', { ascending: false })
    const desde = fechaDesde(rango)
    if (desde) query = query.gte('fecha', desde)

    const { data, error } = await query
    if (error) toast.error('Error al cargar el reporte', { description: error.message })
    setVentas(Array.isArray(data) ? data.filter(Boolean) : [])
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
    if (vista === 'ventas') cargarVentas()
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

  const totalCosto = inventario.reduce((s, p) => s + Number(p?.valor_inventario_costo || 0), 0)
  const totalVenta = inventario.reduce((s, p) => s + Number(p?.valor_inventario_venta || 0), 0)
  const gananciaPotencial = inventario.reduce((s, p) => s + Number(p?.ganancia_potencial_stock || 0), 0)

  return (
    <div className="w-full">
      <h1 className="text-2xl font-bold text-neutral-900 mb-1">Reportes</h1>
      <p className="text-sm text-neutral-500 mb-5">Ventas, devoluciones e inventario con ganancias</p>

      {/* PESTAÑAS */}
      <div className="flex gap-2 mb-5">
        <button
          onClick={() => setVista('ventas')}
          className={`px-5 py-2.5 rounded-md text-sm font-medium transition-colors ${
            vista === 'ventas' ? 'bg-neutral-900 text-white' : 'bg-white text-neutral-500 border border-neutral-200'
          }`}
        >
          Ventas recientes
        </button>
        <button
          onClick={() => setVista('inventario')}
          className={`px-5 py-2.5 rounded-md text-sm font-medium transition-colors ${
            vista === 'inventario' ? 'bg-neutral-900 text-white' : 'bg-white text-neutral-500 border border-neutral-200'
          }`}
        >
          Inventario (ganancias)
        </button>
      </div>

      {/* ===== VISTA: VENTAS ===== */}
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
                className={`px-4 py-2 rounded-md text-xs font-medium transition-colors ${
                  rango === r.id ? 'bg-neutral-800 text-white' : 'bg-white text-neutral-500 border border-neutral-200'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>

          <div className="bg-white rounded-2xl border border-neutral-200 overflow-hidden">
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
                                  className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-tertiary-500 hover:bg-tertiary-50"
                                  title="Registrar devolución"
                                >
                                  <RotateCcw size={15} />
                                </button>
                              )}
                              <button
                                onClick={() => abrirConfirmarAnular(v.venta_id, v.producto_nombre)}
                                className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700"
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

          <div className="bg-white rounded-2xl border border-neutral-200 overflow-hidden">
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
        <DialogContent className="rounded-2xl">
          <DialogHeader>
            <DialogTitle>Anular venta completa</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3 mt-1">
            <p className="text-sm text-neutral-600">
              Vas a anular la venta de <span className="font-semibold text-neutral-800">{ventaAAnular?.nombre}</span>.
            </p>
            <ul className="text-xs text-neutral-500 space-y-1 bg-neutral-50 rounded-xl p-3">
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
        <DialogContent className="rounded-2xl">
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
