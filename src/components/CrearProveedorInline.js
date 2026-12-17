'use client'

// Crear un proveedor ahí mismo, con el nombre que tú escribas.
// onCrear(nombre) debe devolver el id del proveedor (nuevo, o el que ya existía con ese nombre) o null si falló.
import { useState } from 'react'
import { Plus, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

export default function CrearProveedorInline({ onCrear, onCreado, sugerido = '' }) {
  const [abierto, setAbierto] = useState(false)
  const [nombre, setNombre] = useState('')
  const [guardando, setGuardando] = useState(false)

  async function crear() {
    const n = nombre.trim()
    if (!n || guardando) return
    setGuardando(true)
    const id = await onCrear(n)
    setGuardando(false)
    if (id) {
      onCreado(id)
      setNombre('')
      setAbierto(false)
    }
  }

  if (!abierto) {
    return (
      <Button type="button" variant="outline" onClick={() => { setNombre(''); setAbierto(true) }} title="Crear un proveedor nuevo con el nombre que tú pongas">
        <Plus size={15} className="mr-1" /> Proveedor
      </Button>
    )
  }

  return (
    <div className="flex flex-wrap gap-2 items-center w-full">
      <Input
        autoFocus
        value={nombre}
        placeholder="Nombre del proveedor nuevo"
        onChange={(e) => setNombre(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); crear() } }}
        className="flex-1 min-w-[10rem]"
      />
      <Button type="button" onClick={crear} disabled={!nombre.trim() || guardando}>{guardando ? 'Creando...' : 'Crear'}</Button>
      {sugerido && (
        <button type="button" className="text-[11px] font-semibold text-primary-700 underline" onClick={() => setNombre(sugerido)}>
          Usar «{sugerido.slice(0, 22)}»
        </button>
      )}
      <button type="button" className="icon-btn" onClick={() => setAbierto(false)} aria-label="Cancelar"><X size={15} /></button>
    </div>
  )
}
