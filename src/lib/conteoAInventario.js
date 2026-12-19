// Pasa filas del conteo (borrador) al inventario real. Lo usan la pantalla de Conteo y la de Ventas.
//
// Cómo decide si el producto ya existe:
//   1) mismo código de barras  -> es el mismo producto (aunque el nombre sea distinto: se avisa y NO se renombra)
//   2) mismo nombre (sin importar mayúsculas ni tildes) cuando alguno de los dos no tiene código
//   3) si nada coincide, se crea uno nuevo
// Con { soloDatos: true } no se toca el stock: lo existente conserva su stock y lo nuevo se crea con 0.
import { supabase } from '@/lib/supabase'
import { normalizar } from '@/lib/buscar'
import { nombresPosiblementeIguales } from '@/lib/parecidos'

export function normalizarNombre(t) {
  // Sin lo que va entre [corchetes] ni arrobas: así un nombre "limpiado" se reconoce como el mismo producto
  return normalizar(t)
}

// Lista liviana de productos (activos y de papelera) para comparar nombres. Se puede cargar una vez y pasar en `catalogo`.
export async function cargarCatalogoProductos() {
  const todos = []
  // Supabase entrega máximo 1000 filas por consulta: se pide por páginas
  for (let desde = 0; desde < 50000; desde += 1000) {
    const { data, error } = await supabase
      .from('productos').select('id, nombre, activo, codigo_barras').order('id').range(desde, desde + 999)
    if (error || !data) break
    todos.push(...data)
    if (data.length < 1000) break
  }
  return todos
}

// Dos nombres son compatibles si son iguales, uno contiene al otro o comparten una palabra propia (ignorando mayúsculas, tildes y signos).
function nombresCompatibles(a, b) {
  const x = normalizarNombre(a), y = normalizarNombre(b)
  if (!x || !y) return true
  if (x === y || x.includes(y) || y.includes(x)) return true
  // Mismo código con nombres escritos distinto (otro orden, "botella", "(355ml)", "Nacho"...): basta una palabra propia en común
  return nombresPosiblementeIguales(a, b)
}

// Devuelve { estado: 'actualizado' | 'creado' | 'omitido' | 'conflicto' | 'error', mensaje, productoId, reactivado, aviso }
export async function enviarItemConteo(item, { soloDatos = false, catalogo = null } = {}) {
  const etiqueta = item.nombre || item.codigo_barras || 'Fila sin datos'
  let productoId = item.producto_id
  let estabaEnPapelera = false
  let aviso = null
  let existente = null

  if (!productoId && item.codigo_barras) {
    const data = catalogo
      ? catalogo.find((p) => p.codigo_barras === item.codigo_barras)
      : (await supabase.from('productos').select('id, nombre, activo, codigo_barras').eq('codigo_barras', item.codigo_barras).limit(1).maybeSingle()).data
    if (data) {
      existente = data
      // Mismo código pero nombres que no se parecen: puede ser un código mal puesto en alguno de los dos.
      // No se cambia nada: se deja como conflicto para que lo revises (corrige el código o iguala los nombres y vuelve a enviar).
      if (item.nombre && !nombresCompatibles(data.nombre, item.nombre)) {
        return {
          estado: 'conflicto',
          mensaje: `${item.codigo_barras}: en inventario «${data.nombre}», en el conteo «${item.nombre}». No se cambió nada.`,
        }
      }
    }
  }

  if (!productoId && !existente && item.nombre) {
    const candidatos = catalogo || await cargarCatalogoProductos()
    const buscado = normalizarNombre(item.nombre)
    const igual = candidatos.find((p) =>
      normalizarNombre(p.nombre) === buscado && (!p.codigo_barras || !item.codigo_barras)
    )
    if (igual) {
      existente = igual
    } else if (candidatos.some((p) => normalizarNombre(p.nombre) === buscado)) {
      aviso = `«${item.nombre}»: ya hay un producto con ese nombre pero con otro código; se creó aparte`
    }
  }

  if (existente) {
    productoId = existente.id
    estabaEnPapelera = existente.activo === false
  }

  if (productoId) {
    const { data: filas, error } = await supabase.from('productos').update({
      ...(soloDatos ? {} : { stock: item.cantidad }),
      ...(item.precio_compra ? { precio_compra: item.precio_compra } : {}),
      ...(item.precio_venta ? { precio_venta: item.precio_venta } : {}),
      ...(item.categoria_id ? { categoria_id: item.categoria_id } : {}),
      ...(existente && !existente.codigo_barras && item.codigo_barras ? { codigo_barras: item.codigo_barras } : {}),
      ...(estabaEnPapelera ? { activo: true } : {}),
      actualizado_en: new Date().toISOString(),
    }).eq('id', productoId).select('id')

    if (error) return { estado: 'error', mensaje: `${etiqueta}: ${error.message}` }
    if (!filas || filas.length === 0) {
      return { estado: 'error', mensaje: `${etiqueta}: no se pudo actualizar (revisa tus permisos de Inventario o Conteo)` }
    }
    if (item.imagen_url) {
      await supabase.from('productos').update({ imagen_url: item.imagen_url }).eq('id', productoId).is('imagen_url', null)
    }
    if (item.proveedor_id) {
      const { data: yaVinculado } = await supabase
        .from('producto_proveedores').select('proveedor_id').eq('producto_id', productoId).eq('proveedor_id', item.proveedor_id).limit(1).maybeSingle()
      if (!yaVinculado) {
        await supabase.from('producto_proveedores').insert({ producto_id: productoId, proveedor_id: item.proveedor_id })
      }
    }
    if (catalogo && existente) {
      if (item.codigo_barras && !existente.codigo_barras) existente.codigo_barras = item.codigo_barras
      if (estabaEnPapelera) existente.activo = true
    }
    // Deja la fila del conteo enlazada para que los próximos envíos vayan directo a este producto
    if (!item.producto_id && item.id) {
      await supabase.from('conteo_inventario_items').update({ producto_id: productoId }).eq('id', item.id)
    }
    return { estado: 'actualizado', productoId, reactivado: estabaEnPapelera, aviso, enlazado: !item.producto_id }
  }

  if (!item.nombre) return { estado: 'omitido' }

  const { data: nuevoProd, error: errorNuevo } = await supabase
    .from('productos')
    .insert({
      nombre: item.nombre,
      codigo_barras: item.codigo_barras || null,
      imagen_url: item.imagen_url || null,
      precio_compra: item.precio_compra || 0,
      precio_venta: item.precio_venta || 0,
      stock: soloDatos ? 0 : item.cantidad,
      stock_minimo: 5,
      ...(item.categoria_id ? { categoria_id: item.categoria_id } : {}),
    })
    .select()
    .single()

  if (errorNuevo || !nuevoProd) {
    return { estado: 'error', mensaje: `${etiqueta}: ${errorNuevo?.message || 'no se pudo crear el producto'}` }
  }
  if (catalogo) catalogo.push({ id: nuevoProd.id, nombre: nuevoProd.nombre, activo: true, codigo_barras: nuevoProd.codigo_barras })
  if (item.id) await supabase.from('conteo_inventario_items').update({ producto_id: nuevoProd.id }).eq('id', item.id)
  if (item.proveedor_id) {
    await supabase.from('producto_proveedores').insert({ producto_id: nuevoProd.id, proveedor_id: item.proveedor_id })
  }
  return { estado: 'creado', productoId: nuevoProd.id, aviso }
}

