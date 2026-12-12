'use client'

import { useState, useEffect } from 'react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import {
  PackageX, Truck, Bell, Plus, Trash2, CalendarClock, AlertOctagon, Users, ShoppingBag, TrendingDown,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/dialog'

const DIAS_SEMANA = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']

function formVacio() {
  return { titulo: '', descripcion: '', tipo: 'una_vez', fecha: '', dia_semana: '1', dia_mes: '1' }
}

const GRUPOS = [
  {
    grupo: 'Inventario',
    tipos: [
      { tipo: 'stock_bajo', icon: PackageX, label: 'Stock bajo', descripcion: 'Avisa cuando un producto está por agotarse' },
      { tipo: 'venta_sin_stock', icon: AlertOctagon, label: 'Se vendió sin stock', descripcion: 'Avisa cuando el stock de un producto queda en negativo' },
      { tipo: 'productos_sin_movimiento', icon: TrendingDown, label: 'Productos sin movimiento', descripcion: 'Avisa de productos que no se han vendido en el último mes' },
    ],
  },
  {
    grupo: 'Pagos',
    tipos: [
      { tipo: 'pagos_pendientes', icon: Bell, label: 'Pagos pendientes del negocio', descripcion: 'Avisa de créditos o gastos del negocio por pagar' },
      { tipo: 'clientes_recordar', icon: Users, label: 'Recordar a clientes', descripcion: 'Avisa de clientes con deudas antiguas para recordarles' },
    ],
  },
  {
    grupo: 'Proveedores',
    tipos: [
      { tipo: 'proveedores_visita', icon: Truck, label: 'Día de visita del proveedor', descripcion: 'Avisa cuando un proveedor viene a tomar tu pedido' },
      { tipo: 'proveedores_entrega', icon: ShoppingBag, label: 'Día de entrega del proveedor', descripcion: 'Avisa cuando un proveedor viene a dejarte el pedido' },
    ],
  },
]

