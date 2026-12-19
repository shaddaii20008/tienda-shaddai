// Compara el nombre de una factura con tus productos de forma "fina":
//  - respeta los tamaños: "800ml" NO se parece a "1L"; "2.5 litros" SÍ es "2.5L"
//  - respeta el sabor/variante: "Fanta Naranja" NO se confunde con "Fanta Uva"
//  - tolera mayúsculas, tildes, plurales y errores de una letra ("galeta" ~ "galleta")
// Devuelve un puntaje de 0 a 1 y una etiqueta: 'exacto' (seguro), 'parecido' (verificar) o 'dudoso' (solo sugerencia).

import { quitarMarcas } from '@/lib/buscar'

const PARES_IGNORADOS = new Set([
  'de', 'del', 'la', 'el', 'los', 'las', 'y', 'con', 'sin', 'para', 'en', 'un', 'una', 'x', 'por',
  'und', 'unds', 'unid', 'unidad', 'unidades', 'uds', 'ud', 'pza', 'pzas', 'pieza', 'piezas',
  'pack', 'paquete', 'caja', 'cj', 'display', 'fardo', 'docena', 'litro', 'litros', 'doble',
  'pet', 'bot', 'botella', 'retornable', 'desechable', 'nr', 'no',
])

const UNIDADES = {
  ml: ['v', 1], cc: ['v', 1], l: ['v', 1000], lt: ['v', 1000], lts: ['v', 1000], litro: ['v', 1000], litros: ['v', 1000],
  g: ['p', 1], gr: ['p', 1], grs: ['p', 1], mg: ['p', 0.001], kg: ['p', 1000], lb: ['p', 453.6], lbs: ['p', 453.6], oz: ['p', 28.35],
}

function limpiar(texto) {
  const sinMarcas = quitarMarcas(texto)
  return (sinMarcas.trim() ? sinMarcas : String(texto || ''))
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/(\d),(\d)/g, '$1.$2')
    .replace(/[^a-z0-9.]+/g, ' ')
    .replace(/(^|\s)\.+|\.+(\s|$)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

// Saca los tamaños (en ml o g) y las palabras útiles de un nombre
export function analizarNombre(texto) {
  let t = limpiar(texto)
  const tamanos = []
  t = t.replace(/(\d+(?:\.\d+)?)\s*(ml|cc|lts?|litros?|l|grs?|g|mg|kg|lbs?|oz)\b/g, (_, valor, unidad) => {
    const [tipo, factor] = UNIDADES[unidad] || UNIDADES[unidad.replace(/s$/, '')] || []
    if (tipo) tamanos.push(`${tipo}${Math.round(parseFloat(valor) * factor * 10) / 10}`)
    return ' '
  })
  t = t.replace(/\bx\s*\d+\b|\b\d+\s*x\b/g, ' ') // "x24", "6x"
  const palabras = t.split(' ').filter((w) => w && !PARES_IGNORADOS.has(w) && !/^[\d.]+$/.test(w) && w.length > 1)
  return { palabras, tamanos, limpio: limpiar(texto) }
}

function distancia1(a, b) {
  // ¿difieren a lo más en una letra (cambio, falta o sobra)?
  if (Math.abs(a.length - b.length) > 1) return false
  let i = 0
  let j = 0
  let dif = 0
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue }
    dif++
    if (dif > 1) return false
    if (a.length > b.length) i++
    else if (b.length > a.length) j++
    else { i++; j++ }
  }
  return dif + (a.length - i) + (b.length - j) <= 1
}

function mismaPalabra(a, b) {
  if (a === b) return true
  const sinS = (w) => (w.length > 3 ? w.replace(/(es|s)$/, '') : w)
  if (sinS(a) === sinS(b)) return true
  if (a.length >= 5 && b.length >= 5 && distancia1(a, b)) return true
  if (Math.min(a.length, b.length) >= 4 && (a.startsWith(b) || b.startsWith(a))) return true
  return false
}

