// Lee una factura electrónica de Guatemala (FEL, la que descargas de la SAT o te mandan por correo en XML).
// No necesita internet ni claves: solo lee el archivo XML. Funciona igual con facturas normales y de contingencia.

const num = (v) => {
  const n = parseFloat(String(v ?? '').replace(',', '.'))
  return Number.isFinite(n) ? n : 0
}

function primero(el, nombre) {
  if (!el) return null
  return el.getElementsByTagNameNS('*', nombre)[0] || null
}
function texto(el, nombre) {
  const h = primero(el, nombre)
  return h ? (h.textContent || '').trim() : ''
}
function atributo(el, nombre) {
  return el ? (el.getAttribute(nombre) || '').trim() : ''
}

// Descodifica el archivo: casi siempre UTF-8, pero algunos certificadores usan ISO-8859-1.
export async function leerArchivoComoTexto(archivo) {
  const bytes = new Uint8Array(await archivo.arrayBuffer())
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('iso-8859-1').decode(bytes)
  }
}

export function leerFacturaXml(contenido, nombreArchivo = '') {
  const doc = new DOMParser().parseFromString(contenido.replace(/^\uFEFF/, ''), 'application/xml')
  if (doc.getElementsByTagName('parsererror').length > 0) {
    return { error: 'El archivo no es un XML válido.', archivo: nombreArchivo }
  }
  const datosGenerales = primero(doc, 'DatosGenerales')
  const emisor = primero(doc, 'Emisor')
  const receptor = primero(doc, 'Receptor')
  const autorizacion = primero(doc, 'NumeroAutorizacion')
  const itemsEl = primero(doc, 'Items')
  if (!datosGenerales || !itemsEl) {
    return { error: 'No parece una factura electrónica de la SAT (no tiene líneas de productos).', archivo: nombreArchivo }
  }

  const lineas = []
  Array.from(itemsEl.children).forEach((item, i) => {
    if (item.localName !== 'Item') return
    const cantidad = num(texto(item, 'Cantidad')) || 1
    const precio = num(texto(item, 'Precio'))
    const descuento = num(texto(item, 'Descuento'))
    // Total de la línea = lo que de verdad se pagó (ya con descuento e IVA)
    const total = texto(item, 'Total') !== '' ? num(texto(item, 'Total')) : Math.max(0, precio - descuento)
    lineas.push({
      numero: num(item.getAttribute('NumeroLinea')) || i + 1,
      descripcion: texto(item, 'Descripcion'),
      unidad: texto(item, 'UnidadMedida'),
      cantidad,
      precioUnitario: num(texto(item, 'PrecioUnitario')),
      descuento,
      total,
      esServicio: atributo(item, 'BienOServicio') === 'S',
    })
  })

  return {
    archivo: nombreArchivo,
    tipo: atributo(datosGenerales, 'Tipo'), // FACT, FPEQ, FCAM, NCRE (nota de crédito)...
    fecha: atributo(datosGenerales, 'FechaHoraEmision'),
    moneda: atributo(datosGenerales, 'CodigoMoneda'),
    emisorNit: atributo(emisor, 'NITEmisor'),
    emisorNombre: atributo(emisor, 'NombreEmisor'),
    emisorComercial: atributo(emisor, 'NombreComercial'),
    receptorNit: atributo(receptor, 'IDReceptor'),
    uuid: (autorizacion?.textContent || '').trim(),
    serie: atributo(autorizacion, 'Serie'),
    numero: atributo(autorizacion, 'Numero'),
    granTotal: num(texto(doc, 'GranTotal')),
    lineas,
  }
}

// Pista de cuántas unidades trae el paquete según el nombre ("x24", "caja de 12", "6 un"...). Es solo una sugerencia.
export function sugerirUnidadesPorPaquete(descripcion) {
  const d = String(descripcion || '')
  const patrones = [
    /(?:caja|paquete|pack|bandeja|fardo|docena|display)\s*(?:de|x)?\s*(\d{1,3})\b/i,
    /\bx\s*(\d{1,3})\s*(?:u|un|und|unds|unid|unidades|uds|pzs?|piezas)?\b/i,
    /\b(\d{1,3})\s*(?:u|un|und|unds|unid|unidades|uds|pzs?|piezas)\b/i,
    /\b(\d{1,3})\s*x\b/i,
  ]
  for (const p of patrones) {
    const m = d.match(p)
    if (m) {
      const n = parseInt(m[1], 10)
      if (n > 1 && n <= 200) return n
    }
  }
  return 0
}

// Precio de venta sugerido para ganar el 15 % (el costo es el 85 % del precio), redondeado hacia arriba a 5 centavos.
export const MARGEN_OBJETIVO = 0.15
export function precioVentaSugerido(costo) {
  if (!costo || costo <= 0) return 0
  return Math.ceil((costo / (1 - MARGEN_OBJETIVO)) * 20 - 1e-9) / 20
}
