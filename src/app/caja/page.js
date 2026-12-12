'use client'

import { useState, useEffect } from 'react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import {
  Plus, TrendingUp, TrendingDown, Wallet, Lock, Unlock, ArrowLeftRight, CheckCircle2, AlertCircle,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Table, TableHeader, TableBody, TableRow, TableHead, TableCell,
} from '@/components/ui/table'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/dialog'
import StatCard from '@/components/StatCard'

function inicioDeHoy() {
  const hoy = new Date()
  hoy.setHours(0, 0, 0, 0)
  return hoy.toISOString()
}

const NOMBRE_CAJA = { ventas: 'Caja Ventas', azul: 'Caja Azul' }

export default function Caja() {
  const [cajaActiva, setCajaActiva] = useState('ventas')

  const [turnos, setTurnos] = useState({ ventas: null, azul: null })
  const [historialTurnos, setHistorialTurnos] = useState([])

  const [movimientos, setMovimientos] = useState([])
  const [cargando, setCargando] = useState(true)

  const [modalMovimiento, setModalMovimiento] = useState(false)
  const [tipo, setTipo] = useState('ingreso')
  const [monto, setMonto] = useState('')
  const [descripcion, setDescripcion] = useState('')
  const [guardando, setGuardando] = useState(false)

  const [modalApertura, setModalApertura] = useState(false)
  const [montoApertura, setMontoApertura] = useState('')
  const [notaApertura, setNotaApertura] = useState('')

  const [modalCierre, setModalCierre] = useState(false)
  const [montoReal, setMontoReal] = useState('')
  const [notaCierre, setNotaCierre] = useState('')

  const [modalTraspaso, setModalTraspaso] = useState(false)
  const [direccionTraspaso, setDireccionTraspaso] = useState('ventas_a_azul')
  const [montoTraspaso, setMontoTraspaso] = useState('')

  const turnoActivo = turnos[cajaActiva]

  async function cargarTurnos() {
    const { data, error } = await supabase.from('turnos_abiertos_resumen').select('*')
    if (error) {
      toast.error('Error al cargar turnos', { description: error.message })
      return
    }
    const nuevo = { ventas: null, azul: null }
    ;(data || []).forEach((t) => { nuevo[t.caja] = t })
    setTurnos(nuevo)
  }

  async function cargarHistorialTurnos() {
    const { data, error } = await supabase
      .from('turnos_caja')
      .select('*')
      .eq('estado', 'cerrado')
      .order('cerrado_en', { ascending: false })
      .limit(15)
    if (error) toast.error('Error al cargar historial', { description: error.message })
    setHistorialTurnos(Array.isArray(data) ? data : [])
  }

  async function cargarMovimientos() {
    setCargando(true)
    const { data, error } = await supabase
      .from('caja_movimientos')
      .select('*')
      .eq('caja', cajaActiva)
      .gte('fecha', inicioDeHoy())
      .order('fecha', { ascending: false })

    if (error) toast.error('Error al cargar movimientos', { description: error.message })
    setMovimientos(Array.isArray(data) ? data : [])
    setCargando(false)
  }

  useEffect(() => {
    cargarTurnos()
    cargarHistorialTurnos()
  }, [])

  useEffect(() => {
    cargarMovimientos()
  }, [cajaActiva])

  async function abrirTurno(e) {
    e.preventDefault()
    const m = parseFloat(montoApertura)
    if (isNaN(m) || m < 0) {
      toast.error('Ingresa un monto de apertura válido')
      return
    }

    const { error } = await supabase.from('turnos_caja').insert({
      caja: cajaActiva,
      monto_apertura: m,
      nota_apertura: notaApertura || null,
    })

    if (error) {
      if (error.message.includes('idx_un_turno_abierto_por_caja')) {
        toast.error('Ya hay un turno abierto en esta caja')
      } else {
        toast.error('Error al abrir turno', { description: error.message })
      }
      return
    }

    toast.success('Turno abierto', { description: `${NOMBRE_CAJA[cajaActiva]} · Q${m.toFixed(2)}` })
    setModalApertura(false)
    setMontoApertura('')
    setNotaApertura('')
    cargarTurnos()
    cargarMovimientos()
  }

  function abrirModalCierre() {
    setMontoReal('')
    setNotaCierre('')
    setModalCierre(true)
  }

  async function cerrarTurno(e) {
    e.preventDefault()
    if (!turnoActivo) return

    const real = parseFloat(montoReal)
    if (isNaN(real) || real < 0) {
      toast.error('Ingresa el monto contado')
      return
    }

    const esperado = Number(turnoActivo.esperado_ahora)
    const diferencia = real - esperado

    const { error } = await supabase
      .from('turnos_caja')
      .update({
        monto_cierre_esperado: esperado,
        monto_cierre_real: real,
        diferencia,
        nota_cierre: notaCierre || null,
        estado: 'cerrado',
        cerrado_en: new Date().toISOString(),
      })
      .eq('id', turnoActivo.turno_id)

    if (error) {
      toast.error('Error al cerrar turno', { description: error.message })
      return
    }

    if (Math.abs(diferencia) < 0.01) {
      toast.success('Turno cerrado — cuadra perfecto', { description: `${NOMBRE_CAJA[cajaActiva]}` })
    } else if (diferencia > 0) {
      toast.success('Turno cerrado — sobrante', { description: `Q${diferencia.toFixed(2)} de más` })
    } else {
      toast.error('Turno cerrado — faltante', { description: `Q${Math.abs(diferencia).toFixed(2)} de menos` })
    }

    setModalCierre(false)
    cargarTurnos()
    cargarHistorialTurnos()
    cargarMovimientos()
  }

  async function agregarMovimiento(e) {
    e.preventDefault()
    setGuardando(true)

    const { error } = await supabase.from('caja_movimientos').insert({
      tipo, monto: parseFloat(monto), descripcion, caja: cajaActiva,
    })

    if (error) {
      toast.error('Error al guardar', { description: error.message })
    } else {
      toast.success(tipo === 'ingreso' ? 'Ingreso registrado' : 'Egreso registrado', {
        description: `Q${parseFloat(monto).toFixed(2)} · ${descripcion}`,
      })
      setMonto(''); setDescripcion(''); setModalMovimiento(false)
      cargarMovimientos()
      cargarTurnos()
    }
    setGuardando(false)
  }

  async function realizarTraspaso(e) {
    e.preventDefault()
    const m = parseFloat(montoTraspaso)
    if (!m || m <= 0) {
      toast.error('Ingresa un monto válido')
      return
    }

    const origen = direccionTraspaso === 'ventas_a_azul' ? 'ventas' : 'azul'
    const destino = direccionTraspaso === 'ventas_a_azul' ? 'azul' : 'ventas'

    const { error: e1 } = await supabase.from('caja_movimientos').insert({
      tipo: 'egreso', monto: m, descripcion: `Traspaso a ${NOMBRE_CAJA[destino]}`, caja: origen,
    })
    const { error: e2 } = await supabase.from('caja_movimientos').insert({
      tipo: 'ingreso', monto: m, descripcion: `Traspaso desde ${NOMBRE_CAJA[origen]}`, caja: destino,
    })

    if (e1 || e2) {
      toast.error('Error al registrar el traspaso', { description: (e1 || e2).message })
      return
    }

    toast.success('Traspaso registrado', { description: `Q${m.toFixed(2)} · ${NOMBRE_CAJA[origen]} → ${NOMBRE_CAJA[destino]}` })
    setModalTraspaso(false)
    setMontoTraspaso('')
    cargarTurnos()
    cargarMovimientos()
  }

  const totalIngresos = movimientos.filter((m) => m.tipo === 'ingreso').reduce((s, m) => s + Number(m.monto), 0)
  const totalEgresos = movimientos.filter((m) => m.tipo === 'egreso').reduce((s, m) => s + Number(m.monto), 0)

  return (
    <div className="w-full">
      <div className="flex items-center justify-between mb-5 flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-neutral-900">Caja</h1>
          <p className="text-sm text-neutral-500 mt-1">Control de turnos y movimientos</p>
        </div>
        <Button onClick={() => setModalTraspaso(true)} variant="outline" className="border-neutral-200">
          <ArrowLeftRight size={16} className="mr-1.5" /> Traspaso entre cajas
        </Button>
      </div>

      {/* SELECTOR DE CAJA */}
      <div className="flex gap-2 mb-5">
        {['ventas', 'azul'].map((c) => (
          <button
            key={c}
            onClick={() => setCajaActiva(c)}
            className={`px-4 py-2 rounded-md text-sm font-medium transition-colors flex items-center gap-2 ${
              cajaActiva === c ? 'bg-neutral-900 text-white' : 'bg-white text-neutral-500 border border-neutral-200'
            }`}
          >
            {NOMBRE_CAJA[c]}
            {turnos[c] && <span className={`w-1.5 h-1.5 rounded-full ${cajaActiva === c ? 'bg-white' : 'bg-primary-500'}`} />}
          </button>
        ))}
      </div>

      {/* ESTADO DEL TURNO */}
      {!turnoActivo ? (
        <div className="bg-white rounded-2xl border border-dashed border-neutral-300 p-5 text-center mb-5">
          <Lock size={22} className="text-neutral-400 mx-auto mb-2" />
          <p className="text-sm text-neutral-500 mb-3">No hay un turno abierto en {NOMBRE_CAJA[cajaActiva]}</p>
          <Button
            onClick={() => setModalApertura(true)}
            className="bg-neutral-900 hover:bg-neutral-800"
          >
            <Unlock size={15} className="mr-1.5" /> Abrir turno
          </Button>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-neutral-200 p-4 mb-5 flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-6 flex-wrap">
            <div>
              <p className="text-xs text-neutral-400">Apertura</p>
              <p className="text-sm font-semibold text-neutral-800">Q{Number(turnoActivo.monto_apertura).toFixed(2)}</p>
            </div>
            <div>
              <p className="text-xs text-neutral-400">Ingresos del turno</p>
              <p className="text-sm font-semibold text-primary-600">Q{Number(turnoActivo.ingresos).toFixed(2)}</p>
            </div>
            <div>
              <p className="text-xs text-neutral-400">Egresos del turno</p>
              <p className="text-sm font-semibold text-tertiary-500">Q{Number(turnoActivo.egresos).toFixed(2)}</p>
            </div>
            <div>
              <p className="text-xs text-neutral-400">Debería haber ahora</p>
              <p className="text-base font-bold text-neutral-900">Q{Number(turnoActivo.esperado_ahora).toFixed(2)}</p>
            </div>
          </div>
          <Button onClick={abrirModalCierre} variant="outline" className="border-tertiary-200 text-tertiary-500 hover:bg-tertiary-50">
            <Lock size={15} className="mr-1.5" /> Cerrar turno
          </Button>
        </div>
      )}

      <div className="flex items-center justify-between mb-3">
        <h2 className="text-sm font-semibold text-neutral-600">Movimientos de hoy — {NOMBRE_CAJA[cajaActiva]}</h2>
        <Button onClick={() => setModalMovimiento(true)} className="bg-neutral-900 hover:bg-neutral-800" size="sm">
          <Plus size={15} className="mr-1" /> Registrar movimiento
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
        <StatCard icon={TrendingUp} color="green" label="Ingresos hoy" value={`Q${totalIngresos.toFixed(2)}`} />
        <StatCard icon={TrendingDown} color="purple" label="Egresos hoy" value={`Q${totalEgresos.toFixed(2)}`} />
      </div>

      <div className="bg-white rounded-2xl border border-neutral-200 overflow-hidden mb-8">
        {cargando ? (
          <p className="p-5 text-sm text-neutral-500">Cargando...</p>
        ) : movimientos.length === 0 ? (
          <p className="p-5 text-sm text-neutral-500">Todavía no hay movimientos hoy en esta caja.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Hora</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead>Descripción</TableHead>
                <TableHead className="text-right">Monto</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {movimientos.map((m) => (
                <TableRow key={m.id}>
                  <TableCell className="text-neutral-500">
                    {new Date(m.fecha).toLocaleTimeString('es-GT', { hour: '2-digit', minute: '2-digit' })}
                  </TableCell>
                  <TableCell>
                    <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
                      m.tipo === 'ingreso' ? 'bg-primary-50 text-primary-600' : 'bg-tertiary-50 text-tertiary-500'
                    }`}>
                      {m.tipo === 'ingreso' ? 'Ingreso' : 'Egreso'}
                    </span>
                  </TableCell>
                  <TableCell className="text-neutral-700">{m.descripcion}</TableCell>
                  <TableCell className="text-right font-medium text-neutral-800">Q{Number(m.monto).toFixed(2)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>

      {/* HISTORIAL DE TURNOS CERRADOS */}
      <h2 className="text-sm font-semibold text-neutral-600 mb-3">Historial de cierres</h2>
      <div className="bg-white rounded-2xl border border-neutral-200 overflow-hidden">
        {historialTurnos.length === 0 ? (
          <p className="p-5 text-sm text-neutral-500">Todavía no has cerrado ningún turno.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Fecha</TableHead>
                <TableHead>Caja</TableHead>
                <TableHead>Apertura</TableHead>
                <TableHead>Esperado</TableHead>
                <TableHead>Contado</TableHead>
                <TableHead className="text-right">Diferencia</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {historialTurnos.map((t) => {
                const dif = Number(t.diferencia)
                const cuadra = Math.abs(dif) < 0.01
                return (
                  <TableRow key={t.id}>
                    <TableCell className="text-neutral-500 whitespace-nowrap">
                      {new Date(t.cerrado_en).toLocaleDateString('es-GT', { day: '2-digit', month: '2-digit', year: '2-digit' })}
                    </TableCell>
                    <TableCell className="text-neutral-700">{NOMBRE_CAJA[t.caja]}</TableCell>
                    <TableCell className="text-neutral-500">Q{Number(t.monto_apertura).toFixed(2)}</TableCell>
                    <TableCell className="text-neutral-500">Q{Number(t.monto_cierre_esperado).toFixed(2)}</TableCell>
                    <TableCell className="text-neutral-700">Q{Number(t.monto_cierre_real).toFixed(2)}</TableCell>
                    <TableCell className="text-right">
                      <span className={`inline-flex items-center gap-1 text-xs font-semibold px-2 py-1 rounded-full ${
                        cuadra ? 'bg-primary-50 text-primary-600' : 'bg-tertiary-50 text-tertiary-500'
                      }`}>
                        {cuadra ? <CheckCircle2 size={12} /> : <AlertCircle size={12} />}
                        {cuadra ? 'Cuadra' : `Q${dif.toFixed(2)}`}
                      </span>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        )}
      </div>

      {/* MODAL: REGISTRAR MOVIMIENTO */}
      <Dialog open={modalMovimiento} onOpenChange={setModalMovimiento}>
        <DialogContent className="rounded-2xl">
          <DialogHeader>
            <DialogTitle>Registrar movimiento — {NOMBRE_CAJA[cajaActiva]}</DialogTitle>
          </DialogHeader>
          <form onSubmit={agregarMovimiento} className="grid gap-3 mt-2">
            <div className="flex gap-4">
              <label className="flex items-center gap-2 text-sm text-neutral-700">
                <input type="radio" checked={tipo === 'ingreso'} onChange={() => setTipo('ingreso')} /> Ingreso
              </label>
              <label className="flex items-center gap-2 text-sm text-neutral-700">
                <input type="radio" checked={tipo === 'egreso'} onChange={() => setTipo('egreso')} /> Egreso
              </label>
            </div>
            <Input placeholder="Monto" type="number" step="0.01" value={monto} onChange={(e) => setMonto(e.target.value)} required />
            <Input placeholder="Descripción (ej. compra de bolsas)" value={descripcion} onChange={(e) => setDescripcion(e.target.value)} required />
            <DialogFooter className="mt-2">
              <Button type="submit" disabled={guardando} className="bg-neutral-900 hover:bg-neutral-800 w-full">
                {guardando ? 'Guardando...' : 'Registrar movimiento'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL: ABRIR TURNO */}
      <Dialog open={modalApertura} onOpenChange={setModalApertura}>
        <DialogContent className="rounded-2xl">
          <DialogHeader>
            <DialogTitle>Abrir turno — {NOMBRE_CAJA[cajaActiva]}</DialogTitle>
          </DialogHeader>
          <form onSubmit={abrirTurno} className="grid gap-3 mt-2">
            <Input
              placeholder="¿Cuánto efectivo hay ahora?"
              type="number"
              step="0.01"
              value={montoApertura}
              onChange={(e) => setMontoApertura(e.target.value)}
              autoFocus
              required
            />
            <Input placeholder="Nota (opcional)" value={notaApertura} onChange={(e) => setNotaApertura(e.target.value)} />
            <DialogFooter className="mt-2">
              <Button type="submit" className="bg-neutral-900 hover:bg-neutral-800 w-full">
                Abrir turno
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL: CERRAR TURNO */}
      <Dialog open={modalCierre} onOpenChange={setModalCierre}>
        <DialogContent className="rounded-2xl">
          <DialogHeader>
            <DialogTitle>Cerrar turno — {NOMBRE_CAJA[cajaActiva]}</DialogTitle>
          </DialogHeader>
          {turnoActivo && (
            <form onSubmit={cerrarTurno} className="grid gap-3 mt-2">
              <p className="text-sm text-neutral-500">
                Según el sistema, debería haber <span className="font-semibold text-neutral-800">Q{Number(turnoActivo.esperado_ahora).toFixed(2)}</span>
              </p>
              <Input
                placeholder="¿Cuánto contaste en efectivo?"
                type="number"
                step="0.01"
                value={montoReal}
                onChange={(e) => setMontoReal(e.target.value)}
                autoFocus
                required
              />
              <Input placeholder="Nota (opcional)" value={notaCierre} onChange={(e) => setNotaCierre(e.target.value)} />
              <DialogFooter className="mt-2">
                <Button type="submit" className="bg-neutral-900 hover:bg-neutral-800 w-full">
                  Confirmar cierre
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* MODAL: TRASPASO ENTRE CAJAS */}
      <Dialog open={modalTraspaso} onOpenChange={setModalTraspaso}>
        <DialogContent className="rounded-2xl">
          <DialogHeader>
            <DialogTitle>Traspaso entre cajas</DialogTitle>
          </DialogHeader>
          <form onSubmit={realizarTraspaso} className="grid gap-3 mt-2">
            <select
              value={direccionTraspaso}
              onChange={(e) => setDireccionTraspaso(e.target.value)}
              className="border border-neutral-200 rounded-lg px-3 py-2 text-sm text-neutral-700"
            >
              <option value="ventas_a_azul">Ventas → Azul</option>
              <option value="azul_a_ventas">Azul → Ventas</option>
            </select>
            <Input
              placeholder="Monto a traspasar"
              type="number"
              step="0.01"
              value={montoTraspaso}
              onChange={(e) => setMontoTraspaso(e.target.value)}
              required
            />
            <DialogFooter className="mt-2">
              <Button type="submit" className="bg-neutral-900 hover:bg-neutral-800 w-full">
                Registrar traspaso
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