export function puntajeParecido(a, b) {
  if (a.limpio && a.limpio === b.limpio) return 1
  if (a.palabras.length === 0 || b.palabras.length === 0) return 0

  // Tamaños: si los dos traen tamaño y no coinciden, NO es el mismo producto
  if (a.tamanos.length > 0 && b.tamanos.length > 0 && !a.tamanos.some((t) => b.tamanos.includes(t))) return 0

  const usadas = new Set()
  let comunes = 0
  for (const w of a.palabras) {
    const k = b.palabras.findIndex((x, idx) => !usadas.has(idx) && mismaPalabra(w, x))
    if (k >= 0) { usadas.add(k); comunes++ }
  }
  if (comunes === 0) return 0
  const sobrantesA = a.palabras.length - comunes
  const sobrantesB = b.palabras.length - comunes
  let p = (2 * comunes) / (a.palabras.length + b.palabras.length)

  // Los dos tienen palabras que el otro no (otro sabor, otra variante): bajar
  if (sobrantesA > 0 && sobrantesB > 0) p *= 0.82
  if (a.tamanos.length > 0 && b.tamanos.length > 0) p = Math.min(1, p + 0.18) // mismo tamaño confirmado
  else if (a.tamanos.length > 0 !== b.tamanos.length > 0) p *= 0.92 // solo uno trae tamaño
  // Solo es "exacto" si no sobra ninguna palabra; con palabras de más queda como "parecido" para que lo verifiques
  return Math.min(p, sobrantesA + sobrantesB === 0 ? 0.985 : 0.95)
}

const cacheLista = new WeakMap()
function analizarLista(lista, campo) {
  let m = cacheLista.get(lista)
  if (!m) {
    m = lista.map((x) => analizarNombre(x[campo]))
    cacheLista.set(lista, m)
  }
  return m
}

// Los mejores candidatos de `lista` (objetos con `campo` = nombre) para una descripción
export function buscarParecidos(descripcion, lista, campo = 'nombre', max = 3) {
  const a = analizarNombre(descripcion)
  const analizados = analizarLista(lista, campo)
  const salida = []
  for (let i = 0; i < lista.length; i++) {
    const p = puntajeParecido(a, analizados[i])
    if (p >= 0.5) salida.push({ item: lista[i], puntaje: p })
  }
  salida.sort((x, y) => y.puntaje - x.puntaje)
  return salida.slice(0, max).map((s) => ({
    ...s,
    nivel: s.puntaje >= 0.98 ? 'exacto' : s.puntaje >= 0.72 ? 'parecido' : 'dudoso',
  }))
}

// El producto SIN código de barras que más se parece a este nombre (o null).
// Sirve para unir: si agregaste algo sin poder escanearlo y luego lo escaneas, no se crea uno repetido.
// Solo cuenta lo seguro o parecido (mismo tamaño, mismo sabor); lo dudoso no se une solo.
export function buscarSinCodigo(nombre, lista) {
  const sin = (lista || []).filter((x) => !x.codigo_barras && String(x.nombre || '').trim())
  const r = buscarParecidos(nombre, sin, 'nombre', 1)
  return r.length > 0 && r[0].nivel !== 'dudoso' ? r[0].item : null
}

// ¿Estos dos nombres pueden ser del MISMO producto? Es una prueba "amplia" para cuando el código de barras ya coincide:
// basta con compartir una palabra propia (marca o sabor), aunque el orden, el tamaño o las palabras de más cambien.
// Solo dice que NO si no comparten nada (ej. "Aceite Ideal" contra "Detergente Rey"), que suele ser un código mal puesto.
const GENERICAS = new Set([
  'vidrio', 'lata', 'plastico', 'grande', 'pequeno', 'pequena', 'mini', 'original', 'sabor', 'tamano', 'familiar',
  'individual', 'bolsa', 'bolsita', 'frasco', 'unidad', 'nuevo', 'nueva', 'clasico', 'clasica', 'normal', 'light',
])
export function nombresPosiblementeIguales(a, b) {
  const A = analizarNombre(a)
  const B = analizarNombre(b)
  if (A.palabras.length === 0 || B.palabras.length === 0) return true
  const fuertes = (arr) => arr.filter((w) => w.length >= 4 && !GENERICAS.has(w))
  const fa = fuertes(A.palabras)
  const fb = fuertes(B.palabras)
  if (fa.length === 0 || fb.length === 0) return true // nombres muy cortos: no se puede afirmar que sean distintos
  return fa.some((w) => fb.some((x) => mismaPalabra(w, x)))
}