// Busca en los conteos que siguen abiertos filas que todavía NO están en el inventario.
// codigo: coincidencia exacta de código; texto: nombre que contiene todas las palabras.
export async function buscarEnConteoAbierto({ codigo = '', texto = '' }) {
  const { data: conteos } = await supabase
    .from('conteos_inventario').select('id').neq('estado', 'finalizado').is('eliminado_en', null)
  const ids = (conteos || []).map((c) => c.id)
  if (ids.length === 0) return []
  let q = supabase.from('conteo_inventario_items').select('*').in('conteo_id', ids).is('producto_id', null).not('nombre', 'is', null)
  if (codigo) {
    q = q.eq('codigo_barras', codigo)
  } else {
    const palabras = normalizarNombre(texto).split(' ').filter((w) => w.length >= 2).slice(0, 4)
    if (palabras.length === 0) return []
    for (const w of palabras) q = q.ilike('nombre', `%${w.replace(/[%_]/g, '')}%`)
  }
  const { data } = await q.limit(8)
  return data || []
}


// Envía muchas filas a la vez. Trabaja de a 4 filas en paralelo, pero las filas que comparten código o nombre
// van una tras otra (para no crear duplicados). Devuelve [{ item, r }] en el mismo orden.
// onProgreso(hechas, total) se llama cada vez que termina una fila.
export async function enviarFilasConteo(items, { soloDatos = false, onProgreso, concurrencia = 4 } = {}) {
  const catalogo = await cargarCatalogoProductos()

  // Agrupa filas relacionadas (mismo código o mismo nombre normalizado)
  const padre = items.map((_, i) => i)
  const raiz = (i) => { while (padre[i] !== i) { padre[i] = padre[padre[i]]; i = padre[i] } return i }
  const vistos = new Map()
  items.forEach((it, i) => {
    const claves = []
    if (it.codigo_barras) claves.push('c:' + it.codigo_barras)
    if (it.nombre) claves.push('n:' + normalizarNombre(it.nombre))
    for (const k of claves) {
      if (vistos.has(k)) padre[raiz(i)] = raiz(vistos.get(k))
      else vistos.set(k, i)
    }
  })
  const grupos = new Map()
  items.forEach((_, i) => { const r = raiz(i); if (!grupos.has(r)) grupos.set(r, []); grupos.get(r).push(i) })
  const cola = Array.from(grupos.values())

  const resultados = new Array(items.length)
  let hechas = 0
  async function trabajador() {
    while (cola.length > 0) {
      const grupo = cola.shift()
      for (const i of grupo) {
        let r
        try {
          r = await enviarItemConteo(items[i], { soloDatos, catalogo })
        } catch (e) {
          r = { estado: 'error', mensaje: `${items[i].nombre || items[i].codigo_barras || 'Fila'}: ${e?.message || 'error de conexión'}` }
        }
        resultados[i] = { item: items[i], r }
        hechas++
        onProgreso?.(hechas, items.length)
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrencia, cola.length) }, trabajador))
  return resultados
}
