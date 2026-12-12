'use client'

import { useState, useEffect } from 'react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import Link from 'next/link'
import {
  TrendingUp, Package, Users, Wallet, ChevronRight, Eye, Pencil, Check, DollarSign,
} from 'lucide-react'
import { colorAvatar, inicialDe } from '@/lib/avatarColor'
import {
  ResponsiveContainer, AreaChart, Area, XAxis, Tooltip,
  PieChart, Pie, Cell,
} from 'recharts'
import StatCard from '@/components/StatCard'
import ChartCard from '@/components/ChartCard'
import {
  Table, TableHeader, TableBody, TableRow, TableHead, TableCell,
} from '@/components/ui/table'

const COLORES_CATEGORIA = ['#7AB821', '#A8E63D', '#BAE566', '#D0ED97', '#E5F5C4', '#9AA3B0']

function inicioDe(offsetDias = 0) {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() - offsetDias)
  return d
}

function inicioDeMes(offsetMeses = 0) {
  const d = new Date()
  d.setMonth(d.getMonth() - offsetMeses, 1)
  d.setHours(0, 0, 0, 0)
  return d
}

function variacion(actual, anterior) {
  if (anterior > 0) return ((actual - anterior) / anterior) * 100
  return actual > 0 ? 100 : 0
}

