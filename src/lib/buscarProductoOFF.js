// Búsqueda de producto en Open Food Facts, con caché en memoria
// para no repetir la misma consulta dos veces en la misma sesión.
// Solo se guardan en caché las respuestas reales (encontrado / no existe);
// los fallos de red NO se guardan, para poder reintentar.
const cache = new Map()

// Un código de barras real es solo números, normalmente de 6 a 14 dígitos
// (EAN-8, UPC-A, EAN-13, etc).
function pareceCodigoDeBarrasReal(codigo) {
  return /^\d{6,14}$/.test(codigo)
}

// Si un servidor falla o no responde, se prueba con el siguiente
const SERVIDORES = [
  'https://world.openfoodfacts.org',
  'https://gt.openfoodfacts.org',
]
const CAMPOS = 'product_name,product_name_es,brands,image_url,image_front_url,image_front_small_url'

async function consultarServidor(base, codigo) {
  const controlador = new AbortController()
  const temporizador = setTimeout(() => controlador.abort(), 8000)
  try {
    const resp = await fetch(
      `${base}/api/v2/product/${encodeURIComponent(codigo)}.json?fields=${CAMPOS}`,
      { signal: controlador.signal, headers: { Accept: 'application/json' } }
    )
    // 404 = el producto no existe en esa base (respuesta válida)
    if (resp.status === 404) return { respuestaValida: true, data: null }
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`)
    const data = await resp.json()
    return { respuestaValida: true, data }
  } finally {
    clearTimeout(temporizador)
  }
}

export async function buscarProductoOFF(codigo) {
  const clave = (codigo || '').trim()
  if (!clave) return { encontrado: false }

  if (!pareceCodigoDeBarrasReal(clave)) {
    return { encontrado: false }
  }

  if (cache.has(clave)) {
    return cache.get(clave)
  }

  let ultimoError = null
  for (const base of SERVIDORES) {
    try {
      const { data } = await consultarServidor(base, clave)
      let resultado = { encontrado: false }

      if (data?.status === 1 && data.product) {
        const p = data.product
        const nombreProducto = p.product_name_es || p.product_name || ''
        const nombreSugerido = [p.brands, nombreProducto].filter(Boolean).join(' — ') || nombreProducto
        const imagen = p.image_front_url || p.image_url || p.image_front_small_url || null
        resultado = { encontrado: true, nombre: nombreSugerido, imagen }
      }

      cache.set(clave, resultado)
      return resultado
    } catch (err) {
      ultimoError = err
      console.warn(`Open Food Facts (${base}) falló:`, err?.message || err)
    }
  }

  console.warn('Open Food Facts no respondió en ningún servidor:', ultimoError?.message || ultimoError)
  return { encontrado: false, error: true }
}
