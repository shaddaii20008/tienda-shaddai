'use client'

import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { FileCode2, Upload, X, Check, TriangleAlert, Loader2 } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { normalizar } from '@/lib/buscar'
import { buscarParecidos } from '@/lib/parecidos'
import { leerArchivoComoTexto, leerFacturaXml, sugerirUnidadesPorPaquete, precioVentaSugerido } from '@/lib/facturaFel'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import CrearProveedorInline from '@/components/CrearProveedorInline'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'

const q = (n) => `Q${Number(n || 0).toFixed(2)}`
const idCorto = () => Math.random().toString(36).slice(2, 9)

function palabrasUtiles(t) {
  return new Set(normalizar(t).split(' ').filter((w) => w.length >= 3 && !/^\d+$/.test(w)))
}

function proveedorParecido(factura, proveedores) {
  if (factura.emisorNit) {
    const porNit = proveedores.find((p) => p.nit && String(p.nit).replace(/\D/g, '') === factura.emisorNit.replace(/\D/g, ''))
    if (porNit) return porNit.id
  }
  const a = palabrasUtiles(factura.emisorComercial || factura.emisorNombre)
  let mejor = null
  let mejorPts = 0
  for (const p of proveedores) {
    const b = palabrasUtiles(p.nombre)
    let comunes = 0
    a.forEach((w) => { if (b.has(w)) comunes++ })
    const pts = comunes / Math.max(1, Math.min(a.size, b.size))
    if (comunes > 0 && pts > mejorPts) { mejorPts = pts; mejor = p }
  }
  return mejor && mejorPts >= 0.5 ? mejor.id : ''
}

