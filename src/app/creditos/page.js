'use client'

import { useState, useEffect } from 'react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { Plus, Landmark, Wallet } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/dialog'

const CATEGORIAS = ['Préstamo', 'Renta', 'Servicios', 'Equipo', 'Otro']

function formVacio() {
  return { nombre: '', categoria: 'Préstamo', monto_total: '', cuota_mensual: '', dia_pago: '1', fecha_inicio: '' }
}

export default function Creditos() {
  const [creditos, setCreditos] = useState([])
  const [cargando, setCargando] = useState(true)

  const [modalNuevo, setModalNuevo] = useState(false)
  const [form, setForm] = useState(formVacio())
  const [guardando, setGuardando] = useState(false)

  const [modalPago, setModalPago] = useState(null)
  const [montoPago, setMontoPago] = useState('')
  const [guardandoPago, setGuardandoPago] = useState(false)

  async function cargarCreditos() {
    setCargando(true)
    const { data, error } = await supabase.from('creditos_negocio_saldo').select('*').order('dia_pago')
    if (error) toast.error('Error al cargar', { description: error.message })
    setCreditos(Array.isArray(data) ? data : [])
    setCargando(false)
  }

  useEffect(() => { cargarCreditos() }, [])

  async function crearCredito(e) {
    e.preventDefault()
    if (!form.nombre.trim() || !form.cuota_mensual) {
      toast.error('Nombre y cuota mensual son obligatorios')
      return
    }
    setGuardando(true)
    const { error } = await supabase.from('creditos_negocio').insert({
      nombre: form.nombre,
      categoria: form.categoria,
      monto_total: form.monto_total ? parseFloat(form.monto_total) : null,
      cuota_mensual: parseFloat(form.cuota_mensual),
      dia_pago: parseInt(form.dia_pago) || null,
      fecha_inicio: form.fecha_inicio || null,
    })
    if (error) {
      toast.error('Error al crear', { description: error.message })
    } else {
      toast.success('Crédito creado', { description: form.nombre })
      setForm(formVacio())
      setModalNuevo(false)
      cargarCreditos()
    }
    setGuardando(false)
  }

  async function registrarPago() {
    const monto = parseFloat(montoPago)
    if (!monto || monto <= 0) {
      toast.error('Ingresa un monto válido')
      return
    }
    setGuardandoPago(true)

    const { error: errorPago } = await supabase.from('pagos_creditos_negocio').insert({
      credito_id: modalPago.id, monto,
    })
    if (errorPago) {
      toast.error('Error al registrar el pago', { description: errorPago.message })
      setGuardandoPago(false)
      return
    }

    const { error: errorCaja } = await supabase.from('caja_movimientos').insert({
      tipo: 'egreso', monto, descripcion: `Pago crédito — ${modalPago.nombre}`,
    })
    if (errorCaja) {
      toast.error('Se guardó, pero NO se registró en caja', { description: errorCaja.message + ' — avisa para corregirlo.', duration: 15000 })
    }

    toast.success('Pago registrado', { description: `Q${monto.toFixed(2)} — ${modalPago.nombre}` })
    setModalPago(null)
    setMontoPago('')
    cargarCreditos()
    setGuardandoPago(false)
  }

  const totalCuotasMensuales = creditos.reduce((s, c) => s + Number(c.cuota_mensual || 0), 0)

  return (
    <div className="w-full">
      <div className="flex items-center justify-between mb-5 flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-neutral-900">Créditos del negocio</h1>
          <p className="text-sm text-neutral-500 mt-1">Préstamos y gastos fijos mensuales</p>
        </div>
        <Button onClick={() => setModalNuevo(true)} className="bg-neutral-900 text-white">
          <Plus size={16} className="mr-1" /> Nuevo crédito
        </Button>
      </div>

      <div className="bg-white/80 backdrop-blur-xl rounded-3xl border border-white/60 shadow-ios p-5 mb-5">
        <p className="text-xs text-neutral-500 mb-1">Total de cuotas mensuales</p>
        <p className="text-2xl font-bold text-neutral-900">Q{totalCuotasMensuales.toFixed(2)}</p>
      </div>

      {cargando ? (
        <p className="text-sm text-neutral-500">Cargando...</p>
      ) : creditos.length === 0 ? (
        <div className="bg-white/80 backdrop-blur-xl rounded-3xl border border-white/60 shadow-ios p-8 text-center">
          <Landmark size={26} className="text-neutral-300 mx-auto mb-2" />
          <p className="text-sm text-neutral-500">Todavía no tienes créditos registrados.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {creditos.map((c) => {
            const progreso = c.monto_total ? Math.min((c.pagado / c.monto_total) * 100, 100) : null
            return (
              <div key={c.id} className="bg-white/80 backdrop-blur-xl rounded-3xl border border-white/60 shadow-ios p-5">
                <div className="flex items-start justify-between mb-2">
                  <div>
                    <p className="text-sm font-semibold text-neutral-800">{c.nombre}</p>
                    <p className="text-xs text-neutral-400">{c.categoria || 'Sin categoría'}</p>
                  </div>
                  <span className="text-xs bg-primary-50 text-primary-600 rounded-full px-2.5 py-1 font-semibold">
                    Día {c.dia_pago || '—'}
                  </span>
                </div>

                <p className="text-lg font-bold text-neutral-900 mt-2">Q{Number(c.cuota_mensual).toFixed(2)}<span className="text-xs font-normal text-neutral-400"> / mes</span></p>

                {c.monto_total && (
                  <div className="mt-3">
                    <div className="flex justify-between text-xs text-neutral-500 mb-1">
                      <span>Pagado: Q{Number(c.pagado).toFixed(2)}</span>
                      <span>Saldo: Q{Number(c.saldo_pendiente).toFixed(2)}</span>
                    </div>
                    <div className="h-1.5 bg-neutral-100 rounded-full overflow-hidden">
                      <div className="h-full gradient-primary rounded-full" style={{ width: `${progreso}%` }} />
                    </div>
                  </div>
                )}

                <Button
                  onClick={() => { setModalPago(c); setMontoPago(String(c.cuota_mensual)) }}
                  variant="outline"
                  size="sm"
                  className="w-full mt-4"
                >
                  <Wallet size={14} className="mr-1.5" /> Registrar pago
                </Button>
              </div>
            )
          })}
        </div>
      )}

      <Dialog open={modalNuevo} onOpenChange={setModalNuevo}>
        <DialogContent>
          <DialogHeader><DialogTitle>Nuevo crédito</DialogTitle></DialogHeader>
          <form onSubmit={crearCredito} className="grid gap-3 mt-2">
            <Input placeholder="Nombre (ej. Préstamo refrigerador)" value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} required />
            <select
              value={form.categoria}
              onChange={(e) => setForm({ ...form, categoria: e.target.value })}
              className="border border-neutral-200 rounded-2xl px-3 py-2 text-sm bg-white/70"
            >
              {CATEGORIAS.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <div className="grid grid-cols-2 gap-3">
              <Input placeholder="Monto total (opcional)" type="number" step="0.01" value={form.monto_total} onChange={(e) => setForm({ ...form, monto_total: e.target.value })} />
              <Input placeholder="Cuota mensual *" type="number" step="0.01" value={form.cuota_mensual} onChange={(e) => setForm({ ...form, cuota_mensual: e.target.value })} required />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Input placeholder="Día de pago (1-31)" type="number" min="1" max="31" value={form.dia_pago} onChange={(e) => setForm({ ...form, dia_pago: e.target.value })} />
              <Input placeholder="Fecha de inicio" type="date" value={form.fecha_inicio} onChange={(e) => setForm({ ...form, fecha_inicio: e.target.value })} />
            </div>
            <DialogFooter>
              <Button type="submit" disabled={guardando} className="bg-neutral-900 text-white w-full">
                {guardando ? 'Guardando...' : 'Crear crédito'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!modalPago} onOpenChange={(open) => !open && setModalPago(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Registrar pago — {modalPago?.nombre}</DialogTitle></DialogHeader>
          <div className="grid gap-3 mt-2">
            <Input placeholder="Monto" type="number" step="0.01" value={montoPago} onChange={(e) => setMontoPago(e.target.value)} autoFocus />
            <DialogFooter>
              <Button onClick={registrarPago} disabled={guardandoPago} className="bg-neutral-900 text-white w-full">
                {guardandoPago ? 'Guardando...' : 'Registrar pago'}
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
