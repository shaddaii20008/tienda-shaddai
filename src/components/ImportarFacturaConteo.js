'use client'

// Importa facturas XML de la SAT dentro del CONTEO de inventario.
// Solo actualiza el precio de compra (costo real) de filas que YA están en el conteo.
// Nunca borra ni agrega filas: lo que no encuentra te lo muestra en una lista.
import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { FileCode2, Upload, X, Check, TriangleAlert, Loader2 } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { normalizar } from '@/lib/buscar'
import { buscarParecidos } from '@/lib/parecidos'
import { leerArchivoComoTexto, leerFacturaXml, sugerirUnidadesPorPaquete } from '@/lib/facturaFel'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import CrearProveedorInline from '@/components/CrearProveedorInline'

const q = (n) => `Q${Number(n || 0).toFixed(2)}`
const idCorto = () => Math.random().toString(36).slice(2, 9)
const limpiarNorm = (t) => normalizar(t)
const claveFila = (it) => (it.codigo_barras ? String(it.codigo_barras) : `n:${limpiarNorm(it.nombre)}`)

export default function ImportarFacturaConteo({ open, onOpenChange, items, proveedores, onTerminado, onCrearProveedor, conteoId }) {
  const [cola, setCola] = useState([])
  const [sel, setSel] = useState(null)
  const [leyendo, setLeyendo] = useState(false)
  const [aplicando, setAplicando] = useState(false)
  const [resultado, setResultado] = useState(null) // { actualizadas, creadas, noEncontradas: [] }
  const [crearFaltantes, setCrearFaltantes] = useState(true) // agregar al conteo (en 0) lo que no esté
  const inputRef = useRef(null)

  const filas = items.filter((i) => (i.nombre || '').trim())
  const actual = cola.find((c) => c.id === sel) || null

  function cambiarLinea(idFactura, idLinea, cambios) {
    setCola((c) => c.map((f) => (f.id !== idFactura ? f : { ...f, lineas: f.lineas.map((l) => (l.id === idLinea ? { ...l, ...cambios } : l)) })))
  }

  async function cargarArchivos(lista) {
    const archivos = Array.from(lista || [])
    if (archivos.length === 0) return
    setLeyendo(true)
    setResultado(null)
    const nuevas = []
    for (const archivo of archivos) {
      if (!/\.xml$/i.test(archivo.name)) {
        toast.info(`"${archivo.name}" no es un XML`)
        continue
      }
      const factura = leerFacturaXml(await leerArchivoComoTexto(archivo), archivo.name)
      if (factura.error) {
        toast.error(`No se pudo leer ${archivo.name}`, { description: factura.error })
        continue
      }
      if (factura.tipo === 'NCRE') {
        toast.warning(`${archivo.name} es una nota de crédito`, { description: 'No se usa para costos.' })
        continue
      }
      if (cola.some((c) => c.factura.uuid && c.factura.uuid === factura.uuid) || nuevas.some((c) => c.factura.uuid && c.factura.uuid === factura.uuid)) continue

      const aprendido = {}
      if (factura.emisorNit) {
        const { data } = await supabase
          .from('facturas_equivalencias')
          .select('descripcion_norm, conteo_codigo, unidades_por_paquete')
          .eq('emisor_nit', factura.emisorNit).eq('destino', 'conteo')
        ;(data || []).forEach((e) => { aprendido[e.descripcion_norm] = e })
      }

      const lineas = factura.lineas.filter((l) => !l.esServicio || l.total > 0).map((l) => {
        const eq = aprendido[limpiarNorm(l.descripcion)]
        const filaAprendida = eq ? filas.find((f) => claveFila(f) === eq.conteo_codigo) : null
        const candidatos = buscarParecidos(l.descripcion, filas, 'nombre', 3).map((c) => ({ id: c.item.id, nombre: c.item.nombre, nivel: c.nivel }))
        const mejor = candidatos[0]
        const fila = filaAprendida || (mejor && mejor.nivel !== 'dudoso' ? filas.find((f) => f.id === mejor.id) : null)
        return {
          id: idCorto(),
          descripcion: l.descripcion,
          cantidadFactura: l.cantidad,
          totalLinea: l.total,
          factor: eq ? String(eq.unidades_por_paquete) : '1',
          pista: eq ? 0 : sugerirUnidadesPorPaquete(l.descripcion),
          filaId: fila ? fila.id : null,
          filaTexto: fila ? fila.nombre : '',
          origen: filaAprendida ? 'aprendido' : fila ? (mejor.nivel === 'exacto' ? 'exacto' : 'parecido') : 'ninguno',
          candidatos: candidatos.filter((c) => !fila || c.id !== fila.id),
          incluir: !!fila,
        }
      })
      nuevas.push({ id: idCorto(), factura, lineas, hecha: false })
    }
    setLeyendo(false)
    if (nuevas.length > 0) {
      setCola((c) => [...c, ...nuevas])
      setSel(nuevas[0].id)
    }
    if (inputRef.current) inputRef.current.value = ''
  }

  function elegirFila(idFactura, linea, fila) {
    cambiarLinea(idFactura, linea.id, {
      filaId: fila.id,
      filaTexto: fila.nombre,
      origen: 'exacto',
      incluir: true,
      candidatos: (linea.candidatos || []).filter((c) => c.id !== fila.id),
    })
  }

  function elegirPorTexto(idFactura, linea, texto) {
    const n = limpiarNorm(texto)
    const fila = n ? filas.find((f) => limpiarNorm(f.nombre) === n) : null
    cambiarLinea(idFactura, linea.id, {
      filaTexto: texto,
      filaId: fila ? fila.id : null,
      origen: fila ? 'exacto' : 'ninguno',
      incluir: !!fila,
    })
  }

  function calculos(l) {
    const factor = parseFloat(l.factor) > 0 ? parseFloat(l.factor) : 1
    const cantReal = l.cantidadFactura * factor
    const costo = cantReal > 0 ? l.totalLinea / cantReal : 0
    const fila = l.filaId ? items.find((i) => i.id === l.filaId) : null
    const venta = fila ? parseFloat(fila.precio_venta) || 0 : 0
    const margen = venta > 0 ? (venta - costo) / venta : null
    return { factor, costo, fila, venta, margen }
  }

  async function aplicar() {
    if (!actual) return
    const f = actual.factura
    const usar = actual.lineas.filter((l) => l.incluir && l.filaId)
    // Lo que no está en el conteo: se agrega como fila nueva con cantidad 0 (tú la cuentas), salvo las que quitaste con la X
    const aCrear = crearFaltantes && conteoId ? actual.lineas.filter((l) => !l.filaId && !l.omitida) : []
    const noEncontradas = crearFaltantes ? [] : actual.lineas.filter((l) => !l.filaId).map((l) => l.descripcion)
    if (usar.length === 0 && aCrear.length === 0) {
      toast.error('No hay líneas para actualizar ni para agregar')
      return
    }
    setAplicando(true)
    // Si dos líneas apuntan a la misma fila, gana la última
    const porFila = new Map()
    usar.forEach((l) => porFila.set(l.filaId, l))
    let ok = 0
    const fallos = []
    const proveedorFactura = actual.proveedorId || ''
    for (const [filaId, l] of porFila) {
      const c = calculos(l)
      if (!(c.costo > 0)) continue
      const cambios = { precio_compra: Number(c.costo.toFixed(2)) }
      if (proveedorFactura && c.fila && !c.fila.proveedor_id) cambios.proveedor_id = proveedorFactura
      const { data: filasAct, error } = await supabase.from('conteo_inventario_items').update(cambios).eq('id', filaId).select('id')
      if (error) fallos.push(`${c.fila?.nombre || l.descripcion}: ${error.message}`)
      else if (!filasAct || filasAct.length === 0) fallos.push(`${c.fila?.nombre || l.descripcion}: no se actualizó (revisa que tu usuario tenga el permiso de Conteo)`)
      else ok++
    }

    // Filas nuevas (cantidad 0). Si dos líneas tienen el mismo nombre, se crea una sola
    const nuevasFilas = new Map()
    aCrear.forEach((l) => {
      const nombre = (l.filaTexto || '').trim() || l.descripcion.trim()
      nuevasFilas.set(normalizar(nombre), { l, nombre })
    })
    const creadas = []
    for (const { l, nombre } of nuevasFilas.values()) {
      const c = calculos(l)
      const { data, error } = await supabase
        .from('conteo_inventario_items')
        .insert({
          conteo_id: conteoId,
          codigo_barras: null,
          nombre,
          precio_compra: c.costo > 0 ? Number(c.costo.toFixed(2)) : null,
          precio_venta: null,
          proveedor_id: proveedorFactura || null,
          cantidad: 0,
        })
        .select()
        .single()
      if (error) fallos.push(`${nombre}: ${error.message}`)
      else creadas.push({ l, fila: { ...data, codigo_barras: null, nombre } })
    }

    // Aprender para la próxima factura de este proveedor
    if (f.emisorNit) {
      const aprender = [
        ...[...porFila.values()].map((l) => ({ l, fila: items.find((i) => i.id === l.filaId) })),
        ...creadas,
      ].map(({ l, fila }) => {
        return {
          emisor_nit: f.emisorNit,
          descripcion_norm: limpiarNorm(l.descripcion),
          destino: 'conteo',
          conteo_codigo: fila ? claveFila(fila) : null,
          unidades_por_paquete: parseFloat(l.factor) > 0 ? parseFloat(l.factor) : 1,
          actualizado_en: new Date().toISOString(),
        }
      }).filter((x) => x.conteo_codigo)
      if (aprender.length > 0) {
        const { error } = await supabase.from('facturas_equivalencias').upsert(aprender, { onConflict: 'emisor_nit,descripcion_norm,destino' })
        if (error) toast.info('No se guardó lo aprendido', { description: 'Falta correr 11-facturas-combos-conteo.sql en Supabase (solo una vez).' })
      }
    }

    setAplicando(false)
    setCola((c) => c.map((x) => (x.id === actual.id ? { ...x, hecha: true } : x)))
    setResultado({ actualizadas: ok, creadas: creadas.length, fallos, noEncontradas, factura: f.emisorNombre || f.emisorComercial || 'Factura' })
    toast.success(`${ok} costo${ok === 1 ? '' : 's'} actualizado${ok === 1 ? '' : 's'}${creadas.length ? ` · ${creadas.length} producto${creadas.length === 1 ? '' : 's'} agregado${creadas.length === 1 ? '' : 's'} en 0` : ''}`)
    onTerminado?.()
    const siguiente = cola.find((c) => c.id !== actual.id && !c.hecha)
    if (siguiente) setSel(siguiente.id)
  }

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) setResultado(null); onOpenChange(v) }}>
      <DialogContent size="xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileCode2 size={18} /> Costos desde factura XML (conteo)
          </DialogTitle>
        </DialogHeader>

        <datalist id="filas-conteo-xml">
          {filas.map((f) => <option key={f.id} value={f.nombre} />)}
        </datalist>

        <p className="text-xs text-neutral-500">
          Pone el <b>precio de compra</b> real de la factura a las filas que ya están en este conteo, y agrega en 0 las que no estén (si dejas marcada la casilla). Nunca borra filas.
        </p>

        <label className="flex flex-col items-center justify-center gap-1.5 border-2 border-dashed border-neutral-300 rounded-card px-4 py-5 cursor-pointer hover:border-neutral-500 text-center">
          {leyendo ? <Loader2 size={22} className="animate-spin text-neutral-500" /> : <Upload size={22} className="text-neutral-500" />}
          <span className="text-sm text-neutral-600">Elige uno o varios archivos XML</span>
          <input ref={inputRef} type="file" accept=".xml,text/xml,application/xml" multiple className="hidden" onChange={(e) => cargarArchivos(e.target.files)} />
        </label>
        <p className="text-xs text-neutral-500 -mt-1">
          <a href="https://portal.sat.gob.gt/portal/verificador-integrado/" target="_blank" rel="noopener noreferrer" className="font-semibold text-neutral-800 underline">
            Verificador de la SAT
          </a>{' '}
          (con su captcha, lo resuelves tú) por si necesitas bajar el XML.
        </p>

        {cola.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {cola.map((c) => (
              <button key={c.id} type="button" onClick={() => setSel(c.id)} className={`chip ${sel === c.id ? 'chip-on' : 'chip-off'}`}>
                {c.hecha && <Check size={14} />}
                {(c.factura.emisorComercial || c.factura.emisorNombre || 'Factura').slice(0, 22)} · {q(c.factura.granTotal)}
              </button>
            ))}
          </div>
        )}

        {resultado && (
          <div className="mosaico p-3 text-sm grid gap-1">
            <p className="font-semibold text-success-600">
              {resultado.actualizadas} costo{resultado.actualizadas === 1 ? '' : 's'} actualizado{resultado.actualizadas === 1 ? '' : 's'}
              {resultado.creadas > 0 && ` · ${resultado.creadas} producto${resultado.creadas === 1 ? '' : 's'} agregado${resultado.creadas === 1 ? '' : 's'} al conteo en 0 (cuéntalos tú)`} · {resultado.factura}
            </p>
            {resultado.noEncontradas.length > 0 ? (
              <>
                <p className="text-warning-600 font-semibold flex items-center gap-1.5">
                  <TriangleAlert size={14} /> No estaban en el conteo ({resultado.noEncontradas.length}):
                </p>
                <ul className="list-disc pl-5 text-neutral-700 text-xs max-h-40 overflow-y-auto">
                  {resultado.noEncontradas.map((n, i) => <li key={i}>{n}</li>)}
                </ul>
              </>
            ) : null}
            {resultado.fallos?.length > 0 && (
              <>
                <p className="text-tertiary-500 font-semibold flex items-center gap-1.5">
                  <TriangleAlert size={14} /> No se pudo guardar ({resultado.fallos.length}):
                </p>
                <ul className="list-disc pl-5 text-neutral-700 text-xs max-h-40 overflow-y-auto">
                  {resultado.fallos.map((n, i) => <li key={i}>{n}</li>)}
                </ul>
              </>
            )}
          </div>
        )}

        {actual && !actual.hecha && (
          <div className="grid gap-3">
            <p className="text-sm text-neutral-800">
              <b>{actual.factura.emisorNombre || actual.factura.emisorComercial}</b>
              <span className="text-neutral-500"> · NIT {actual.factura.emisorNit} · Total {q(actual.factura.granTotal)}</span>
            </p>

            <select
              value={actual.proveedorId || ''}
              onChange={(e) => setCola((c) => c.map((x) => (x.id === actual.id ? { ...x, proveedorId: e.target.value } : x)))}
              className="border rounded-card px-3 py-2 text-sm text-neutral-700 bg-white"
            >
              <option value="">— Proveedor (opcional: solo se pone en filas sin proveedor) —</option>
              {proveedores.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
            </select>
            <div className="flex gap-2 items-center -mt-1">
              <CrearProveedorInline
                onCrear={onCrearProveedor}
                onCreado={(id) => setCola((c) => c.map((x) => (x.id === actual.id ? { ...x, proveedorId: id } : x)))}
                sugerido={actual.factura.emisorComercial || actual.factura.emisorNombre}
              />
            </div>

            <label className="flex items-center gap-2 text-sm text-neutral-700 cursor-pointer">
              <input type="checkbox" className="w-4 h-4 accent-neutral-900" checked={crearFaltantes} onChange={(e) => setCrearFaltantes(e.target.checked)} />
              Agregar al conteo (en 0) lo que no esté
            </label>

            <div className="grid gap-2 max-h-[48dvh] overflow-y-auto pr-1">
              {actual.lineas.map((l) => {
                const c = calculos(l)
                const nueva = !l.filaId
                const activa = nueva ? crearFaltantes && !l.omitida : l.incluir
                return (
                  <div key={l.id} className={`mosaico p-3 ${activa ? '' : 'opacity-60'}`}>
                    <div className="flex items-start gap-2 mb-2">
                      <p className="flex-1 text-xs text-neutral-500 leading-snug">
                        Factura: <b className="text-neutral-800">{l.descripcion}</b> · {l.cantidadFactura} × · {q(l.totalLinea)}
                      </p>
                      <button type="button" onClick={() => cambiarLinea(actual.id, l.id, nueva ? { omitida: !l.omitida } : { incluir: !l.incluir })} className="icon-btn icon-btn-danger shrink-0" title={activa ? 'No usar esta línea' : 'Usarla'} aria-label="Quitar línea">
                        <X size={15} />
                      </button>
                    </div>
                    <div className="grid grid-cols-3 gap-2 items-end">
                      <div className="col-span-2">
                        <label className="block text-[11px] text-neutral-500 mb-0.5">
                          Fila del conteo {nueva && <span className="text-warning-600">· {crearFaltantes ? 'no está: se agregará nueva en 0 (puedes cambiarle el nombre)' : 'no encontrada (se te avisará)'}</span>}
                          {l.origen === 'parecido' && l.filaId && <span className="text-warning-600"> · parecido, verifica</span>}
                        </label>
                        <Input list="filas-conteo-xml" placeholder={nueva ? l.descripcion : ''} value={l.filaTexto} onChange={(e) => elegirPorTexto(actual.id, l, e.target.value)} />
                        {l.candidatos?.length > 0 && l.origen !== 'aprendido' && (
                          <div className="flex flex-wrap gap-1 mt-1">
                            <span className="text-[11px] text-neutral-500 self-center">¿Será?</span>
                            {l.candidatos.map((cd) => (
                              <button key={cd.id} type="button" onClick={() => elegirFila(actual.id, l, filas.find((f) => f.id === cd.id))} className="text-[11px] font-semibold rounded-full border border-neutral-300 bg-white px-2 py-0.5 hover:bg-neutral-100">
                                {cd.nombre}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                      <div>
                        <label className="block text-[11px] text-neutral-500 mb-0.5">Unidades por paquete</label>
                        <Input type="number" min="1" inputMode="numeric" value={l.factor} onChange={(e) => cambiarLinea(actual.id, l.id, { factor: e.target.value })} />
                        {l.pista > 1 && String(l.pista) !== l.factor && (
                          <button type="button" className="text-[11px] text-primary-700 font-semibold mt-0.5" onClick={() => cambiarLinea(actual.id, l.id, { factor: String(l.pista) })}>
                            ¿Trae {l.pista}? Usar {l.pista}
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 text-sm">
                      <span className="text-neutral-600">Costo c/u <b className="text-neutral-900">{q(c.costo)}</b></span>
                      {c.fila && c.fila.precio_compra > 0 && <span className="text-neutral-500 text-xs">antes {q(c.fila.precio_compra)}</span>}
                      {c.margen !== null && (
                        <span className={`font-semibold ${c.margen >= 0.1 ? 'text-success-600' : 'text-tertiary-500'}`}>
                          Ganancia con tu precio {(c.margen * 100).toFixed(0)} %{c.margen < 0.1 ? ' · muy barato' : c.margen > 0.4 ? ' · muy caro' : ''}
                        </span>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>

            <Button onClick={aplicar} disabled={aplicando} className="w-full">
              {aplicando ? 'Actualizando...' : 'Actualizar costos en el conteo'}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
