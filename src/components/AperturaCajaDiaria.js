'use client'

import { useState, useEffect } from 'react'
import { toast } from 'sonner'
import { AlertTriangle } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/dialog'

function inicioDeHoy() {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d
}

function claveOmitidoHoy() {
  const hoy = new Date().toISOString().slice(0, 10)
  return `shaddai_caja_omitido_${hoy}`
}

function yaOmitidoHoy() {
  if (typeof window === 'undefined') return false
  return localStorage.getItem(claveOmitidoHoy()) === '1'
}

export default function AperturaCajaDiaria() {
  const [cargando, setCargando] = useState(true)
  const [necesitaApertura, setNecesitaApertura] = useState(false)
  const [necesitaCierre, setNecesitaCierre] = useState(false)
  const [modalAbierto, setModalAbierto] = useState(false)
  const [omitido, setOmitido] = useState(false)
  const [montoVentas, setMontoVentas] = useState('')
  const [montoAzul, setMontoAzul] = useState('')
  const [guardando, setGuardando] = useState(false)

  async function revisar() {
    const hoy = inicioDeHoy()

    const { data: turnosHoy } = await supabase
      .from('turnos_caja')
      .select('id, caja')
      .gte('abierto_en', hoy.toISOString())

    const tieneVentasHoy = (turnosHoy || []).some((t) => t.caja === 'ventas')
    const tieneAzulHoy = (turnosHoy || []).some((t) => t.caja === 'azul')
    const faltaAbrir = !tieneVentasHoy || !tieneAzulHoy
    setNecesitaApertura(faltaAbrir)

    const ahora = new Date()
    const sonLas5 = ahora.getHours() >= 17
    const { data: abiertos } = await supabase.from('turnos_caja').select('id').eq('estado', 'abierto')
    const faltaCerrar = sonLas5 && (abiertos || []).length > 0
    setNecesitaCierre(faltaCerrar)

    setCargando(false)
    // Solo abre el pop-up solo si falta abrir Y no lo omitiste ya hoy
    if (faltaAbrir && !yaOmitidoHoy()) setModalAbierto(true)
  }

  useEffect(() => { revisar() }, [])

  async function cerrarTurnoAnteriorSiHaceFalta(caja) {
    const { data: turno } = await supabase
      .from('turnos_abiertos_resumen')
      .select('*')
      .eq('caja', caja)
      .maybeSingle()

    if (!turno) return null

    const abiertoEn = new Date(turno.abierto_en)
    const hoy = inicioDeHoy()
    if (abiertoEn >= hoy) return null // ya es de hoy, no hay nada que cerrar

    const esperado = Number(turno.esperado_ahora)
    await supabase.from('turnos_caja').update({
      monto_cierre_esperado: esperado,
      monto_cierre_real: esperado,
      diferencia: 0,
      nota_cierre: 'Cerrado automáticamente al abrir el día siguiente (sin conteo manual)',
      cerrado_automaticamente: true,
      estado: 'cerrado',
      cerrado_en: new Date().toISOString(),
    }).eq('id', turno.turno_id)

    return { ...turno, montoCierre: esperado }
  }

  async function confirmarApertura(e) {
    e.preventDefault()
    const mVentas = parseFloat(montoVentas)
    const mAzul = parseFloat(montoAzul)
    if (isNaN(mVentas) || mVentas < 0 || isNaN(mAzul) || mAzul < 0) {
      toast.error('Ingresa montos válidos para ambas cajas')
      return
    }
    setGuardando(true)

    const ventasCerrado = await cerrarTurnoAnteriorSiHaceFalta('ventas')
    await cerrarTurnoAnteriorSiHaceFalta('azul')

    const hoy = inicioDeHoy()

    const { data: yaVentasHoy } = await supabase
      .from('turnos_caja').select('id').eq('caja', 'ventas').gte('abierto_en', hoy.toISOString()).maybeSingle()
    if (!yaVentasHoy) {
      const { error: errV } = await supabase.from('turnos_caja').insert({ caja: 'ventas', monto_apertura: mVentas })
      if (errV) {
        toast.error('No se pudo abrir la caja de Ventas', { description: errV.message })
        setGuardando(false)
        return
      }
    }

    const { data: yaAzulHoy } = await supabase
      .from('turnos_caja').select('id').eq('caja', 'azul').gte('abierto_en', hoy.toISOString()).maybeSingle()
    if (!yaAzulHoy) {
      const { error: errA } = await supabase.from('turnos_caja').insert({ caja: 'azul', monto_apertura: mAzul })
      if (errA) {
        toast.error('No se pudo abrir la caja Azul', { description: errA.message })
        setGuardando(false)
        return
      }
    }

    // Traspaso automático: lo que cerró Ventas el día anterior queda registrado como pasado a Azul
    if (ventasCerrado && ventasCerrado.montoCierre > 0) {
      const monto = ventasCerrado.montoCierre
      const { error: errT } = await supabase.from('caja_movimientos').insert([
        { tipo: 'egreso', monto, descripcion: 'Traspaso automático — cierre del día anterior', caja: 'ventas' },
        { tipo: 'ingreso', monto, descripcion: 'Traspaso automático — ventas del día anterior', caja: 'azul' },
      ])
      if (errT) toast.error('Las cajas abrieron, pero el traspaso automático falló', { description: errT.message, duration: 12000 })
    }

    toast.success('Turnos del día abiertos', { description: `Ventas: Q${mVentas.toFixed(2)} · Azul: Q${mAzul.toFixed(2)}` })
    if (typeof window !== 'undefined') localStorage.removeItem(claveOmitidoHoy())
    setModalAbierto(false)
    setNecesitaApertura(false)
    setGuardando(false)
  }

  function omitirPorAhora() {
    setOmitido(true)
    setModalAbierto(false)
    if (typeof window !== 'undefined') localStorage.setItem(claveOmitidoHoy(), '1')
  }

  const mostrarAlerta = !cargando && (necesitaApertura || necesitaCierre)

  return (
    <>
      {mostrarAlerta && (
        <button
          onClick={() => (necesitaCierre && !necesitaApertura ? (window.location.href = '/caja') : setModalAbierto(true))}
          title={necesitaCierre && !necesitaApertura ? 'Cerrar caja' : 'Abrir caja'}
          className="w-9 h-9 rounded-md flex items-center justify-center text-tertiary-500 hover:bg-tertiary-50 shrink-0"
        >
          <AlertTriangle size={18} />
        </button>
      )}

      <Dialog open={modalAbierto} onOpenChange={(open) => { if (!open) omitirPorAhora(); else setModalAbierto(true) }}>
        <DialogContent className="rounded-2xl">
          <DialogHeader><DialogTitle>Abrir caja de hoy</DialogTitle></DialogHeader>
          <p className="text-sm text-neutral-500 -mt-2">
            Cuenta el efectivo físico de cada caja y anótalo aquí para empezar el día.
          </p>
          <form onSubmit={confirmarApertura} className="grid gap-3 mt-2">
            <div>
              <label className="block text-xs font-medium text-neutral-500 mb-1">Caja Ventas</label>
              <Input type="number" step="0.01" value={montoVentas} onChange={(e) => setMontoVentas(e.target.value)} autoFocus required />
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-500 mb-1">Caja Azul</label>
              <Input type="number" step="0.01" value={montoAzul} onChange={(e) => setMontoAzul(e.target.value)} required />
            </div>
            <DialogFooter className="flex flex-col gap-2">
              <Button type="submit" disabled={guardando} className="w-full bg-neutral-900 hover:bg-neutral-800">
                {guardando ? 'Abriendo...' : 'Abrir cajas de hoy'}
              </Button>
              <button type="button" onClick={omitirPorAhora} className="text-xs text-neutral-400 hover:text-neutral-600 text-center">
                Omitir por ahora (tengo una venta urgente)
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
