'use client'

import { useState, useEffect } from 'react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { User, Target, Users, Lock, Mail, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import Link from 'next/link'
import { Input } from '@/components/ui/input'

export default function Configuracion() {
  const [userId, setUserId] = useState(null)
  const [email, setEmail] = useState('')
  const [rol, setRol] = useState('')
  const [nombre, setNombre] = useState('')
  const [guardandoNombrePropio, setGuardandoNombrePropio] = useState(false)

  const [nombreTienda, setNombreTienda] = useState('')
  const [metaMensual, setMetaMensual] = useState('')
  const [guardandoMeta, setGuardandoMeta] = useState(false)
  const [guardandoNombreTienda, setGuardandoNombreTienda] = useState(false)

  const [nuevaPassword, setNuevaPassword] = useState('')
  const [cambiandoPassword, setCambiandoPassword] = useState(false)

  const [correosReportes, setCorreosReportes] = useState([])
  const [nuevoCorreoInput, setNuevoCorreoInput] = useState('')
  const [reportesActivos, setReportesActivos] = useState({})
  const [guardandoReportes, setGuardandoReportes] = useState(false)

  async function cargar() {
    const { data: { user } } = await supabase.auth.getUser()
    if (user) {
      setUserId(user.id)
      setEmail(user.email)
      const { data: perfil } = await supabase.from('perfiles').select('rol, nombre').eq('id', user.id).single()
      setRol(perfil?.rol || 'empleado')
      setNombre(perfil?.nombre || '')
    }

    const { data: config } = await supabase.from('configuracion').select('*').in('clave', ['meta_mensual', 'nombre_tienda'])
    ;(config || []).forEach((c) => {
      if (c.clave === 'meta_mensual') setMetaMensual(c.valor)
      if (c.clave === 'nombre_tienda') setNombreTienda(c.valor)
    })

    const { data: configReportes } = await supabase.from('configuracion_reportes_correo').select('*').eq('id', 1).single()
    if (configReportes) {
      setCorreosReportes(configReportes.correos_destino || [])
      setReportesActivos({
        diario: configReportes.activo_diario,
        semanal: configReportes.activo_semanal,
        mensual: configReportes.activo_mensual,
        trimestral: configReportes.activo_trimestral,
        anual: configReportes.activo_anual,
      })
    }
  }

  function agregarCorreo() {
    const correo = nuevoCorreoInput.trim().toLowerCase()
    if (!correo) return
    if (!correo.includes('@') || !correo.includes('.')) {
      toast.error('Escribe un correo válido')
      return
    }
    if (correosReportes.includes(correo)) {
      toast.error('Ese correo ya está en la lista')
      return
    }
    setCorreosReportes([...correosReportes, correo])
    setNuevoCorreoInput('')
  }

  function quitarCorreo(correo) {
    setCorreosReportes(correosReportes.filter((c) => c !== correo))
  }

  async function guardarReportes() {
    setGuardandoReportes(true)
    const { error } = await supabase.from('configuracion_reportes_correo').update({
      correos_destino: correosReportes,
      activo_diario: !!reportesActivos.diario,
      activo_semanal: !!reportesActivos.semanal,
      activo_mensual: !!reportesActivos.mensual,
      activo_trimestral: !!reportesActivos.trimestral,
      activo_anual: !!reportesActivos.anual,
    }).eq('id', 1)

    if (error) toast.error('Error al guardar', { description: error.message })
    else toast.success('Preferencias de reportes actualizadas')
    setGuardandoReportes(false)
  }

  useEffect(() => { cargar() }, [])

  async function guardarMiNombre() {
    if (!nombre.trim()) { toast.error('Escribe un nombre'); return }
    setGuardandoNombrePropio(true)
    const { error } = await supabase.from('perfiles').update({ nombre }).eq('id', userId)
    if (error) toast.error('Error al guardar', { description: error.message })
    else toast.success('Nombre actualizado')
    setGuardandoNombrePropio(false)
  }

  async function guardarMeta() {
    const valor = parseFloat(metaMensual)
    if (isNaN(valor) || valor <= 0) { toast.error('Ingresa un monto válido'); return }
    setGuardandoMeta(true)
    const { error } = await supabase.from('configuracion').upsert({ clave: 'meta_mensual', valor: String(valor) })
    if (error) toast.error('Error al guardar', { description: error.message })
    else toast.success('Meta mensual actualizada')
    setGuardandoMeta(false)
  }

  async function guardarNombreTienda() {
    if (!nombreTienda.trim()) { toast.error('Escribe un nombre'); return }
    setGuardandoNombreTienda(true)
    const { error } = await supabase.from('configuracion').upsert({ clave: 'nombre_tienda', valor: nombreTienda })
    if (error) toast.error('Error al guardar', { description: error.message })
    else toast.success('Nombre de la tienda actualizado')
    setGuardandoNombreTienda(false)
  }

  async function cambiarMiPassword() {
    if (nuevaPassword.length < 6) { toast.error('La contraseña debe tener al menos 6 caracteres'); return }
    setCambiandoPassword(true)
    const { error } = await supabase.auth.updateUser({ password: nuevaPassword })
    if (error) toast.error('Error al cambiar contraseña', { description: error.message })
    else {
      toast.success('Contraseña actualizada')
      setNuevaPassword('')
    }
    setCambiandoPassword(false)
  }

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-neutral-900">Configuración</h1>
        <p className="text-sm text-neutral-500 mt-1">Tu cuenta, tu tienda y quién tiene acceso</p>
      </div>

      {/* MI CUENTA */}
      <div className="bg-white/80 backdrop-blur-xl rounded-3xl border border-white/60 shadow-ios p-5">
        <div className="flex items-center gap-2 mb-4">
          <div className="w-9 h-9 rounded-2xl gradient-primary-soft flex items-center justify-center">
            <User size={16} className="text-primary-600" />
          </div>
          <h2 className="font-semibold text-neutral-800">Mi cuenta</h2>
        </div>
        <p className="text-sm text-neutral-600 mb-3">Correo: <span className="font-medium">{email}</span> · Rol: <span className="font-medium capitalize">{rol}</span></p>

        <label className="block text-xs font-medium text-neutral-500 mb-1">Mi nombre</label>
        <div className="flex gap-2 mb-4">
          <Input value={nombre} onChange={(e) => setNombre(e.target.value)} />
          <Button onClick={guardarMiNombre} disabled={guardandoNombrePropio} className="bg-neutral-900 text-white shrink-0">
            {guardandoNombrePropio ? '...' : 'Guardar'}
          </Button>
        </div>

        <label className="block text-xs font-medium text-neutral-500 mb-1">Cambiar mi contraseña</label>
        <div className="flex gap-2">
          <Input type="password" placeholder="Nueva contraseña" value={nuevaPassword} onChange={(e) => setNuevaPassword(e.target.value)} />
          <Button onClick={cambiarMiPassword} disabled={cambiandoPassword} variant="outline" className="shrink-0">
            <Lock size={14} className="mr-1.5" /> {cambiandoPassword ? '...' : 'Cambiar'}
          </Button>
        </div>
      </div>

      {/* NOMBRE DE LA TIENDA */}
      <div className="bg-white/80 backdrop-blur-xl rounded-3xl border border-white/60 shadow-ios p-5">
        <h2 className="font-semibold text-neutral-800 mb-3">Nombre de la tienda</h2>
        <div className="flex gap-2">
          <Input value={nombreTienda} onChange={(e) => setNombreTienda(e.target.value)} placeholder="Tienda Shaddai" />
          <Button onClick={guardarNombreTienda} disabled={guardandoNombreTienda} className="bg-neutral-900 text-white shrink-0">
            {guardandoNombreTienda ? '...' : 'Guardar'}
          </Button>
        </div>
      </div>

      {/* META MENSUAL */}
      <div className="bg-white/80 backdrop-blur-xl rounded-3xl border border-white/60 shadow-ios p-5">
        <div className="flex items-center gap-2 mb-3">
          <div className="w-9 h-9 rounded-2xl gradient-primary-soft flex items-center justify-center">
            <Target size={16} className="text-primary-600" />
          </div>
          <h2 className="font-semibold text-neutral-800">Meta de ventas mensual</h2>
        </div>
        <div className="flex gap-2">
          <Input type="number" step="0.01" value={metaMensual} onChange={(e) => setMetaMensual(e.target.value)} />
          <Button onClick={guardarMeta} disabled={guardandoMeta} className="bg-neutral-900 text-white shrink-0">
            {guardandoMeta ? '...' : 'Guardar'}
          </Button>
        </div>
      </div>

      {/* REPORTES AUTOMÁTICOS POR CORREO */}
      <div className="bg-white/80 backdrop-blur-xl rounded-3xl border border-white/60 shadow-ios p-5">
        <div className="flex items-center gap-2 mb-3">
          <div className="w-9 h-9 rounded-2xl gradient-primary-soft flex items-center justify-center">
            <Mail size={16} className="text-primary-600" />
          </div>
          <h2 className="font-semibold text-neutral-800">Reportes automáticos por correo</h2>
        </div>

        <label className="block text-xs font-medium text-neutral-500 mb-1">Correos donde recibirlos</label>
        {correosReportes.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mb-2">
            {correosReportes.map((correo) => (
              <span key={correo} className="flex items-center gap-1.5 text-xs bg-neutral-100 text-neutral-700 rounded-full pl-3 pr-1.5 py-1">
                {correo}
                <button onClick={() => quitarCorreo(correo)} className="w-4 h-4 rounded-full flex items-center justify-center hover:bg-neutral-200">
                  <X size={10} />
                </button>
              </span>
            ))}
          </div>
        )}
        <div className="flex gap-2 mb-3">
          <Input
            type="email"
            placeholder="agregar-correo@gmail.com"
            value={nuevoCorreoInput}
            onChange={(e) => setNuevoCorreoInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), agregarCorreo())}
          />
          <Button type="button" onClick={agregarCorreo} variant="outline" className="shrink-0">
            Agregar
          </Button>
        </div>

        <div className="space-y-1.5 mb-4">
          {[
            { clave: 'diario', label: 'Diario' },
            { clave: 'semanal', label: 'Semanal' },
            { clave: 'mensual', label: 'Mensual' },
            { clave: 'trimestral', label: 'Trimestral' },
            { clave: 'anual', label: 'Anual' },
          ].map((r) => (
            <label key={r.clave} className="flex items-center gap-2.5 text-sm text-neutral-600 bg-neutral-50 rounded-xl px-3.5 py-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={!!reportesActivos[r.clave]}
                onChange={(e) => setReportesActivos({ ...reportesActivos, [r.clave]: e.target.checked })}
              />
              {r.label}
            </label>
          ))}
        </div>

        <Button onClick={guardarReportes} disabled={guardandoReportes} className="bg-neutral-900 text-white w-full">
          {guardandoReportes ? 'Guardando...' : 'Guardar preferencias'}
        </Button>
      </div>

      {/* USUARIOS Y PERMISOS (solo dueño) */}
      {rol === 'dueño' && (
        <div className="bg-white/80 backdrop-blur-xl rounded-3xl border border-white/60 shadow-ios p-5">
          <div className="flex items-center gap-2 mb-3">
            <div className="w-9 h-9 rounded-2xl gradient-primary-soft flex items-center justify-center">
              <Users size={16} className="text-primary-600" />
            </div>
            <h2 className="font-semibold text-neutral-800">Usuarios y permisos</h2>
          </div>
          <p className="text-sm text-neutral-500 mb-3">
            Crea accesos para tus empleados, define qué pueden ver, y cámbiales la contraseña si la olvidan.
          </p>
          <Link href="/usuarios">
            <Button variant="outline" className="w-full">Ir a Usuarios</Button>
          </Link>
        </div>
      )}
    </div>
  )
}
