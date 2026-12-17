// Búsqueda inteligente para TODOS los buscadores del sistema.
//
// - No importan mayúsculas, tildes ni la ñ ("nino" encuentra "Niño").
// - Se busca por palabras sueltas y en cualquier orden: "club max" o "max club"
//   encuentran "Galletas Club Max". Cada palabra puede ser solo el inicio ("gall").
// - Todas las palabras escritas deben aparecer (entre todos los campos que se pasen:
//   nombre, código, categoría, teléfono...).

const cache = new Map()

// Lo que va entre corchetes [así] NO es parte del nombre (son notas, códigos del proveedor, etc.): ni se busca ni
// cuenta para comparar. Las arrobas (@) también se limpian: se quita el @ y lo que va pegado a él (@promo).
// Así "Aceite Ideal 800ml [promo]" y "Aceite Ideal 800ml @x" se tratan como "Aceite Ideal 800ml".
export function quitarMarcas(texto) {
  return String(texto ?? '')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/@\S*/g, ' ')
}

function aSimple(t) {
  return t
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

// Pasa a minúsculas, quita tildes y signos, y deja espacios simples.
// Guarda el resultado en memoria para que escribir en el buscador sea instantáneo
// aunque haya miles de productos (cada nombre se limpia una sola vez).
export function normalizar(texto) {
  if (texto == null) return ''
  const t = String(texto)
  let r = cache.get(t)
  if (r === undefined) {
    // Si el nombre era solo una nota entre corchetes, se usa completo para que no quede imposible de encontrar
    r = aSimple(quitarMarcas(t)) || aSimple(t)
    if (cache.size > 50000) cache.clear()
    cache.set(t, r)
  }
  return r
}

// Convierte lo que escribió la persona en una lista de palabras ya limpias.
export function palabras(consulta) {
  const n = normalizar(consulta)
  return n ? n.split(' ') : []
}

// ¿Todas las palabras de la consulta aparecen en alguno de los campos?
// Con consulta vacía devuelve true (no filtra nada).
export function coincide(consulta, ...campos) {
  const ps = Array.isArray(consulta) ? consulta : palabras(consulta)
  if (ps.length === 0) return true
  const texto = campos.map(normalizar).join(' ')
  for (let i = 0; i < ps.length; i++) {
    if (!texto.includes(ps[i])) return false
  }
  return true
}

// Puntaje de qué tan buena es una coincidencia (para poner arriba lo más parecido).
// Mayor = mejor. Se espera usar solo con productos que ya pasaron `coincide`.
export function puntaje(consulta, nombre, codigo) {
  const ps = Array.isArray(consulta) ? consulta : palabras(consulta)
  if (ps.length === 0) return 0
  const n = normalizar(nombre)
  const c = normalizar(codigo)
  const completa = ps.join(' ')
  let pts = 0
  if (c && c === completa.replace(/ /g, '')) pts += 1000 // código exacto
  if (n === completa) pts += 500
  else if (n.startsWith(completa)) pts += 300
  else if (n.includes(completa)) pts += 150
  const palabrasNombre = n.split(' ')
  for (const p of ps) {
    if (palabrasNombre.some((w) => w === p)) pts += 20 // palabra completa
    else if (palabrasNombre.some((w) => w.startsWith(p))) pts += 10 // inicio de palabra
  }
  return pts
}