export default function Dashboard() {
  const [nombreUsuario, setNombreUsuario] = useState('')
  const [cargando, setCargando] = useState(true)

  const [ventasHoy, setVentasHoy] = useState(0)
  const [ventasAyer, setVentasAyer] = useState(0)
  const [ventasMes, setVentasMes] = useState(0)
  const [ventasMesAnterior, setVentasMesAnterior] = useState(0)

  const [totalProductos, setTotalProductos] = useState(0)
  const [productosNuevosHoy, setProductosNuevosHoy] = useState(0)
  const [totalClientes, setTotalClientes] = useState(0)
  const [clientesNuevosMes, setClientesNuevosMes] = useState(0)

  const [serie7dias, setSerie7dias] = useState([])
  const [serieCategorias, setSerieCategorias] = useState([])

  const [metaMensual, setMetaMensual] = useState(60000)
  const [editandoMeta, setEditandoMeta] = useState(false)
  const [metaInput, setMetaInput] = useState('')
  const [valorInventario, setValorInventario] = useState(0)
  const [clientesConDeuda, setClientesConDeuda] = useState([])

  const hoy = new Date().toLocaleDateString('es-GT', { day: '2-digit', month: 'long', year: 'numeric' })

  async function cargarTodo() {
    setCargando(true)

    const { data: { user } } = await supabase.auth.getUser()
    if (user) {
      const { data: perfil } = await supabase.from('perfiles').select('nombre').eq('id', user.id).single()
      setNombreUsuario(perfil?.nombre || user.email.split('@')[0])
    }

    const inicioHoy = inicioDe(0)
    const inicioAyer = inicioDe(1)
    const inicioMesActual = inicioDeMes(0)
    const inicioMesPrevio = inicioDeMes(1)

    const { data: ventas } = await supabase
      .from('ventas')
      .select('total, fecha')
      .eq('anulada', false)
      .gte('fecha', inicioMesPrevio.toISOString())

    const filas = ventas || []

    const sumaEntre = (desde, hasta) =>
      filas
        .filter((v) => {
          const f = new Date(v.fecha)
          return f >= desde && (!hasta || f < hasta)
        })
        .reduce((s, v) => s + Number(v.total || 0), 0)

    setVentasHoy(sumaEntre(inicioHoy))
    setVentasAyer(sumaEntre(inicioAyer, inicioHoy))
    setVentasMes(sumaEntre(inicioMesActual))
    setVentasMesAnterior(sumaEntre(inicioMesPrevio, inicioMesActual))

    // Serie de los últimos 7 días
    const inicio7 = inicioDe(6)
    const porDia = {}
    for (let i = 6; i >= 0; i--) {
      const d = inicioDe(i)
      const clave = d.toISOString().slice(0, 10)
      porDia[clave] = 0
    }
    filas
      .filter((v) => new Date(v.fecha) >= inicio7)
      .forEach((v) => {
        const clave = new Date(v.fecha).toISOString().slice(0, 10)
        if (porDia[clave] !== undefined) porDia[clave] += Number(v.total || 0)
      })
    setSerie7dias(
      Object.entries(porDia).map(([clave, monto]) => ({
        dia: new Date(clave).toLocaleDateString('es-GT', { weekday: 'short' }),
        ventas: Number(monto.toFixed(2)),
      }))
    )

    // Productos
    const { count: countProductos } = await supabase
      .from('productos').select('id', { count: 'exact', head: true }).eq('activo', true)
    const { count: countProductosHoy } = await supabase
      .from('productos').select('id', { count: 'exact', head: true })
      .eq('activo', true).gte('creado_en', inicioHoy.toISOString())
    setTotalProductos(countProductos || 0)
    setProductosNuevosHoy(countProductosHoy || 0)

    // Clientes
    const { count: countClientes } = await supabase
      .from('clientes').select('id', { count: 'exact', head: true })
    const { count: countClientesMes } = await supabase
      .from('clientes').select('id', { count: 'exact', head: true })
      .gte('creado_en', inicioMesActual.toISOString())
    setTotalClientes(countClientes || 0)
    setClientesNuevosMes(countClientesMes || 0)

    // Ventas por categoría (mes actual)
    const { data: reporteMes } = await supabase
      .from('reporte_ventas')
      .select('categoria_nombre, precio_unitario, cantidad, cantidad_devuelta')
      .eq('anulada', false)
      .gte('fecha', inicioMesActual.toISOString())

    const porCategoria = {}
    ;(reporteMes || []).forEach((f) => {
      const neto = Number(f.cantidad || 0) - Number(f.cantidad_devuelta || 0)
      if (neto <= 0) return
      const monto = neto * Number(f.precio_unitario || 0)
      const cat = f.categoria_nombre || 'Sin categoría'
      porCategoria[cat] = (porCategoria[cat] || 0) + monto
    })
    const totalCat = Object.values(porCategoria).reduce((a, b) => a + b, 0)
    setSerieCategorias(
      Object.entries(porCategoria)
        .sort(([, a], [, b]) => b - a)
        .map(([nombre, monto], i) => ({
          nombre,
          valor: totalCat > 0 ? Math.round((monto / totalCat) * 100) : 0,
          color: COLORES_CATEGORIA[i % COLORES_CATEGORIA.length],
        }))
    )

    // Meta mensual
    const { data: config } = await supabase
      .from('configuracion').select('valor').eq('clave', 'meta_mensual').single()
    if (config?.valor) setMetaMensual(Number(config.valor))

    // Valor de inventario (a costo)
    const { data: productosActivos } = await supabase
      .from('productos').select('precio_compra, stock').eq('activo', true)
    const valorCosto = (productosActivos || []).reduce(
      (s, p) => s + Number(p.precio_compra || 0) * Number(p.stock || 0), 0
    )
    setValorInventario(valorCosto)

    // Clientes con mayor deuda
    const { data: deudores } = await supabase
      .from('clientes_con_saldo')
      .select('id, nombre, saldo_pendiente')
      .gt('saldo_pendiente', 0)
      .order('saldo_pendiente', { ascending: false })
      .limit(5)
    setClientesConDeuda(deudores || [])

    setCargando(false)
  }

  useEffect(() => { cargarTodo() }, [])

  function abrirEditarMeta() {
    setMetaInput(String(metaMensual))
    setEditandoMeta(true)
  }

  async function guardarMeta() {
    const nuevo = parseFloat(metaInput)
    if (isNaN(nuevo) || nuevo <= 0) {
      toast.error('Ingresa un monto válido')
      return
    }
    const { error } = await supabase
      .from('configuracion')
      .upsert({ clave: 'meta_mensual', valor: String(nuevo) })

    if (error) {
      toast.error('Error al guardar la meta', { description: error.message })
      return
    }
    setMetaMensual(nuevo)
    setEditandoMeta(false)
    toast.success('Meta actualizada', { description: `Q${nuevo.toLocaleString()}.00` })
  }

  const cambioHoy = variacion(ventasHoy, ventasAyer)
  const cambioMes = variacion(ventasMes, ventasMesAnterior)
  const porcentajeMeta = metaMensual > 0 ? Math.min(Math.round((ventasMes / metaMensual) * 100), 999) : 0

  const radio = 46
  const circunferencia = 2 * Math.PI * radio
  const progreso = circunferencia - (Math.min(porcentajeMeta, 100) / 100) * circunferencia

  const reportesRecientes = [
    { reporte: 'Ventas del día', tipo: 'Ventas', total: ventasHoy },
    { reporte: 'Ventas del mes', tipo: 'Ventas', total: ventasMes },
  ]

  if (cargando) {
    return <p className="text-sm text-neutral-500 p-5">Cargando...</p>
  }

  return (
    <div className="w-full">
      <div className="flex items-center justify-between mb-5 flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-neutral-900">
            ¡Bienvenido de vuelta{nombreUsuario ? `, ${nombreUsuario}` : ''}!
          </h1>
          <p className="text-sm text-neutral-500 mt-1">Resumen general de tu negocio</p>
        </div>
        <div className="text-sm text-neutral-500 bg-white border border-neutral-200 rounded-full px-4 py-2 capitalize">
          {hoy}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
        <StatCard
          icon={Wallet} color="green" label="Ventas del día"
          value={`Q${ventasHoy.toFixed(2)}`}
          change={Number(cambioHoy.toFixed(1))} changeLabel="vs ayer"
        />
        <StatCard
          icon={TrendingUp} color="blue" label="Ventas del mes"
          value={`Q${ventasMes.toFixed(2)}`}
          change={Number(cambioMes.toFixed(1))} changeLabel="vs mes anterior"
        />
        <StatCard
          icon={Package} color="purple" label="Productos"
          value={totalProductos}
          change={productosNuevosHoy} changeLabel="nuevos hoy"
        />
        <StatCard
          icon={Users} color="orange" label="Clientes"
          value={totalClientes}
          change={clientesNuevosMes} changeLabel="este mes"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-5 items-start">
        <StatCard
          icon={DollarSign} color="purple" label="Valor de inventario (a costo)"
          value={`Q${valorInventario.toFixed(2)}`}
        />
        <div className="lg:col-span-2 bg-white/80 backdrop-blur-xl rounded-3xl border border-white/60 shadow-ios p-5">
          <h3 className="font-semibold text-neutral-800 mb-3">Clientes con mayor deuda</h3>
          {clientesConDeuda.length === 0 ? (
            <p className="text-sm text-neutral-400">Nadie te debe ahora mismo 🎉</p>
          ) : (
            <div className="space-y-2.5">
              {clientesConDeuda.map((c) => (
                <div key={c.id} className="flex items-center gap-3">
                  <div
                    className="w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-bold shrink-0"
                    style={{ backgroundColor: colorAvatar(c.id) }}
                  >
                    {inicialDe(c.nombre)}
                  </div>
                  <span className="flex-1 text-sm text-neutral-700 truncate">{c.nombre}</span>
                  <span className="text-sm font-semibold text-tertiary-500">Q{Number(c.saldo_pendiente).toFixed(2)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-5">
        <div className="lg:col-span-2">
          <ChartCard title="Ventas de los últimos 7 días">
            <ResponsiveContainer width="100%" height={220}>
              <AreaChart data={serie7dias}>
                <defs>
                  <linearGradient id="colorVentas" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#7AB821" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#7AB821" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="dia" tick={{ fontSize: 12, fill: '#9AA3B0' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{ borderRadius: 12, border: '1px solid #DDE1E6', fontSize: 13 }}
                  formatter={(value) => [`Q${value}`, 'Ventas']}
                />
                <Area type="monotone" dataKey="ventas" stroke="#7AB821" strokeWidth={2.5} fill="url(#colorVentas)" />
              </AreaChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>

        <ChartCard title="Meta de pagos">
          <div className="flex items-center justify-between -mt-3 mb-3">
            <p className="text-xs text-neutral-400">Progreso mensual</p>
            <button onClick={abrirEditarMeta} className="text-neutral-400 hover:text-primary-600">
              <Pencil size={13} />
            </button>
          </div>

          {editandoMeta ? (
            <div className="flex items-center gap-1.5 mb-4">
              <input
                type="number"
                value={metaInput}
                onChange={(e) => setMetaInput(e.target.value)}
                autoFocus
                className="flex-1 border border-neutral-200 rounded-lg px-2 py-1.5 text-sm"
              />
              <button onClick={guardarMeta} className="w-8 h-8 rounded-lg bg-neutral-900 text-white flex items-center justify-center shrink-0">
                <Check size={15} />
              </button>
            </div>
          ) : (
            <div className="flex justify-center mb-4">
              <div className="relative w-32 h-32">
                <svg viewBox="0 0 100 100" className="-rotate-90 w-full h-full">
                  <circle cx="50" cy="50" r={radio} fill="none" stroke="#EEF0F3" strokeWidth="8" />
                  <circle
                    cx="50" cy="50" r={radio} fill="none" stroke="#7AB821" strokeWidth="8"
                    strokeDasharray={circunferencia}
                    strokeDashoffset={progreso}
                    strokeLinecap="round"
                  />
                </svg>
                <div className="absolute inset-0 flex items-center justify-center">
                  <span className="text-2xl font-bold text-neutral-900">{porcentajeMeta}%</span>
                </div>
              </div>
            </div>
          )}

          <div className="space-y-1.5 text-sm">
            <div className="flex justify-between">
              <span className="text-neutral-500">Meta:</span>
              <span className="font-semibold text-neutral-800">Q{metaMensual.toLocaleString()}.00</span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-500">Actual:</span>
              <span className="font-semibold text-neutral-800">Q{ventasMes.toFixed(2)}</span>
            </div>
          </div>
        </ChartCard>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <ChartCard title="Ventas por categoría (este mes)">
          {serieCategorias.length === 0 ? (
            <p className="text-sm text-neutral-400">Sin ventas categorizadas este mes.</p>
          ) : (
            <div className="flex items-center gap-4">
              <ResponsiveContainer width="50%" height={160}>
                <PieChart>
                  <Pie
                    data={serieCategorias}
                    dataKey="valor"
                    nameKey="nombre"
                    innerRadius={40}
                    outerRadius={65}
                    paddingAngle={2}
                  >
                    {serieCategorias.map((c) => (
                      <Cell key={c.nombre} fill={c.color} />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
              <ul className="flex-1 space-y-1.5">
                {serieCategorias.map((c) => (
                  <li key={c.nombre} className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 text-neutral-600 truncate">
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ background: c.color }} />
                      {c.nombre}
                    </span>
                    <span className="font-semibold text-neutral-800">{c.valor}%</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </ChartCard>

        <div className="lg:col-span-2">
          <ChartCard title="Reportes recientes" action="Ver todos los reportes">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Reporte</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Total</TableHead>
                  <TableHead></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {reportesRecientes.map((r) => (
                  <TableRow key={r.reporte}>
                    <TableCell className="font-medium text-neutral-800">{r.reporte}</TableCell>
                    <TableCell className="text-neutral-500">{r.tipo}</TableCell>
                    <TableCell className="text-neutral-800 font-medium">Q{r.total.toFixed(2)}</TableCell>
                    <TableCell>
                      <Link href="/reportes">
                        <Eye size={16} className="text-neutral-400" />
                      </Link>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </ChartCard>
        </div>
      </div>
    </div>
  )
}
