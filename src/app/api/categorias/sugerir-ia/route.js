import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

// Vercel: esta ruta puede tardar hasta 60 s (cada llamada es una tanda chica, normalmente tarda 3-8 s)
export const maxDuration = 60

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
)

const GEMINI_API_KEY = process.env.GEMINI_API_KEY
// Primero el modelo rápido; si falla, el más inteligente.
const MODELOS = ['gemini-3.1-flash-lite', 'gemini-3.5-flash']
const MAX_PRODUCTOS_POR_LLAMADA = 60

async function llamarGemini(modelo, prompt) {
  const controlador = new AbortController()
  const limite = setTimeout(() => controlador.abort(), 40000)
  try {
    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent?key=${GEMINI_API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json', temperature: 0.1 },
        }),
        signal: controlador.signal,
      }
    )
    const data = await resp.json()
    if (!resp.ok) throw new Error(`${modelo}: ${data?.error?.message || resp.status}`)
    const texto = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || ''
    if (!texto) throw new Error(`${modelo}: respuesta vacía`)
    const limpio = texto.replace(/```json|```/g, '').trim()
    const lista = JSON.parse(limpio)
    if (!Array.isArray(lista)) throw new Error(`${modelo}: formato inesperado`)
    return lista
  } catch (e) {
    throw new Error(e.name === 'AbortError' ? `${modelo}: tardó demasiado` : e.message)
  } finally {
    clearTimeout(limite)
  }
}

export async function POST(request) {
  try {
    // Solo usuarios con sesión iniciada
    const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '')
    if (!token) return NextResponse.json({ error: 'Sin sesión' }, { status: 401 })
    const { data: usuario } = await supabaseAdmin.auth.getUser(token)
    if (!usuario?.user) return NextResponse.json({ error: 'Sesión no válida' }, { status: 401 })

    if (!GEMINI_API_KEY) return NextResponse.json({ error: 'Falta GEMINI_API_KEY en Vercel' }, { status: 500 })

    const { productos, categorias, nuevasYaPropuestas } = await request.json()
    if (!Array.isArray(productos) || productos.length === 0) return NextResponse.json({ resultados: [] })
    if (productos.length > MAX_PRODUCTOS_POR_LLAMADA) {
      return NextResponse.json({ error: `Máximo ${MAX_PRODUCTOS_POR_LLAMADA} productos por llamada` }, { status: 400 })
    }
    const cats = Array.isArray(categorias) ? categorias : []
    const idsValidos = new Set(cats.map((c) => c.id))

    // Números cortos en vez de ids largos: la IA responde mucho más rápido
    const listaCategorias = cats.map((c, k) => `${k + 1}. ${c.nombre}`).join('\n')
    const listaProductos = productos
      .map((p, k) => `${k + 1}. ${p.nombre}${p.pv ? ` (Q${p.pv})` : ''}`)
      .join('\n')
    const nuevas = Array.isArray(nuevasYaPropuestas) && nuevasYaPropuestas.length
      ? `\nCATEGORÍAS NUEVAS YA PROPUESTAS (si encajan, reutiliza EXACTAMENTE el mismo nombre):\n${nuevasYaPropuestas.slice(0, 40).map((n) => `- ${n}`).join('\n')}\n`
      : ''

    const prompt = `Clasificas productos de una tienda de barrio en Guatemala.

CATEGORÍAS EXISTENTES (usa su número):
${listaCategorias || '(ninguna todavía)'}
${nuevas}
PRODUCTOS A CLASIFICAR:
${listaProductos}

Para CADA producto (todos, ninguno sin respuesta):
- Si encaja en una categoría existente, responde su número en "c".
- Si ninguna encaja, responde en "n" un nombre corto de categoría nueva (ej. "Lácteos", "Bebidas", "Limpieza", "Snacks") y "c" null.
Responde SOLO un arreglo JSON, un elemento por producto, así:
[{"i":1,"c":3,"n":null},{"i":2,"c":null,"n":"Snacks"}]`

    let lista = null
    let ultimoError = ''
    for (const modelo of MODELOS) {
      try {
        lista = await llamarGemini(modelo, prompt)
        break
      } catch (e) {
        ultimoError = e.message
        console.error('Sugerir categorías:', e.message)
      }
    }
    if (!lista) return NextResponse.json({ error: 'La IA no respondió: ' + ultimoError }, { status: 502 })

    const resultados = []
    for (const r of lista) {
      const i = Number(r?.i)
      if (!Number.isInteger(i) || i < 1 || i > productos.length) continue
      const cat = Number.isInteger(Number(r?.c)) && r.c !== null ? cats[Number(r.c) - 1] : null
      const nueva = typeof r?.n === 'string' ? r.n.trim() : ''
      resultados.push({
        id: productos[i - 1].id,
        categoria_id_existente: cat && idsValidos.has(cat.id) ? cat.id : null,
        categoria_nueva_sugerida: !cat && nueva ? nueva : null,
      })
    }
    return NextResponse.json({ resultados })
  } catch (error) {
    console.error('Error al sugerir categorías:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
