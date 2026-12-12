'use client'

import { useState, useEffect, useMemo } from 'react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { DollarSign, TrendingUp, Receipt, ShoppingBag, RotateCcw, UserPlus, Wallet, CreditCard } from 'lucide-react'
import {
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip,
  PieChart, Pie, Cell, BarChart, Bar, ScatterChart, Scatter, CartesianGrid, ZAxis,
} from 'recharts'
import StatCard from '@/components/StatCard'
import ChartCard from '@/components/ChartCard'

const COLORES_CATEGORIA = ['#7AB821', '#A8E63D', '#BAE566', '#D0ED97', '#E5F5C4', '#9AA3B0']
const DIAS_SEMANA = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']

function rangoFechas(rango) {
  const hoy = new Date()
  if (rango === 'todo') return { desde: null, desdeAnterior: null, hastaAnterior: null }

  const dias = { '7': 7, '30': 30, '90': 90 }[rango]
  const desde = new Date(hoy); desde.setDate(desde.getDate() - dias)
  const desdeAnterior = new Date(hoy); desdeAnterior.setDate(desdeAnterior.getDate() - dias * 2)

  return { desde: desde.toISOString(), desdeAnterior: desdeAnterior.toISOString(), hastaAnterior: desde.toISOString() }
}

function calcularTotales(filas, costos) {
  let totalVendido = 0
  let gananciaEstimada = 0
  const ventasUnicas = new Set()
  filas.forEach((f) => {
    const cantidadNeta = Number(f.cantidad || 0) - Number(f.cantidad_devuelta || 0)
    if (cantidadNeta <= 0) return
    const precioUnit = Number(f.precio_unitario || 0)
    const costoUnit = costos[f.producto_id] ?? 0
    totalVendido += cantidadNeta * precioUnit
    gananciaEstimada += (precioUnit - costoUnit) * cantidadNeta
    ventasUnicas.add(f.venta_id)
  })
  return { totalVendido, gananciaEstimada, numVentas: ventasUnicas.size }
}

function calcularCambio(actual, anterior) {
  if (anterior === 0) return actual > 0 ? 100 : 0
  return Math.round(((actual - anterior) / anterior) * 100)
}

