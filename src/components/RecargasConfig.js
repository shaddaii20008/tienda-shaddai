'use client'

// Ajustes > Recargas y paquetes: editar el catálogo (compañía, categoría, paquete, qué ofrece, vigencia, precio y código).
import { useState, useEffect, useMemo } from 'react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { Smartphone, Plus, Pencil, Trash2, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { useConfirmar } from '@/components/ConfirmDialog'

export const COMPANIAS = {
  claro: { nombre: 'Claro', color: '#DA291C' },
  tigo: { nombre: 'Tigo', color: '#00377B' },
}

export function formatoQ(n) {
  const v = Number(n) || 0
  if (v <= 0) return 'Consulta'
  return `Q${Number.isInteger(v) ? v : v.toFixed(2)}`
}

const VACIO = { compania: 'claro', categoria: '', nombre: '', descripcion: '', vigencia: '', precio: '', codigo: '' }

function FormPaquete({ inicial, categoriasSugeridas, onCancelar, onGuardado }) {
  const [form, setForm] = useState({
    compania: inicial.compania, categoria: inicial.categoria, nombre: inicial.nombre, descripcion: inicial.descripcion,
    vigencia: inicial.vigencia, precio: inicial.precio, codigo: inicial.codigo,
  })
  const [guardando, setGuardando] = useState(false)

  function cambiar(campo, valor) { setForm((f) => ({ ...f, [campo]: valor })) }

  async function guardar(e) {
    e.preventDefault()
    const precio = form.precio === '' ? 0 : parseFloat(form.precio)
    if (!form.nombre.trim()) { toast.error('Escribe el nombre del paquete'); return }
    if (isNaN(precio) || precio < 0) { toast.error('Escribe un precio válido'); return }
    setGuardando(true)
    const payload = {
      compania: form.compania,
      categoria: form.categoria.trim() || null,
      nombre: form.nombre.trim(),
      descripcion: form.descripcion.trim() || null,
      vigencia: form.vigencia.trim() || null,
      precio,
      codigo: form.codigo.trim() || null,
    }
    if (!inicial.id) payload.orden = Date.now() % 100000000 // los nuevos quedan al final de su categoría
    const r = inicial.id
      ? await supabase.from('recargas_paquetes').update(payload).eq('id', inicial.id).select('id')
      : await supabase.from('recargas_paquetes').insert(payload).select('id')
    setGuardando(false)
    if (r.error || !r.data || r.data.length === 0) {
      toast.error('No se pudo guardar', { description: r.error?.message || 'Revisa tus permisos.' })
      return
    }
    toast.success(inicial.id ? 'Paquete actualizado' : 'Paquete agregado')
    onGuardado()
  }

  return (
    <form onSubmit={guardar} className="grid gap-3 mosaico p-3.5 mb-3">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium text-neutral-500 mb-1">Compañía</label>
          <Select value={form.compania} onChange={(e) => cambiar('compania', e.target.value)} className="border">
            <option value="claro">Claro</option>
            <option value="tigo">Tigo</option>
          </Select>
        </div>
        <div>
          <label className="block text-xs font-medium text-neutral-500 mb-1">Categoría</label>
          <Input list="recargas-categorias" value={form.categoria} onChange={(e) => cambiar('categoria', e.target.value)} placeholder="Ej. Todo incluido" />
          <datalist id="recargas-categorias">
            {categoriasSugeridas.map((c) => <option key={c} value={c} />)}
          </datalist>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium text-neutral-500 mb-1">Precio (Q) — 0 = solo consulta</label>
          <Input type="number" step="0.01" inputMode="decimal" value={form.precio} onChange={(e) => cambiar('precio', e.target.value)} />
        </div>
        <div>
          <label className="block text-xs font-medium text-neutral-500 mb-1">Vigencia</label>
          <Input value={form.vigencia} onChange={(e) => cambiar('vigencia', e.target.value)} placeholder="Ej. 7 días" />
        </div>
      </div>
      <div>
        <label className="block text-xs font-medium text-neutral-500 mb-1">Paquete</label>
        <Input value={form.nombre} onChange={(e) => cambiar('nombre', e.target.value)} placeholder="Ej. 5 GB" autoFocus />
      </div>
      <div>
        <label className="block text-xs font-medium text-neutral-500 mb-1">Qué ofrece</label>
        <Input value={form.descripcion} onChange={(e) => cambiar('descripcion', e.target.value)} placeholder="Ej. Apps incluidas · 100 min y 20 SMS" />
      </div>
      <div>
        <label className="block text-xs font-medium text-neutral-500 mb-1">Código completo para marcar</label>
        <Input value={form.codigo} onChange={(e) => cambiar('codigo', e.target.value)} placeholder="Ej. *777*0253*7*4*2*TELÉFONO#" className="font-mono" />
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onCancelar}>Cancelar</Button>
        <Button type="submit" variant="confirm" disabled={guardando}>{guardando ? 'Guardando...' : inicial.id ? 'Guardar cambios' : 'Agregar paquete'}</Button>
      </div>
    </form>
  )
}

