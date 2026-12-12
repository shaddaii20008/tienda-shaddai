'use client'

import { useState, useEffect } from 'react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { coincide, palabras } from '@/lib/buscar'
import { Plus, Search, Phone, Package, Calendar, Truck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Table, TableHeader, TableBody, TableRow, TableHead, TableCell,
} from '@/components/ui/table'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/dialog'

export default function Proveedores() {
  const [proveedores, setProveedores] = useState([])
  const [productos, setProductos] = useState([])
  const [cargando, setCargando] = useState(true)
  const [busqueda, setBusqueda] = useState('')

  const [modalAbierto, setModalAbierto] = useState(false)
  const [nombre, setNombre] = useState('')
  const [telefono, setTelefono] = useState('')
  const [contacto, setContacto] = useState('')
  const [guardando, setGuardando] = useState(false)

  const [modalProductos, setModalProductos] = useState(false)
  const [proveedorSeleccionado, setProveedorSeleccionado] = useState(null)
  const [seleccionados, setSeleccionados] = useState(new Set())
  const [busquedaProducto, setBusquedaProducto] = useState('')
  const [guardandoProductos, setGuardandoProductos] = useState(false)

  async function cargarProveedores() {
    setCargando(true)
    const { data, error } = await supabase.from('proveedores').select('*').order('nombre')
    if (error) toast.error('Error al cargar proveedores', { description: error.message })
    setProveedores(Array.isArray(data) ? data : [])
    setCargando(false)
  }

  async function cargarProductos() {
    const { data } = await supabase.from('productos').select('*').eq('activo', true).order('nombre')
    setProductos(data || [])
  }

  useEffect(() => {
    cargarProveedores()
    cargarProductos()
  }, [])

  const DIAS_SEMANA = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']

  async function actualizarDiaProveedor(proveedorId, campo, diaSemana) {
    const { error } = await supabase
      .from('proveedores')
      .update({ [campo]: diaSemana === '' ? null : parseInt(diaSemana) })
      .eq('id', proveedorId)

    if (error) {
      toast.error('Error al guardar', { description: error.message })
      return
    }
    toast.success(campo === 'dia_visita' ? 'Día de visita actualizado' : 'Día de entrega actualizado')
    cargarProveedores()
  }

  async function agregarProveedor(e) {
    e.preventDefault()
    if (!nombre.trim()) {
      toast.error('El nombre es obligatorio')
      return
    }
    setGuardando(true)
    const { error } = await supabase.from('proveedores').insert({
      nombre, telefono: telefono || null, contacto: contacto || null,
    })
    if (error) {
      toast.error('Error al guardar', { description: error.message })
    } else {
      toast.success('Proveedor creado', { description: nombre })
      setNombre(''); setTelefono(''); setContacto(''); setModalAbierto(false)
      cargarProveedores()
    }
    setGuardando(false)
  }

  async function abrirModalProductos(proveedor) {
    setProveedorSeleccionado(proveedor)
    setBusquedaProducto('')

    const { data, error } = await supabase
      .from('producto_proveedores')
      .select('producto_id')
      .eq('proveedor_id', proveedor.id)

    if (error) {
      toast.error('Error al cargar sus productos', { description: error.message })
      setSeleccionados(new Set())
    } else {
      setSeleccionados(new Set((data || []).map((d) => d.producto_id)))
    }
    setModalProductos(true)
  }

  function alternarProducto(productoId) {
    const nuevo = new Set(seleccionados)
    if (nuevo.has(productoId)) nuevo.delete(productoId)
    else nuevo.add(productoId)
    setSeleccionados(nuevo)
  }

  async function guardarProductosProveedor() {
    if (!proveedorSeleccionado) return
    setGuardandoProductos(true)

    const { error: errorDelete } = await supabase
      .from('producto_proveedores')
      .delete()
      .eq('proveedor_id', proveedorSeleccionado.id)

    if (errorDelete) {
      toast.error('Error al guardar', { description: errorDelete.message })
      setGuardandoProductos(false)
      return
    }

    if (seleccionados.size > 0) {
      const filas = Array.from(seleccionados).map((producto_id) => ({
        producto_id, proveedor_id: proveedorSeleccionado.id,
      }))
      const { error: errorInsert } = await supabase.from('producto_proveedores').insert(filas)
      if (errorInsert) {
        toast.error('Error al guardar', { description: errorInsert.message })
        setGuardandoProductos(false)
        return
      }
    }

    toast.success('Productos actualizados', {
      description: `${proveedorSeleccionado.nombre} · ${seleccionados.size} producto(s)`,
    })
    setModalProductos(false)
    setGuardandoProductos(false)
  }

  const filtrados = proveedores.filter((p) => coincide(busqueda, p.nombre, p.telefono))

  const productosFiltradosModal = productos.filter((p) => coincide(busquedaProducto, p.nombre, p.codigo_barras))

  return (
    <div className="w-full">
      <div className="flex items-center justify-between mb-5 flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-neutral-900">Proveedores</h1>
          <p className="text-sm text-neutral-500 mt-1">
            {proveedores.length} proveedor{proveedores.length !== 1 ? 'es' : ''} registrado{proveedores.length !== 1 ? 's' : ''}
          </p>
        </div>
        <Button onClick={() => setModalAbierto(true)} className="bg-neutral-900 hover:bg-neutral-800">
          <Plus size={16} className="mr-1" /> Nuevo proveedor
        </Button>
      </div>

      <div className="relative max-w-sm mb-4">
        <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400" />
        <Input
          placeholder="Buscar proveedor..."
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          className="pl-9 rounded-md bg-white"
        />
      </div>

      <div className="bg-white rounded-2xl border border-neutral-200 overflow-hidden">
        {cargando ? (
          <p className="p-6 text-sm text-neutral-500">Cargando...</p>
        ) : filtrados.length === 0 ? (
          <p className="p-6 text-sm text-neutral-500">No se encontraron proveedores.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nombre</TableHead>
                <TableHead>Contacto</TableHead>
                <TableHead>Teléfono</TableHead>
                <TableHead>Día de visita</TableHead>
                <TableHead>Día de entrega</TableHead>
                <TableHead className="text-right">Productos</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtrados.map((p) => (
                <TableRow
                  key={p.id}
                  onClick={() => abrirModalProductos(p)}
                  className="cursor-pointer hover:bg-neutral-50"
                >
                  <TableCell className="font-medium text-neutral-800">{p.nombre}</TableCell>
                  <TableCell className="text-neutral-500">{p.contacto || '—'}</TableCell>
                  <TableCell className="text-neutral-600">
                    {p.telefono ? (
                      <span className="flex items-center gap-1.5">
                        <Phone size={13} className="text-neutral-400" /> {p.telefono}
                      </span>
                    ) : '—'}
                  </TableCell>
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    <div className="flex items-center gap-1.5">
                      <Calendar size={13} className="text-neutral-400" />
                      <select
                        value={p.dia_visita ?? ''}
                        onChange={(e) => actualizarDiaProveedor(p.id, 'dia_visita', e.target.value)}
                        className="text-xs border border-neutral-200 rounded px-1.5 py-1 text-neutral-600"
                      >
                        <option value="">Sin día fijo</option>
                        {DIAS_SEMANA.map((d, i) => (
                          <option key={i} value={i}>{d}</option>
                        ))}
                      </select>
                    </div>
                  </TableCell>
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    <div className="flex items-center gap-1.5">
                      <Truck size={13} className="text-neutral-400" />
                      <select
                        value={p.dia_entrega ?? ''}
                        onChange={(e) => actualizarDiaProveedor(p.id, 'dia_entrega', e.target.value)}
                        className="text-xs border border-neutral-200 rounded px-1.5 py-1 text-neutral-600"
                      >
                        <option value="">Sin día fijo</option>
                        {DIAS_SEMANA.map((d, i) => (
                          <option key={i} value={i}>{d}</option>
                        ))}
                      </select>
                    </div>
                  </TableCell>
                  <TableCell className="text-right">
                    <span className="inline-flex items-center gap-1.5 text-xs text-primary-600">
                      <Package size={13} /> Editar productos
                    </span>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>

      {/* MODAL: NUEVO PROVEEDOR */}
      <Dialog open={modalAbierto} onOpenChange={setModalAbierto}>
        <DialogContent className="rounded-2xl">
          <DialogHeader>
            <DialogTitle>Nuevo proveedor</DialogTitle>
          </DialogHeader>
          <form onSubmit={agregarProveedor} className="grid gap-3 mt-2">
            <Input placeholder="Nombre *" value={nombre} onChange={(e) => setNombre(e.target.value)} required />
            <Input placeholder="Persona de contacto (opcional)" value={contacto} onChange={(e) => setContacto(e.target.value)} />
            <Input placeholder="Teléfono (opcional)" value={telefono} onChange={(e) => setTelefono(e.target.value)} />
            <DialogFooter className="mt-2">
              <Button type="submit" disabled={guardando} className="bg-neutral-900 hover:bg-neutral-800 w-full">
                {guardando ? 'Guardando...' : 'Guardar proveedor'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL: PRODUCTOS QUE VENDE ESTE PROVEEDOR */}
      <Dialog open={modalProductos} onOpenChange={setModalProductos}>
        <DialogContent className="rounded-2xl">
          <DialogHeader>
            <DialogTitle>Productos de {proveedorSeleccionado?.nombre}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3 mt-2">
            <Input
              placeholder="Buscar producto..."
              value={busquedaProducto}
              onChange={(e) => setBusquedaProducto(e.target.value)}
            />
            <div className="max-h-64 overflow-y-auto border border-neutral-200 rounded-lg divide-y divide-neutral-100">
              {productosFiltradosModal.length === 0 ? (
                <p className="p-4 text-sm text-neutral-400">No hay productos que coincidan.</p>
              ) : (
                productosFiltradosModal.map((p) => (
                  <label
                    key={p.id}
                    className="flex items-center gap-2.5 px-3 py-2 text-sm text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={seleccionados.has(p.id)}
                      onChange={() => alternarProducto(p.id)}
                    />
                    {p.nombre}
                  </label>
                ))
              )}
            </div>
            <p className="text-xs text-neutral-400">{seleccionados.size} producto(s) seleccionado(s)</p>
            <DialogFooter className="mt-1">
              <Button
                onClick={guardarProductosProveedor}
                disabled={guardandoProductos}
                className="bg-neutral-900 hover:bg-neutral-800 w-full"
              >
                {guardandoProductos ? 'Guardando...' : 'Guardar'}
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