export default function Estadisticas() {
  const [rango, setRango] = useState('30')
  const [filas, setFilas] = useState([])
  const [filasAnterior, setFilasAnterior] = useState([])
  const [costos, setCostos] = useState({})
  const [clientesNuevos, setClientesNuevos] = useState(0)
  const [cargando, setCargando] = useState(true)

  const COLUMNAS = 'venta_id, fecha, tipo_pago, anulada, cliente_nombre, producto_id, producto_nombre, categoria_nombre, cantidad, precio_unitario, cantidad_devuelta'

  async function cargarCostos() {
    const { data } = await supabase.from('productos').select('id, precio_compra')
    const mapa = {}
    ;(data || []).forEach((p) => { mapa[p.id] = Number(p.precio_compra) || 0 })
    setCostos(mapa)
  }

  async function cargarTodo() {
    setCargando(true)
    const { desde, desdeAnterior, hastaAnterior } = rangoFechas(rango)

    let query = supabase.from('reporte_ventas').select(COLUMNAS).eq('anulada', false)
    if (desde) query = query.gte('fecha', desde)
    const { data, error } = await query
    if (error) {
      toast.error('Error al cargar estadísticas', { description: error.message })
      setFilas([])
    } else {
      setFilas(Array.isArray(data) ? data : [])
    }

    if (desdeAnterior) {
      const { data: dataAnterior } = await supabase
        .from('reporte_ventas').select(COLUMNAS).eq('anulada', false)
        .gte('fecha', desdeAnterior).lt('fecha', hastaAnterior)
      setFilasAnterior(Array.isArray(dataAnterior) ? dataAnterior : [])
    } else {
      setFilasAnterior([])
    }

    let queryClientes = supabase.from('clientes').select('id', { count: 'exact', head: true })
    if (desde) queryClientes = queryClientes.gte('creado_en', desde)
    const { count } = await queryClientes
    setClientesNuevos(count || 0)

    setCargando(false)
  }

  useEffect(() => { cargarCostos() }, [])
  useEffect(() => { cargarTodo() }, [rango])

  const stats = useMemo(() => {
    let totalVendido = 0
    let gananciaEstimada = 0
    let totalContado = 0
    let totalCredito = 0
    let cantidadBruta = 0
    let cantidadDevuelta = 0
    const ventasUnicas = new Set()
    const porDia = {}
    const porCategoria = {}
    const porProducto = {}
    const porCliente = {}
    const porHora = Array(24).fill(0)
    const porDiaSemana = Array(7).fill(0)

    filas.forEach((f) => {
      const cantidadNeta = Number(f.cantidad || 0) - Number(f.cantidad_devuelta || 0)
      cantidadBruta += Number(f.cantidad || 0)
      cantidadDevuelta += Number(f.cantidad_devuelta || 0)
      if (cantidadNeta <= 0) return

      const precioUnit = Number(f.precio_unitario || 0)
      const montoNeto = cantidadNeta * precioUnit
      const costoUnit = costos[f.producto_id] ?? 0

      totalVendido += montoNeto
      gananciaEstimada += (precioUnit - costoUnit) * cantidadNeta
      ventasUnicas.add(f.venta_id)

      if (f.tipo_pago === 'contado') totalContado += montoNeto
      else totalCredito += montoNeto

      if (f.fecha) {
        const fechaObj = new Date(f.fecha)
        porHora[fechaObj.getHours()] += montoNeto
        porDiaSemana[fechaObj.getDay()] += montoNeto
      }

      const dia = f.fecha ? new Date(f.fecha).toISOString().slice(0, 10) : 'Sin fecha'
      porDia[dia] = (porDia[dia] || 0) + montoNeto

      const cat = f.categoria_nombre || 'Sin categoría'
      porCategoria[cat] = (porCategoria[cat] || 0) + montoNeto

      const prod = f.producto_nombre || 'Producto'
      if (!porProducto[prod]) porProducto[prod] = { cantidad: 0, monto: 0 }
      porProducto[prod].cantidad += cantidadNeta
      porProducto[prod].monto += montoNeto

      if (f.cliente_nombre) {
        porCliente[f.cliente_nombre] = (porCliente[f.cliente_nombre] || 0) + montoNeto
      }
    })

    const numVentas = ventasUnicas.size
    const ticketPromedio = numVentas > 0 ? totalVendido / numVentas : 0
    const tasaDevolucion = cantidadBruta > 0 ? (cantidadDevuelta / cantidadBruta) * 100 : 0

    const serieDias = Object.entries(porDia)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([dia, monto]) => ({
        dia: dia === 'Sin fecha' ? dia : new Date(dia).toLocaleDateString('es-GT', { day: '2-digit', month: '2-digit' }),
        monto: Number(monto.toFixed(2)),
      }))

    const totalCategorias = Object.values(porCategoria).reduce((a, b) => a + b, 0)
    const serieCategorias = Object.entries(porCategoria)
      .sort(([, a], [, b]) => b - a)
      .map(([nombre, monto], i) => ({
        nombre,
        monto: Number(monto.toFixed(2)),
        porcentaje: totalCategorias > 0 ? Math.round((monto / totalCategorias) * 100) : 0,
        color: COLORES_CATEGORIA[i % COLORES_CATEGORIA.length],
      }))

    const topProductos = Object.entries(porProducto)
      .sort(([, a], [, b]) => b.monto - a.monto)
      .slice(0, 5)
      .map(([nombre, v]) => ({ nombre, ...v }))

    const topClientes = Object.entries(porCliente)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 5)
      .map(([nombre, monto]) => ({ nombre, monto }))

    const serieHoras = porHora.map((monto, hora) => ({ hora: `${hora}h`, monto: Number(monto.toFixed(2)) }))
    const serieDiaSemana = porDiaSemana.map((monto, i) => ({ dia: DIAS_SEMANA[i], monto: Number(monto.toFixed(2)) }))

    const dispersion = Object.entries(porProducto)
      .filter(([, v]) => v.cantidad > 0)
      .map(([nombre, v]) => ({
        nombre,
        precio: Number((v.monto / v.cantidad).toFixed(2)),
        cantidad: v.cantidad,
      }))

    const totalPagos = totalContado + totalCredito
    const porcentajeContado = totalPagos > 0 ? Math.round((totalContado / totalPagos) * 100) : 0

    return {
      totalVendido, gananciaEstimada, numVentas, ticketPromedio, serieDias, serieCategorias, topProductos, topClientes,
      serieHoras, serieDiaSemana, dispersion, tasaDevolucion, totalContado, totalCredito, porcentajeContado,
    }
  }, [filas, costos])

  const statsAnterior = useMemo(() => calcularTotales(filasAnterior, costos), [filasAnterior, costos])

  const hayComparacion = rango !== 'todo'
  const cambioVentas = hayComparacion ? calcularCambio(stats.totalVendido, statsAnterior.totalVendido) : null
  const cambioGanancia = hayComparacion ? calcularCambio(stats.gananciaEstimada, statsAnterior.gananciaEstimada) : null

  const maxProducto = stats.topProductos[0]?.monto || 1
  const maxCliente = stats.topClientes[0]?.monto || 1

  return (
    <div className="w-full">
      <div className="flex items-center justify-between mb-5 flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-neutral-900">Estadísticas</h1>
          <p className="text-sm text-neutral-500 mt-1">Basado en tus ventas reales</p>
        </div>
        <div className="flex gap-1.5">
          {[
            { id: '7', label: '7 días' },
            { id: '30', label: '30 días' },
            { id: '90', label: '90 días' },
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
      </div>

      {cargando ? (
        <p className="text-sm text-neutral-500 p-5">Cargando...</p>
      ) : filas.length === 0 ? (
        <p className="text-sm text-neutral-500 p-5 bg-white rounded-2xl border border-neutral-200">
          No hay ventas registradas en este rango todavía.
        </p>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
            <StatCard
              icon={DollarSign} color="green" label="Total vendido" value={`Q${stats.totalVendido.toFixed(2)}`}
              change={cambioVentas === null ? undefined : cambioVentas} changeLabel="vs período anterior"
            />
            <StatCard
              icon={TrendingUp} color="blue" label="Ganancia estimada" value={`Q${stats.gananciaEstimada.toFixed(2)}`}
              change={cambioGanancia === null ? undefined : cambioGanancia} changeLabel="vs período anterior"
            />
            <StatCard icon={Receipt} color="purple" label="Ticket promedio" value={`Q${stats.ticketPromedio.toFixed(2)}`} />
            <StatCard icon={ShoppingBag} color="orange" label="Ventas realizadas" value={stats.numVentas} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-5">
            <StatCard icon={RotateCcw} color="orange" label="Tasa de devoluciones" value={`${stats.tasaDevolucion.toFixed(1)}%`} />
            <StatCard icon={UserPlus} color="blue" label="Clientes nuevos" value={clientesNuevos} />
            <ChartCard title="Contado vs Crédito">
              <div className="flex items-center justify-between mb-2">
                <span className="flex items-center gap-1.5 text-xs text-neutral-500"><Wallet size={13} className="text-primary-600" /> Contado</span>
                <span className="text-xs font-semibold text-neutral-800">Q{stats.totalContado.toFixed(2)}</span>
              </div>
              <div className="h-2 bg-neutral-100 rounded-full overflow-hidden mb-3">
                <div className="h-full bg-primary-400 rounded-full" style={{ width: `${stats.porcentajeContado}%` }} />
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs text-neutral-500"><CreditCard size={13} className="text-neutral-600" /> Crédito</span>
                <span className="text-xs font-semibold text-neutral-800">Q{stats.totalCredito.toFixed(2)}</span>
              </div>
            </ChartCard>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-5">
            <div className="lg:col-span-2">
              <ChartCard title="Ventas por día">
                <ResponsiveContainer width="100%" height={220}>
                  <AreaChart data={stats.serieDias}>
                    <defs>
                      <linearGradient id="colorEstad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#7AB821" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#7AB821" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <XAxis dataKey="dia" tick={{ fontSize: 11, fill: '#9AA3B0' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{ borderRadius: 12, border: '1px solid #DDE1E6', fontSize: 13 }}
                      formatter={(value) => [`Q${value}`, 'Ventas']}
                    />
                    <Area type="monotone" dataKey="monto" stroke="#7AB821" strokeWidth={2.5} fill="url(#colorEstad)" />
                  </AreaChart>
                </ResponsiveContainer>
              </ChartCard>
            </div>

            <ChartCard title="Ventas por categoría">
              <div className="flex items-center gap-3">
                <ResponsiveContainer width="45%" height={150}>
                  <PieChart>
                    <Pie
                      data={stats.serieCategorias}
                      dataKey="monto"
                      nameKey="nombre"
                      innerRadius={35}
                      outerRadius={60}
                      paddingAngle={2}
                    >
                      {stats.serieCategorias.map((c) => (
                        <Cell key={c.nombre} fill={c.color} />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
                <ul className="flex-1 space-y-1.5 max-h-40 overflow-y-auto">
                  {stats.serieCategorias.map((c) => (
                    <li key={c.nombre} className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-1.5 text-neutral-600 truncate">
                        <span className="w-2 h-2 rounded-full shrink-0" style={{ background: c.color }} />
                        {c.nombre}
                      </span>
                      <span className="font-semibold text-neutral-800 shrink-0">{c.porcentaje}%</span>
                    </li>
                  ))}
                </ul>
              </div>
            </ChartCard>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-5">
            <ChartCard title="Ventas por hora del día">
              <ResponsiveContainer width="100%" height={180}>
                <BarChart data={stats.serieHoras}>
                  <XAxis dataKey="hora" tick={{ fontSize: 10, fill: '#9AA3B0' }} axisLine={false} tickLine={false} interval={2} />
                  <Tooltip
                    contentStyle={{ borderRadius: 12, border: '1px solid #DDE1E6', fontSize: 13 }}
                    formatter={(value) => [`Q${value}`, 'Ventas']}
                  />
                  <Bar dataKey="monto" fill="#A8E63D" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="Ventas por día de la semana">
              <ResponsiveContainer width="100%" height={180}>
                <BarChart data={stats.serieDiaSemana}>
                  <XAxis dataKey="dia" tick={{ fontSize: 11, fill: '#9AA3B0' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{ borderRadius: 12, border: '1px solid #DDE1E6', fontSize: 13 }}
                    formatter={(value) => [`Q${value}`, 'Ventas']}
                  />
                  <Bar dataKey="monto" fill="#7AB821" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>

          <div className="mb-5">
            <ChartCard title="Precio vs cantidad vendida por producto">
              <p className="text-xs text-neutral-400 mb-2">
                Cada punto es un producto — arriba a la derecha: caro y muy vendido. Abajo a la derecha: barato pero de alto volumen.
              </p>
              <ResponsiveContainer width="100%" height={240}>
                <ScatterChart margin={{ top: 10, right: 20, bottom: 10, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#EEF0F3" />
                  <XAxis type="number" dataKey="cantidad" name="Cantidad vendida" tick={{ fontSize: 11, fill: '#9AA3B0' }} />
                  <YAxis type="number" dataKey="precio" name="Precio" tick={{ fontSize: 11, fill: '#9AA3B0' }} tickFormatter={(v) => `Q${v}`} />
                  <ZAxis range={[80, 80]} />
                  <Tooltip
                    cursor={{ strokeDasharray: '3 3' }}
                    content={({ active, payload }) => {
                      if (!active || !payload?.[0]) return null
                      const d = payload[0].payload
                      return (
                        <div style={{ background: 'white', borderRadius: 12, border: '1px solid #DDE1E6', padding: '8px 12px', fontSize: 13 }}>
                          <p style={{ fontWeight: 600, color: '#202020' }}>{d.nombre}</p>
                          <p style={{ color: '#6B6B6B' }}>Q{d.precio} · {d.cantidad} vendidos</p>
                        </div>
                      )
                    }}
                  />
                  <Scatter data={stats.dispersion} fill="#A8E63D" fillOpacity={0.7} />
                </ScatterChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <ChartCard title="Top 5 productos más vendidos">
              <div className="space-y-3">
                {stats.topProductos.map((p) => (
                  <div key={p.nombre}>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-neutral-700 font-medium truncate">{p.nombre}</span>
                      <span className="text-neutral-500 shrink-0 ml-2">Q{p.monto.toFixed(2)} · {p.cantidad}u</span>
                    </div>
                    <div className="h-1.5 bg-neutral-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-primary-500 rounded-full"
                        style={{ width: `${(p.monto / maxProducto) * 100}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </ChartCard>

            <ChartCard title="Top 5 clientes (crédito)">
              {stats.topClientes.length === 0 ? (
                <p className="text-sm text-neutral-400">No hay ventas a crédito en este rango.</p>
              ) : (
                <div className="space-y-3">
                  {stats.topClientes.map((c) => (
                    <div key={c.nombre}>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-neutral-700 font-medium truncate">{c.nombre}</span>
                        <span className="text-neutral-500 shrink-0 ml-2">Q{c.monto.toFixed(2)}</span>
                      </div>
                      <div className="h-1.5 bg-neutral-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-secondary-400 rounded-full"
                          style={{ width: `${(c.monto / maxCliente) * 100}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </ChartCard>
          </div>
        </>
      )}
    </div>
  )
}