export default function RecargasConfig() {
  const confirmar = useConfirmar()
  const [paquetes, setPaquetes] = useState([])
  const [tablaLista, setTablaLista] = useState(true)
  const [form, setForm] = useState(null) // null = oculto
  const [compania, setCompania] = useState('claro')
  const [busqueda, setBusqueda] = useState('')

  function cargar() {
    supabase.from('recargas_paquetes').select('*').order('orden', { ascending: true }).order('precio', { ascending: true })
      .then(({ data, error }) => {
        if (error) { setTablaLista(false); return }
        setTablaLista(true)
        setPaquetes(data || [])
      })
  }

  useEffect(() => { cargar() }, [])

  const categoriasSugeridas = useMemo(() => [...new Set(paquetes.map((p) => p.categoria).filter(Boolean))], [paquetes])

  const texto = busqueda.trim().toLowerCase()
  const visibles = paquetes.filter((p) => {
    if (p.compania !== compania) return false
    if (!texto) return true
    return `${p.nombre} ${p.descripcion || ''} ${p.categoria || ''} ${p.codigo || ''} ${p.precio}`.toLowerCase().includes(texto)
  })
  const grupos = []
  visibles.forEach((p) => {
    const c = p.categoria || 'Otros'
    let g = grupos.find((x) => x.categoria === c)
    if (!g) { g = { categoria: c, items: [] }; grupos.push(g) }
    g.items.push(p)
  })

  async function eliminar(p) {
    if (!(await confirmar({
      titulo: '¿Eliminar este paquete?',
      mensaje: `${COMPANIAS[p.compania]?.nombre} · ${p.nombre} ${p.vigencia || ''} dejará de aparecer en Ventas.`,
      peligro: true, textoConfirmar: 'Eliminar',
    }))) return
    const { error } = await supabase.from('recargas_paquetes').delete().eq('id', p.id)
    if (error) { toast.error('No se pudo eliminar', { description: error.message }); return }
    toast.success('Paquete eliminado')
    cargar()
  }

  return (
    <div className="tarjeta p-5">
      <div className="flex items-center justify-between gap-2 mb-1">
        <div className="flex items-center gap-2">
          <div className="w-9 h-9 rounded-control bg-primary-50 flex items-center justify-center">
            <Smartphone size={16} className="text-primary-600" />
          </div>
          <h2 className="font-semibold text-neutral-800">Recargas y paquetes</h2>
        </div>
        {tablaLista && !form && (
          <Button size="sm" variant="outline" onClick={() => setForm({ ...VACIO, compania })}>
            <Plus size={14} /> Agregar
          </Button>
        )}
      </div>
      <p className="text-sm text-neutral-500 mb-3">
        Catálogo que aparece en el botón <span className="font-medium">Recarga</span> de Ventas. Si una compañía cambia precios o códigos, edítalos aquí.
      </p>

      {!tablaLista && (
        <p className="text-sm text-warning-600 bg-warning-50 border border-warning-100 rounded-control px-3 py-2">
          Falta crear la tabla: corre el archivo <span className="font-mono">6-recargas.sql</span> en Supabase (SQL Editor) y recarga esta página.
        </p>
      )}

      {form && (
        <FormPaquete
          key={form.id || 'nuevo'}
          inicial={form}
          categoriasSugeridas={categoriasSugeridas}
          onCancelar={() => setForm(null)}
          onGuardado={() => { setForm(null); cargar() }}
        />
      )}

      {tablaLista && paquetes.length === 0 && !form && (
        <p className="text-sm text-neutral-500">Todavía no hay paquetes.</p>
      )}

      {paquetes.length > 0 && (
        <>
          <div className="flex gap-2 mb-2">
            {Object.entries(COMPANIAS).map(([k, c]) => (
              <button key={k} type="button" onClick={() => setCompania(k)} className={`chip flex-1 ${compania === k ? 'chip-on' : 'chip-off'}`}>
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: c.color }} />
                {c.nombre} <span className="opacity-60">{paquetes.filter((p) => p.compania === k).length}</span>
              </button>
            ))}
          </div>
          <div className="relative mb-3">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
            <input
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar paquete o código…"
              className="w-full h-9 rounded-control border border-neutral-200 bg-white pl-9 pr-3 text-sm outline-none focus:border-primary-600"
            />
          </div>
        </>
      )}

      <div className="grid gap-4">
        {grupos.map((g) => (
          <div key={g.categoria}>
            <p className="text-xs font-bold uppercase tracking-wide text-neutral-500 mb-1.5">{g.categoria}</p>
            <div className="grid gap-1.5">
              {g.items.map((p) => (
                <div key={p.id} className="flex items-center gap-3 border border-neutral-200 rounded-control px-3 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-neutral-900 truncate">
                      {p.nombre}{p.vigencia ? <span className="font-normal text-neutral-500"> · {p.vigencia}</span> : null}
                    </p>
                    <p className="text-[11px] font-mono text-neutral-500 truncate">{p.codigo}</p>
                  </div>
                  <span className="text-sm font-bold text-neutral-900 shrink-0">{formatoQ(p.precio)}</span>
                  <button type="button" className="icon-btn" onClick={() => setForm({ id: p.id, compania: p.compania, categoria: p.categoria || '', nombre: p.nombre, descripcion: p.descripcion || '', vigencia: p.vigencia || '', precio: String(p.precio), codigo: p.codigo || '' })} aria-label="Editar paquete">
                    <Pencil size={14} />
                  </button>
                  <button type="button" className="icon-btn icon-btn-danger" onClick={() => eliminar(p)} aria-label="Eliminar paquete">
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
