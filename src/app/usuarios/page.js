'use client'

import { useState, useEffect } from 'react'
import { toast } from 'sonner'
import { Plus, Trash2, Pencil, ShieldCheck, KeyRound } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/dialog'

const MODULOS = [
  { clave: 'ventas', label: 'Ventas' },
  { clave: 'inventario', label: 'Inventario' },
  { clave: 'conteo', label: 'Conteo de inventario' },
  { clave: 'clientes', label: 'Clientes' },
  { clave: 'creditos', label: 'Créditos' },
  { clave: 'compras', label: 'Compras' },
  { clave: 'proveedores', label: 'Proveedores' },
  { clave: 'caja', label: 'Caja' },
  { clave: 'reportes', label: 'Reportes' },
  { clave: 'estadisticas', label: 'Estadísticas' },
  { clave: 'automatizaciones', label: 'Automatizaciones' },
  { clave: 'usuarios', label: 'Usuarios' },
  { clave: 'configuracion', label: 'Configuración' },
]

function permisosVacios() {
  return Object.fromEntries(MODULOS.map((m) => [m.clave, false]))
}

function formVacio() {
  return { email: '', password: '', nombre: '', rol: 'empleado', permisos: permisosVacios() }
}

export default function Usuarios() {
  const [usuarios, setUsuarios] = useState([])
  const [cargando, setCargando] = useState(true)

  const [modalAbierto, setModalAbierto] = useState(false)
  const [editandoId, setEditandoId] = useState(null)
  const [form, setForm] = useState(formVacio())
  const [guardando, setGuardando] = useState(false)

  const [modalPassword, setModalPassword] = useState(null)
  const [nuevaPassword, setNuevaPassword] = useState('')
  const [guardandoPassword, setGuardandoPassword] = useState(false)

  async function cargarUsuarios() {
    setCargando(true)
    try {
      const resp = await fetch('/api/usuarios', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accion: 'listar' }),
      })
      const data = await resp.json()
      if (!resp.ok) {
        toast.error('Error al cargar usuarios', { description: data.error })
      } else {
        setUsuarios(data.usuarios || [])
      }
    } catch (err) {
      toast.error('Error al cargar usuarios', { description: err.message })
    }
    setCargando(false)
  }

  useEffect(() => { cargarUsuarios() }, [])

  function abrirNuevo() {
    setEditandoId(null)
    setForm(formVacio())
    setModalAbierto(true)
  }

  function abrirEditar(u) {
    setEditandoId(u.id)
    setForm({
      email: u.email, password: '', nombre: u.nombre, rol: u.rol,
      permisos: { ...permisosVacios(), ...u.permisos },
    })
    setModalAbierto(true)
  }

  function alternarPermiso(clave) {
    setForm({ ...form, permisos: { ...form.permisos, [clave]: !form.permisos[clave] } })
  }

  function marcarTodoRolDueno() {
    setForm({ ...form, rol: 'dueño', permisos: Object.fromEntries(MODULOS.map((m) => [m.clave, true])) })
  }

  async function guardar(e) {
    e.preventDefault()
    if (!form.nombre.trim()) { toast.error('El nombre es obligatorio'); return }
    if (!editandoId && (!form.email.trim() || !form.password.trim())) {
      toast.error('Correo y contraseña son obligatorios para un usuario nuevo')
      return
    }

    setGuardando(true)
    try {
      const body = editandoId
        ? { accion: 'actualizar', id: editandoId, nombre: form.nombre, rol: form.rol, permisos: form.permisos }
        : { accion: 'crear', email: form.email, password: form.password, nombre: form.nombre, rol: form.rol, permisos: form.permisos }

      const resp = await fetch('/api/usuarios', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await resp.json()

      if (!resp.ok) {
        toast.error('Error al guardar', { description: data.error })
      } else {
        toast.success(editandoId ? 'Usuario actualizado' : 'Usuario creado', { description: form.nombre })
        setModalAbierto(false)
        cargarUsuarios()
      }
    } catch (err) {
      toast.error('Error al guardar', { description: err.message })
    }
    setGuardando(false)
  }

  async function eliminar(u) {
    const confirmar = window.confirm(`¿Eliminar el acceso de "${u.nombre}"? No podrá volver a iniciar sesión.`)
    if (!confirmar) return

    try {
      const resp = await fetch('/api/usuarios', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accion: 'eliminar', id: u.id }),
      })
      const data = await resp.json()
      if (!resp.ok) {
        toast.error('Error al eliminar', { description: data.error })
      } else {
        toast.success('Usuario eliminado')
        cargarUsuarios()
      }
    } catch (err) {
      toast.error('Error al eliminar', { description: err.message })
    }
  }

  async function guardarNuevaPassword() {
    if (nuevaPassword.length < 6) { toast.error('La contraseña debe tener al menos 6 caracteres'); return }
    setGuardandoPassword(true)
    try {
      const resp = await fetch('/api/usuarios', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accion: 'cambiarPassword', id: modalPassword.id, password: nuevaPassword }),
      })
      const data = await resp.json()
      if (!resp.ok) {
        toast.error('Error al cambiar la contraseña', { description: data.error })
      } else {
        toast.success('Contraseña actualizada', { description: `${modalPassword.nombre} ya puede entrar con la nueva` })
        setModalPassword(null)
        setNuevaPassword('')
      }
    } catch (err) {
      toast.error('Error al cambiar la contraseña', { description: err.message })
    }
    setGuardandoPassword(false)
  }

  return (
    <div className="w-full">
      <div className="flex items-center justify-between mb-5 flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-neutral-900">Usuarios</h1>
          <p className="text-sm text-neutral-500 mt-1">Quién puede entrar al sistema y qué puede ver</p>
        </div>
        <Button onClick={abrirNuevo} className="bg-neutral-900 text-white">
          <Plus size={16} className="mr-1" /> Nuevo usuario
        </Button>
      </div>

      {cargando ? (
        <p className="text-sm text-neutral-500">Cargando...</p>
      ) : (
        <div className="space-y-3">
          {usuarios.map((u) => (
            <div key={u.id} className="bg-white/80 backdrop-blur-xl rounded-3xl border border-white/60 shadow-ios p-5 flex items-center justify-between flex-wrap gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-sm font-semibold text-neutral-800">{u.nombre}</p>
                  {u.rol === 'dueño' && (
                    <span className="flex items-center gap-1 text-[11px] bg-primary-50 text-primary-600 rounded-full px-2 py-0.5 font-semibold">
                      <ShieldCheck size={11} /> Dueño
                    </span>
                  )}
                </div>
                <p className="text-xs text-neutral-400">{u.email}</p>
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {MODULOS.filter((m) => u.permisos?.[m.clave]).map((m) => (
                    <span key={m.clave} className="text-[10px] bg-neutral-100 text-neutral-500 rounded-full px-2 py-0.5">
                      {m.label}
                    </span>
                  ))}
                </div>
              </div>
              <div className="flex gap-1">
                <button
                  onClick={() => { setModalPassword(u); setNuevaPassword('') }}
                  className="w-8 h-8 rounded-md flex items-center justify-center text-neutral-500 hover:bg-white/70"
                  title="Nueva contraseña"
                >
                  <KeyRound size={14} />
                </button>
                <button onClick={() => abrirEditar(u)} className="w-8 h-8 rounded-md flex items-center justify-center text-neutral-500 hover:bg-white/70" title="Editar permisos">
                  <Pencil size={14} />
                </button>
                <button onClick={() => eliminar(u)} className="w-8 h-8 rounded-md flex items-center justify-center text-tertiary-500 hover:bg-tertiary-50" title="Eliminar">
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={modalAbierto} onOpenChange={setModalAbierto}>
        <DialogContent className="max-h-[85vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{editandoId ? 'Editar usuario' : 'Nuevo usuario'}</DialogTitle></DialogHeader>
          <form onSubmit={guardar} className="grid gap-3 mt-2">
            <Input placeholder="Nombre" value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} required />
            {!editandoId && (
              <>
                <Input placeholder="Correo" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
                <Input placeholder="Contraseña temporal" type="text" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required />
              </>
            )}

            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-neutral-500">Permisos por módulo</label>
              <button type="button" onClick={marcarTodoRolDueno} className="text-xs text-primary-600 font-medium hover:underline">
                Marcar todo (dueño)
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {MODULOS.map((m) => (
                <label key={m.clave} className="flex items-center gap-2 text-sm text-neutral-700 bg-neutral-50 rounded-xl px-3 py-2">
                  <input type="checkbox" checked={!!form.permisos[m.clave]} onChange={() => alternarPermiso(m.clave)} />
                  {m.label}
                </label>
              ))}
            </div>

            <DialogFooter>
              <Button type="submit" disabled={guardando} className="bg-neutral-900 text-white w-full">
                {guardando ? 'Guardando...' : editandoId ? 'Guardar cambios' : 'Crear usuario'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!modalPassword} onOpenChange={(open) => !open && setModalPassword(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Nueva contraseña — {modalPassword?.nombre}</DialogTitle></DialogHeader>
          <div className="grid gap-3 mt-2">
            <Input
              type="text"
              placeholder="Nueva contraseña (mínimo 6 caracteres)"
              value={nuevaPassword}
              onChange={(e) => setNuevaPassword(e.target.value)}
              autoFocus
            />
            <p className="text-xs text-neutral-400">Compártesela directamente con {modalPassword?.nombre} para que inicie sesión.</p>
            <DialogFooter>
              <Button onClick={guardarNuevaPassword} disabled={guardandoPassword} className="bg-neutral-900 text-white w-full">
                {guardandoPassword ? 'Guardando...' : 'Guardar nueva contraseña'}
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