export default function ImportarFacturaXml({ open, onOpenChange, productos, proveedores, onAplicar, onCrearProveedor }) {
  const [cola, setCola] = useState([]) // facturas cargadas
  const [sel, setSel] = useState(null) // id de la factura que se está revisando
  const [leyendo, setLeyendo] = useState(false)
  const [aplicando, setAplicando] = useState(false)
  const inputRef = useRef(null)
  const combosRef = useRef({}) // combos activos ya leídos, por producto

  const actual = cola.find((c) => c.id === sel) || null

  function cambiarFactura(id, cambios) {
    setCola((c) => c.map((f) => (f.id === id ? { ...f, ...cambios } : f)))
  }

  function cambiarLinea(idFactura, idLinea, cambios) {
    setCola((c) => c.map((f) => (f.id !== idFactura ? f : { ...f, lineas: f.lineas.map((l) => (l.id === idLinea ? { ...l, ...cambios } : l)) })))
  }

  async function cargarArchivos(lista) {
    const archivos = Array.from(lista || [])
    if (archivos.length === 0) return
    setLeyendo(true)
    const nuevas = []
    for (const archivo of archivos) {
      if (!/\.xml$/i.test(archivo.name)) {
        toast.info(`"${archivo.name}" no es un XML`, { description: 'Por ahora el sistema lee el archivo XML de la factura (el PDF no trae los datos ordenados).' })
        continue
      }
      const factura = leerFacturaXml(await leerArchivoComoTexto(archivo), archivo.name)
      if (factura.error) {
        toast.error(`No se pudo leer ${archivo.name}`, { description: factura.error })
        continue
      }
      if (factura.tipo === 'NCRE') {
        toast.warning(`${archivo.name} es una nota de crédito`, { description: 'Las devoluciones se registran aparte; no se agrega como compra.' })
        continue
      }
      if (cola.some((c) => c.factura.uuid && c.factura.uuid === factura.uuid) || nuevas.some((c) => c.factura.uuid && c.factura.uuid === factura.uuid)) {
        toast.info('Esa factura ya está en la lista', { description: archivo.name })
        continue
      }

      // ¿Ya se registró antes? (se busca el número de autorización en las notas de las compras)
      let duplicada = null
      if (factura.uuid) {
        const { data } = await supabase.from('compras').select('id, fecha').ilike('nota', `%${factura.uuid}%`).limit(1)
        if (data && data.length > 0) duplicada = data[0].fecha
      }

      // Lo que el sistema ya aprendió de este proveedor
      const aprendido = {}
      if (factura.emisorNit) {
        const { data } = await supabase
          .from('facturas_equivalencias')
          .select('descripcion_norm, producto_id, unidades_por_paquete, es_combo, combo_nombre, combo_cantidad, combo_precio')
          .eq('emisor_nit', factura.emisorNit).eq('destino', 'producto')
        ;(data || []).forEach((e) => { aprendido[e.descripcion_norm] = e })
      }

      const lineas = factura.lineas.filter((l) => !l.esServicio || l.total > 0).map((l) => {
        const eq = aprendido[normalizar(l.descripcion)]
        const prodAprendido = eq ? productos.find((p) => p.id === eq.producto_id) : null
        const candidatos = buscarParecidos(l.descripcion, productos, 'nombre', 3).map((c) => ({ id: c.item.id, nombre: c.item.nombre, nivel: c.nivel }))
        const mejor = candidatos[0]
        // Solo se elige solo lo seguro o lo parecido; lo dudoso queda como sugerencia para que tú decidas
        const prod = prodAprendido || (mejor && mejor.nivel !== 'dudoso' ? productos.find((p) => p.id === mejor.id) : null)
        const pista = sugerirUnidadesPorPaquete(l.descripcion)
        return {
          id: idCorto(),
          descripcion: l.descripcion,
          cantidadFactura: l.cantidad,
          totalLinea: l.total,
          factor: eq ? String(eq.unidades_por_paquete) : '1',
          pista: eq ? 0 : pista,
          productoId: prod ? prod.id : null,
          productoTexto: prod ? prod.nombre : l.descripcion,
          origen: prodAprendido ? 'aprendido' : prod ? (mejor.nivel === 'exacto' ? 'exacto' : 'parecido') : 'nuevo',
          candidatos: candidatos.filter((c) => !prod || c.id !== prod.id),
          precioVenta: '',
          codigo: '',
          incluir: true,
          esCombo: !!eq?.es_combo,
          comboNombre: eq?.combo_nombre || '',
          comboCantidad: eq?.combo_cantidad ? String(eq.combo_cantidad) : '',
          comboPrecio: eq?.combo_precio ? String(eq.combo_precio) : '',
        }
      })

      // Combos que ya tienes marcados en tus productos: se rellenan solos con su precio de combo
      const idsProd = [...new Set(lineas.map((l) => l.productoId).filter(Boolean))]
      if (idsProd.length > 0) {
        const { data: combos } = await supabase
          .from('combos_producto').select('id, producto_id, nombre, cantidad_base, precio').in('producto_id', idsProd).eq('activo', true)
        ;(combos || []).forEach((cb) => { (combosRef.current[cb.producto_id] ||= []).push(cb) })
        lineas.forEach((l) => {
          if (!l.productoId || l.esCombo) return
          const cb = (combosRef.current[l.productoId] || []).find((x) => Number(x.cantidad_base) === (parseFloat(l.factor) || 1) && Number(x.cantidad_base) > 1)
          if (cb) Object.assign(l, { esCombo: true, comboNombre: cb.nombre, comboCantidad: String(cb.cantidad_base), comboPrecio: String(cb.precio) })
        })
      }

      nuevas.push({
        id: idCorto(),
        factura,
        lineas,
        duplicada,
        proveedorId: proveedorParecido(factura, proveedores),
        hecha: false,
      })
    }
    setLeyendo(false)
    if (nuevas.length > 0) {
      setCola((c) => [...c, ...nuevas])
      setSel(nuevas[0].id)
    }
    if (inputRef.current) inputRef.current.value = ''
  }

  function elegirProducto(idFactura, linea, prod) {
    cambiarLinea(idFactura, linea.id, {
      productoTexto: prod.nombre,
      productoId: prod.id,
      origen: 'exacto',
      candidatos: (linea.candidatos || []).filter((c) => c.id !== prod.id),
    })
  }

  function elegirProductoPorTexto(idFactura, linea, texto) {
    const n = normalizar(texto)
    const prod = n ? productos.find((p) => normalizar(p.nombre) === n) : null
    cambiarLinea(idFactura, linea.id, {
      productoTexto: texto,
      productoId: prod ? prod.id : null,
      origen: prod ? 'exacto' : 'nuevo',
    })
  }

  function calculos(linea) {
    const factor = parseFloat(linea.factor) > 0 ? parseFloat(linea.factor) : 1
    const cantReal = linea.cantidadFactura * factor
    const costo = cantReal > 0 ? linea.totalLinea / cantReal : 0
    const prod = linea.productoId ? productos.find((p) => p.id === linea.productoId) : null
    const venta = parseFloat(linea.precioVenta) || (prod ? Number(prod.precio_venta) : 0)
    const margen = venta > 0 ? (venta - costo) / venta : null
    const codigoEscrito = String(linea.codigo || '').trim()
    const dueno = codigoEscrito ? productos.find((p) => String(p.codigo_barras || '') === codigoEscrito && p.id !== linea.productoId) : null
    const puedeCodigo = !prod || !prod.codigo_barras // producto nuevo o existente sin código
    return { factor, cantReal, costo, prod, venta, margen, codigoEscrito, dueno, puedeCodigo }
  }

  async function crearProveedor() {
    if (!actual) return
    const nombre = actual.factura.emisorComercial || actual.factura.emisorNombre
    const id = await onCrearProveedor(nombre)
    if (id) cambiarFactura(actual.id, { proveedorId: id })
  }

  async function aplicar() {
    if (!actual) return
    const incluidas = actual.lineas.filter((l) => l.incluir)
    if (incluidas.length === 0) {
      toast.error('No hay líneas para agregar')
      return
    }
    const sinNombre = incluidas.find((l) => !l.productoTexto.trim())
    if (sinNombre) {
      toast.error('Falta el nombre de un producto')
      return
    }
    const repetido = incluidas.find((l) => calculos(l).dueno)
    if (repetido) {
      toast.error(`El código ${repetido.codigo} ya es de «${calculos(repetido).dueno.nombre}»`, { description: 'Quítalo o elige ese producto en la línea.' })
      return
    }
    setAplicando(true)
    const f = actual.factura
    const partes = [`Factura electrónica ${f.serie ? f.serie + '-' : ''}${f.numero}`, f.uuid ? `Autorización ${f.uuid}` : '', f.emisorNombre || f.emisorComercial]
    const lineas = incluidas.map((l) => {
      const c = calculos(l)
      return {
        nombre: l.productoTexto.trim(),
        producto_id: l.productoId,
        cantidad: Math.max(1, Math.round(c.cantReal)),
        costo_unitario: Number(c.costo.toFixed(4)),
        precio_venta_nuevo: c.venta > 0 ? c.venta : precioVentaSugerido(c.costo),
        codigo: c.puedeCodigo ? c.codigoEscrito : '',
        _descripcion: l.descripcion,
        _factor: c.factor,
        _combo: l.esCombo && parseFloat(l.comboPrecio) > 0 && parseFloat(l.comboCantidad) >= 1
          ? { nombre: (l.comboNombre || '').trim() || `Combo x${parseFloat(l.comboCantidad)}`, cantidad: parseFloat(l.comboCantidad), precio: parseFloat(l.comboPrecio) }
          : null,
      }
    })
    const resultado = await onAplicar({
      proveedorId: actual.proveedorId,
      nota: partes.filter(Boolean).join(' · '),
      lineas,
    })
    setAplicando(false)
    if (!resultado) return

    // Producto que ya existía SIN código y ahora le pusiste uno: se le guarda (así queda unido, no duplicado)
    for (const l of lineas) {
      const prod = l.producto_id ? productos.find((p) => p.id === l.producto_id) : null
      if (prod && !prod.codigo_barras && l.codigo) {
        const { error } = await supabase.from('productos').update({ codigo_barras: l.codigo }).eq('id', prod.id).is('codigo_barras', null)
        if (error) toast.error(`No se pudo guardar el código de ${prod.nombre}`, { description: error.message })
      }
    }

    // Combos marcados: se crean (o se actualiza su precio) en el producto
    for (let i = 0; i < lineas.length; i++) {
      const cb = lineas[i]._combo
      const idProd = Array.isArray(resultado) ? resultado[i] : null
      if (!cb || !idProd) continue
      let existentes = combosRef.current[idProd]
      if (!existentes) {
        const { data } = await supabase.from('combos_producto').select('id, producto_id, nombre, cantidad_base, precio').eq('producto_id', idProd).eq('activo', true)
        existentes = data || []
      }
      const ya = existentes.find((x) => Number(x.cantidad_base) === cb.cantidad)
      const { error } = ya
        ? await supabase.from('combos_producto').update({ nombre: cb.nombre, precio: cb.precio }).eq('id', ya.id)
        : await supabase.from('combos_producto').insert({ producto_id: idProd, nombre: cb.nombre, cantidad_base: cb.cantidad, precio: cb.precio })
      if (error) toast.error(`No se pudo guardar el combo de ${lineas[i].nombre}`, { description: error.message })
      delete combosRef.current[idProd]
    }

    // Aprender: la próxima factura de este proveedor se llena sola (producto, paquete y combo con su precio)
    if (f.emisorNit && Array.isArray(resultado)) {
      const filas = lineas
        .map((l, i) => ({ l, id: resultado[i] }))
        .filter((x) => x.id)
        .map((x) => ({
          emisor_nit: f.emisorNit,
          descripcion_norm: normalizar(x.l._descripcion),
          destino: 'producto',
          producto_id: x.id,
          unidades_por_paquete: x.l._factor,
          es_combo: !!x.l._combo,
          combo_nombre: x.l._combo?.nombre || null,
          combo_cantidad: x.l._combo?.cantidad || null,
          combo_precio: x.l._combo?.precio || null,
          actualizado_en: new Date().toISOString(),
        }))
      if (filas.length > 0) {
        const { error } = await supabase.from('facturas_equivalencias').upsert(filas, { onConflict: 'emisor_nit,descripcion_norm,destino' })
        if (error) toast.info('No se guardó lo aprendido', { description: 'Falta correr 11-facturas-combos-conteo.sql en Supabase (solo una vez).' })
      }
    }
    cambiarFactura(actual.id, { hecha: true })
    const pendientes = cola.filter((c) => c.id !== actual.id && !c.hecha)
    setSel(pendientes[0]?.id || null)
    onOpenChange(false)
  }

  const pendientes = cola.filter((c) => !c.hecha).length

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileCode2 size={18} /> Importar facturas de la SAT (XML)
          </DialogTitle>
        </DialogHeader>

        <datalist id="productos-factura-xml">
          {productos.map((p) => <option key={p.id} value={p.nombre} />)}
        </datalist>

        <label className="flex flex-col items-center justify-center gap-1.5 border-2 border-dashed border-neutral-300 rounded-card px-4 py-5 cursor-pointer hover:border-neutral-500 text-center">
          {leyendo ? <Loader2 size={22} className="animate-spin text-neutral-500" /> : <Upload size={22} className="text-neutral-500" />}
          <span className="text-sm text-neutral-600">Elige uno o varios archivos XML (puedes arrastrarlos aquí)</span>
          <input
            ref={inputRef}
            type="file"
            accept=".xml,text/xml,application/xml"
            multiple
            className="hidden"
            onChange={(e) => cargarArchivos(e.target.files)}
          />
        </label>
        <p className="text-xs text-neutral-500 -mt-1">
          ¿Solo tienes el número de autorización?{' '}
          <a href="https://portal.sat.gob.gt/portal/verificador-integrado/" target="_blank" rel="noopener noreferrer" className="font-semibold text-neutral-800 underline">
            Abre el verificador de la SAT
          </a>{' '}
          (te pide un captcha que debes resolver tú) y, si te deja bajar el XML, arrástralo aquí.
        </p>

        {cola.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {cola.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setSel(c.id)}
                className={`chip ${sel === c.id ? 'chip-on' : 'chip-off'}`}
              >
                {c.hecha && <Check size={14} />}
                {(c.factura.emisorComercial || c.factura.emisorNombre || 'Factura').slice(0, 22)} · {q(c.factura.granTotal)}
              </button>
            ))}
          </div>
        )}

        {actual && (
          <div className="grid gap-3">
            <div className="grid gap-1 text-sm">
              <p className="text-neutral-800">
                <b>{actual.factura.emisorNombre || actual.factura.emisorComercial}</b>
                <span className="text-neutral-500"> · NIT {actual.factura.emisorNit} · {actual.factura.fecha ? new Date(actual.factura.fecha).toLocaleDateString('es-GT') : ''} · Total {q(actual.factura.granTotal)}</span>
              </p>
              {actual.duplicada && (
                <p className="flex items-center gap-1.5 text-warning-600 text-xs font-semibold">
                  <TriangleAlert size={14} /> Esta factura ya se registró antes ({new Date(actual.duplicada).toLocaleDateString('es-GT')}). Revisa para no duplicarla.
                </p>
              )}
            </div>

            <div className="flex gap-2 items-center">
              <Select
                value={actual.proveedorId}
                onChange={(e) => cambiarFactura(actual.id, { proveedorId: e.target.value })}
                className="flex-1 border py-2 text-neutral-700"
              >
                <option value="">— Proveedor (elige uno) —</option>
                {proveedores.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
              </Select>
              {!actual.proveedorId && (
                <Button variant="outline" onClick={crearProveedor}>Crear «{(actual.factura.emisorComercial || actual.factura.emisorNombre).slice(0, 18)}»</Button>
              )}
            </div>
            <div className="flex gap-2 items-center -mt-1">
              <CrearProveedorInline
                onCrear={onCrearProveedor}
                onCreado={(id) => cambiarFactura(actual.id, { proveedorId: id })}
                sugerido={actual.factura.emisorComercial || actual.factura.emisorNombre}
              />
            </div>

            <div className="grid gap-2 max-h-[48dvh] overflow-y-auto pr-1">
              {actual.lineas.map((l) => {
                const c = calculos(l)
                const margenOk = c.margen !== null && c.margen >= 0.1
                return (
                  <div key={l.id} className={`mosaico p-3 ${l.incluir ? '' : 'opacity-50'}`}>
                    <div className="flex items-start gap-2 mb-2">
                      <p className="flex-1 text-xs text-neutral-500 leading-snug">
                        Factura: <b className="text-neutral-800">{l.descripcion}</b> · {l.cantidadFactura} × · {q(l.totalLinea)}
                      </p>
                      <button
                        type="button"
                        onClick={() => cambiarLinea(actual.id, l.id, { incluir: !l.incluir })}
                        className="icon-btn icon-btn-danger shrink-0"
                        title={l.incluir ? 'No agregar esta línea' : 'Volver a incluirla'}
                        aria-label="Quitar línea"
                      >
                        <X size={15} />
                      </button>
                    </div>

                    <div className="grid grid-cols-2 md:grid-cols-4 gap-2 items-end">
                      <div className="col-span-2">
                        <label className="block text-[11px] text-neutral-500 mb-0.5">
                          Tu producto {l.productoId ? '' : '(no existe: se creará nuevo con este nombre)'}
                          {l.origen === 'parecido' && l.productoId && <span className="text-warning-600"> · parecido, verifica</span>}
                        </label>
                        <Input
                          list="productos-factura-xml"
                          value={l.productoTexto}
                          onChange={(e) => elegirProductoPorTexto(actual.id, l, e.target.value)}
                        />
                        {l.candidatos?.length > 0 && l.origen !== 'aprendido' && (
                          <div className="flex flex-wrap gap-1 mt-1">
                            <span className="text-[11px] text-neutral-500 self-center">¿Será?</span>
                            {l.candidatos.map((cd) => (
                              <button
                                key={cd.id}
                                type="button"
                                onClick={() => elegirProducto(actual.id, l, productos.find((p) => p.id === cd.id))}
                                className="text-[11px] font-semibold rounded-full border border-neutral-300 bg-white px-2 py-0.5 hover:bg-neutral-100"
                              >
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
                      <div>
                        <label className="block text-[11px] text-neutral-500 mb-0.5">Precio de venta</label>
                        <Input
                          type="number" step="0.01" inputMode="decimal"
                          placeholder={c.prod ? Number(c.prod.precio_venta).toFixed(2) : precioVentaSugerido(c.costo).toFixed(2)}
                          value={l.precioVenta}
                          onChange={(e) => cambiarLinea(actual.id, l.id, { precioVenta: e.target.value })}
                        />
                      </div>
                    </div>

                    {c.puedeCodigo && (
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <label className="text-[11px] text-neutral-500">Código de barras (opcional)</label>
                        <Input
                          data-codigo
                          className="w-44"
                          inputMode="numeric"
                          placeholder="si lo tienes a mano"
                          value={l.codigo}
                          onChange={(e) => cambiarLinea(actual.id, l.id, { codigo: e.target.value })}
                        />
                        {c.dueno && <span className="text-xs font-semibold text-tertiary-500">Ese código ya es de «{c.dueno.nombre}»</span>}
                        {!l.codigo && <span className="text-[11px] text-neutral-400">Si no lo pones, al escanearlo después el sistema te ofrece unirlo.</span>}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 text-sm">
                      <span className="text-neutral-600">Entran <b className="text-neutral-900">{Math.round(c.cantReal * 100) / 100}</b> unidades</span>
                      <span className="text-neutral-600">Costo c/u <b className="text-neutral-900">{q(c.costo)}</b></span>
                      {c.margen !== null && (
                        <span className={`font-semibold ${margenOk ? 'text-success-600' : 'text-tertiary-500'}`}>
                          Ganancia {(c.margen * 100).toFixed(0)} %{c.margen < 0.1 ? ' · muy barato' : c.margen > 0.4 ? ' · muy caro' : ''}
                        </span>
                      )}
                      {c.margen !== null && c.margen < 0.1 && (
                        <button type="button" className="text-[11px] text-primary-700 font-semibold" onClick={() => cambiarLinea(actual.id, l.id, { precioVenta: precioVentaSugerido(c.costo).toFixed(2) })}>
                          Poner {q(precioVentaSugerido(c.costo))} (15 %)
                        </button>
                      )}
                      {Math.abs(c.cantReal - Math.round(c.cantReal)) > 0.001 && (
                        <span className="text-warning-600 text-xs">Cantidad con decimales: se redondea</span>
                      )}
                    </div>

                    <div className="mt-2 border-t border-neutral-200/70 pt-2">
                      <label className="flex items-center gap-2 text-sm text-neutral-700 cursor-pointer">
                        <input
                          type="checkbox"
                          className="w-4 h-4 accent-neutral-900"
                          checked={l.esCombo}
                          onChange={(e) => cambiarLinea(actual.id, l.id, {
                            esCombo: e.target.checked,
                            comboCantidad: l.comboCantidad || String(c.factor > 1 ? c.factor : ''),
                          })}
                        />
                        También lo vendo por combo o paquete
                      </label>
                      {l.esCombo && (
                        <div className="grid grid-cols-3 gap-2 mt-2 items-end">
                          <div>
                            <label className="block text-[11px] text-neutral-500 mb-0.5">Nombre del combo</label>
                            <Input value={l.comboNombre} placeholder={`Combo x${l.comboCantidad || '6'}`} onChange={(e) => cambiarLinea(actual.id, l.id, { comboNombre: e.target.value })} />
                          </div>
                          <div>
                            <label className="block text-[11px] text-neutral-500 mb-0.5">Unidades del combo</label>
                            <Input type="number" min="2" inputMode="numeric" value={l.comboCantidad} onChange={(e) => cambiarLinea(actual.id, l.id, { comboCantidad: e.target.value })} />
                          </div>
                          <div>
                            <label className="block text-[11px] text-neutral-500 mb-0.5">Precio de venta del combo</label>
                            <Input type="number" step="0.01" inputMode="decimal" value={l.comboPrecio} onChange={(e) => cambiarLinea(actual.id, l.id, { comboPrecio: e.target.value })} />
                          </div>
                          {(() => {
                            const cant = parseFloat(l.comboCantidad)
                            const precio = parseFloat(l.comboPrecio)
                            if (!(cant >= 1) || !(precio > 0) || c.costo <= 0) return null
                            const g = (precio - c.costo * cant) / precio
                            return (
                              <p className={`col-span-3 text-xs font-semibold ${g >= 0.1 ? 'text-success-600' : 'text-tertiary-500'}`}>
                                Ganancia del combo {(g * 100).toFixed(0)} % · cuesta {q(c.costo * cant)} y lo vendes en {q(precio)}
                              </p>
                            )
                          })()}
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>

            {(() => {
              const suma = actual.lineas.filter((l) => l.incluir).reduce((s, l) => s + l.totalLinea, 0)
              const diferencia = Math.abs(suma - actual.factura.granTotal)
              return diferencia > 0.05 ? (
                <p className="text-xs text-warning-600">Las líneas suman {q(suma)} y la factura dice {q(actual.factura.granTotal)}. Revisa si quitaste alguna línea.</p>
              ) : (
                <p className="text-xs text-neutral-500">Las líneas suman {q(suma)} (igual que la factura). Nada se guarda hasta que registres la compra.</p>
              )
            })()}

            <Button onClick={aplicar} disabled={aplicando} className="w-full">
              {aplicando ? 'Agregando...' : 'Agregar a la compra'}
            </Button>
          </div>
        )}

        {pendientes > 1 && (
          <p className="text-xs text-neutral-500 text-center">
            Hay {pendientes} facturas sin agregar. Agrega una, registra la compra y vuelve a abrir esta ventana para la siguiente.
          </p>
        )}
      </DialogContent>
    </Dialog>
  )
}