export default function Automatizaciones() {
  const [preferencias, setPreferencias] = useState({})
  const [cargando, setCargando] = useState(true)
  const [misRecordatorios, setMisRecordatorios] = useState([])

  const [modalAbierto, setModalAbierto] = useState(false)
  const [form, setForm] = useState(formVacio())
  const [guardando, setGuardando] = useState(false)

  async function cargar() {
    setCargando(true)

    const { data: prefs, error: errorPrefs } = await supabase
      .from('preferencias_notificaciones')
      .select('tipo, activo')
    if (errorPrefs) toast.error('Error al cargar preferencias', { description: errorPrefs.message })

    const mapa = {}
    ;(prefs || []).forEach((p) => { mapa[p.tipo] = p.activo })
    setPreferencias(mapa)

    const { data: recordatorios } = await supabase
      .from('recordatorios_personalizados')
      .select('*')
      .eq('activo', true)
      .order('creado_en', { ascending: false })
    setMisRecordatorios(Array.isArray(recordatorios) ? recordatorios : [])

    setCargando(false)
  }

  useEffect(() => { cargar() }, [])

  async function alternarPreferencia(tipo) {
    const nuevoValor = !preferencias[tipo]
    setPreferencias({ ...preferencias, [tipo]: nuevoValor }) // optimista

    const { error } = await supabase
      .from('preferencias_notificaciones')
      .upsert({ tipo, activo: nuevoValor, actualizado_en: new Date().toISOString() })

    if (error) {
      toast.error('Error al guardar', { description: error.message })
      setPreferencias({ ...preferencias, [tipo]: !nuevoValor }) // revertir
      return
    }
  }

  async function crearRecordatorio(e) {
    e.preventDefault()
    if (!form.titulo.trim()) {
      toast.error('Escribe un título')
      return
    }
    setGuardando(true)

    const payload = {
      titulo: form.titulo,
      descripcion: form.descripcion || null,
      tipo: form.tipo,
      fecha: form.tipo === 'una_vez' ? form.fecha || null : null,
      dia_semana: form.tipo === 'semanal' ? parseInt(form.dia_semana) : null,
      dia_mes: form.tipo === 'mensual' ? parseInt(form.dia_mes) : null,
    }

    const { error } = await supabase.from('recordatorios_personalizados').insert(payload)
    if (error) {
      toast.error('Error al crear', { description: error.message })
      setGuardando(false)
      return
    }

    toast.success('Recordatorio creado', { description: form.titulo })
    setForm(formVacio())
    setModalAbierto(false)
    cargar()
    setGuardando(false)
  }

  async function eliminarRecordatorio(id, titulo) {
    const confirmar = window.confirm(`¿Eliminar el recordatorio "${titulo}"?`)
    if (!confirmar) return

    const { error } = await supabase.from('recordatorios_personalizados').update({ activo: false }).eq('id', id)
    if (error) {
      toast.error('Error al eliminar', { description: error.message })
      return
    }
    toast.success('Recordatorio eliminado')
    cargar()
  }

  return (
    <div className="w-full">
      <h1 className="text-2xl font-bold text-neutral-900 mb-1">Automatizaciones</h1>
      <p className="text-sm text-neutral-500 mb-5">Configura qué notificaciones quieres recibir</p>

      {cargando ? (
        <p className="text-sm text-neutral-500">Cargando...</p>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {GRUPOS.map((g) => (
            <div key={g.grupo} className="bg-white rounded-2xl border border-neutral-200 overflow-hidden h-fit">
              <p className="text-xs font-semibold text-neutral-400 uppercase px-5 pt-4 pb-2">{g.grupo}</p>
              <div className="divide-y divide-neutral-100">
                {g.tipos.map((t) => {
                  const Icon = t.icon
                  const activo = preferencias[t.tipo] !== false // por defecto activo si no se ha cargado
                  return (
                    <div key={t.tipo} className="flex items-center gap-3 px-5 py-3.5">
                      <div className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${activo ? 'bg-primary-50' : 'bg-neutral-100'}`}>
                        <Icon size={16} className={activo ? 'text-primary-600' : 'text-neutral-400'} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-neutral-800">{t.label}</p>
                        <p className="text-xs text-neutral-400">{t.descripcion}</p>
                      </div>
                      <button
                        onClick={() => alternarPreferencia(t.tipo)}
                        className={`w-11 h-6 rounded-full shrink-0 transition-colors relative ${activo ? 'bg-primary-400' : 'bg-neutral-200'}`}
                      >
                        <span
                          className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
                            activo ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>
                  )
                })}
              </div>
            </div>
            ))}
          </div>

          {/* MIS RECORDATORIOS PERSONALIZADOS */}
          <div className="bg-white rounded-2xl border border-neutral-200 p-5">
            <div className="flex items-center justify-between mb-3">
              <p className="text-xs font-semibold text-neutral-400 uppercase">Mis recordatorios personalizados</p>
              <Button onClick={() => setModalAbierto(true)} size="sm" variant="outline">
                <Plus size={14} className="mr-1" /> Nuevo
              </Button>
            </div>

            {misRecordatorios.length === 0 ? (
              <p className="text-sm text-neutral-400">No tienes recordatorios personalizados.</p>
            ) : (
              <div className="space-y-2">
                {misRecordatorios.map((r) => (
                  <div key={r.id} className="flex items-center gap-3 border border-neutral-100 rounded-xl p-3">
                    <CalendarClock size={16} className="text-neutral-400 shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-neutral-800 truncate">{r.titulo}</p>
                      {r.descripcion && <p className="text-xs text-neutral-400 truncate">{r.descripcion}</p>}
                    </div>
                    <button
                      onClick={() => eliminarRecordatorio(r.id, r.titulo)}
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-neutral-300 hover:text-tertiary-500"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL NUEVO RECORDATORIO */}
      <Dialog open={modalAbierto} onOpenChange={setModalAbierto}>
        <DialogContent className="rounded-2xl">
          <DialogHeader>
            <DialogTitle>Nuevo recordatorio</DialogTitle>
          </DialogHeader>
          <form onSubmit={crearRecordatorio} className="grid gap-3 mt-2">
            <Input
              placeholder="Título *"
              value={form.titulo}
              onChange={(e) => setForm({ ...form, titulo: e.target.value })}
              required
            />
            <Input
              placeholder="Descripción (opcional)"
              value={form.descripcion}
              onChange={(e) => setForm({ ...form, descripcion: e.target.value })}
            />
            <select
              value={form.tipo}
              onChange={(e) => setForm({ ...form, tipo: e.target.value })}
              className="border border-neutral-200 rounded-lg px-3 py-2 text-sm text-neutral-700"
            >
              <option value="una_vez">Una sola vez</option>
              <option value="semanal">Cada semana</option>
              <option value="mensual">Cada mes</option>
            </select>

            {form.tipo === 'una_vez' && (
              <Input
                type="date"
                value={form.fecha}
                onChange={(e) => setForm({ ...form, fecha: e.target.value })}
              />
            )}
            {form.tipo === 'semanal' && (
              <select
                value={form.dia_semana}
                onChange={(e) => setForm({ ...form, dia_semana: e.target.value })}
                className="border border-neutral-200 rounded-lg px-3 py-2 text-sm text-neutral-700"
              >
                {DIAS_SEMANA.map((d, i) => <option key={i} value={i}>{d}</option>)}
              </select>
            )}
            {form.tipo === 'mensual' && (
              <select
                value={form.dia_mes}
                onChange={(e) => setForm({ ...form, dia_mes: e.target.value })}
                className="border border-neutral-200 rounded-lg px-3 py-2 text-sm text-neutral-700"
              >
                {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => <option key={d} value={d}>Día {d}</option>)}
              </select>
            )}

            <DialogFooter className="mt-2">
              <Button type="submit" disabled={guardando} className="bg-neutral-900 hover:bg-neutral-800 w-full">
                {guardando ? 'Guardando...' : 'Crear recordatorio'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
