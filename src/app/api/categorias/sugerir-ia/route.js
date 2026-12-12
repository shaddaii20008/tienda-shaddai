import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
)

const GEMINI_API_KEY = process.env.GEMINI_API_KEY
const MODELO = 'gemini-3.5-flash'
const TAMANO_TANDA = 15 // productos por llamada a Gemini, para que nunca se corte la respuesta

async function pedirTandaAGemini(productos, categoriasExistentes) {
  const listaCategorias = categoriasExistentes.map((c) => `- ${c.nombre} (id: ${c.id})`).join('\n')
  const listaProductos = productos
    .map((p) => `- ${p.nombre} | compra: Q${p.precio_compra ?? '?'} | venta: Q${p.precio_venta ?? '?'} (id: ${p.id})`)
    .join('\n')

  const prompt = `Eres un asistente que organiza el inventario de una tienda de barrio en Guatemala.

CATEGORÍAS QUE YA EXISTEN:
${listaCategorias || '(ninguna todavía)'}

PRODUCTOS SIN CATEGORÍA A CLASIFICAR (con su precio de compra y venta, como pista extra):
${listaProductos}

Para CADA UNO de los productos de la lista (todos, sin excepción), decide:
- Si encaja bien en una categoría existente, usa esa (con su id exacto).
- Si NINGUNA categoría existente encaja bien, sugiere un nombre de categoría NUEVA, corta y clara (ej. "Lácteos", "Bebidas", "Limpieza").
- Agrupa productos parecidos bajo el mismo nombre de categoría nueva si aplica.
- Nunca dejes un producto sin categoria_id_existente NI categoria_nueva_sugerida — siempre debes proponer algo, aunque sea tu mejor intento con la información que tienes.

Responde ÚNICAMENTE con un JSON válido (sin texto extra, sin \`\`\`), con exactamente ${productos.length} elementos, uno por cada producto de la lista, en este formato:
[
  { "producto_id": "...", "producto_nombre": "...", "categoria_id_existente": "id-o-null", "categoria_nueva_sugerida": "nombre-o-null" }
]`

  const controlador = new AbortController()
  const limiteTiempo = setTimeout(() => controlador.abort(), 25000)

  let respuestaGemini
  try {
    respuestaGemini = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODELO}:generateContent?key=${GEMINI_API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }] }),
        signal: controlador.signal,
      }
    )
  } catch (errorFetch) {
    clearTimeout(limiteTiempo)
    throw new Error(errorFetch.name === 'AbortError' ? 'Gemini tardó demasiado en responder' : errorFetch.message)
  }
  clearTimeout(limiteTiempo)

  const data = await respuestaGemini.json()
  if (!respuestaGemini.ok) {
    throw new Error('Gemini devolvió un error: ' + (data?.error?.message || respuestaGemini.status))
  }

  const textoJSON = data?.candidates?.[0]?.content?.parts?.[0]?.text
  if (!textoJSON) throw new Error('La IA no devolvió una respuesta válida')

  const limpio = textoJSON.replace(/```json|```/g, '').trim()
  return JSON.parse(limpio)
}

export async function POST(request) {
  try {
    const { data: productosSinCategoria, error: errorProds } = await supabaseAdmin
      .from('productos')
      .select('id, nombre, precio_compra, precio_venta')
      .is('categoria_id', null)
      .eq('activo', true)

    if (errorProds) return NextResponse.json({ error: errorProds.message }, { status: 500 })

    if (!productosSinCategoria || productosSinCategoria.length === 0) {
      return NextResponse.json({ sugerencias: [], mensaje: 'No tienes productos sin categoría.' })
    }

    const { data: categoriasExistentes } = await supabaseAdmin
      .from('categorias')
      .select('id, nombre')
      .order('nombre')

    // Partir en tandas para que Gemini nunca se quede corto de respuesta
    const tandas = []
    for (let i = 0; i < productosSinCategoria.length; i += TAMANO_TANDA) {
      tandas.push(productosSinCategoria.slice(i, i + TAMANO_TANDA))
    }

    let todasLasSugerencias = []
    let tandasFallidas = 0
    let ultimoError = ''
    for (const tanda of tandas) {
      try {
        const resultado = await pedirTandaAGemini(tanda, categoriasExistentes || [])
        todasLasSugerencias = todasLasSugerencias.concat(resultado)
      } catch (errorTanda) {
        console.error('Error en una tanda:', errorTanda.message)
        tandasFallidas++
        ultimoError = errorTanda.message
        // Si una tanda falla, igual seguimos con las demás — no se pierde todo el proceso
      }
    }

    if (tandasFallidas === tandas.length) {
      return NextResponse.json({ error: 'La IA no pudo responder en ninguna tanda: ' + ultimoError }, { status: 500 })
    }

    // Verificar que cada producto original tenga su sugerencia — si a alguno le faltó, se marca explícito
    const idsConSugerencia = new Set(todasLasSugerencias.map((s) => s.producto_id))
    const faltantes = productosSinCategoria.filter((p) => !idsConSugerencia.has(p.id))
    faltantes.forEach((p) => {
      todasLasSugerencias.push({
        producto_id: p.id,
        producto_nombre: p.nombre,
        categoria_id_existente: null,
        categoria_nueva_sugerida: null,
        sin_sugerencia: true,
      })
    })

    return NextResponse.json({ sugerencias: todasLasSugerencias, categoriasExistentes: categoriasExistentes || [] })
  } catch (error) {
    console.error('Error al sugerir categorías:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
